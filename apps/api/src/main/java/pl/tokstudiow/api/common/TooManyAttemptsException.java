package pl.tokstudiow.api.common;

import org.springframework.http.HttpStatus;

import java.time.Duration;

/** Za dużo nieudanych prób – kolejne są odrzucane bez sprawdzania hasła aż do końca blokady. */
public class TooManyAttemptsException extends ApiException {

    private final Duration retryAfter;

    public TooManyAttemptsException(Duration retryAfter) {
        super(HttpStatus.TOO_MANY_REQUESTS, ErrorCode.TOO_MANY_ATTEMPTS);
        this.retryAfter = retryAfter;
    }

    public Duration getRetryAfter() {
        return retryAfter;
    }
}
