package pl.tokstudiow.api.university;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.tokstudiow.api.audit.AuditAction;
import pl.tokstudiow.api.audit.AuditService;
import pl.tokstudiow.api.attendance.ClassSessionRepository;
import pl.tokstudiow.api.common.ConflictException;
import pl.tokstudiow.api.common.ErrorCode;
import pl.tokstudiow.api.common.NotFoundException;
import pl.tokstudiow.api.schedule.ScheduleEntryRepository;
import pl.tokstudiow.api.schedule.ScheduleService;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class RoomService {

    private static final String AUDIT_ENTITY = "room";

    private final RoomRepository rooms;
    private final ScheduleService schedule;
    private final ScheduleEntryRepository scheduleEntries;
    private final ClassSessionRepository sessions;
    private final AuditService audit;

    public RoomService(RoomRepository rooms, ScheduleService schedule, ScheduleEntryRepository scheduleEntries,
                       ClassSessionRepository sessions, AuditService audit) {
        this.rooms = rooms;
        this.schedule = schedule;
        this.scheduleEntries = scheduleEntries;
        this.sessions = sessions;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public List<RoomResponse> list() {
        return rooms.findAllByOrderByBuildingAscNumberAsc().stream().map(RoomResponse::from).toList();
    }

    @Transactional
    public RoomResponse create(RoomRequest request) {
        String building = request.building().trim();
        String number = request.number().trim();
        if (rooms.existsByBuildingIgnoreCaseAndNumberIgnoreCase(building, number)) {
            throw new ConflictException(ErrorCode.ROOM_ALREADY_EXISTS);
        }

        Room room = rooms.save(new Room(building, number, request.capacity()));
        audit.record(AUDIT_ENTITY, room.getId(), AuditAction.CREATE, null, snapshot(room));
        return RoomResponse.from(room);
    }

    /** Poprawia salę. Mniejsza pojemność musi pomieścić grupy, które mają w niej zajęcia. */
    @Transactional
    public RoomResponse update(UUID id, RoomRequest request) {
        Room room = rooms.findByIdForUpdate(id).orElseThrow(RoomService::roomNotFound);
        String building = request.building().trim();
        String number = request.number().trim();
        if (rooms.existsByBuildingIgnoreCaseAndNumberIgnoreCaseAndIdNot(building, number, id)) {
            throw new ConflictException(ErrorCode.ROOM_ALREADY_EXISTS);
        }
        Short capacity = request.capacity();
        boolean smaller = capacity != null && (room.getCapacity() == null || capacity < room.getCapacity());
        if (smaller) {
            schedule.requireRoomFitsScheduledGroups(id, capacity);
        }

        Map<String, Object> before = snapshot(room);
        room.update(building, number, capacity);
        audit.record(AUDIT_ENTITY, id, AuditAction.UPDATE, before, snapshot(room));
        return RoomResponse.from(room);
    }

    /** Usuwa salę dodaną przez pomyłkę – tylko gdy nie ma w niej zajęć w planie ani w dzienniku obecności. */
    @Transactional
    public void delete(UUID id) {
        Room room = rooms.findByIdForUpdate(id).orElseThrow(RoomService::roomNotFound);
        if (scheduleEntries.existsByRoomId(id) || sessions.existsByRoomId(id)) {
            throw new ConflictException(ErrorCode.ROOM_IN_USE);
        }
        audit.record(AUDIT_ENTITY, id, AuditAction.DELETE, snapshot(room), null);
        rooms.delete(room);
    }

    private static NotFoundException roomNotFound() {
        return new NotFoundException(ErrorCode.ROOM_NOT_FOUND);
    }

    private static Map<String, Object> snapshot(Room room) {
        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("building", room.getBuilding());
        snapshot.put("number", room.getNumber());
        snapshot.put("capacity", room.getCapacity());
        return snapshot;
    }
}