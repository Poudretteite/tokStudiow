package pl.tokstudiow.api.common;

import org.springframework.http.HttpStatus;

public class ConflictException extends ApiException {

    public ConflictException(ErrorCode code) {
        super(HttpStatus.CONFLICT, code);
    }
}
