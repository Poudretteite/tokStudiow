package pl.tokstudiow.api.schedule;

import pl.tokstudiow.api.groups.ClassGroup;
import pl.tokstudiow.api.university.ComponentType;
import pl.tokstudiow.api.university.Room;

import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

/** Termin w planie z opisem zajęć – tyle, ile potrzeba do narysowania planu bez kolejnych zapytań. */
public record ScheduleEntryResponse(
        UUID id,
        UUID groupId,
        String courseCode,
        String courseName,
        ComponentType componentType,
        short groupNumber,
        String lecturerName,
        int dayOfWeek,
        LocalTime startTime,
        LocalTime endTime,
        WeekFrequency frequency,
        // numery tygodni dla SELECTED_WEEKS, w pozostałych przypadkach pusta lista
        List<Integer> weeks,
        UUID roomId,
        String roomLabel
) {
    static ScheduleEntryResponse from(ScheduleEntry entry) {
        var group = entry.getClassGroup();
        var component = group.getCourseComponent();
        var room = entry.getRoom();
        return new ScheduleEntryResponse(
                entry.getId(),
                group.getId(),
                component.getCourse().getCode(),
                component.getCourse().getName(),
                component.getType(),
                group.getGroupNumber(),
                lecturerName(group),
                entry.getDayOfWeek(),
                entry.getStartTime(),
                entry.getEndTime(),
                entry.getFrequency(),
                entry.getWeeks(),
                room.getId(),
                roomLabel(room));
    }

    static String lecturerName(ClassGroup group) {
        var lecturer = group.getLecturer();
        String title = lecturer.getAcademicTitle();
        String name = lecturer.getUser().getFirstName() + " " + lecturer.getUser().getLastName();
        return title == null || title.isBlank() ? name : title + " " + name;
    }

    static String roomLabel(Room room) {
        return room.getBuilding() + ", s. " + room.getNumber();
    }
}
