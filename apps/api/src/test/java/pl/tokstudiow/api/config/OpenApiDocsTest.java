package pl.tokstudiow.api.config;

import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;
import pl.tokstudiow.api.IntegrationTest;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Dokumentacja API w profilu dev (tu włączona właściwościami). Przy okazji zapisuje
 * build/openapi.json – specyfikację do dokumentacji pracy.
 */
@TestPropertySource(properties = {"springdoc.api-docs.enabled=true", "springdoc.swagger-ui.enabled=true"})
class OpenApiDocsTest extends IntegrationTest {

    @Test
    void specificationDescribesEndpointsAndBearerAuthAndIsSavedToBuild() throws Exception {
        String json = mvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.info.title").value("tokStudiow API"))
                .andExpect(jsonPath("$.components.securitySchemes.bearer.scheme").value("bearer"))
                .andExpect(jsonPath("$.paths['/api/auth/login'].post").exists())
                .andExpect(jsonPath("$.paths['/api/dean-office/groups/{groupId}/schedule/busy-rooms'].get").exists())
                .andReturn().getResponse().getContentAsString();
        Files.writeString(Path.of("build", "openapi.json"), json);
    }

    @Test
    void swaggerUiGetsItsOwnContentSecurityPolicy() throws Exception {
        mvc.perform(get("/swagger-ui/index.html"))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Security-Policy", containsString("default-src 'self'")));
        // reszta API bez zmian
        mvc.perform(get("/api/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string("Content-Security-Policy", containsString("default-src 'none'")));
    }
}
