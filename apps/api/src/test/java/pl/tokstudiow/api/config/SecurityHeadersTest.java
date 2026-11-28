package pl.tokstudiow.api.config;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;
import pl.tokstudiow.api.IntegrationTest;
import pl.tokstudiow.api.user.Role;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.http.HttpHeaders.AUTHORIZATION;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Nagłówki bezpieczeństwa są w każdej odpowiedzi API – także w błędzie 401. */
class SecurityHeadersTest extends IntegrationTest {

    @Test
    void authenticatedResponseCarriesSecurityHeadersAndIsNotCached() throws Exception {
        createUser("Anna", "Nowak", "anna@test.pl", Role.STUDENT);

        expectSecurityHeaders(mvc.perform(get("/api/me").header(AUTHORIZATION, bearer(tokenFor("anna@test.pl"))))
                .andExpect(status().isOk()))
                .andExpect(header().string("Cache-Control", containsString("no-store")));
    }

    @Test
    void errorResponseCarriesThemToo() throws Exception {
        expectSecurityHeaders(mvc.perform(get("/api/me")).andExpect(status().isUnauthorized()));
    }

    @Test
    void hstsIsSentOnlyOverHttps() throws Exception {
        mvc.perform(get("/api/me").secure(true))
                .andExpect(header().string("Strict-Transport-Security", containsString("max-age=31536000")))
                .andExpect(header().string("Strict-Transport-Security", containsString("includeSubDomains")));
        mvc.perform(get("/api/me")).andExpect(header().doesNotExist("Strict-Transport-Security"));
    }

    private static ResultActions expectSecurityHeaders(ResultActions result) throws Exception {
        return result
                .andExpect(header().string("Content-Security-Policy", containsString("default-src 'none'")))
                .andExpect(header().string("Content-Security-Policy", containsString("frame-ancestors 'none'")))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("X-Frame-Options", "DENY"))
                .andExpect(header().string("Referrer-Policy", "no-referrer"))
                .andExpect(header().string("Permissions-Policy", containsString("camera=()")))
                .andExpect(header().string("Cross-Origin-Opener-Policy", "same-origin"));
    }
}
