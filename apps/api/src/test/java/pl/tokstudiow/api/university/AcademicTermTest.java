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
import static org.hamcrest.Matchers.hasSize;

class AcademicTermTest extends IntegrationTest {

    private String adminToken;
    private String studentToken;

    @BeforeEach
    void setUp() throws Exception {
        createUser("Ada", "Admin", "admin@test.pl", Role.ADMIN);
        createUser("Anna", "Nowak", "anna@test.pl", Role.STUDENT);
        adminToken = tokenFor("admin@test.pl");
        studentToken = tokenFor("anna@test.pl");
    }

    @Test
    void adminCreatesTermWhichIsNotCurrentByDefault() throws Exception {
        createTerm("2026/2027 zimowy", "WINTER", "2026-10-01", "2027-02-20")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.startDate").value("2026-10-01"))
                .andExpect(jsonPath("$.current").value(false));
    }

    @Test
    void examSessionEndsWithTermByDefaultAndGivesTwoDaysForCorrections() throws Exception {
        createTerm("2026/2027 zimowy", "WINTER", "2026-10-01", "2027-02-20")
                .andExpect(jsonPath("$.examSessionEnd").value("2027-02-20"))
                .andExpect(jsonPath("$.correctionDeadline").value("2027-02-22"));
    }

    @Test
    void explicitExamSessionEndSetsCorrectionDeadline() throws Exception {
        termWithSession("2027-02-15")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.examSessionEnd").value("2027-02-15"))
                .andExpect(jsonPath("$.correctionDeadline").value("2027-02-17"));
    }

    @Test
    void retakeSessionDefaultsToExamSession() throws Exception {
        termWithSession("2027-02-15")
                .andExpect(jsonPath("$.retakeSessionEnd").value("2027-02-15"))
                .andExpect(jsonPath("$.retakeCorrectionDeadline").value("2027-02-17"));
    }

    @Test
    void retakeSessionMayEndAfterTerm() throws Exception {
        termWithSessions("2026/2027 zimowy", "2027-02-15", "2027-03-01")   // semestr kończy się 20.02
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.retakeSessionEnd").value("2027-03-01"))
                .andExpect(jsonPath("$.retakeCorrectionDeadline").value("2027-03-03"));
    }

    @Test
    void retakeSessionCannotEndBeforeExamSession() throws Exception {
        termWithSessions("2026/2027 zimowy", "2027-02-15", "2027-02-10").andExpect(status().isBadRequest());
    }

    @Test
    void examSessionOutsideTermIsRejected() throws Exception {
        termWithSession("2027-03-01").andExpect(status().isBadRequest());
        termWithSession("2026-09-30").andExpect(status().isBadRequest());
    }

