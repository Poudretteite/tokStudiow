package pl.tokstudiow.api.admin;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import pl.tokstudiow.api.IntegrationTest;
import pl.tokstudiow.api.user.Role;
import pl.tokstudiow.api.user.User;

import static org.springframework.http.HttpHeaders.AUTHORIZATION;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AdminUserControllerTest extends IntegrationTest {

    private User admin;

    @BeforeEach
    void setUp() {
        admin = createUser("Ada", "Admin", "admin@test.pl", Role.ADMIN);
        createUser("Anna", "Nowak", "anna@test.pl", Role.STUDENT);
    }

    // kontrola dostępu

    @Test
    void unauthenticatedRequestIsRejected() throws Exception {
        mvc.perform(get("/api/admin/users")).andExpect(status().isUnauthorized());
    }

    @Test
    void studentCannotAccessAdminEndpoints() throws Exception {
        String token = tokenFor("anna@test.pl");

        mvc.perform(get("/api/admin/users").header(AUTHORIZATION, bearer(token)))
                .andExpect(status().isForbidden());
        createUserViaApi(token, newUserJson("eve@test.pl", "ADMIN", PASSWORD))
                .andExpect(status().isForbidden());
    }

    // tworzenie kont

    @Test
    void adminCanCreateUserWhoCanThenLogIn() throws Exception {
        createUserViaApi(tokenFor("admin@test.pl"), newUserJson("jan@test.pl", "ADMIN", PASSWORD))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNotEmpty())
                .andExpect(jsonPath("$.role").value("ADMIN"))
                .andExpect(jsonPath("$.active").value(true))
                .andExpect(jsonPath("$.passwordHash").doesNotExist())
                .andExpect(jsonPath("$.password").doesNotExist());

        login("jan@test.pl", PASSWORD).andExpect(status().isOk());
    }

    @Test
    void duplicateEmailIsRejectedRegardlessOfCase() throws Exception {
        createUserViaApi(tokenFor("admin@test.pl"), newUserJson("ANNA@test.pl", "ADMIN", PASSWORD))
                .andExpect(status().isConflict());
    }

    @Test
    void passwordOverBcryptByteLimitIsRejectedWithCode() throws Exception {
        // 40 znaków, ale 80 bajtów w UTF-8 – mieści się w @Size, a BCrypt by go nie przyjął
        String polish = "ąę".repeat(20);

        createUserViaApi(tokenFor("admin@test.pl"), newUserJson("jan@test.pl", "ADMIN", polish))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PASSWORD_TOO_LONG"));
    }

    @Test
    void shortPasswordIsRejected() throws Exception {
        createUserViaApi(tokenFor("admin@test.pl"), newUserJson("jan@test.pl", "ADMIN", "short"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void unknownRoleIsRejected() throws Exception {
        createUserViaApi(tokenFor("admin@test.pl"), newUserJson("jan@test.pl", "SUPERADMIN", PASSWORD))
                .andExpect(status().isBadRequest());
    }

    // dezaktywacja

    @Test
    void deactivatedUserLosesAccessImmediately() throws Exception {
        String annaRefresh = JsonPath.read(
                login("anna@test.pl", PASSWORD).andReturn().getResponse().getContentAsString(),
                "$.refreshToken");
        String annaId = users.findByEmailIgnoreCase("anna@test.pl").orElseThrow().getId().toString();

        mvc.perform(post("/api/admin/users/{id}/deactivate", annaId)
                        .header(AUTHORIZATION, bearer(tokenFor("admin@test.pl"))))
                .andExpect(status().isNoContent());

        login("anna@test.pl", PASSWORD).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\": \"" + annaRefresh + "\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void adminCannotDeactivateOwnAccount() throws Exception {
        mvc.perform(post("/api/admin/users/{id}/deactivate", admin.getId())
                        .header(AUTHORIZATION, bearer(tokenFor("admin@test.pl"))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void deactivatingUnknownUserReturns404() throws Exception {
        mvc.perform(post("/api/admin/users/{id}/deactivate", "00000000-0000-0000-0000-000000000000")
                        .header(AUTHORIZATION, bearer(tokenFor("admin@test.pl"))))
                .andExpect(status().isNotFound());
    }

    // przywrócenie dostępu

    @Test
    void reactivatedUserCanLogInButOldSessionsStayRevoked() throws Exception {
        String annaRefresh = JsonPath.read(
                login("anna@test.pl", PASSWORD).andReturn().getResponse().getContentAsString(),
                "$.refreshToken");
        String annaId = users.findByEmailIgnoreCase("anna@test.pl").orElseThrow().getId().toString();
        String adminToken = tokenFor("admin@test.pl");

        mvc.perform(post("/api/admin/users/{id}/deactivate", annaId).header(AUTHORIZATION, bearer(adminToken)))
                .andExpect(status().isNoContent());
        mvc.perform(post("/api/admin/users/{id}/activate", annaId).header(AUTHORIZATION, bearer(adminToken)))
                .andExpect(status().isNoContent());

        login("anna@test.pl", PASSWORD).andExpect(status().isOk());
        mvc.perform(post("/api/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\": \"" + annaRefresh + "\"}"))
                .andExpect(status().isUnauthorized());
        auditHistory("user", annaId, adminToken)
                .andExpect(jsonPath("$[0].oldValue.active").value(false))
                .andExpect(jsonPath("$[0].newValue.active").value(true));
    }

    @Test
    void onlyAdminCanActivateAndNotOwnAccount() throws Exception {
        String annaId = users.findByEmailIgnoreCase("anna@test.pl").orElseThrow().getId().toString();

        mvc.perform(post("/api/admin/users/{id}/activate", admin.getId())
                        .header(AUTHORIZATION, bearer(tokenFor("admin@test.pl"))))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/admin/users/{id}/activate", annaId)
                        .header(AUTHORIZATION, bearer(tokenFor("anna@test.pl"))))
                .andExpect(status().isForbidden());
    }

    // pomocnicze

    private ResultActions createUserViaApi(String token, String body) throws Exception {
        return mvc.perform(post("/api/admin/users")
                .header(AUTHORIZATION, bearer(token))
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }

    private static String newUserJson(String email, String role, String password) {
        return """
                {"firstName": "Jan", "lastName": "Kowalski", "email": "%s", "role": "%s", "password": "%s"}
                """.formatted(email, role, password);
    }
}
