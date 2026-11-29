package pl.tokstudiow.api.groups;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import pl.tokstudiow.api.IntegrationTest;
import pl.tokstudiow.api.studies.Study;
import pl.tokstudiow.api.university.AcademicTerm;
import pl.tokstudiow.api.university.ComponentType;
import pl.tokstudiow.api.university.CourseComponent;
import pl.tokstudiow.api.university.Faculty;
import pl.tokstudiow.api.university.FieldOfStudy;
import pl.tokstudiow.api.university.GradingScaleType;
import pl.tokstudiow.api.university.Room;
import pl.tokstudiow.api.user.Role;
import pl.tokstudiow.api.user.User;

import java.time.LocalDate;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.http.HttpHeaders.AUTHORIZATION;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Poprawianie i cofanie w dziekanacie: edycja i usunięcie grupy, wypisanie studenta. */
class GroupManagementTest extends IntegrationTest {

    private AcademicTerm term;
    private CourseComponent lab;
    private User piotr;
    private User ewa;
    private ClassGroup piotrGroup;    // Anna zapisana
    private ClassGroup emptyGroup;
    private GroupEnrollment annaEnrollment;
    private Study jan;
    private String deanToken;

    @BeforeEach
    void setUp() throws Exception {
        Faculty science = fixtures.faculty("Wydział Nauk Ścisłych i Technicznych", "WNŚiT");
        FieldOfStudy cs = fixtures.fieldOfStudy(science, "Informatyka");
        lab = fixtures.courseComponent(cs, "INF-1", ComponentType.LAB, GradingScaleType.NUMERIC);
        term = fixtures.term();
        piotr = fixtures.lecturer("piotr@test.pl", science);
        ewa = fixtures.lecturer("ewa@test.pl", science);
        fixtures.deanOffice("dziekanat@test.pl", science);
        fixtures.deanOffice("dziekanat.wm@test.pl", fixtures.faculty("Wydział Medyczny", "WM"));

        piotrGroup = fixtures.group(lab, term, piotr, 1);
        emptyGroup = fixtures.group(lab, term, piotr, 2);
        Study anna = fixtures.student("anna@test.pl", "1001", cs);
        jan = fixtures.student("jan@test.pl", "1002", cs);
        annaEnrollment = fixtures.enroll(piotrGroup, anna);

        deanToken = tokenFor("dziekanat@test.pl");
    }

    // edycja grupy

    @Test
    void deanOfficeChangesLecturerNumberAndCapacity() throws Exception {
        update(deanToken, piotrGroup, ewa, 5, 12)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lecturerId").value(ewa.getId().toString()))
                .andExpect(jsonPath("$.groupNumber").value(5))
                .andExpect(jsonPath("$.capacity").value(12));

        mvc.perform(get("/api/lecturer/groups").header(AUTHORIZATION, bearer(tokenFor("ewa@test.pl"))))
                .andExpect(jsonPath("$[*].id", contains(piotrGroup.getId().toString())));
        createUser("Ada", "Admin", "admin@test.pl", Role.ADMIN);
        auditHistory("class_group", piotrGroup.getId().toString(), tokenFor("admin@test.pl"))
                .andExpect(jsonPath("$[0].action").value("UPDATE"))
                .andExpect(jsonPath("$[0].oldValue.lecturerId").value(piotr.getId().toString()));
    }

    @Test
    void capacityCannotDropBelowEnrolledAndNumberMustStayUnique() throws Exception {
        fixtures.enroll(piotrGroup, jan);

        update(deanToken, piotrGroup, piotr, 1, 1)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Capacity is lower than the number of enrolled students"));
        update(deanToken, emptyGroup, piotr, 1, 30)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Group with this number already exists"));
    }

    @Test
    void newLecturerMustBeFreeAndCapacityMustFitRooms() throws Exception {
        Room a1 = fixtures.room("A", "1", 30);     // grupy mają limit 30
        Room a2 = fixtures.room("A", "2", 30);
        ClassGroup ewaGroup = fixtures.group(lab, term, ewa, 3);
        addEntry(piotrGroup, a1).andExpect(status().isCreated());     // poniedziałek 8:00–9:30
        addEntry(ewaGroup, a2).andExpect(status().isCreated());       // ta sama pora, Ewa

        update(deanToken, piotrGroup, ewa, 1, 15)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.conflicts[*].type", contains("LECTURER")));
        update(deanToken, piotrGroup, piotr, 1, 35)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Room is too small for this group"));
    }

    // usunięcie grupy

