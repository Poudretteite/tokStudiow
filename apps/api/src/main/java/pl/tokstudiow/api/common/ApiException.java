package pl.tokstudiow.api.common;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;

/** Błąd zgłaszany klientowi: status HTTP i stały kod. Zamienia go na odpowiedź {@link ApiExceptionHandler}. */
public abstract class ApiException extends RuntimeException {

    private final HttpStatus status;
    private final ErrorCode code;

    protected ApiException(HttpStatus status, ErrorCode code) {
        super(code.detail());
        this.status = status;
        this.code = code;
    }

    public HttpStatus getStatus() {
        return status;
    }

    public ErrorCode getCode() {
        return code;
    }

    /** Dodatkowe pola odpowiedzi, np. lista kolizji albo błędnych wierszy. */
    protected void describe(ProblemDetail problem) {
    }
}
