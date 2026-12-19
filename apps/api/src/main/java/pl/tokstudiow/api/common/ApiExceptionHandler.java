package pl.tokstudiow.api.common;

import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/**
 * Jeden format wszystkich błędów API: ProblemDetail (RFC 9457) z polem {@code code} ({@link ErrorCode}).
 * Dotyczy też błędów samego Springa (walidacja, zły adres) oraz 401 i 403, które przekazuje tu
 * {@code SecurityConfig}.
 */
@RestControllerAdvice
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {

    /** Uprawnienie z tokenu konta z hasłem startowym (nadaje je {@code SecurityConfig}). */
    public static final String PASSWORD_CHANGE_AUTHORITY = ErrorCode.PASSWORD_CHANGE_REQUIRED.name();

    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @ExceptionHandler(ApiException.class)
    public ProblemDetail handleApi(ApiException ex) {
        ProblemDetail problem = ex.getCode().problem(ex.getStatus());
        ex.describe(problem);
        return problem;
    }

    /** 429 z nagłówkiem Retry-After (w sekundach), żeby klient wiedział, kiedy spróbować ponownie. */
    @ExceptionHandler(TooManyAttemptsException.class)
    public ResponseEntity<ProblemDetail> handleTooManyAttempts(TooManyAttemptsException ex) {
        long seconds = Math.max(1, (ex.getRetryAfter().toMillis() + 999) / 1000);
        return ResponseEntity.status(ex.getStatus())
                .header(HttpHeaders.RETRY_AFTER, String.valueOf(seconds))
                .body(handleApi(ex));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ProblemDetail handleDataIntegrity() {
        return ErrorCode.DATA_CONFLICT.problem(HttpStatus.CONFLICT);
    }

    /** Ktoś zmienił te same dane w międzyczasie (np. równoczesne zatwierdzenie oceny). */
    @ExceptionHandler(OptimisticLockingFailureException.class)
    public ProblemDetail handleConcurrentModification() {
        return ErrorCode.CONCURRENT_MODIFICATION.problem(HttpStatus.CONFLICT);
    }

    /** Brak tokenu albo token nieważny lub wygasły – klient powinien odświeżyć sesję. */
    @ExceptionHandler(AuthenticationException.class)
    public ProblemDetail handleUnauthenticated() {
        return ErrorCode.UNAUTHENTICATED.problem(HttpStatus.UNAUTHORIZED);
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ProblemDetail handleAccessDenied() {
        Authentication user = SecurityContextHolder.getContext().getAuthentication();
        boolean mustChangePassword = user != null && user.getAuthorities().stream()
                .anyMatch(a -> PASSWORD_CHANGE_AUTHORITY.equals(a.getAuthority()));
        return (mustChangePassword ? ErrorCode.PASSWORD_CHANGE_REQUIRED : ErrorCode.ACCESS_DENIED)
                .problem(HttpStatus.FORBIDDEN);
    }

    /** Nieprzewidziany błąd: szczegóły tylko w logu serwera. */
    @ExceptionHandler(Exception.class)
    public ProblemDetail handleUnexpected(Exception ex) {
        log.error("Unexpected error", ex);
        return ErrorCode.INTERNAL_ERROR.problem(HttpStatus.INTERNAL_SERVER_ERROR);
    }

    /** Niepoprawne pola żądania: {@code fields} mówi które, np. „students[2].lastName”. */
    @Override
    protected @Nullable ResponseEntity<Object> handleMethodArgumentNotValid(
            MethodArgumentNotValidException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        ProblemDetail problem = ErrorCode.VALIDATION_FAILED.problem(status);
        problem.setProperty("fields",
                ex.getBindingResult().getFieldErrors().stream().map(FieldError::getField).distinct().sorted().toList());
        return super.handleExceptionInternal(ex, problem, headers, status, request);
    }

    /** Pozostałe błędy Springa: do jego odpowiedzi dochodzi kod wynikający ze statusu. */
    @Override
    protected @Nullable ResponseEntity<Object> handleExceptionInternal(
            Exception ex, @Nullable Object body, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        ResponseEntity<Object> response = super.handleExceptionInternal(ex, body, headers, status, request);
        if (response != null && response.getBody() instanceof ProblemDetail problem) {
            (ex instanceof HandlerMethodValidationException ? ErrorCode.VALIDATION_FAILED : codeFor(status)).addTo(problem);
        }
        return response;
    }

    private static ErrorCode codeFor(HttpStatusCode status) {
        return switch (status.value()) {
            case 404 -> ErrorCode.RESOURCE_NOT_FOUND;
            case 405 -> ErrorCode.METHOD_NOT_ALLOWED;
            case 406 -> ErrorCode.NOT_ACCEPTABLE;
            case 415 -> ErrorCode.UNSUPPORTED_MEDIA_TYPE;
            default -> status.is4xxClientError() ? ErrorCode.MALFORMED_REQUEST : ErrorCode.INTERNAL_ERROR;
        };
    }
}
