package pl.tokstudiow.api.auth;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.tokstudiow.api.user.User;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.UUID;

@Service
public class RefreshTokenService {

    private static final Logger log = LoggerFactory.getLogger(RefreshTokenService.class);
    private static final SecureRandom RANDOM = new SecureRandom();

    /**
     * Zapas po wygaśnięciu: przez dobę ponowne użycie starego tokenu nadal wykryje kradzież
     * i zakończy sesję. Później i tak jest bezużyteczny, więc wiersz można usunąć.
     */
    static final Duration RETENTION_AFTER_EXPIRY = Duration.ofDays(1);

    private final RefreshTokenRepository tokens;
    private final JwtProperties properties;
    private final Clock clock;
    private final JdbcClient jdbc;

    public RefreshTokenService(RefreshTokenRepository tokens, JwtProperties properties, Clock clock, JdbcClient jdbc) {
        this.tokens = tokens;
        this.properties = properties;
        this.clock = clock;
        this.jdbc = jdbc;
    }

    /** Wynik odświeżenia: właściciel tokenu i sesja (rodzina), w której wydać następny. */
    public record Rotation(User user, UUID familyId) {
    }

    /** Token nowej sesji – po zalogowaniu albo po zmianie hasła. */
    @Transactional
    public String issue(User user) {
        return issue(user, UUID.randomUUID());
    }

    /** Kolejny token w tej samej sesji (po odświeżeniu). */
    @Transactional
    public String issue(User user, UUID familyId) {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);

        tokens.save(new RefreshToken(user, familyId, hash(rawToken), clock.instant().plus(properties.refreshTokenTtl())));
        return rawToken;
    }

    /**
     * Zużywa refresh token (rotacja) i zwraca jego właściciela oraz sesję, w której wydać następny token.
     * <ul>
     *   <li>Token wymieniony przed chwilą (do {@code app.jwt.refresh-reuse-grace}) można użyć jeszcze raz,
     *       jeśli sesja trwa: klient mógł nie dostać odpowiedzi (zerwane połączenie w telefonie).
     *       Wydany wtedy token zastępuje poprzedni – w sesji zawsze działa najwyżej jeden.</li>
     *   <li>Token wymieniony dawniej to sygnał kradzieży: kończy całą tę sesję (rodzinę tokenów),
     *       ale nie inne urządzenia użytkownika.</li>
     *   <li>Token unieważniony przez wylogowanie, zmianę hasła albo blokadę konta jest po prostu nieważny –
     *       telefon z takim tokenem nie wyloguje urządzenia, na którym zmieniono hasło.</li>
     * </ul>
     * Operacje na jednej sesji wykonują się po kolei (blokada rodziny), więc równoczesne odświeżenia
     * nie zostawią dwóch ważnych tokenów.
     */
    @Transactional(noRollbackFor = InvalidRefreshTokenException.class)
    public Rotation consume(String rawToken) {
        String tokenHash = hash(rawToken);
        UUID familyId = tokens.findFamilyIdByTokenHash(tokenHash).orElseThrow(InvalidRefreshTokenException::new);
        lockFamily(familyId);
        // wczytany dopiero po blokadzie, więc widzi zmiany z odświeżenia, na które czekał
        RefreshToken token = tokens.findByTokenHash(tokenHash).orElseThrow(InvalidRefreshTokenException::new);
        User user = token.getUser();
        Instant now = clock.instant();

        if (token.isRevoked()) {
            RevokeReason reason = token.getRevokeReason();
            if (reason == null || !reason.isReplacement()) {
                throw new InvalidRefreshTokenException();
            }
            boolean withinGrace = token.getRevokedAt().plus(properties.refreshReuseGrace()).isAfter(now);
            if (withinGrace && user.isActive() && tokens.existsActiveInFamily(familyId)) {
                tokens.revokeActiveInFamily(familyId, now, RevokeReason.SUPERSEDED);
                return new Rotation(user, familyId);
            }
            log.warn("Reuse of rotated refresh token for user {} – ending session {}", user.getId(), familyId);
            tokens.revokeActiveInFamily(familyId, now, RevokeReason.REVOKED);
            throw new InvalidRefreshTokenException();
        }
        if (token.isExpired(now) || !user.isActive()) {
            throw new InvalidRefreshTokenException();
        }

        token.revoke(now, RevokeReason.ROTATED);
        return new Rotation(user, familyId);
    }

    /** Wylogowanie kończy całą sesję tego urządzenia, także gdy klient podał token sprzed chwili. */
    @Transactional
    public void revoke(String rawToken) {
        tokens.findFamilyIdByTokenHash(hash(rawToken)).ifPresent(familyId -> {
            lockFamily(familyId);
            tokens.revokeActiveInFamily(familyId, clock.instant(), RevokeReason.REVOKED);
        });
    }

    /** Blokada sesji do końca transakcji (blokada doradcza PostgreSQL – nie wymaga wiersza). */
    private void lockFamily(UUID familyId) {
        jdbc.sql("SELECT 1 FROM (SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))) AS lock")
                .param("key", "refresh-family:" + familyId)
                .query(Integer.class)
                .single();
    }

    /** Co noc usuwa wygasłe tokeny – tabela nie rośnie z każdym odświeżeniem sesji. */
    @Scheduled(cron = "0 41 3 * * *")
    @Transactional
    public int removeExpired() {
        int removed = tokens.deleteExpiredBefore(clock.instant().minus(RETENTION_AFTER_EXPIRY));
        if (removed > 0) {
            log.info("Removed {} expired refresh tokens", removed);
        }
        return removed;
    }

    static String hash(String rawToken) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(rawToken.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 not available", e);
        }
    }
}