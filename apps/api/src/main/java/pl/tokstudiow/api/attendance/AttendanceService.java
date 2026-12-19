package pl.tokstudiow.api.attendance;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.tokstudiow.api.audit.AuditAction;
import pl.tokstudiow.api.audit.AuditService;
import pl.tokstudiow.api.common.BusinessRuleException;
import pl.tokstudiow.api.common.ConflictException;
import pl.tokstudiow.api.common.CurrentUser;
import pl.tokstudiow.api.common.ErrorCode;
import pl.tokstudiow.api.common.NotFoundException;
import pl.tokstudiow.api.groups.ClassGroup;
import pl.tokstudiow.api.groups.ClassGroupRepository;
import pl.tokstudiow.api.groups.GroupEnrollment;
import pl.tokstudiow.api.groups.GroupEnrollmentRepository;
import pl.tokstudiow.api.university.AcademicTerm;
import pl.tokstudiow.api.university.Room;
import pl.tokstudiow.api.university.RoomRepository;
import pl.tokstudiow.api.user.User;
import pl.tokstudiow.api.user.UserRepository;

import java.time.Clock;
import java.time.LocalDate;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class AttendanceService {

    private final ClassGroupRepository groups;
    private final GroupEnrollmentRepository enrollments;
    private final ClassSessionRepository sessions;
    private final AttendanceRepository attendance;
    private final RoomRepository rooms;
    private final UserRepository users;
    private final AuditService audit;
    private final Clock clock;

    public AttendanceService(ClassGroupRepository groups,
                             GroupEnrollmentRepository enrollments,
                             ClassSessionRepository sessions,
                             AttendanceRepository attendance,
                             RoomRepository rooms,
                             UserRepository users,
                             AuditService audit,
                             Clock clock) {
        this.groups = groups;
        this.enrollments = enrollments;
        this.sessions = sessions;
        this.attendance = attendance;
        this.rooms = rooms;
        this.users = users;
        this.audit = audit;
        this.clock = clock;
    }

    // zajęcia

    @Transactional
    public SessionResponse createSession(UUID groupId, CreateSessionRequest request) {
        ClassGroup group = myGroup(groupId);

        if (!request.endTime().isAfter(request.startTime())) {
            throw new BusinessRuleException(ErrorCode.SESSION_END_BEFORE_START);
        }
        AcademicTerm term = group.getAcademicTerm();
        if (request.date().isBefore(term.getStartDate()) || request.date().isAfter(term.getEndDate())) {
            throw new BusinessRuleException(ErrorCode.SESSION_OUTSIDE_TERM);
        }
        Room room = request.roomId() == null ? null : rooms.findById(request.roomId())
                .orElseThrow(() -> new NotFoundException(ErrorCode.ROOM_NOT_FOUND));

        ClassSession session = sessions.save(new ClassSession(
                group, room, request.date(), request.startTime(), request.endTime()));
        audit.record("class_session", session.getId(), AuditAction.CREATE, null, snapshot(session));

        return SessionResponse.from(session);
    }

    @Transactional(readOnly = true)
    public List<SessionResponse> listSessions(UUID groupId) {
        myGroup(groupId);
        return sessions.findByClassGroupIdOrderByDateAscStartTimeAsc(groupId).stream()
                .map(SessionResponse::from)
                .toList();
    }

    /**
     * Odwołanie albo przywrócenie zajęć. Odwołać można tylko zajęcia bez wpisanej obecności –
     * inaczej lista znikałaby studentom z frekwencji bez śladu, kto był obecny.
     */
    @Transactional
    public SessionResponse setCancelled(UUID sessionId, boolean cancelled) {
        ClassSession session = lockedMySession(sessionId);
        if (session.isCancelled() == cancelled) {
            return SessionResponse.from(session);
        }
        if (cancelled && attendance.existsByClassSessionId(sessionId)) {
            throw new ConflictException(ErrorCode.SESSION_HAS_ATTENDANCE);
        }

        Map<String, Object> before = snapshot(session);
        if (cancelled) {
            session.cancel();
        } else {
            session.restore();
        }
        audit.record("class_session", sessionId, AuditAction.UPDATE, before, snapshot(session));
        return SessionResponse.from(session);
    }

    /** Usuwa zajęcia dodane przez pomyłkę – tylko gdy nie ma do nich listy obecności. */
    @Transactional
    public void deleteSession(UUID sessionId) {
        ClassSession session = lockedMySession(sessionId);
        if (attendance.existsByClassSessionId(sessionId)) {
            throw new ConflictException(ErrorCode.SESSION_HAS_ATTENDANCE);
        }
        Map<String, Object> before = snapshot(session);
        sessions.delete(session);
        audit.record("class_session", sessionId, AuditAction.DELETE, before, null);
    }

    // obecności

    @Transactional
    public List<AttendanceResponse> record(UUID sessionId, RecordAttendanceRequest request) {
        ClassSession session = lockedMySession(sessionId);
        if (session.isCancelled()) {
            throw new BusinessRuleException(ErrorCode.SESSION_CANCELLED);
        }
        if (session.getDate().isAfter(LocalDate.now(clock))) {
            throw new BusinessRuleException(ErrorCode.SESSION_NOT_HELD_YET);
        }

        Set<UUID> seen = new HashSet<>();
        for (AttendanceEntryRequest entry : request.entries()) {
            if (!seen.add(entry.enrollmentId())) {
                throw new BusinessRuleException(ErrorCode.DUPLICATE_STUDENT_IN_REQUEST);
            }
        }

        // Zapisy tylko z grupy tych zajęć – wszystko albo nic
        Map<UUID, GroupEnrollment> groupEnrollments = enrollments.findRoster(session.getClassGroup().getId()).stream()
                .collect(Collectors.toMap(GroupEnrollment::getId, Function.identity()));
        // Dotychczasowa lista jednym zapytaniem zamiast osobnego dla każdej osoby
        Map<UUID, Attendance> existingByEnrollment = attendance.findForSession(sessionId).stream()
                .collect(Collectors.toMap(a -> a.getGroupEnrollment().getId(), Function.identity()));
        User recorder = users.getReferenceById(CurrentUser.id());

        for (AttendanceEntryRequest entry : request.entries()) {
            GroupEnrollment enrollment = groupEnrollments.get(entry.enrollmentId());
            if (enrollment == null) {
                throw new NotFoundException(ErrorCode.ENROLLMENT_NOT_FOUND);
            }

            Attendance record = existingByEnrollment.get(enrollment.getId());
            if (record == null) {
                Attendance created = attendance.save(new Attendance(session, enrollment, entry.status(), recorder));
                audit.record("attendance", created.getId(), AuditAction.CREATE, null, snapshot(created));
            } else if (record.getStatus() != entry.status()) {
                Map<String, Object> before = snapshot(record);
                record.changeStatus(entry.status(), recorder);
                audit.record("attendance", record.getId(), AuditAction.UPDATE, before, snapshot(record));
            }
        }

        return attendance.findForSession(sessionId).stream().map(AttendanceResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public List<AttendanceResponse> sessionAttendance(UUID sessionId) {
        mySession(sessionId);
        return attendance.findForSession(sessionId).stream().map(AttendanceResponse::from).toList();
    }

    /** Obecności całej grupy ze wszystkich zajęć – tabela prowadzącego. */
    @Transactional(readOnly = true)
    public List<GroupAttendanceResponse> groupAttendance(UUID groupId) {
        myGroup(groupId);
        return attendance.findForGroup(groupId).stream().map(GroupAttendanceResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public List<MyAttendanceResponse> myAttendance(UUID groupId) {
        UUID studentId = CurrentUser.id();
        if (!enrollments.existsByClassGroupIdAndStudyStudentUserId(groupId, studentId)) {
            throw new NotFoundException(ErrorCode.GROUP_NOT_FOUND);
        }
        return attendance.findForStudentInGroup(groupId, studentId).stream()
                .map(MyAttendanceResponse::from)
                .toList();
    }

    // pomocnicze

    private ClassGroup myGroup(UUID groupId) {
        return groups.findDetailed(groupId)
                .filter(g -> g.getLecturer().getUserId().equals(CurrentUser.id()))
                .orElseThrow(() -> new NotFoundException(ErrorCode.GROUP_NOT_FOUND));
    }

    private ClassSession mySession(UUID sessionId) {
        return sessions.findById(sessionId)
                .filter(this::isMySession)
                .orElseThrow(AttendanceService::sessionNotFound);
    }

    /** Blokada wiersza: odwołanie i zapis listy obecności tych samych zajęć nie przeplotą się. */
    private ClassSession lockedMySession(UUID sessionId) {
        return sessions.findByIdForUpdate(sessionId)
                .filter(this::isMySession)
                .orElseThrow(AttendanceService::sessionNotFound);
    }

    private boolean isMySession(ClassSession session) {
        return session.getClassGroup().getLecturer().getUserId().equals(CurrentUser.id());
    }

    private static NotFoundException sessionNotFound() {
        return new NotFoundException(ErrorCode.SESSION_NOT_FOUND);
    }

    private static Map<String, Object> snapshot(ClassSession session) {
        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("classGroupId", session.getClassGroup().getId().toString());
        snapshot.put("date", session.getDate().toString());
        snapshot.put("startTime", session.getStartTime().toString());
        snapshot.put("endTime", session.getEndTime().toString());
        snapshot.put("cancelled", session.isCancelled());
        return snapshot;
    }

    private static Map<String, Object> snapshot(Attendance record) {
        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("sessionId", record.getClassSession().getId().toString());
        snapshot.put("enrollmentId", record.getGroupEnrollment().getId().toString());
        snapshot.put("status", record.getStatus().name());
        snapshot.put("recordedBy", record.getRecordedBy().getId().toString());
        return snapshot;
    }
}