package pl.tokstudiow.api.common;

import org.springframework.http.HttpStatus;

public class NotFoundException extends ApiException {

    public NotFoundException(ErrorCode code) {
        super(HttpStatus.NOT_FOUND, code);
    }
}
