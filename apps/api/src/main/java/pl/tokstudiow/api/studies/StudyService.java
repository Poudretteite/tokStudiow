package pl.tokstudiow.api.studies;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.tokstudiow.api.audit.AuditAction;
import pl.tokstudiow.api.audit.AuditService;
import pl.tokstudiow.api.auth.PasswordResetResponse;
import pl.tokstudiow.api.auth.PasswordService;
import pl.tokstudiow.api.common.BusinessRuleException;
import pl.tokstudiow.api.common.ConflictException;
import pl.tokstudiow.api.common.CurrentUser;
import pl.tokstudiow.api.common.ErrorCode;
import pl.tokstudiow.api.common.NotFoundException;
import pl.tokstudiow.api.people.DeanOfficeProfileRepository;
import pl.tokstudiow.api.people.StudentProfile;
import pl.tokstudiow.api.people.StudentProfileRepository;
import pl.tokstudiow.api.university.FieldOfStudy;
import pl.tokstudiow.api.university.FieldOfStudyRepository;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class StudyService {

    private static final String AUDIT_ENTITY = "study";

    private final StudyRepository studies;
    private final StudentProfileRepository studentProfiles;
    private final FieldOfStudyRepository fields;
    private final DeanOfficeProfileRepository deanOfficeProfiles;
    private final AuditService audit;
    private final PasswordService passwords;

    public StudyService(StudyRepository studies,
                        StudentProfileRepository studentProfiles,
                        FieldOfStudyRepository fields,
                        DeanOfficeProfileRepository deanOfficeProfiles,
                        AuditService audit,
                        PasswordService passwords) {
        this.studies = studies;
        this.studentProfiles = studentProfiles;
        this.fields = fields;
        this.deanOfficeProfiles = deanOfficeProfiles;
        this.audit = audit;
        this.passwords = passwords;
    }

    // student

    @Transactional(readOnly = true)
    public List<StudyResponse> myStudies() {
        return studies.findForStudent(CurrentUser.id()).stream().map(StudyResponse::from).toList();
    }

    // odczyt pojedynczego rekordu (wszystkie role)

    @Transactional(readOnly = true)
    public StudyResponse get(UUID id) {
        return studies.findDetailed(id)
                .filter(this::canView)
                .map(StudyResponse::from)
                .orElseThrow(StudyService::notFound);
    }

    /**
     * Czy zalogowany użytkownik może zobaczyć ten przebieg studiów.
     * Brak dostępu jest nieodróżnialny od braku rekordu (404), żeby nie zdradzać, że ID istnieje.
     */
    private boolean canView(Study study) {
        return switch (CurrentUser.role()) {
            case ADMIN -> true;
            case STUDENT -> study.getStudent().getUserId().equals(CurrentUser.id());
            case DEAN_OFFICE -> study.facultyId().equals(myFacultyId());
            case LECTURER -> studies.isTaughtBy(study.getId(), CurrentUser.id());
        };
    }

    // dziekanat

    @Transactional(readOnly = true)
    public List<StudyResponse> listForMyFaculty() {
        return studies.findForFaculty(myFacultyId()).stream().map(StudyResponse::from).toList();
    }

    /**
     * Konta założone przez administratora, które czekają na przypisanie kierunku.
     * Taki student nie należy jeszcze do żadnego wydziału, więc widzi go każdy dziekanat.
     */
    @Transactional(readOnly = true)
    public List<UnassignedStudentResponse> unassignedStudents() {
        myFacultyId(); // tylko pracownik dziekanatu z przypisanym wydziałem
        return studentProfiles.findActiveWithoutStudies().stream().map(UnassignedStudentResponse::from).toList();
    }

    @Transactional
    public StudyResponse create(CreateStudyRequest request) {
        FieldOfStudy field = myField(request.fieldOfStudyId());
        requireSemesterWithinField(request.currentSemester(), field);
        return createOne(request.studentId(), field, request.startYear(), request.currentSemester());
    }

    /**
     * Wielu studentów na ten sam kierunek jednym zapisem. Jeden błąd (np. student już studiuje
     * na tym kierunku) cofa całość – dziekanat poprawia wybór i zapisuje jeszcze raz.
     */
    @Transactional
    public List<StudyResponse> createMany(CreateStudiesRequest request) {
        if (new HashSet<>(request.studentIds()).size() != request.studentIds().size()) {
            throw new BusinessRuleException(ErrorCode.DUPLICATE_STUDENT_IN_REQUEST);
        }
        FieldOfStudy field = myField(request.fieldOfStudyId());
        requireSemesterWithinField(request.currentSemester(), field);
        return request.studentIds().stream()
                .map(studentId -> createOne(studentId, field, request.startYear(), request.currentSemester()))
                .toList();
    }

    private StudyResponse createOne(UUID studentId, FieldOfStudy field, short startYear, short semester) {
        StudentProfile student = studentProfiles.findById(studentId)
                .orElseThrow(() -> new NotFoundException(ErrorCode.STUDENT_NOT_FOUND));
        if (studies.existsByStudentUserIdAndFieldOfStudyId(student.getUserId(), field.getId())) {
            throw new ConflictException(ErrorCode.STUDY_ALREADY_EXISTS);
        }
        Study study = studies.save(new Study(student, field, startYear, semester));
        audit.record(AUDIT_ENTITY, study.getId(), AuditAction.CREATE, null, snapshot(study));
        return StudyResponse.from(study);
    }

    /** Kierunek wydziału zalogowanego dziekanatu; obcy wygląda jak nieistniejący. */
    private FieldOfStudy myField(UUID fieldOfStudyId) {
        UUID facultyId = myFacultyId();
        return fields.findById(fieldOfStudyId)
                .filter(f -> f.getFaculty().getId().equals(facultyId))
                .orElseThrow(() -> new NotFoundException(ErrorCode.FIELD_OF_STUDY_NOT_FOUND));
    }

    @Transactional
    public StudyResponse update(UUID id, UpdateStudyRequest request) {
        UUID facultyId = myFacultyId();
        Study study = studies.findDetailed(id)
                .filter(s -> s.facultyId().equals(facultyId))
                .orElseThrow(StudyService::notFound);

        requireSemesterWithinField(request.currentSemester(), study.getFieldOfStudy());

        Map<String, Object> before = snapshot(study);
        study.update(request.currentSemester(), request.status());
        audit.record(AUDIT_ENTITY, id, AuditAction.UPDATE, before, snapshot(study));
        return StudyResponse.from(study);
    }

    /**
     * Dziekanat nadaje nowe hasło startowe studentowi swojego wydziału (np. gdy zapomniał hasła).
     * Student obcego wydziału daje 404 – tak jak każdy inny zasób spoza uprawnień.
     */
    @Transactional
    public PasswordResetResponse resetStudentPassword(UUID studyId) {
        UUID facultyId = myFacultyId();
        Study study = studies.findDetailed(studyId)
                .filter(s -> s.facultyId().equals(facultyId))
                .orElseThrow(StudyService::notFound);
        return passwords.reset(study.getStudent().getUser());
    }

    /**
     * Jedna zmiana dla wielu studentów wydziału naraz – wszystko albo nic: jeśli choć jedna osoba
     * przekroczyłaby liczbę semestrów kierunku, nie zmienia się nikt.
     */
    @Transactional
    public List<StudyResponse> batchUpdate(StudyBatchUpdateRequest request) {
        if (request.promote() == (request.status() != null)) {
            throw new BusinessRuleException(ErrorCode.STUDY_CHANGE_AMBIGUOUS);
        }
        if (new HashSet<>(request.studyIds()).size() != request.studyIds().size()) {
            throw new BusinessRuleException(ErrorCode.DUPLICATE_STUDENT_IN_REQUEST);
        }
        Map<UUID, Study> facultyStudies = studies.findForFaculty(myFacultyId()).stream()
                .collect(Collectors.toMap(Study::getId, Function.identity()));

        List<StudyResponse> updated = new ArrayList<>();
        for (UUID id : request.studyIds()) {
            Study study = facultyStudies.get(id);
            if (study == null) {
                throw notFound();
            }
            short semester = request.promote() ? (short) (study.getCurrentSemester() + 1) : study.getCurrentSemester();
            StudyStatus status = request.status() != null ? request.status() : study.getStatus();
            requireSemesterWithinField(semester, study.getFieldOfStudy());

            Map<String, Object> before = snapshot(study);
            study.update(semester, status);
            audit.record(AUDIT_ENTITY, study.getId(), AuditAction.UPDATE, before, snapshot(study));
            updated.add(StudyResponse.from(study));
        }
        return updated;
    }

    // pomocnicze

    private UUID myFacultyId() {
        return deanOfficeProfiles.findById(CurrentUser.id())
                .map(p -> p.getFaculty().getId())
                .orElseThrow(() -> new AccessDeniedException("No dean office profile"));
    }

    private static void requireSemesterWithinField(short semester, FieldOfStudy field) {
        if (semester > field.getSemestersCount()) {
            throw new BusinessRuleException(ErrorCode.STUDY_SEMESTER_TOO_HIGH);
        }
    }

    private static NotFoundException notFound() {
        return new NotFoundException(ErrorCode.STUDY_NOT_FOUND);
    }

    static Map<String, Object> snapshot(Study study) {
        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("studentId", study.getStudent().getUserId().toString());
        snapshot.put("fieldOfStudyId", study.getFieldOfStudy().getId().toString());
        snapshot.put("startYear", study.getStartYear());
        snapshot.put("currentSemester", study.getCurrentSemester());
        snapshot.put("status", study.getStatus().name());
        return snapshot;
    }
}
