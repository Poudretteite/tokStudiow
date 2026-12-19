package pl.tokstudiow.api.common;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;

import java.util.List;

/** Operacja na wielu rekordach odrzucona w całości; lista mówi, które wiersze trzeba poprawić. */
public class RowValidationException extends ApiException {

    private final List<RowError> rows;

    public RowValidationException(ErrorCode code, List<RowError> rows) {
        super(HttpStatus.CONFLICT, code);
        this.rows = List.copyOf(rows);
    }

    @Override
    protected void describe(ProblemDetail problem) {
        problem.setProperty("rows", rows);
    }
}
