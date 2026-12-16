package pl.tokstudiow.api.schedule;

import org.jspecify.annotations.Nullable;
import pl.tokstudiow.api.attendance.ClassSession;
import pl.tokstudiow.api.university.ComponentType;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.UUID;

/**
 * Konkretne zajęcia w danym dniu: odbyte, zaplanowane, odwołane albo dodatkowe (poza stałym planem).
 * Klient nakłada je na stały plan tygodnia. Sala jest pusta, gdy prowadzący jej nie podał.
 */
public record ScheduleSessionResponse(
        UUID id,
        UUID groupId,
        String courseCode,
        String courseName,
        ComponentType componentType,
        short groupNumber,
        String lecturerName,
        LocalDate date,
        LocalTime startTime,
        LocalTime endTime,
        @Nullable UUID roomId,
        @Nullable String roomLabel,
        boolean cancelled
) {
    static ScheduleSessionResponse from(ClassSession session) {
        var group = session.getClassGroup();
        var component = group.getCourseComponent();
        var room = session.getRoom();
        return new ScheduleSessionResponse(
                session.getId(),
                group.getId(),
                component.getCourse().getCode(),
                component.getCourse().getName(),
                component.getType(),
                group.getGroupNumber(),
                ScheduleEntryResponse.lecturerName(group),
                session.getDate(),
                session.getStartTime(),
                session.getEndTime(),
                room == null ? null : room.getId(),
                room == null ? null : ScheduleEntryResponse.roomLabel(room),
                session.isCancelled());
    }
}
