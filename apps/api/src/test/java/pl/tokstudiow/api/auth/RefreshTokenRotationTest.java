package pl.tokstudiow.api.auth;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import pl.tokstudiow.api.IntegrationTest;
import pl.tokstudiow.api.user.Role;
import pl.tokstudiow.api.user.User;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpHeaders.AUTHORIZATION;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Rotacja refresh tokenów w sesjach (rodzinach): ponowienie po utraconej odpowiedzi nie wylogowuje,
 * ponowne użycie starego tokenu kończy tylko tę sesję, a zmiana hasła na jednym urządzeniu
 * nie zostaje „odwrócona” przez inne urządzenie z nieważnym tokenem.
 */
class RefreshTokenRotationTest extends IntegrationTest {

    private User anna;

    @BeforeEach
    void setUp() {
        anna = createUser("Anna", "Nowak", "anna@test.pl", Role.STUDENT);
    }

    @Test
    void refreshRotatesToken() throws Exception {
        String first = loginRefreshToken();

        String second = refreshToken(refresh(first).andExpect(status().isOk()));

        assertThat(second).isNotEqualTo(first);
        refresh(second).andExpect(status().isOk());
    }

    /** Telefon nie dostał odpowiedzi (zerwany zasięg) i ponawia ze starym tokenem. */
    @Test
    void retryWithJustRotatedTokenKeepsSessionAndLeavesOneValidToken() throws Exception {
        String first = loginRefreshToken();
        String lost = refreshToken(refresh(first).andExpect(status().isOk()));

        String retried = refreshToken(refresh(first).andExpect(status().isOk()));

        refresh(lost).andExpect(status().isOk());  // w zapasie czasu też zastępuje, nie wylogowuje
        assertThat(activeTokens()).isEqualTo(1);
        assertThat(retried).isNotEqualTo(lost);
    }

    @Test
    void reuseAfterGraceEndsOnlyThatSession() throws Exception {
        String phone = loginRefreshToken();
        String laptop = loginRefreshToken();
        String phoneNext = refreshToken(refresh(phone).andExpect(status().isOk()));
        // stary token użyty długo po wymianie – ktoś go ukradł
        jdbc.sql("UPDATE refresh_tokens SET revoked_at = now() - interval '1 hour' WHERE revoke_reason = 'ROTATED'")
                .update();

        refresh(phone).andExpect(status().isUnauthorized());

        refresh(phoneNext).andExpect(status().isUnauthorized());  // sesja telefonu zakończona
        refresh(laptop).andExpect(status().isOk());               // drugie urządzenie dalej działa
    }

    @Test
    void passwordChangeOnOneDeviceIsNotUndoneByOtherDeviceRefreshing() throws Exception {
        String phone = loginRefreshToken();
        String laptopAccess = tokenFor("anna@test.pl");

        String laptopRefresh = refreshToken(mvc.perform(post("/api/auth/password")
                        .header(AUTHORIZATION, bearer(laptopAccess))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"currentPassword": "%s", "newPassword": "zielony-rower-nad-Wisłą"}
                                """.formatted(PASSWORD)))
                .andExpect(status().isOk()));

        refresh(phone).andExpect(status().isUnauthorized());
        refresh(laptopRefresh).andExpect(status().isOk());
    }

    @Test
    void logoutCannotBeUndoneWithJustRotatedToken() throws Exception {
        String first = loginRefreshToken();
        String second = refreshToken(refresh(first).andExpect(status().isOk()));

        mvc.perform(post("/api/auth/logout")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(second)))
                .andExpect(status().isNoContent());

        refresh(first).andExpect(status().isUnauthorized());
        refresh(second).andExpect(status().isUnauthorized());
    }

    @Test
    void deactivatedAccountCannotUseGracePeriod() throws Exception {
        String first = loginRefreshToken();
        refresh(first).andExpect(status().isOk());
        jdbc.sql("UPDATE users SET is_active = false WHERE id = :id").param("id", anna.getId()).update();

        refresh(first).andExpect(status().isUnauthorized());
    }

    /** Dwa równoczesne odświeżenia tym samym tokenem: oba przechodzą, ale ważny zostaje jeden token. */
    @Test
    void concurrentRefreshesLeaveOneValidToken() throws Exception {
        String token = loginRefreshToken();
        int requests = 4;
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(requests);
        try {
            List<Future<Integer>> results = new ArrayList<>();
            for (int i = 0; i < requests; i++) {
                Callable<Integer> call = () -> {
                    start.await();
                    return refresh(token).andReturn().getResponse().getStatus();
                };
                results.add(pool.submit(call));
            }
            start.countDown();
            for (Future<Integer> result : results) {
                assertThat(result.get(30, TimeUnit.SECONDS)).isEqualTo(200);
            }
        } finally {
            pool.shutdownNow();
        }

        assertThat(activeTokens()).isEqualTo(1);
    }

    @Test
    void existingTokensFromBeforeFamiliesStillWork() throws Exception {
        // wiersz bez jawnej rodziny (np. sprzed migracji) dostaje własną z wartości domyślnej
        jdbc.sql("INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (:user, :hash, now() + interval '1 day')")
                .param("user", anna.getId())
                .param("hash", RefreshTokenService.hash("legacy-token"))
                .update();

        refresh("legacy-token").andExpect(status().isOk());
    }

    // pomocnicze

    private String loginRefreshToken() throws Exception {
        return refreshToken(login("anna@test.pl", PASSWORD).andExpect(status().isOk()));
    }

    private ResultActions refresh(String refreshToken) throws Exception {
        return mvc.perform(post("/api/auth/refresh")
                .contentType(MediaType.APPLICATION_JSON)
                .content(body(refreshToken)));
    }

    private long activeTokens() {
        return jdbc.sql("SELECT count(*) FROM refresh_tokens WHERE revoked_at IS NULL").query(Long.class).single();
    }

    private static String body(String refreshToken) {
        return "{\"refreshToken\": \"" + refreshToken + "\"}";
    }

    private static String refreshToken(ResultActions result) throws Exception {
        return JsonPath.read(result.andReturn().getResponse().getContentAsString(), "$.refreshToken");
    }
}
