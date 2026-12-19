package pl.tokstudiow.api.common;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import pl.tokstudiow.api.IntegrationTest;
import pl.tokstudiow.api.user.Role;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.http.HttpHeaders.AUTHORIZATION;
import static org.springframework.http.HttpHeaders.WWW_AUTHENTICATE;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Każdy błąd – także z filtrów bezpieczeństwa i samego Springa – ma ten sam format i stały kod. */
class ErrorFormatTest extends IntegrationTest {

    private String adminToken;

    @BeforeEach
    void setUp() throws Exception {
        createUser("Ada", "Admin", "admin@test.pl", Role.ADMIN);
        adminToken = tokenFor("admin@test.pl");
    }

    @Test
    void missingAndInvalidTokenGive401WithCodeAndHeader() throws Exception {
        expectProblem(mvc.perform(get("/api/me")), 401, "UNAUTHENTICATED")
                .andExpect(header().string(WWW_AUTHENTICATE, containsString("Bearer")));
        expectProblem(mvc.perform(get("/api/me").header(AUTHORIZATION, "Bearer nie-token")), 401, "UNAUTHENTICATED")
                .andExpect(header().string(WWW_AUTHENTICATE, containsString("Bearer")));
    }

    @Test
    void forbiddenByAddressAndByMethodRuleLookTheSame() throws Exception {
        expectProblem(asAdmin("/api/lecturer/schedule"), 403, "ACCESS_DENIED");   // reguła adresu
        expectProblem(asAdmin("/api/me/schedule"), 403, "ACCESS_DENIED");         // @PreAuthorize
    }

    @Test
    void accountWithInitialPasswordIsToldToChangeIt() throws Exception {
        jdbc.sql("UPDATE users SET must_change_password = TRUE").update();

        expectProblem(mvc.perform(get("/api/me/schedule").header(AUTHORIZATION, bearer(tokenFor("admin@test.pl")))),
                403, "PASSWORD_CHANGE_REQUIRED");
    }

    @Test
    void validationErrorNamesInvalidFields() throws Exception {
        expectProblem(postRoom("{\"building\": \"\", \"number\": \"1\"}"), 400, "VALIDATION_FAILED")
                .andExpect(jsonPath("$.fields", hasItem("building")));
    }

    @Test
    void frameworkErrorsHaveCodesToo() throws Exception {
        expectProblem(postRoom("{to nie json"), 400, "MALFORMED_REQUEST");
        expectProblem(asAdmin("/api/nie-ma-takiego-adresu"), 404, "RESOURCE_NOT_FOUND");
        expectProblem(mvc.perform(delete("/api/me").header(AUTHORIZATION, bearer(adminToken))), 405, "METHOD_NOT_ALLOWED");
    }

    @Test
    void refreshWithUnknownTokenHasItsOwnCode() throws Exception {
        expectProblem(mvc.perform(post("/api/auth/refresh").contentType(MediaType.APPLICATION_JSON)
                .content("{\"refreshToken\": \"nieznany\"}")), 401, "INVALID_REFRESH_TOKEN");
    }

    // pomocnicze

    private static ResultActions expectProblem(ResultActions result, int status, String code) throws Exception {
        return result.andExpect(status().is(status))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(status))
                .andExpect(jsonPath("$.detail").isNotEmpty())
                .andExpect(jsonPath("$.code").value(code));
    }

    private ResultActions asAdmin(String path) throws Exception {
        return mvc.perform(get(path).header(AUTHORIZATION, bearer(adminToken)));
    }

    private ResultActions postRoom(String body) throws Exception {
        return mvc.perform(post("/api/admin/rooms").header(AUTHORIZATION, bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }
}
