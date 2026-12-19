package pl.tokstudiow.api.university;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.tokstudiow.api.audit.AuditAction;
import pl.tokstudiow.api.audit.AuditService;
import pl.tokstudiow.api.common.BusinessRuleException;
import pl.tokstudiow.api.common.ConflictException;
import pl.tokstudiow.api.common.ErrorCode;
import pl.tokstudiow.api.common.NotFoundException;
import pl.tokstudiow.api.groups.ClassGroupRepository;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
public class AcademicTermService {

    private static final String AUDIT_ENTITY = "academic_term";

    private final AcademicTermRepository terms;
    private final ClassGroupRepository groups;
    private final AuditService audit;

    public AcademicTermService(AcademicTermRepository terms, ClassGroupRepository groups, AuditService audit) {
        this.terms = terms;
        this.groups = groups;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public List<AcademicTermResponse> list() {
        return terms.findAllByOrderByStartDateDesc().stream().map(AcademicTermResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public AcademicTermResponse current() {
        return terms.findByCurrentTermTrue()
                .map(AcademicTermResponse::from)
                .orElseThrow(() -> new NotFoundException(ErrorCode.NO_CURRENT_TERM));
    }

    @Transactional
    public AcademicTermResponse create(AcademicTermRequest request) {
        Dates dates = Dates.of(request);
        String name = request.name().trim();
        if (terms.existsByNameIgnoreCase(name)) {
            throw new ConflictException(ErrorCode.TERM_NAME_TAKEN);
        }
        if (terms.existsOverlapping(dates.start(), dates.end())) {
            throw new ConflictException(ErrorCode.TERM_OVERLAPS);
        }

        AcademicTerm term = terms.save(new AcademicTerm(
                name, request.type(), dates.start(), dates.end(), dates.sessionEnd(), dates.retakeEnd()));
        audit.record(AUDIT_ENTITY, term.getId(), AuditAction.CREATE, null, snapshot(term));
        return AcademicTermResponse.from(term);
    }

    /**
     * Poprawia semestr. Nazwę, rodzaj i końce sesji można zmienić zawsze. Początku i końca semestru –
     * tylko dopóki nie ma w nim grup: od początku liczą się tygodnie A/B planu, a zajęcia i plan
     * sprawdzono już względem obecnych dat.
     */
    @Transactional
    public AcademicTermResponse update(UUID id, AcademicTermRequest request) {
        AcademicTerm term = terms.findByIdForUpdate(id)
                .orElseThrow(() -> new NotFoundException(ErrorCode.TERM_NOT_FOUND));
        Dates dates = Dates.of(request);
        String name = request.name().trim();
        if (terms.existsByNameIgnoreCaseAndIdNot(name, id)) {
            throw new ConflictException(ErrorCode.TERM_NAME_TAKEN);
        }
        if (terms.existsOverlappingOther(dates.start(), dates.end(), id)) {
            throw new ConflictException(ErrorCode.TERM_OVERLAPS);
        }
        boolean datesChanged = !dates.start().equals(term.getStartDate()) || !dates.end().equals(term.getEndDate());
        if (datesChanged && groups.existsByAcademicTermId(id)) {
            throw new ConflictException(ErrorCode.TERM_DATES_LOCKED);
        }

        Map<String, Object> before = snapshot(term);
        term.update(name, request.type(), dates.start(), dates.end(), dates.sessionEnd(), dates.retakeEnd());
        audit.record(AUDIT_ENTITY, id, AuditAction.UPDATE, before, snapshot(term));
        return AcademicTermResponse.from(term);
    }

    /** Usuwa semestr dodany przez pomyłkę – pusty i nie bieżący. */
    @Transactional
    public void delete(UUID id) {
        AcademicTerm term = terms.findByIdForUpdate(id)
                .orElseThrow(() -> new NotFoundException(ErrorCode.TERM_NOT_FOUND));
        if (term.isCurrentTerm()) {
            throw new ConflictException(ErrorCode.TERM_IS_CURRENT);
        }
        if (groups.existsByAcademicTermId(id)) {
            throw new ConflictException(ErrorCode.TERM_HAS_GROUPS);
        }
        audit.record(AUDIT_ENTITY, id, AuditAction.DELETE, snapshot(term), null);
        terms.delete(term);
    }

    /** Daty z formularza po uzupełnieniu domyślnych i sprawdzeniu kolejności. */
    private record Dates(LocalDate start, LocalDate end, LocalDate sessionEnd, LocalDate retakeEnd) {
        static Dates of(AcademicTermRequest request) {
            if (!request.endDate().isAfter(request.startDate())) {
                throw new BusinessRuleException(ErrorCode.TERM_END_BEFORE_START);
            }
            LocalDate sessionEnd = request.examSessionEnd() == null ? request.endDate() : request.examSessionEnd();
            if (!sessionEnd.isAfter(request.startDate()) || sessionEnd.isAfter(request.endDate())) {
                throw new BusinessRuleException(ErrorCode.EXAM_SESSION_OUTSIDE_TERM);
            }
            LocalDate retakeEnd = request.retakeSessionEnd() == null ? sessionEnd : request.retakeSessionEnd();
            if (retakeEnd.isBefore(sessionEnd)) {
                throw new BusinessRuleException(ErrorCode.RETAKE_SESSION_BEFORE_EXAM_SESSION);
            }
            return new Dates(request.startDate(), request.endDate(), sessionEnd, retakeEnd);
        }
    }

    /**
     * Ustawia semestr jako bieżący. Poprzedni bieżący przestaje nim być
     * w tej samej transakcji – nigdy nie ma dwóch ani chwilowo żadnego.
     */
    @Transactional
    public AcademicTermResponse makeCurrent(UUID id) {
        AcademicTerm term = terms.findById(id)
                .orElseThrow(() -> new NotFoundException(ErrorCode.TERM_NOT_FOUND));
        if (term.isCurrentTerm()) {
            return AcademicTermResponse.from(term);
        }

        Optional<AcademicTerm> previous = terms.findByCurrentTermTrue();
        Optional<Map<String, Object>> previousBefore = previous.map(AcademicTermService::snapshot);

        terms.clearCurrent();
        previous.ifPresent(AcademicTerm::unmarkCurrent);

        Map<String, Object> before = snapshot(term);
        term.markCurrent();

        previous.ifPresent(p -> audit.record(
                AUDIT_ENTITY, p.getId(), AuditAction.UPDATE, previousBefore.orElseThrow(), snapshot(p)));
        audit.record(AUDIT_ENTITY, term.getId(), AuditAction.UPDATE, before, snapshot(term));
        return AcademicTermResponse.from(term);
    }

    private static Map<String, Object> snapshot(AcademicTerm term) {
        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("name", term.getName());
        snapshot.put("type", term.getType().name());
        snapshot.put("startDate", term.getStartDate().toString());
        snapshot.put("endDate", term.getEndDate().toString());
        snapshot.put("examSessionEnd", term.getExamSessionEnd().toString());
        snapshot.put("retakeSessionEnd", term.getRetakeSessionEnd().toString());
        snapshot.put("current", term.isCurrentTerm());
        return snapshot;
    }
}