    @Test
    void studentCannotCreateTerm() throws Exception {
        mvc.perform(post("/api/admin/academic-terms")
                        .header(AUTHORIZATION, bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(termJson("X", "WINTER", "2026-10-01", "2027-02-20")))
                .andExpect(status().isForbidden());
    }

    @Test
    void endDateBeforeStartDateIsRejected() throws Exception {
        createTerm("Zły", "WINTER", "2027-02-20", "2026-10-01").andExpect(status().isBadRequest());
    }

    @Test
    void overlappingTermIsRejected() throws Exception {
        createTerm("2026/2027 zimowy", "WINTER", "2026-10-01", "2027-02-20").andExpect(status().isCreated());

        createTerm("Nakładający się", "SUMMER", "2027-02-01", "2027-06-30").andExpect(status().isConflict());
    }

    @Test
    void noCurrentTermReturns404() throws Exception {
        mvc.perform(get("/api/academic-terms/current").header(AUTHORIZATION, bearer(studentToken)))
                .andExpect(status().isNotFound());
    }

    @Test
    void makingTermCurrentSwitchesFromPreviousOne() throws Exception {
        String winter = idOf(createTerm("2026/2027 zimowy", "WINTER", "2026-10-01", "2027-02-20"));
        String summer = idOf(createTerm("2026/2027 letni", "SUMMER", "2027-02-21", "2027-09-30"));

        makeCurrent(winter).andExpect(status().isOk()).andExpect(jsonPath("$.current").value(true));
        makeCurrent(summer).andExpect(status().isOk());

        mvc.perform(get("/api/academic-terms/current").header(AUTHORIZATION, bearer(studentToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(summer));

        mvc.perform(get("/api/academic-terms").header(AUTHORIZATION, bearer(studentToken)))
                .andExpect(jsonPath("$[?(@.current == true)]", hasSize(1)));

        auditHistory("academic_term", winter, adminToken)
                .andExpect(jsonPath("$[0].action").value("UPDATE"))
                .andExpect(jsonPath("$[0].oldValue.current").value(true))
                .andExpect(jsonPath("$[0].newValue.current").value(false));
    }

    // edycja i usuwanie

    @Test
    void adminMovesSessionEndAndChangeIsAudited() throws Exception {
        String id = idOf(termWithSession("2027-02-10"));

        updateTerm(id, """
                {"name": "2026/2027 zimowy", "type": "WINTER", "startDate": "2026-10-01",
                 "endDate": "2027-02-20", "examSessionEnd": "2027-02-14", "retakeSessionEnd": "2027-02-28"}
                """)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.examSessionEnd").value("2027-02-14"))
                .andExpect(jsonPath("$.correctionDeadline").value("2027-02-16"))
                .andExpect(jsonPath("$.retakeSessionEnd").value("2027-02-28"));

        auditHistory("academic_term", id, adminToken)
                .andExpect(jsonPath("$[0].action").value("UPDATE"))
                .andExpect(jsonPath("$[0].oldValue.examSessionEnd").value("2027-02-10"))
                .andExpect(jsonPath("$[0].newValue.examSessionEnd").value("2027-02-14"));
    }

    @Test
    void termDatesAreLockedOnceTermHasGroups() throws Exception {
        AcademicTerm term = termWithGroup();
        String start = term.getStartDate().toString();
        String end = term.getEndDate().toString();

        updateTerm(term.getId().toString(), termJson(term.getName(), "WINTER", term.getStartDate().plusDays(7).toString(), end))
                .andExpect(status().isConflict());
        updateTerm(term.getId().toString(), termJson("Nowa nazwa", "WINTER", start, end))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Nowa nazwa"));
    }

    @Test
    void editCannotOverlapOtherTermOrTakeItsName() throws Exception {
        createTerm("2026/2027 zimowy", "WINTER", "2026-10-01", "2027-02-20");
        String summer = idOf(createTerm("2026/2027 letni", "SUMMER", "2027-02-21", "2027-09-30"));

        updateTerm(summer, termJson("2026/2027 letni", "SUMMER", "2027-02-01", "2027-09-30"))
                .andExpect(status().isConflict());
        updateTerm(summer, termJson("2026/2027 ZIMOWY", "SUMMER", "2027-02-21", "2027-09-30"))
                .andExpect(status().isConflict());
    }

    @Test
    void onlyEmptyNonCurrentTermCanBeDeleted() throws Exception {
        String empty = idOf(createTerm("2025/2026 zimowy", "WINTER", "2025-10-01", "2026-02-20"));
        String current = idOf(createTerm("2025/2026 letni", "SUMMER", "2026-02-21", "2026-09-30"));
        makeCurrent(current);
        AcademicTerm withGroup = termWithGroup();

        deleteTerm(current).andExpect(status().isConflict());
        deleteTerm(withGroup.getId().toString()).andExpect(status().isConflict());
        deleteTerm(empty).andExpect(status().isNoContent());

        mvc.perform(get("/api/academic-terms").header(AUTHORIZATION, bearer(studentToken)))
                .andExpect(jsonPath("$.length()").value(2));
        auditHistory("academic_term", empty, adminToken).andExpect(jsonPath("$[0].action").value("DELETE"));
    }

    @Test
    void studentCannotEditOrDeleteTerm() throws Exception {
        String id = idOf(createTerm("2026/2027 zimowy", "WINTER", "2026-10-01", "2027-02-20"));

        mvc.perform(put("/api/admin/academic-terms/{id}", id)
                        .header(AUTHORIZATION, bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(termJson("Inna", "WINTER", "2026-10-01", "2027-02-20")))
                .andExpect(status().isForbidden());
        mvc.perform(delete("/api/admin/academic-terms/{id}", id).header(AUTHORIZATION, bearer(studentToken)))
                .andExpect(status().isForbidden());
    }

    // pomocnicze

    /** Trwający semestr z jedną grupą. */
    private AcademicTerm termWithGroup() {
        Faculty faculty = fixtures.faculty("Wydział Nauk Ścisłych i Technicznych", "WNŚiT");
        FieldOfStudy field = fixtures.fieldOfStudy(faculty, "Informatyka");
        CourseComponent lab = fixtures.courseComponent(field, "INF-BD", ComponentType.LAB, GradingScaleType.NUMERIC);
        AcademicTerm term = fixtures.term();
        fixtures.group(lab, term, fixtures.lecturer("piotr@test.pl", faculty), 1);
        return term;
    }

    private ResultActions updateTerm(String id, String body) throws Exception {
        return mvc.perform(put("/api/admin/academic-terms/{id}", id)
                .header(AUTHORIZATION, bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }

    private ResultActions deleteTerm(String id) throws Exception {
        return mvc.perform(delete("/api/admin/academic-terms/{id}", id).header(AUTHORIZATION, bearer(adminToken)));
    }

    private ResultActions createTerm(String name, String type, String start, String end) throws Exception {
        return mvc.perform(post("/api/admin/academic-terms")
                .header(AUTHORIZATION, bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(termJson(name, type, start, end)));
    }

    private ResultActions termWithSession(String sessionEnd) throws Exception {
        return mvc.perform(post("/api/admin/academic-terms")
                .header(AUTHORIZATION, bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"name": "2026/2027 zimowy", "type": "WINTER", "startDate": "2026-10-01",
                         "endDate": "2027-02-20", "examSessionEnd": "%s"}
                        """.formatted(sessionEnd)));
    }

    private ResultActions termWithSessions(String name, String sessionEnd, String retakeEnd) throws Exception {
        return mvc.perform(post("/api/admin/academic-terms")
                .header(AUTHORIZATION, bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"name": "%s", "type": "WINTER", "startDate": "2026-10-01", "endDate": "2027-02-20",
                         "examSessionEnd": "%s", "retakeSessionEnd": "%s"}
                        """.formatted(name, sessionEnd, retakeEnd)));
    }

    private ResultActions makeCurrent(String id) throws Exception {
        return mvc.perform(post("/api/admin/academic-terms/{id}/make-current", id)
                .header(AUTHORIZATION, bearer(adminToken)));
    }

    private static String termJson(String name, String type, String start, String end) {
        return """
                {"name": "%s", "type": "%s", "startDate": "%s", "endDate": "%s"}
                """.formatted(name, type, start, end);
    }
}