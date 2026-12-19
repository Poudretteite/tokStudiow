package pl.tokstudiow.api.schedule;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import pl.tokstudiow.api.common.ApiException;
import pl.tokstudiow.api.common.ErrorCode;

import java.util.List;

/** 409 z listą wszystkich kolizji naraz, żeby dziekanat od razu widział, co blokuje termin. */
public class ScheduleConflictException extends ApiException {

    private final List<ScheduleConflict> conflicts;

    public ScheduleConflictException(List<ScheduleConflict> conflicts) {
        super(HttpStatus.CONFLICT, ErrorCode.SCHEDULE_CONFLICT);
        this.conflicts = List.copyOf(conflicts);
    }

    @Override
    protected void describe(ProblemDetail problem) {
        problem.setProperty("conflicts", conflicts);
    }
}
