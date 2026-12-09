package pl.tokstudiow.api.university;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import pl.tokstudiow.api.IntegrationTest;
import pl.tokstudiow.api.user.Role;

import static org.springframework.http.HttpHeaders.AUTHORIZATION;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class FacultyAndFieldOfStudyTest extends IntegrationTest {

    private String adminToken;
    private String studentToken;
    private String deanToken;
    private Faculty faculty;

    @BeforeEach
    void setUp() throws Exception {
        createUser("Ada", "Admin", "admin@test.pl", Role.ADMIN);
        createUser("Anna", "Nowak", "anna@test.pl", Role.STUDENT);
        adminToken = tokenFor("admin@test.pl");
        studentToken = tokenFor("anna@test.pl");
        faculty = fixtures.faculty("Wydział Nauk Ścisłych i Technicznych", "WNŚiT");
        fixtures.deanOffice("dziekanat@test.pl", faculty);
        deanToken = tokenFor("dziekanat@test.pl");
    }

    // wydziały

    @Test
    void anyAuthenticatedUserCanListFaculties() throws Exception {
        createFaculty("Wydział Biologiczny", "WB").andExpect(status().isCreated());

        mvc.perform(get("/api/faculties").header(AUTHORIZATION, bearer(studentToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].shortName").value("WB"));
    }

    @Test
    void unauthenticatedUserCannotListFaculties() throws Exception {
        mvc.perform(get("/api/faculties")).andExpect(status().isUnauthorized());
    }

    @Test
    void studentCannotCreateFaculty() throws Exception {
        mvc.perform(post("/api/admin/faculties")
                        .header(AUTHORIZATION, bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(facultyJson("Wydział X", "WX")))
                .andExpect(status().isForbidden());
    }

    @Test
    void creatingFacultyIsAudited() throws Exception {
        String id = idOf(createFaculty("Wydział Medyczny", "WM").andExpect(status().isCreated()));

        auditHistory("faculty", id, adminToken)
                .andExpect(jsonPath("$[0].action").value("CREATE"))
                .andExpect(jsonPath("$[0].newValue.shortName").value("WM"));
    }

    @Test
    void duplicateShortNameIsRejectedRegardlessOfCase() throws Exception {
        createFaculty("Wydział Medyczny", "WM").andExpect(status().isCreated());

        createFaculty("Inny Wydział", "wm").andExpect(status().isConflict());
    }

    @Test
    void updatingFacultyRecordsOldAndNewValues() throws Exception {
        String id = idOf(createFaculty("Wydział Medyczny", "WM"));

        mvc.perform(put("/api/admin/faculties/{id}", id)
                        .header(AUTHORIZATION, bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(facultyJson("Kolegium Nauk Medycznych", "KNM")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Kolegium Nauk Medycznych"));

        auditHistory("faculty", id, adminToken)
                .andExpect(jsonPath("$[0].action").value("UPDATE"))
                .andExpect(jsonPath("$[0].oldValue.name").value("Wydział Medyczny"))
                .andExpect(jsonPath("$[0].newValue.name").value("Kolegium Nauk Medycznych"));
    }

    // kierunki – zakłada i zmienia je dziekanat swojego wydziału

    @Test
    void deanOfficeCreatesFieldOfStudyVisibleToStudents() throws Exception {
        createField("Informatyka", "FIRST_CYCLE", "FULL_TIME", 7)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.facultyId").value(faculty.getId().toString()))
                .andExpect(jsonPath("$.semestersCount").value(7));

        mvc.perform(get("/api/faculties/{id}/fields-of-study", faculty.getId()).header(AUTHORIZATION, bearer(studentToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].name").value("Informatyka"));
    }

    @Test
    void sameNameIsAllowedForDifferentLevelButNotTwice() throws Exception {
        createField("Informatyka", "FIRST_CYCLE", "FULL_TIME", 7).andExpect(status().isCreated());
        createField("Informatyka", "SECOND_CYCLE", "FULL_TIME", 3).andExpect(status().isCreated());
        createField("informatyka", "FIRST_CYCLE", "FULL_TIME", 7).andExpect(status().isConflict());
    }

    @Test
    void invalidSemestersCountIsRejected() throws Exception {
        createField("Lekarski", "FIRST_CYCLE", "FULL_TIME", 0).andExpect(status().isBadRequest());
    }

    @Test
    void adminAndStudentCannotCreateFieldOfStudy() throws Exception {
        for (String token : new String[] {adminToken, studentToken}) {
            mvc.perform(post("/api/dean-office/fields-of-study")
                            .header(AUTHORIZATION, bearer(token))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(fieldJson("Informatyka", "FIRST_CYCLE", "FULL_TIME", 7)))
                    .andExpect(status().isForbidden());
        }
    }

    @Test
    void deanOfficeEditsFieldAndChangeIsAudited() throws Exception {
        String id = idOf(createField("Informatyka", "FIRST_CYCLE", "FULL_TIME", 7));

        updateField(id, deanToken, fieldJson("Informatyka", "FIRST_CYCLE", "PART_TIME", 8))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mode").value("PART_TIME"))
                .andExpect(jsonPath("$.semestersCount").value(8));

        auditHistory("field_of_study", id, adminToken)
                .andExpect(jsonPath("$[0].action").value("UPDATE"))
                .andExpect(jsonPath("$[0].oldValue.mode").value("FULL_TIME"))
                .andExpect(jsonPath("$[0].newValue.semestersCount").value(8));
    }

    @Test
    void fieldCannotBecomeShorterThanItsCoursesOrStudents() throws Exception {
        FieldOfStudy field = fixtures.fieldOfStudy(faculty, "Informatyka");
        fixtures.courseComponent(field, "INF-BD", ComponentType.LAB, GradingScaleType.NUMERIC); // semestr 3
        String id = field.getId().toString();

        updateField(id, deanToken, fieldJson("Informatyka", "FIRST_CYCLE", "FULL_TIME", 2))
                .andExpect(status().isConflict());
        updateField(id, deanToken, fieldJson("Informatyka", "FIRST_CYCLE", "FULL_TIME", 3))
                .andExpect(status().isOk());
    }

    @Test
    void onlyEmptyFieldOfStudyCanBeDeleted() throws Exception {
        FieldOfStudy withStudent = fixtures.fieldOfStudy(faculty, "Informatyka");
        fixtures.student("anna.k@test.pl", "123456", withStudent);
        String empty = idOf(createField("Matematyka", "FIRST_CYCLE", "FULL_TIME", 6));

        deleteField(withStudent.getId().toString(), deanToken).andExpect(status().isConflict());
        deleteField(empty, deanToken).andExpect(status().isNoContent());
        auditHistory("field_of_study", empty, adminToken).andExpect(jsonPath("$[0].action").value("DELETE"));
    }

    @Test
    void deanOfficeOfAnotherFacultyGets404() throws Exception {
        String id = idOf(createField("Informatyka", "FIRST_CYCLE", "FULL_TIME", 7));
        fixtures.deanOffice("dziekanat.wm@test.pl", fixtures.faculty("Wydział Medyczny", "WM"));
        String otherDean = tokenFor("dziekanat.wm@test.pl");

        updateField(id, otherDean, fieldJson("Informatyka", "FIRST_CYCLE", "FULL_TIME", 8))
                .andExpect(status().isNotFound());
        deleteField(id, otherDean).andExpect(status().isNotFound());
    }

    @Test
    void deanOfficeRenamesOnlyItsOwnFaculty() throws Exception {
        mvc.perform(put("/api/dean-office/faculty")
                        .header(AUTHORIZATION, bearer(deanToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(facultyJson("Kolegium Nauk Przyrodniczych", "KNP")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(faculty.getId().toString()))
                .andExpect(jsonPath("$.shortName").value("KNP"));

        mvc.perform(put("/api/dean-office/faculty")
                        .header(AUTHORIZATION, bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(facultyJson("Inny", "IN")))
                .andExpect(status().isForbidden());
    }

    // pomocnicze

    private ResultActions createFaculty(String name, String shortName) throws Exception {
        return mvc.perform(post("/api/admin/faculties")
                .header(AUTHORIZATION, bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(facultyJson(name, shortName)));
    }

    private ResultActions createField(String name, String level, String mode, int semesters) throws Exception {
        return mvc.perform(post("/api/dean-office/fields-of-study")
                .header(AUTHORIZATION, bearer(deanToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(fieldJson(name, level, mode, semesters)));
    }

    private ResultActions updateField(String id, String token, String body) throws Exception {
        return mvc.perform(put("/api/dean-office/fields-of-study/{id}", id)
                .header(AUTHORIZATION, bearer(token))
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }

    private ResultActions deleteField(String id, String token) throws Exception {
        return mvc.perform(delete("/api/dean-office/fields-of-study/{id}", id).header(AUTHORIZATION, bearer(token)));
    }

    private static String fieldJson(String name, String level, String mode, int semesters) {
        return """
                {"name": "%s", "level": "%s", "mode": "%s", "semestersCount": %d}
                """.formatted(name, level, mode, semesters);
    }

    private static String facultyJson(String name, String shortName) {
        return """
                {"name": "%s", "shortName": "%s"}
                """.formatted(name, shortName);
    }
}
