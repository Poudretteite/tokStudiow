package pl.tokstudiow.api.university;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import pl.tokstudiow.api.IntegrationTest;
import pl.tokstudiow.api.groups.ClassGroup;
import pl.tokstudiow.api.schedule.ScheduleEntry;
import pl.tokstudiow.api.schedule.ScheduleEntryRepository;
import pl.tokstudiow.api.schedule.TimeSlot;
import pl.tokstudiow.api.schedule.WeekFrequency;
import pl.tokstudiow.api.user.Role;

import java.time.LocalTime;

import static org.springframework.http.HttpHeaders.AUTHORIZATION;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class RoomTest extends IntegrationTest {

    @Autowired private ScheduleEntryRepository scheduleEntries;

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
    void adminCreatesRoomVisibleToStudents() throws Exception {
        createRoom("A0", "101", "30").andExpect(status().isCreated());

        mvc.perform(get("/api/rooms").header(AUTHORIZATION, bearer(studentToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].capacity").value(30));
    }

    @Test
    void capacityIsOptional() throws Exception {
        createRoom("A0", "Aula", "null").andExpect(status().isCreated());
    }

    @Test
    void sameNumberInSameBuildingIsRejected() throws Exception {
        createRoom("A0", "101", "30").andExpect(status().isCreated());
        createRoom("B1", "101", "30").andExpect(status().isCreated());

        createRoom("a0", "101", "20").andExpect(status().isConflict());
    }

    @Test
    void nonPositiveCapacityIsRejected() throws Exception {
        createRoom("A0", "101", "0").andExpect(status().isBadRequest());
    }

    // edycja i usuwanie

    @Test
    void adminRenamesRoomAndChangeIsAudited() throws Exception {
        String id = idOf(createRoom("A0", "101", "30"));

        updateRoom(id, "A0", "101a", "35")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.number").value("101a"))
                .andExpect(jsonPath("$.capacity").value(35));
        auditHistory("room", id, adminToken)
                .andExpect(jsonPath("$[0].oldValue.number").value("101"))
                .andExpect(jsonPath("$[0].newValue.number").value("101a"));
    }

    @Test
    void editCannotDuplicateOtherRoom() throws Exception {
        createRoom("A0", "101", "30");
        String other = idOf(createRoom("A0", "102", "30"));

        updateRoom(other, "a0", "101", "30").andExpect(status().isConflict());
        updateRoom(other, "A0", "102", "40").andExpect(status().isOk());
    }

    @Test
    void capacityCannotDropBelowScheduledGroup() throws Exception {
        Room room = scheduledRoom(40);
        String id = room.getId().toString();

        // grupa z planu ma limit 30 miejsc
        updateRoom(id, "A0", "101", "29").andExpect(status().isBadRequest());
        updateRoom(id, "A0", "101", "30").andExpect(status().isOk());
    }

    @Test
    void roomUsedInScheduleCannotBeDeleted() throws Exception {
        Room used = scheduledRoom(40);
        String unused = idOf(createRoom("B1", "7", "20"));

        deleteRoom(used.getId().toString()).andExpect(status().isConflict());
        deleteRoom(unused).andExpect(status().isNoContent());
        mvc.perform(get("/api/rooms").header(AUTHORIZATION, bearer(studentToken)))
                .andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void studentCannotEditOrDeleteRoom() throws Exception {
        String id = idOf(createRoom("A0", "101", "30"));

        mvc.perform(put("/api/admin/rooms/{id}", id)
                        .header(AUTHORIZATION, bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(roomJson("A0", "101", "10")))
                .andExpect(status().isForbidden());
        mvc.perform(delete("/api/admin/rooms/{id}", id).header(AUTHORIZATION, bearer(studentToken)))
                .andExpect(status().isForbidden());
    }

    // pomocnicze

    /** Sala z jednym terminem w planie grupy o limicie 30 miejsc. */
    private Room scheduledRoom(int capacity) {
        Faculty faculty = fixtures.faculty("Wydział Nauk Ścisłych i Technicznych", "WNŚiT");
        FieldOfStudy field = fixtures.fieldOfStudy(faculty, "Informatyka");
        CourseComponent lab = fixtures.courseComponent(field, "INF-BD", ComponentType.LAB, GradingScaleType.NUMERIC);
        ClassGroup group = fixtures.group(lab, fixtures.term(), fixtures.lecturer("piotr@test.pl", faculty), 1);
        Room room = fixtures.room("A0", "101", capacity);
        scheduleEntries.save(new ScheduleEntry(group, room,
                new TimeSlot(1, LocalTime.of(10, 15), LocalTime.of(11, 45), WeekFrequency.WEEKLY)));
        return room;
    }

    private ResultActions updateRoom(String id, String building, String number, String capacity) throws Exception {
        return mvc.perform(put("/api/admin/rooms/{id}", id)
                .header(AUTHORIZATION, bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(roomJson(building, number, capacity)));
    }

    private ResultActions deleteRoom(String id) throws Exception {
        return mvc.perform(delete("/api/admin/rooms/{id}", id).header(AUTHORIZATION, bearer(adminToken)));
    }

    private static String roomJson(String building, String number, String capacity) {
        return """
                {"building": "%s", "number": "%s", "capacity": %s}
                """.formatted(building, number, capacity);
    }

    private ResultActions createRoom(String building, String number, String capacity) throws Exception {
        return mvc.perform(post("/api/admin/rooms")
                .header(AUTHORIZATION, bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(roomJson(building, number, capacity)));
    }
}