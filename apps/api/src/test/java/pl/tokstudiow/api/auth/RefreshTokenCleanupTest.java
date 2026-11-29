package pl.tokstudiow.api.auth;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import pl.tokstudiow.api.IntegrationTest;
import pl.tokstudiow.api.user.Role;
import pl.tokstudiow.api.user.User;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;

import static org.assertj.core.api.Assertions.assertThat;

class RefreshTokenCleanupTest extends IntegrationTest {

    @Autowired private RefreshTokenService refreshTokens;

    @Test
    void removesOnlyTokensExpiredLongerThanRetention() {
        User anna = createUser("Anna", "Nowak", "anna@test.pl", Role.STUDENT);
        Instant now = Instant.now();
        insertToken(anna, "old", now.minus(2, ChronoUnit.DAYS));
        insertToken(anna, "just-expired", now.minus(1, ChronoUnit.HOURS));
        refreshTokens.issue(anna);

        assertThat(refreshTokens.removeExpired()).isEqualTo(1);
        assertThat(jdbc.sql("SELECT count(*) FROM refresh_tokens").query(Long.class).single()).isEqualTo(2);
        assertThat(jdbc.sql("SELECT count(*) FROM refresh_tokens WHERE token_hash = :hash")
                .param("hash", RefreshTokenService.hash("old"))
                .query(Long.class).single()).isZero();
    }

    private void insertToken(User user, String rawToken, Instant expiresAt) {
        jdbc.sql("INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (:user, :hash, :expires)")
                .param("user", user.getId())
                .param("hash", RefreshTokenService.hash(rawToken))
                .param("expires", OffsetDateTime.ofInstant(expiresAt, ZoneOffset.UTC))
                .update();
    }
}