    @Test
    void emptyGroupIsDeletedWithItsPlanItemsAndAnnouncements() throws Exception {
        addEntry(emptyGroup, fixtures.room("A", "1", 40)).andExpect(status().isCreated());
        String piotrToken = tokenFor("piotr@test.pl");
        mvc.perform(post("/api/lecturer/groups/{id}/assessment-items", emptyGroup.getId())
                .header(AUTHORIZATION, bearer(piotrToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\": \"Kolokwium\", \"weightPercent\": 50}")).andExpect(status().isCreated());
        mvc.perform(post("/api/announcements")
                .header(AUTHORIZATION, bearer(piotrToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\": \"Start\", \"content\": \"Zaczynamy\", \"targetType\": \"GROUP\", \"targetId\": \"%s\"}"
                        .formatted(emptyGroup.getId()))).andExpect(status().isCreated());

        remove(deanToken, emptyGroup).andExpect(status().isNoContent());

        mvc.perform(get("/api/dean-office/groups/{id}", emptyGroup.getId()).header(AUTHORIZATION, bearer(deanToken)))
                .andExpect(status().isNotFound());
        createUser("Ada", "Admin", "admin@test.pl", Role.ADMIN);
        auditHistory("class_group", emptyGroup.getId().toString(), tokenFor("admin@test.pl"))
                .andExpect(jsonPath("$[0].action").value("DELETE"))
                .andExpect(jsonPath("$[0].oldValue.scheduleEntriesRemoved").value(1))
                .andExpect(jsonPath("$[0].oldValue.assessmentItemsRemoved").value(1))
                .andExpect(jsonPath("$[0].oldValue.announcementsRemoved").value(1));
    }

    @Test
    void groupWithStudentsIsNotDeleted() throws Exception {
        remove(deanToken, piotrGroup)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Group has enrolled students"));
    }

    // wypisanie

    @Test
    void studentWithoutGradesIsUnenrolledTogetherWithAttendance() throws Exception {
        String piotrToken = tokenFor("piotr@test.pl");
        String sessionId = idOf(mvc.perform(post("/api/lecturer/groups/{id}/sessions", piotrGroup.getId())
                .header(AUTHORIZATION, bearer(piotrToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"date": "%s", "startTime": "08:00", "endTime": "09:30"}
                        """.formatted(LocalDate.now().minusDays(1)))));
        mvc.perform(put("/api/lecturer/sessions/{id}/attendance", sessionId)
                .header(AUTHORIZATION, bearer(piotrToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"entries\": [{\"enrollmentId\": \"%s\", \"status\": \"PRESENT\"}]}"
                        .formatted(annaEnrollment.getId()))).andExpect(status().isOk());

        unenroll(deanToken, annaEnrollment).andExpect(status().isNoContent());

        mvc.perform(get("/api/groups/{id}/students", piotrGroup.getId()).header(AUTHORIZATION, bearer(deanToken)))
                .andExpect(jsonPath("$", hasSize(0)));
        createUser("Ada", "Admin", "admin@test.pl", Role.ADMIN);
        auditHistory("group_enrollment", annaEnrollment.getId().toString(), tokenFor("admin@test.pl"))
                .andExpect(jsonPath("$[0].action").value("DELETE"))
                .andExpect(jsonPath("$[0].oldValue.attendanceRemoved").value(1));
    }

    @Test
    void studentWithGradesIsNotUnenrolled() throws Exception {
        String piotrToken = tokenFor("piotr@test.pl");
        String itemId = idOf(mvc.perform(post("/api/lecturer/groups/{id}/assessment-items", piotrGroup.getId())
                .header(AUTHORIZATION, bearer(piotrToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\": \"Kolokwium\", \"weightPercent\": 50}")));
        mvc.perform(post("/api/lecturer/groups/{id}/partial-grades", piotrGroup.getId())
                .header(AUTHORIZATION, bearer(piotrToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"enrollmentId\": \"%s\", \"assessmentItemId\": \"%s\", \"gradeValueId\": \"%s\"}".formatted(
                        annaEnrollment.getId(), itemId,
                        fixtures.gradeValue(GradingScaleType.NUMERIC, "4,0").getId()))).andExpect(status().isCreated());

        unenroll(deanToken, annaEnrollment)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Student already has grades in this group"));
    }

    // uprawnienia

    @Test
    void otherFacultyAndLecturersCannotChangeGroups() throws Exception {
        String foreignDean = tokenFor("dziekanat.wm@test.pl");
        update(foreignDean, piotrGroup, piotr, 1, 30).andExpect(status().isNotFound());
        remove(foreignDean, emptyGroup).andExpect(status().isNotFound());
        unenroll(foreignDean, annaEnrollment).andExpect(status().isNotFound());

        String piotrToken = tokenFor("piotr@test.pl");
        update(piotrToken, piotrGroup, piotr, 1, 30).andExpect(status().isForbidden());
        remove(piotrToken, emptyGroup).andExpect(status().isForbidden());
        unenroll(piotrToken, annaEnrollment).andExpect(status().isForbidden());
    }

    // pomocnicze

    private ResultActions update(String token, ClassGroup group, User lecturer, int number, Integer capacity)
            throws Exception {
        return mvc.perform(put("/api/dean-office/groups/{id}", group.getId())
                .header(AUTHORIZATION, bearer(token))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"lecturerId\": \"%s\", \"groupNumber\": %d, \"capacity\": %s}"
                        .formatted(lecturer.getId(), number, capacity)));
    }

    private ResultActions remove(String token, ClassGroup group) throws Exception {
        return mvc.perform(delete("/api/dean-office/groups/{id}", group.getId()).header(AUTHORIZATION, bearer(token)));
    }

    private ResultActions unenroll(String token, GroupEnrollment enrollment) throws Exception {
        return mvc.perform(delete("/api/dean-office/groups/{g}/enrollments/{e}",
                enrollment.getClassGroup().getId(), enrollment.getId()).header(AUTHORIZATION, bearer(token)));
    }

    private ResultActions addEntry(ClassGroup group, Room room) throws Exception {
        return mvc.perform(post("/api/dean-office/groups/{id}/schedule", group.getId())
                .header(AUTHORIZATION, bearer(deanToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"dayOfWeek": 1, "startTime": "08:00", "endTime": "09:30", "frequency": "WEEKLY",
                         "roomId": "%s", "weeks": null}
                        """.formatted(room.getId())));
    }
}
