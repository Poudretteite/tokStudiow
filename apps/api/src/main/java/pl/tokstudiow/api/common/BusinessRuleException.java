package pl.tokstudiow.api.common;

import org.springframework.http.HttpStatus;

public class BusinessRuleException extends ApiException {

    public BusinessRuleException(ErrorCode code) {
        super(HttpStatus.BAD_REQUEST, code);
    }
}
