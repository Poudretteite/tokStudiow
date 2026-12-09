package pl.tokstudiow.api.university;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import pl.tokstudiow.api.IntegrationTest;
import pl.tokstudiow.api.user.Role;

import java.util.UUID;

import static org.hamcrest.Matchers.contains;
import static org.springframework.http.HttpHeaders.AUTHORIZATION;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class CourseTest extends IntegrationTest {

    @Autowired FacultyRepository faculties;
    @Autowired FieldOfStudyRepository fields;
    @Autowired GradingScaleRepository scales;

    private String adminToken;
    private String deanToken;
    private String studentToken;
    private Faculty faculty;
    private FieldOfStudy field;
    private String fieldId;
    private String numericScaleId;
    private String passFailScaleId;

    @BeforeEach
    void setUp() throws Exception {
        createUser("Ada", "Admin", "admin@test.pl", Role.ADMIN);
        createUser("Anna", "Nowak", "anna@test.pl", Role.STUDENT);
        adminToken = tokenFor("admin@test.pl");
        studentToken = tokenFor("anna@test.pl");

        faculty = faculties.save(new Faculty("Wydział Nauk Ścisłych i Technicznych", "WNŚiT"));
        field = fields.save(new FieldOfStudy(
                faculty, "Informatyka", StudyLevel.FIRST_CYCLE, StudyMode.FULL_TIME, (short) 7));
        fieldId = field.getId().toString();
        fixtures.deanOffice("dziekanat@test.pl", faculty);
        deanToken = tokenFor("dziekanat@test.pl");

        numericScaleId = scaleId(GradingScaleType.NUMERIC);
        passFailScaleId = scaleId(GradingScaleType.PASS_FAIL);
    }

    // skale ocen

    @Test
    void gradingScalesFromMigrationAreAvailable() throws Exception {
        mvc.perform(get("/api/grading-scales").header(AUTHORIZATION, bearer(studentToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[?(@.type == 'NUMERIC')].values[*].label",
                        contains("2,0", "3,0", "3,5", "4,0", "4,5", "5,0")))
                .andExpect(jsonPath("$[?(@.type == 'PASS_FAIL')].values[*].label",
                        contains("zal", "nzal")));
    }

    // przedmioty

    @Test
    void deanOfficeCreatesCourseVisibleToStudents() throws Exception {
        createCourse(courseJson("INF-BD", 3,
                component("LECTURE", 30, passFailScaleId), component("LAB", 30, numericScaleId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.code").value("INF-BD"))
                .andExpect(jsonPath("$.components.length()").value(2));

        mvc.perform(get("/api/fields-of-study/{id}/courses", fieldId).header(AUTHORIZATION, bearer(studentToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].components.length()").value(2));
    }

    @Test
    void courseCodeIsNormalizedAndUnique() throws Exception {
        createCourse(courseJson("inf-bd", 3, component("LAB", 30, numericScaleId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.code").value("INF-BD"));

        createCourse(courseJson("INF-BD", 4, component("LAB", 30, numericScaleId)))
                .andExpect(status().isConflict());
    }

    @Test
    void semesterBeyondFieldOfStudyLengthIsRejected() throws Exception {
        createCourse(courseJson("INF-X", 8, component("LAB", 30, numericScaleId)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void duplicateComponentTypeIsRejected() throws Exception {
        createCourse(courseJson("INF-X", 3,
                component("LAB", 30, numericScaleId), component("LAB", 15, numericScaleId)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void courseWithoutComponentsIsRejected() throws Exception {
        createCourse(courseJson("INF-X", 3)).andExpect(status().isBadRequest());
    }

    @Test
    void unknownGradingScaleReturns404() throws Exception {
        createCourse(courseJson("INF-X", 3, component("LAB", 30, UUID.randomUUID().toString())))
                .andExpect(status().isNotFound());
    }

    @Test
    void studentCannotCreateCourse() throws Exception {
        mvc.perform(post("/api/dean-office/courses")
                        .header(AUTHORIZATION, bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(courseJson("INF-X", 3, component("LAB", 30, numericScaleId))))
                .andExpect(status().isForbidden());
    }

    @Test
    void creatingCourseIsAuditedWithComponents() throws Exception {
        String id = idOf(createCourse(courseJson("INF-BD", 3,
                component("LECTURE", 30, passFailScaleId), component("LAB", 30, numericScaleId))));

        auditHistory("course", id, adminToken)
                .andExpect(jsonPath("$[0].action").value("CREATE"))
                .andExpect(jsonPath("$[0].newValue.code").value("INF-BD"))
                .andExpect(jsonPath("$[0].newValue.components.length()").value(2));
    }

    // edycja i usuwanie przez dziekanat

    @Test
    void deanOfficeEditsCourseAndItsComponents() throws Exception {
        String id = idOf(createCourse(courseJson("INF-BD", 3,
                component("LECTURE", 30, passFailScaleId), component("LAB", 30, numericScaleId))));

        updateCourse(id, deanToken, courseJson("inf-bd2", 4,
                component("LAB", 45, numericScaleId), component("PROJECT", 15, numericScaleId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value("INF-BD2"))
                .andExpect(jsonPath("$.semesterNumber").value(4))
                .andExpect(jsonPath("$.components.length()").value(2))
                .andExpect(jsonPath("$.components[?(@.type == 'LAB')].hours", contains(45)))
                .andExpect(jsonPath("$.components[?(@.type == 'PROJECT')].id").isNotEmpty());

        auditHistory("course", id, adminToken)
                .andExpect(jsonPath("$[0].action").value("UPDATE"))
                .andExpect(jsonPath("$[0].oldValue.components.length()").value(2))
                .andExpect(jsonPath("$[0].newValue.code").value("INF-BD2"));
    }

    @Test
    void componentWithGroupsKeepsItsScaleAndCannotBeRemoved() throws Exception {
        CourseComponent lab = withGroup("INF-SO");
        String id = lab.getCourse().getId().toString();

        updateCourse(id, deanToken, courseJson("INF-SO", 3, component("LECTURE", 30, numericScaleId)))
                .andExpect(status().isConflict());
        updateCourse(id, deanToken, courseJson("INF-SO", 3, component("LAB", 30, passFailScaleId)))
                .andExpect(status().isConflict());
        updateCourse(id, deanToken, courseJson("INF-SO", 3, component("LAB", 60, numericScaleId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.components[0].id").value(lab.getId().toString()))
                .andExpect(jsonPath("$.components[0].hours").value(60));
    }

    @Test
    void onlyCourseWithoutGroupsCanBeDeleted() throws Exception {
        String used = withGroup("INF-SO").getCourse().getId().toString();
        String unused = idOf(createCourse(courseJson("INF-BD", 3, component("LAB", 30, numericScaleId))));

        deleteCourse(used, deanToken).andExpect(status().isConflict());
        deleteCourse(unused, deanToken).andExpect(status().isNoContent());
        mvc.perform(get("/api/courses/{id}", unused).header(AUTHORIZATION, bearer(studentToken)))
                .andExpect(status().isNotFound());
        auditHistory("course", unused, adminToken).andExpect(jsonPath("$[0].action").value("DELETE"));
    }

    @Test
    void courseCannotMoveToAnotherFieldOfStudy() throws Exception {
        String id = idOf(createCourse(courseJson("INF-BD", 3, component("LAB", 30, numericScaleId))));
        String otherField = fields.save(new FieldOfStudy(
                faculty, "Matematyka", StudyLevel.FIRST_CYCLE, StudyMode.FULL_TIME, (short) 6)).getId().toString();

        updateCourse(id, deanToken, courseJson("INF-BD", 3, component("LAB", 30, numericScaleId))
                .replace(fieldId, otherField))
                .andExpect(status().isBadRequest());
    }

    @Test
    void deanOfficeOfAnotherFacultyCannotTouchCourses() throws Exception {
        String id = idOf(createCourse(courseJson("INF-BD", 3, component("LAB", 30, numericScaleId))));
        fixtures.deanOffice("dziekanat.wm@test.pl", fixtures.faculty("Wydział Medyczny", "WM"));
        String otherDean = tokenFor("dziekanat.wm@test.pl");

        mvc.perform(post("/api/dean-office/courses")
                        .header(AUTHORIZATION, bearer(otherDean))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(courseJson("INF-X", 3, component("LAB", 30, numericScaleId))))
                .andExpect(status().isNotFound());
        updateCourse(id, otherDean, courseJson("INF-BD", 3, component("LAB", 90, numericScaleId)))
                .andExpect(status().isNotFound());
        deleteCourse(id, otherDean).andExpect(status().isNotFound());
    }

    @Test
    void adminNoLongerCreatesCourses() throws Exception {
        mvc.perform(post("/api/dean-office/courses")
                        .header(AUTHORIZATION, bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(courseJson("INF-X", 3, component("LAB", 30, numericScaleId))))
                .andExpect(status().isForbidden());
    }

    // pomocnicze

    /** Przedmiot z laboratorium (skala liczbowa), do którego jest już grupa. */
    private CourseComponent withGroup(String code) {
        CourseComponent lab = fixtures.courseComponent(field, code, ComponentType.LAB, GradingScaleType.NUMERIC);
        fixtures.group(lab, fixtures.term(), fixtures.lecturer("piotr@test.pl", faculty), 1);
        return lab;
    }

    private ResultActions updateCourse(String id, String token, String body) throws Exception {
        return mvc.perform(put("/api/dean-office/courses/{id}", id)
                .header(AUTHORIZATION, bearer(token))
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }

    private ResultActions deleteCourse(String id, String token) throws Exception {
        return mvc.perform(delete("/api/dean-office/courses/{id}", id).header(AUTHORIZATION, bearer(token)));
    }

    private String scaleId(GradingScaleType type) {
        return scales.findAllWithValues().stream()
                .filter(s -> s.getType() == type)
                .findFirst().orElseThrow()
                .getId().toString();
    }

    private ResultActions createCourse(String body) throws Exception {
        return mvc.perform(post("/api/dean-office/courses")
                .header(AUTHORIZATION, bearer(deanToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }

    private String courseJson(String code, int semester, String... components) {
        return """
                {"fieldOfStudyId": "%s", "code": "%s", "name": "Bazy danych",
                 "ects": 5, "semesterNumber": %d, "components": [%s]}
                """.formatted(fieldId, code, semester, String.join(",", components));
    }

    private static String component(String type, int hours, String gradingScaleId) {
        return """
                {"type": "%s", "hours": %d, "gradingScaleId": "%s"}
                """.formatted(type, hours, gradingScaleId);
    }
}