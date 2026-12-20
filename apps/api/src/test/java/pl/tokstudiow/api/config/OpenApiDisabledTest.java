package pl.tokstudiow.api.config;

import org.junit.jupiter.api.Test;
import pl.tokstudiow.api.IntegrationTest;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Poza profilem dev dokumentacji API nie ma – lista adresów nie jest publiczna. */
class OpenApiDisabledTest extends IntegrationTest {

    @Test
    void apiDocsAreNotAvailableByDefault() throws Exception {
        mvc.perform(get("/v3/api-docs")).andExpect(status().isUnauthorized());
        mvc.perform(get("/swagger-ui/index.html")).andExpect(status().isUnauthorized());
    }
}
