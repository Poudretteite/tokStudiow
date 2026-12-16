package pl.tokstudiow.api.auth;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;

/**
 * @param refreshReuseGrace jak długo po odświeżeniu stary refresh token można użyć jeszcze raz bez
 *                          podejrzenia kradzieży – na wypadek utraconej odpowiedzi (słaby zasięg w telefonie)
 */
@ConfigurationProperties(prefix = "app.jwt")
public record JwtProperties(String secret, Duration accessTokenTtl, Duration refreshTokenTtl,
                            Duration refreshReuseGrace) {

    static final Duration DEFAULT_REFRESH_REUSE_GRACE = Duration.ofSeconds(30);

    public JwtProperties {
        if (refreshReuseGrace == null) {
            refreshReuseGrace = DEFAULT_REFRESH_REUSE_GRACE;
        }
        if (refreshReuseGrace.isNegative() || refreshReuseGrace.compareTo(Duration.ofMinutes(5)) > 0) {
            throw new IllegalArgumentException("Refresh token reuse grace must be between 0 and 5 minutes");
        }
    }
}
