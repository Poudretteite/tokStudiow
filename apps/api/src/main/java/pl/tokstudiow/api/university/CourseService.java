package pl.tokstudiow.api.university;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.tokstudiow.api.audit.AuditAction;
import pl.tokstudiow.api.audit.AuditService;
import pl.tokstudiow.api.common.BusinessRuleException;
import pl.tokstudiow.api.common.ConflictException;
import pl.tokstudiow.api.common.NotFoundException;
import pl.tokstudiow.api.groups.ClassGroupRepository;
import pl.tokstudiow.api.people.CurrentDeanOffice;

import java.util.ArrayList;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
public class CourseService {

    private static final String AUDIT_ENTITY = "course";

    private final CourseRepository courses;
    private final CourseComponentRepository components;
    private final FieldOfStudyRepository fields;
    private final GradingScaleService gradingScales;
    private final ClassGroupRepository groups;
    private final CurrentDeanOffice deanOffice;
    private final AuditService audit;

    public CourseService(CourseRepository courses,
                         CourseComponentRepository components,
                         FieldOfStudyRepository fields,
                         GradingScaleService gradingScales,
                         ClassGroupRepository groups,
                         CurrentDeanOffice deanOffice,
                         AuditService audit) {
        this.courses = courses;
        this.components = components;
        this.fields = fields;
        this.gradingScales = gradingScales;
        this.groups = groups;
        this.deanOffice = deanOffice;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public List<CourseResponse> listForFieldOfStudy(UUID fieldOfStudyId) {
        if (!fields.existsById(fieldOfStudyId)) {
            throw new NotFoundException("Field of study not found");
        }
        return courses.findByFieldOfStudyWithComponents(fieldOfStudyId).stream()
                .map(CourseResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public CourseResponse get(UUID id) {
        return courses.findWithComponents(id)
                .map(CourseResponse::from)
                .orElseThrow(() -> new NotFoundException("Course not found"));
    }

    /** Dziekanat dodaje przedmiot do kierunku swojego wydziału. */
    @Transactional
    public CourseResponse create(CourseRequest request) {
        FieldOfStudy field = ownFieldForShare(request.fieldOfStudyId());
        requireSemesterFits(field, request.semesterNumber());
        Map<ComponentType, CourseComponentRequest> wanted = componentsByType(request);
        String code = normalizedCode(request.code());
        if (courses.existsByCodeIgnoreCase(code)) {
            throw new ConflictException("Course with this code already exists");
        }
        Course course = new Course(field, code, request.name().trim(), request.ects(), request.semesterNumber());
        for (CourseComponentRequest component : wanted.values()) {
            course.addComponent(component.type(), component.hours(), gradingScales.find(component.gradingScaleId()));
        }
        courses.save(course);
        audit.record(AUDIT_ENTITY, course.getId(), AuditAction.CREATE, null, snapshot(course));
        return CourseResponse.from(course);
    }

    /**
     * Poprawia przedmiot. Formę zajęć, do której są już grupy, można tylko poprawić (liczba godzin) –
     * nie da się jej usunąć ani zmienić skali ocen, bo oceny wystawiono już według tej skali.
     */
    @Transactional
    public CourseResponse update(UUID id, CourseRequest request) {
        Course course = lockedOwnCourse(id);
        if (!course.getFieldOfStudy().getId().equals(request.fieldOfStudyId())) {
            throw new BusinessRuleException("Course cannot move to another field of study");
        }
        FieldOfStudy field = ownFieldForShare(request.fieldOfStudyId());
        requireSemesterFits(field, request.semesterNumber());
        Map<ComponentType, CourseComponentRequest> wanted = componentsByType(request);
        String code = normalizedCode(request.code());
        if (courses.existsByCodeIgnoreCaseAndIdNot(code, id)) {
            throw new ConflictException("Course with this code already exists");
        }

        Map<String, Object> before = snapshot(course);
        for (CourseComponent existing : new ArrayList<>(course.getComponents())) {
            CourseComponentRequest change = wanted.remove(existing.getType());
            boolean hasGroups = groups.existsByCourseComponentId(existing.getId());
            if (change == null) {
                if (hasGroups) {
                    throw new ConflictException("Course component has groups");
                }
                course.removeComponent(existing);
                continue;
            }
            GradingScale scale = gradingScales.find(change.gradingScaleId());
            if (hasGroups && !scale.getId().equals(existing.getGradingScale().getId())) {
                throw new ConflictException("Grading scale cannot change once the component has groups");
            }
            existing.update(change.hours(), scale);
        }
        for (CourseComponentRequest added : wanted.values()) {
            course.addComponent(added.type(), added.hours(), gradingScales.find(added.gradingScaleId()));
        }
        course.update(code, request.name().trim(), request.ects(), request.semesterNumber());
        courses.flush(); // identyfikatory nowych form zajęć do odpowiedzi i dziennika
        audit.record(AUDIT_ENTITY, id, AuditAction.UPDATE, before, snapshot(course));
        return CourseResponse.from(course);
    }

    /** Usuwa przedmiot dodany przez pomyłkę – tylko gdy żadna jego forma zajęć nie ma grup. */
    @Transactional
    public void delete(UUID id) {
        Course course = lockedOwnCourse(id);
        if (groups.existsByCourseComponentCourseId(id)) {
            throw new ConflictException("Course has groups");
        }
        audit.record(AUDIT_ENTITY, id, AuditAction.DELETE, snapshot(course), null);
        courses.delete(course);
    }

    /**
     * Blokuje przedmiot i jego formy zajęć: równoległe tworzenie grupy (blokada współdzielona
     * formy zajęć) poczeka, więc sprawdzenie „czy są grupy” pozostaje prawdziwe do końca transakcji.
     */
    private Course lockedOwnCourse(UUID id) {
        UUID facultyId = deanOffice.facultyId();
        Course course = courses.findByIdForUpdate(id)
                .filter(c -> c.getFieldOfStudy().getFaculty().getId().equals(facultyId))
                .orElseThrow(() -> new NotFoundException("Course not found"));
        components.lockByCourseId(id);
        return course;
    }

    private FieldOfStudy ownFieldForShare(UUID fieldOfStudyId) {
        UUID facultyId = deanOffice.facultyId();
        return fields.findByIdForShare(fieldOfStudyId)
                .filter(f -> f.getFaculty().getId().equals(facultyId))
                .orElseThrow(() -> new NotFoundException("Field of study not found"));
    }

    private static void requireSemesterFits(FieldOfStudy field, short semesterNumber) {
        if (semesterNumber > field.getSemestersCount()) {
            throw new BusinessRuleException("Semester number exceeds the length of the field of study");
        }
    }

    private static Map<ComponentType, CourseComponentRequest> componentsByType(CourseRequest request) {
        Map<ComponentType, CourseComponentRequest> byType = new EnumMap<>(ComponentType.class);
        for (CourseComponentRequest component : request.components()) {
            if (byType.put(component.type(), component) != null) {
                throw new BusinessRuleException("Each component type may appear only once in a course");
            }
        }
        return byType;
    }

    private static String normalizedCode(String code) {
        return code.trim().toUpperCase(Locale.ROOT);
    }

    private static Map<String, Object> snapshot(Course course) {
        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("fieldOfStudyId", course.getFieldOfStudy().getId().toString());
        snapshot.put("code", course.getCode());
        snapshot.put("name", course.getName());
        snapshot.put("ects", course.getEcts());
        snapshot.put("semesterNumber", course.getSemesterNumber());
        snapshot.put("components", course.getComponents().stream()
                .map(c -> Map.of(
                        "type", c.getType().name(),
                        "hours", c.getHours(),
                        "gradingScaleId", c.getGradingScale().getId().toString()))
                .toList());
        return snapshot;
    }
}