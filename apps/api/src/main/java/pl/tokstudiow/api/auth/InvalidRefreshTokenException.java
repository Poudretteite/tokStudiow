package pl.tokstudiow.api.auth;

import org.springframework.http.HttpStatus;
import pl.tokstudiow.api.common.ApiException;
import pl.tokstudiow.api.common.ErrorCode;

public class InvalidRefreshTokenException extends ApiException {

    public InvalidRefreshTokenException() {
        super(HttpStatus.UNAUTHORIZED, ErrorCode.INVALID_REFRESH_TOKEN);
    }
}