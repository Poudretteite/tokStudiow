package pl.tokstudiow.api.university;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.tokstudiow.api.announcements.AnnouncementRepository;
import pl.tokstudiow.api.audit.AuditAction;
import pl.tokstudiow.api.audit.AuditService;
import pl.tokstudiow.api.common.ConflictException;
import pl.tokstudiow.api.common.ErrorCode;
import pl.tokstudiow.api.common.NotFoundException;
import pl.tokstudiow.api.people.CurrentDeanOffice;
import pl.tokstudiow.api.studies.StudyRepository;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Kierunki studiów. Zakłada je i zmienia dziekanat – zawsze w swoim wydziale; kierunek
 * innego wydziału jest dla niego „nie znaleziony” (404), tak jak cudze grupy.
 */
@Service
public class FieldOfStudyService {

    private static final String AUDIT_ENTITY = "field_of_study";

    private final FieldOfStudyRepository fields;
    private final FacultyService facultyService;
    private final CourseRepository courses;
    private final StudyRepository studies;
    private final AnnouncementRepository announcements;
    private final CurrentDeanOffice deanOffice;
    private final AuditService audit;

    public FieldOfStudyService(FieldOfStudyRepository fields, FacultyService facultyService, CourseRepository courses,
                               StudyRepository studies, AnnouncementRepository announcements,
                               CurrentDeanOffice deanOffice, AuditService audit) {
        this.fields = fields;
        this.facultyService = facultyService;
        this.courses = courses;
        this.studies = studies;
        this.announcements = announcements;
        this.deanOffice = deanOffice;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public List<FieldOfStudyResponse> listForFaculty(UUID facultyId) {
        facultyService.find(facultyId); // 404, jeśli wydział nie istnieje
        return fields.findByFacultyIdOrderByNameAscLevelAscModeAsc(facultyId).stream()
                .map(FieldOfStudyResponse::from)
                .toList();
    }

    @Transactional
    public FieldOfStudyResponse create(FieldOfStudyRequest request) {
        Faculty faculty = facultyService.find(deanOffice.facultyId());
        String name = request.name().trim();
        if (fields.existsByFacultyIdAndNameIgnoreCaseAndLevelAndMode(
                faculty.getId(), name, request.level(), request.mode())) {
            throw new ConflictException(ErrorCode.FIELD_OF_STUDY_ALREADY_EXISTS);
        }
        FieldOfStudy field = fields.save(new FieldOfStudy(
                faculty, name, request.level(), request.mode(), request.semestersCount()));
        audit.record(AUDIT_ENTITY, field.getId(), AuditAction.CREATE, null, snapshot(field));
        return FieldOfStudyResponse.from(field);
    }

    /**
     * Kierunek nie może być krótszy niż semestr jego przedmiotów ani niż semestr,
     * na którym są już jego studenci.
     */
    @Transactional
    public FieldOfStudyResponse update(UUID id, FieldOfStudyRequest request) {
        FieldOfStudy field = lockedOwnField(id);
        String name = request.name().trim();
        if (fields.existsByFacultyIdAndNameIgnoreCaseAndLevelAndModeAndIdNot(
                field.getFaculty().getId(), name, request.level(), request.mode(), id)) {
            throw new ConflictException(ErrorCode.FIELD_OF_STUDY_ALREADY_EXISTS);
        }
        short semesters = request.semestersCount();
        if (courses.existsByFieldOfStudyIdAndSemesterNumberGreaterThan(id, semesters)) {
            throw new ConflictException(ErrorCode.FIELD_OF_STUDY_HAS_LATER_COURSES);
        }
        if (studies.existsByFieldOfStudyIdAndCurrentSemesterGreaterThan(id, semesters)) {
            throw new ConflictException(ErrorCode.FIELD_OF_STUDY_HAS_LATER_STUDENTS);
        }

        Map<String, Object> before = snapshot(field);
        field.update(name, request.level(), request.mode(), semesters);
        audit.record(AUDIT_ENTITY, id, AuditAction.UPDATE, before, snapshot(field));
        return FieldOfStudyResponse.from(field);
    }

    /** Usuwa kierunek dodany przez pomyłkę – bez przedmiotów, studentów i ogłoszeń. */
    @Transactional
    public void delete(UUID id) {
        FieldOfStudy field = lockedOwnField(id);
        if (courses.existsByFieldOfStudyId(id)) {
            throw new ConflictException(ErrorCode.FIELD_OF_STUDY_HAS_COURSES);
        }
        if (studies.existsByFieldOfStudyId(id)) {
            throw new ConflictException(ErrorCode.FIELD_OF_STUDY_HAS_STUDENTS);
        }
        if (announcements.existsByFieldOfStudyId(id)) {
            throw new ConflictException(ErrorCode.FIELD_OF_STUDY_HAS_ANNOUNCEMENTS);
        }
        audit.record(AUDIT_ENTITY, id, AuditAction.DELETE, snapshot(field), null);
        fields.delete(field);
    }

    private FieldOfStudy lockedOwnField(UUID id) {
        UUID facultyId = deanOffice.facultyId();
        return fields.findByIdForUpdate(id)
                .filter(f -> f.getFaculty().getId().equals(facultyId))
                .orElseThrow(() -> new NotFoundException(ErrorCode.FIELD_OF_STUDY_NOT_FOUND));
    }

    private static Map<String, Object> snapshot(FieldOfStudy field) {
        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("facultyId", field.getFaculty().getId().toString());
        snapshot.put("name", field.getName());
        snapshot.put("level", field.getLevel().name());
        snapshot.put("mode", field.getMode().name());
        snapshot.put("semestersCount", field.getSemestersCount());
        return snapshot;
    }
}
