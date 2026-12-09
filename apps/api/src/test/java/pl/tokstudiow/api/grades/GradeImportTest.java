package pl.tokstudiow.api.grades;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import pl.tokstudiow.api.IntegrationTest;
import pl.tokstudiow.api.groups.ClassGroup;
import pl.tokstudiow.api.groups.GroupEnrollment;
import pl.tokstudiow.api.studies.Study;
import pl.tokstudiow.api.university.*;
import pl.tokstudiow.api.user.Role;
import pl.tokstudiow.api.user.User;

import static org.springframework.http.HttpHeaders.AUTHORIZATION;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Import ocen z arkusza: kilka elementów zaliczenia naraz, wszystko albo nic. */
class GradeImportTest extends IntegrationTest {

    private ClassGroup group;
    private GroupEnrollment anna;
    private GroupEnrollment jan;
    private GroupEnrollment olaInOtherGroup;
    private String lecturerToken;
    private String otherLecturerToken;
    private String quiz;
    private String reports;

    @BeforeEach
    void setUp() throws Exception {
        Faculty faculty = fixtures.faculty("Wydział Nauk Ścisłych i Technicznych", "WNŚiT");
        FieldOfStudy field = fixtures.fieldOfStudy(faculty, "Informatyka");
        CourseComponent lab = fixtures.courseComponent(field, "INF-BD", ComponentType.LAB, GradingScaleType.NUMERIC);
        AcademicTerm term = fixtures.term();
        User lecturer = fixtures.lecturer("piotr@test.pl", faculty);
        User other = fixtures.lecturer("marek@test.pl", faculty);
        group = fixtures.group(lab, term, lecturer, 1);
        ClassGroup otherGroup = fixtures.group(lab, term, other, 2);

        Study annaStudy = fixtures.student("anna@test.pl", "1001", field);
        Study janStudy = fixtures.student("jan@test.pl", "1002", field);
        Study olaStudy = fixtures.student("ola@test.pl", "1003", field);
        anna = fixtures.enroll(group, annaStudy);
        jan = fixtures.enroll(group, janStudy);
        olaInOtherGroup = fixtures.enroll(otherGroup, olaStudy);

        lecturerToken = tokenFor("piotr@test.pl");
        otherLecturerToken = tokenFor("marek@test.pl");
        quiz = addItem("""
                {"name": "Kolokwium", "weightPercent": 100}
                """);
        reports = addItem("""
                {"name": "Sprawozdania", "gradingType": "PASS_FAIL"}
                """);
    }

    @Test
    void importsSeveralItemsInOneRequest() throws Exception {
        importGrades(lecturerToken, """
                {"columns": [
                  {"assessmentItemId": "%s", "entries": [%s, %s]},
                  {"assessmentItemId": "%s", "entries": [%s]}
                ]}
                """.formatted(quiz, entry(anna, numeric("4,5")), entry(jan, numeric("3,0")),
                reports, entry(anna, passFail("zal"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.length()").value(3));

        gradebook()
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[?(@.albumNumber == '1001' && @.assessmentItemName == 'Kolokwium')].gradeLabel")
                        .value("4,5"));
        auditHistory("class_group", group.getId().toString(), adminToken())
                .andExpect(jsonPath("$[0].newValue.gradeImport.grades").value(3));
    }

    @Test
    void oneWrongCellRollsBackWholeImport() throws Exception {
        // „4,0” nie należy do skali zal./nzal. – druga kolumna jest błędna
        importGrades(lecturerToken, """
                {"columns": [
                  {"assessmentItemId": "%s", "entries": [%s]},
                  {"assessmentItemId": "%s", "entries": [%s]}
                ]}
                """.formatted(quiz, entry(anna, numeric("5,0")), reports, entry(jan, numeric("4,0"))))
                .andExpect(status().isBadRequest());

        gradebook().andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void studentFromAnotherGroupRollsBackImport() throws Exception {
        importGrades(lecturerToken, """
                {"columns": [{"assessmentItemId": "%s", "entries": [%s, %s]}]}
                """.formatted(quiz, entry(anna, numeric("5,0")), entry(olaInOtherGroup, numeric("5,0"))))
                .andExpect(status().isNotFound());

        gradebook().andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void sameItemTwiceIsRejected() throws Exception {
        importGrades(lecturerToken, """
                {"columns": [
                  {"assessmentItemId": "%s", "entries": [%s]},
                  {"assessmentItemId": "%s", "entries": [%s]}
                ]}
                """.formatted(quiz, entry(anna, numeric("5,0")), quiz, entry(jan, numeric("3,0"))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void onlyTheGroupLecturerCanImport() throws Exception {
        String body = """
                {"columns": [{"assessmentItemId": "%s", "entries": [%s]}]}
                """.formatted(quiz, entry(anna, numeric("5,0")));

        importGrades(otherLecturerToken, body).andExpect(status().isNotFound());
        importGrades(tokenFor("anna@test.pl"), body).andExpect(status().isForbidden());
    }

    @Test
    void partialGradesAreLockedAfterFinalApproval() throws Exception {
        mvc.perform(post("/api/lecturer/groups/{id}/final-grades/approvals", group.getId())
                        .header(AUTHORIZATION, bearer(lecturerToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"entries\": [" + entry(anna, numeric("4,0")) + "]}"))
                .andExpect(status().isOk());

        importGrades(lecturerToken, """
                {"columns": [{"assessmentItemId": "%s", "entries": [%s]}]}
                """.formatted(quiz, entry(anna, numeric("5,0"))))
                .andExpect(status().isConflict());
        // to samo przy wpisaniu pojedynczej oceny
        mvc.perform(post("/api/lecturer/groups/{id}/partial-grades", group.getId())
                        .header(AUTHORIZATION, bearer(lecturerToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"enrollmentId": "%s", "assessmentItemId": "%s", "gradeValueId": "%s"}
                                """.formatted(anna.getId(), quiz, numeric("5,0"))))
                .andExpect(status().isConflict());
        // Jan nie ma oceny końcowej – jemu nadal można wpisywać
        importGrades(lecturerToken, """
                {"columns": [{"assessmentItemId": "%s", "entries": [%s]}]}
                """.formatted(quiz, entry(jan, numeric("3,5"))))
                .andExpect(status().isCreated());
    }

    // pomocnicze

    private String addItem(String body) throws Exception {
        return idOf(mvc.perform(post("/api/lecturer/groups/{id}/assessment-items", group.getId())
                .header(AUTHORIZATION, bearer(lecturerToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(body)));
    }

    private ResultActions importGrades(String token, String body) throws Exception {
        return mvc.perform(post("/api/lecturer/groups/{id}/partial-grades/import", group.getId())
                .header(AUTHORIZATION, bearer(token))
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }

    private ResultActions gradebook() throws Exception {
        return mvc.perform(get("/api/lecturer/groups/{id}/partial-grades", group.getId())
                .header(AUTHORIZATION, bearer(lecturerToken)));
    }

    private String adminToken() throws Exception {
        createUser("Ada", "Admin", "admin@test.pl", Role.ADMIN);
        return tokenFor("admin@test.pl");
    }

    private static String entry(GroupEnrollment enrollment, String gradeValueId) {
        return """
                {"enrollmentId": "%s", "gradeValueId": "%s"}""".formatted(enrollment.getId(), gradeValueId);
    }

    private String numeric(String label) {
        return fixtures.gradeValue(GradingScaleType.NUMERIC, label).getId().toString();
    }

    private String passFail(String label) {
        return fixtures.gradeValue(GradingScaleType.PASS_FAIL, label).getId().toString();
    }
}
