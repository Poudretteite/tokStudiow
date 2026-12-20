package pl.tokstudiow.api.groups;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.tokstudiow.api.announcements.AnnouncementRepository;
import pl.tokstudiow.api.attendance.AttendanceRepository;
import pl.tokstudiow.api.attendance.ClassSessionRepository;
import pl.tokstudiow.api.audit.AuditAction;
import pl.tokstudiow.api.audit.AuditService;
import pl.tokstudiow.api.common.BusinessRuleException;
import pl.tokstudiow.api.common.ConflictException;
import pl.tokstudiow.api.common.CurrentUser;
import pl.tokstudiow.api.common.ErrorCode;
import pl.tokstudiow.api.common.NotFoundException;
import pl.tokstudiow.api.grades.AssessmentItemRepository;
import pl.tokstudiow.api.grades.FinalGradeRepository;
import pl.tokstudiow.api.grades.PartialGradeRepository;
import pl.tokstudiow.api.people.CurrentDeanOffice;
import pl.tokstudiow.api.people.LecturerProfile;
import pl.tokstudiow.api.people.LecturerProfileRepository;
import pl.tokstudiow.api.schedule.ScheduleConflict;
import pl.tokstudiow.api.schedule.ScheduleConflictException;
import pl.tokstudiow.api.schedule.ScheduleEntryRepository;
import pl.tokstudiow.api.schedule.ScheduleService;
import pl.tokstudiow.api.studies.Study;
import pl.tokstudiow.api.studies.StudyRepository;
import pl.tokstudiow.api.studies.StudyStatus;
import pl.tokstudiow.api.university.AcademicTerm;
import pl.tokstudiow.api.university.AcademicTermRepository;
import pl.tokstudiow.api.university.CourseComponent;
import pl.tokstudiow.api.university.CourseComponentRepository;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class ClassGroupService {

    private final ClassGroupRepository groups;
    private final GroupEnrollmentRepository enrollments;
    private final CourseComponentRepository components;
    private final AcademicTermRepository terms;
    private final LecturerProfileRepository lecturers;
    private final StudyRepository studies;
    private final CurrentDeanOffice deanOffice;
    private final AuditService audit;
    private final ScheduleService schedule;
    private final AttendanceRepository attendance;
    private final ClassSessionRepository sessions;
    private final PartialGradeRepository partialGrades;
    private final FinalGradeRepository finalGrades;
    private final AssessmentItemRepository items;
    private final ScheduleEntryRepository scheduleEntries;
    private final AnnouncementRepository announcements;

    public ClassGroupService(ClassGroupRepository groups,
                             GroupEnrollmentRepository enrollments,
                             CourseComponentRepository components,
                             AcademicTermRepository terms,
                             LecturerProfileRepository lecturers,
                             StudyRepository studies,
                             CurrentDeanOffice deanOffice,
                             AuditService audit,
                             ScheduleService schedule,
                             AttendanceRepository attendance,
                             ClassSessionRepository sessions,
                             PartialGradeRepository partialGrades,
                             FinalGradeRepository finalGrades,
                             AssessmentItemRepository items,
                             ScheduleEntryRepository scheduleEntries,
                             AnnouncementRepository announcements) {
        this.groups = groups;
        this.enrollments = enrollments;
        this.components = components;
        this.terms = terms;
        this.lecturers = lecturers;
        this.studies = studies;
        this.deanOffice = deanOffice;
        this.audit = audit;
        this.schedule = schedule;
        this.attendance = attendance;
        this.sessions = sessions;
        this.partialGrades = partialGrades;
        this.finalGrades = finalGrades;
        this.items = items;
        this.scheduleEntries = scheduleEntries;
        this.announcements = announcements;
    }

    // dziekanat: tworzenie grup

    @Transactional
    public ClassGroupResponse create(CreateClassGroupRequest request) {
        UUID facultyId = deanOffice.facultyId();
        // blokada współdzielona: forma zajęć nie zostanie usunięta ani zmieniona w trakcie
        CourseComponent component = components.findByIdForShare(request.courseComponentId())
                .filter(c -> c.getCourse().getFieldOfStudy().getFaculty().getId().equals(facultyId))
                .orElseThrow(() -> new NotFoundException(ErrorCode.COURSE_COMPONENT_NOT_FOUND));
        // blokada współdzielona: semestr nie zmieni dat ani nie zostanie usunięty w trakcie
        AcademicTerm term = terms.findByIdForShare(request.academicTermId())
                .orElseThrow(() -> new NotFoundException(ErrorCode.TERM_NOT_FOUND));
        LecturerProfile lecturer = lecturers.findById(request.lecturerId())
                .orElseThrow(() -> new NotFoundException(ErrorCode.LECTURER_NOT_FOUND));

        if (groups.existsByCourseComponentIdAndAcademicTermIdAndGroupNumber(
                component.getId(), term.getId(), request.groupNumber())) {
            throw new ConflictException(ErrorCode.GROUP_NUMBER_TAKEN);
        }

        ClassGroup group = groups.save(new ClassGroup(
                component, term, lecturer, request.groupNumber(), request.capacity()));

        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("courseComponentId", component.getId().toString());
        snapshot.put("academicTermId", term.getId().toString());
        snapshot.put("lecturerId", lecturer.getUserId().toString());
        snapshot.put("groupNumber", group.getGroupNumber());
        snapshot.put("capacity", group.getCapacity());
        audit.record("class_group", group.getId(), AuditAction.CREATE, null, snapshot);

        return ClassGroupResponse.from(group);
    }

    /** Kilka grup tych samych zajęć naraz, z kolejnymi wolnymi numerami. Wszystko albo nic. */
    @Transactional
    public List<ClassGroupResponse> createMany(CreateClassGroupsRequest request) {
        List<ClassGroupResponse> created = new ArrayList<>();
        short number = 1;
        while (created.size() < request.count()) {
            if (number > 99) {
                throw new ConflictException(ErrorCode.GROUP_NUMBER_TAKEN);
            }
            if (!groups.existsByCourseComponentIdAndAcademicTermIdAndGroupNumber(
                    request.courseComponentId(), request.academicTermId(), number)) {
                created.add(create(new CreateClassGroupRequest(request.courseComponentId(),
                        request.academicTermId(), request.lecturerId(), number, request.capacity())));
            }
            number++;
        }
        return created;
    }

    /**
     * Zmiana prowadzącego, numeru albo limitu miejsc. Limit nie spadnie poniżej liczby zapisanych
     * i musi zmieścić się w salach z planu; nowy prowadzący nie może mieć wtedy innych zajęć.
     */
    @Transactional
    public ClassGroupResponse update(UUID groupId, UpdateClassGroupRequest request) {
        ClassGroup group = lockedGroup(groupId, deanOffice.facultyId());
        LecturerProfile lecturer = lecturers.findById(request.lecturerId())
                .orElseThrow(() -> new NotFoundException(ErrorCode.LECTURER_NOT_FOUND));

        if (request.groupNumber() != group.getGroupNumber()
                && groups.existsByCourseComponentIdAndAcademicTermIdAndGroupNumber(
                group.getCourseComponent().getId(), group.getAcademicTerm().getId(), request.groupNumber())) {
            throw new ConflictException(ErrorCode.GROUP_NUMBER_TAKEN);
        }
        if (request.capacity() != null) {
            if (enrollments.countByClassGroupId(groupId) > request.capacity()) {
                throw new ConflictException(ErrorCode.GROUP_CAPACITY_TOO_LOW);
            }
            schedule.requireRoomsFit(group, request.capacity());
        }
        if (!lecturer.getUserId().equals(group.getLecturer().getUserId())) {
            List<ScheduleConflict> conflicts = schedule.lecturerConflicts(group, lecturer.getUserId());
            if (!conflicts.isEmpty()) {
                throw new ScheduleConflictException(conflicts);
            }
        }

        Map<String, Object> before = groupSnapshot(group);
        group.update(lecturer, request.groupNumber(), request.capacity());
        groups.flush();
        audit.record("class_group", groupId, AuditAction.UPDATE, before, groupSnapshot(group));
        return ClassGroupResponse.from(groups.findDetailed(groupId).orElseThrow());
    }

    /**
     * Usunąć można tylko grupę bez studentów (np. założoną pomyłkowo). Razem z nią znikają jej
     * terminy w planie, elementy zaliczenia, zajęcia i ogłoszenia – bez zapisanych studentów nie ma
     * do nich ani ocen, ani obecności.
     */
    @Transactional
    public void delete(UUID groupId) {
        ClassGroup group = lockedGroup(groupId, deanOffice.facultyId());
        if (enrollments.countByClassGroupId(groupId) > 0) {
            throw new ConflictException(ErrorCode.GROUP_HAS_STUDENTS);
        }
        Map<String, Object> snapshot = groupSnapshot(group);
        // zajęcia przed terminami planu: zajęcia mogą wskazywać termin (class_sessions.schedule_entry_id)
        snapshot.put("classSessionsRemoved", sessions.deleteByGroup(groupId));
        snapshot.put("scheduleEntriesRemoved", scheduleEntries.deleteByGroup(groupId));
        snapshot.put("assessmentItemsRemoved", items.deleteByGroup(groupId));
        snapshot.put("announcementsRemoved", announcements.deleteByGroup(groupId));
        audit.record("class_group", groupId, AuditAction.DELETE, snapshot, null);
        groups.delete(group);
    }

    // dziekanat: zapisy

    /**
     * Wypisanie z grupy, np. po pomyłkowym zapisie. Student z ocenami zostaje – ocen nie usuwa
     * się po cichu; obecności (bez znaczenia po wypisaniu) znikają razem z zapisem, a ich liczba trafia do audytu.
     */
    @Transactional
    public void unenroll(UUID groupId, UUID enrollmentId) {
        ClassGroup group = lockedGroup(groupId, deanOffice.facultyId());
        GroupEnrollment enrollment = enrollments.findById(enrollmentId)
                .filter(e -> e.getClassGroup().getId().equals(group.getId()))
                .orElseThrow(() -> new NotFoundException(ErrorCode.ENROLLMENT_NOT_FOUND));
        if (partialGrades.existsByGroupEnrollmentId(enrollmentId) || finalGrades.existsByGroupEnrollmentId(enrollmentId)) {
            throw new ConflictException(ErrorCode.STUDENT_HAS_GRADES);
        }

        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("classGroupId", groupId.toString());
        snapshot.put("studyId", enrollment.getStudy().getId().toString());
        snapshot.put("attendanceRemoved", attendance.deleteByEnrollment(enrollmentId));
        audit.record("group_enrollment", enrollmentId, AuditAction.DELETE, snapshot, null);
        enrollments.delete(enrollment);
    }

    @Transactional
    public RosterEntryResponse enroll(UUID groupId, EnrollRequest request) {
        UUID facultyId = deanOffice.facultyId();
        ClassGroup group = lockedGroup(groupId, facultyId);
        return enrollOne(group, studyInFaculty(request.studyId(), facultyId));
    }

    /**
     * Zapisuje wielu studentów naraz, atomowo: jeden niepoprawny wpis (zły kierunek,
     * urlop, brak miejsc) wycofuje cały zapis, więc lista nigdy nie zostaje „w połowie”.
     */
    @Transactional
    public List<RosterEntryResponse> enrollBatch(UUID groupId, BatchEnrollRequest request) {
        UUID facultyId = deanOffice.facultyId();
        ClassGroup group = lockedGroup(groupId, facultyId);

        if (new HashSet<>(request.studyIds()).size() != request.studyIds().size()) {
            throw new BusinessRuleException(ErrorCode.DUPLICATE_STUDENT_IN_REQUEST);
        }
        if (group.getCapacity() != null
                && enrollments.countByClassGroupId(group.getId()) + request.studyIds().size() > group.getCapacity()) {
            throw new ConflictException(ErrorCode.GROUP_FULL);
        }
        return request.studyIds().stream()
                .map(studyId -> enrollOne(group, studyInFaculty(studyId, facultyId)))
                .toList();
    }

    /**
     * Zapis do kilku grup jednym żądaniem; każda część podlega tym samym regułom co zapis zbiorczy
     * (limit miejsc, jedna grupa danych zajęć na studenta). Grupy blokowane są w stałej kolejności
     * identyfikatorów, żeby dwa równoczesne podziały nie zakleszczyły się.
     */
    @Transactional
    public List<RosterEntryResponse> enrollSplit(SplitEnrollRequest request) {
        if (request.parts().stream().map(SplitEnrollRequest.Part::groupId).distinct().count() != request.parts().size()) {
            throw new BusinessRuleException(ErrorCode.DUPLICATE_GROUP_IN_REQUEST);
        }
        return request.parts().stream()
                .sorted(Comparator.comparing(SplitEnrollRequest.Part::groupId))
                .flatMap(part -> enrollBatch(part.groupId(), new BatchEnrollRequest(part.studyIds())).stream())
                .toList();
    }

    /**
     * Blokada wiersza grupy: dwa równoczesne zapisy na ostatnie miejsce wykonają się po kolei.
     * Najpierw blokada planu semestru, potem wiersza grupy – w tej samej kolejności co przy
     * dodawaniu terminu, więc zapis i zmiana planu nie zakleszczą się nawzajem.
     */
    private ClassGroup lockedGroup(UUID groupId, UUID facultyId) {
        ClassGroup group = groups.findById(groupId)
                .filter(g -> g.facultyId().equals(facultyId))
                .orElseThrow(() -> new NotFoundException(ErrorCode.GROUP_NOT_FOUND));
        schedule.lockTerm(group.getAcademicTerm().getId());
        return groups.findByIdForUpdate(groupId).orElseThrow(() -> new NotFoundException(ErrorCode.GROUP_NOT_FOUND));
    }

    private Study studyInFaculty(UUID studyId, UUID facultyId) {
        return studies.findById(studyId)
                .filter(s -> s.getFieldOfStudy().getFaculty().getId().equals(facultyId))
                .orElseThrow(() -> new NotFoundException(ErrorCode.STUDY_NOT_FOUND));
    }

    private RosterEntryResponse enrollOne(ClassGroup group, Study study) {
        if (study.getStatus() != StudyStatus.ACTIVE) {
            throw new BusinessRuleException(ErrorCode.STUDENT_INACTIVE);
        }
        if (!study.getFieldOfStudy().getId().equals(group.fieldOfStudyId())) {
            throw new BusinessRuleException(ErrorCode.COURSE_NOT_IN_STUDENT_FIELD);
        }
        if (enrollments.existsByClassGroupIdAndStudyId(group.getId(), study.getId())) {
            throw new ConflictException(ErrorCode.STUDENT_ALREADY_IN_GROUP);
        }
        if (enrollments.existsInComponentAndTerm(
                study.getId(), group.getCourseComponent().getId(), group.getAcademicTerm().getId())) {
            throw new ConflictException(ErrorCode.STUDENT_IN_PARALLEL_GROUP);
        }
        if (group.getCapacity() != null && enrollments.countByClassGroupId(group.getId()) >= group.getCapacity()) {
            throw new ConflictException(ErrorCode.GROUP_FULL);
        }
        if (schedule.clashesWithStudyPlan(group, study.getId())) {
            throw new ConflictException(ErrorCode.STUDENT_SCHEDULE_CONFLICT);
        }

        GroupEnrollment enrollment = enrollments.save(new GroupEnrollment(group, study));

        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("classGroupId", group.getId().toString());
        snapshot.put("studyId", study.getId().toString());
        audit.record("group_enrollment", enrollment.getId(), AuditAction.CREATE, null, snapshot);

        return RosterEntryResponse.from(enrollment);
    }

    // odczyt

    /** Grupy wydziału w semestrze, z liczbą zapisanych (jedno zapytanie na liczniki). */
    @Transactional(readOnly = true)
    public List<FacultyGroupResponse> listForMyFaculty(UUID academicTermId) {
        List<ClassGroup> found = groups.findForFaculty(deanOffice.facultyId(), academicTermId);
        Map<UUID, Long> counts = new HashMap<>();
        if (!found.isEmpty()) {
            for (Object[] row : enrollments.countByClassGroupIds(found.stream().map(ClassGroup::getId).toList())) {
                counts.put((UUID) row[0], (Long) row[1]);
            }
        }
        return found.stream()
                .map(g -> new FacultyGroupResponse(ClassGroupResponse.from(g), counts.getOrDefault(g.getId(), 0L)))
                .toList();
    }

    @Transactional(readOnly = true)
    public ClassGroupResponse getForMyFaculty(UUID groupId) {
        return groups.findDetailed(groupId)
                .filter(g -> g.facultyId().equals(deanOffice.facultyId()))
                .map(ClassGroupResponse::from)
                .orElseThrow(() -> new NotFoundException(ErrorCode.GROUP_NOT_FOUND));
    }

    @Transactional(readOnly = true)
    public List<RosterEntryResponse> roster(UUID groupId) {
        groups.findDetailed(groupId)
                .filter(this::canViewRoster)
                .orElseThrow(() -> new NotFoundException(ErrorCode.GROUP_NOT_FOUND));
        return enrollments.findRoster(groupId).stream().map(RosterEntryResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public List<ClassGroupResponse> myGroupsAsLecturer() {
        return groups.findForLecturer(CurrentUser.id()).stream().map(ClassGroupResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public List<ClassGroupResponse> myGroupsAsStudent() {
        return groups.findForStudent(CurrentUser.id()).stream().map(ClassGroupResponse::from).toList();
    }

    /** Listę studentów widzi prowadzący grupy, dziekanat wydziału i admin. Brak dostępu = 404. */
    private boolean canViewRoster(ClassGroup group) {
        return switch (CurrentUser.role()) {
            case ADMIN -> true;
            case LECTURER -> group.getLecturer().getUserId().equals(CurrentUser.id());
            case DEAN_OFFICE -> group.facultyId().equals(deanOffice.facultyId());
            case STUDENT -> false;
        };
    }

    private static Map<String, Object> groupSnapshot(ClassGroup group) {
        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("courseComponentId", group.getCourseComponent().getId().toString());
        snapshot.put("academicTermId", group.getAcademicTerm().getId().toString());
        snapshot.put("lecturerId", group.getLecturer().getUserId().toString());
        snapshot.put("groupNumber", group.getGroupNumber());
        snapshot.put("capacity", group.getCapacity());
        return snapshot;
    }
}
