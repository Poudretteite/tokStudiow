package pl.tokstudiow.api.auth;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import pl.tokstudiow.api.audit.AuditAction;
import pl.tokstudiow.api.audit.AuditService;
import pl.tokstudiow.api.common.BusinessRuleException;
import pl.tokstudiow.api.common.ConflictException;
import pl.tokstudiow.api.common.ErrorCode;
import pl.tokstudiow.api.common.NotFoundException;
import pl.tokstudiow.api.user.InitialPasswordGenerator;
import pl.tokstudiow.api.user.User;
import pl.tokstudiow.api.user.UserRepository;

import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Zmiana hasła przez użytkownika i reset hasła przez administratora lub dziekanat.
 * Każda z tych operacji kończy wszystkie inne sesje konta (unieważnia refresh tokeny)
 * i trafia do dziennika audytu – bez hasła i jego skrótu.
 */
@Service
public class PasswordService {

    private static final String AUDIT_ENTITY = "user";

    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final RefreshTokenRepository refreshTokens;
    private final RefreshTokenService refreshTokenService;
    private final TokenService tokenService;
    private final InitialPasswordGenerator passwordGenerator;
    private final AuditService audit;
    private final JwtProperties properties;
    private final Clock clock;
    private final LoginThrottle throttle;
    private final TransactionTemplate transaction;

    public PasswordService(UserRepository users,
                           PasswordEncoder passwordEncoder,
                           RefreshTokenRepository refreshTokens,
                           RefreshTokenService refreshTokenService,
                           TokenService tokenService,
                           InitialPasswordGenerator passwordGenerator,
                           AuditService audit,
                           JwtProperties properties,
                           Clock clock,
                           LoginThrottle throttle,
                           PlatformTransactionManager transactionManager) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.refreshTokens = refreshTokens;
        this.refreshTokenService = refreshTokenService;
        this.tokenService = tokenService;
        this.passwordGenerator = passwordGenerator;
        this.audit = audit;
        this.properties = properties;
        this.clock = clock;
        this.throttle = throttle;
        this.transaction = new TransactionTemplate(transactionManager);
    }

    /**
     * Użytkownik zmienia własne hasło, podając obecne. Pozostałe urządzenia zostają wylogowane,
     * a to, na którym zmieniono hasło, dostaje nowe tokeny – już bez ograniczenia „zmień hasło”.
     * <p>
     * Sprawdzenie obecnego hasła i haszowanie nowego (BCrypt, ok. 0,3 s każde) odbywają się poza
     * transakcją, żeby nie trzymać połączenia z bazą; sam zapis to krótka transakcja na końcu.
     */
    public TokenResponse changeOwn(UUID userId, ChangePasswordRequest request) {
        User user = users.findById(userId)
                .filter(User::isActive)
                .orElseThrow(() -> new NotFoundException(ErrorCode.USER_NOT_FOUND));
        String checkedHash = user.getPasswordHash();

        // skradziony token nie może służyć do zgadywania hasła – ten sam limit prób co przy logowaniu
        String throttleKey = LoginThrottle.passwordChangeKey(userId);
        throttle.checkAllowed(throttleKey);
        if (!passwordEncoder.matches(request.currentPassword(), checkedHash)) {
            throttle.recordPasswordChangeFailure(userId);
            throw new BusinessRuleException(ErrorCode.CURRENT_PASSWORD_INCORRECT);
        }
        throttle.clear(throttleKey);
        if (request.newPassword().equals(request.currentPassword())) {
            throw new BusinessRuleException(ErrorCode.PASSWORD_UNCHANGED);
        }
        ErrorCode problem = PasswordPolicy.violation(request.newPassword(), user.getEmail(),
                user.getFirstName(), user.getLastName());
        if (problem != null) {
            throw new BusinessRuleException(problem);
        }
        String newHash = passwordEncoder.encode(request.newPassword());

        return transaction.execute(status -> {
            User locked = users.findByIdForUpdate(userId)
                    .filter(User::isActive)
                    .orElseThrow(() -> new NotFoundException(ErrorCode.USER_NOT_FOUND));
            // hasło zmieniono albo zresetowano w czasie, gdy sprawdzaliśmy obecne – sprawdzenie jest nieaktualne
            if (!locked.getPasswordHash().equals(checkedHash)) {
                throw new ConflictException(ErrorCode.CONCURRENT_MODIFICATION);
            }
            Map<String, Object> before = snapshot(locked);
            Instant now = clock.instant();
            locked.changePassword(newHash, now);
            refreshTokens.revokeAllActiveForUser(userId, now);
            audit.record(AUDIT_ENTITY, userId, AuditAction.UPDATE, before,
                    withEvent(snapshot(locked), "PASSWORD_CHANGED"));

            return new TokenResponse(
                    tokenService.issueAccessToken(locked),
                    refreshTokenService.issue(locked),
                    "Bearer",
                    properties.accessTokenTtl().toSeconds());
        });
    }

    /**
     * Nowe losowe hasło startowe, które trzeba zmienić przy logowaniu. Wszystkie sesje konta
     * zostają zakończone. Uprawnienia (kto komu może zresetować) sprawdza wywołujący.
     */
    @Transactional
    public PasswordResetResponse reset(User user) {
        if (!user.isActive()) {
            throw new BusinessRuleException(ErrorCode.ACCOUNT_DEACTIVATED);
        }
        String password = passwordGenerator.generate();

        Map<String, Object> before = snapshot(user);
        user.setTemporaryPassword(passwordEncoder.encode(password));
        // reset to też sposób na odblokowanie konta po zbyt wielu nieudanych logowaniach
        throttle.clear(LoginThrottle.accountKey(user.getEmail()));
        throttle.clear(LoginThrottle.passwordChangeKey(user.getId()));
        refreshTokens.revokeAllActiveForUser(user.getId(), clock.instant());
        audit.record(AUDIT_ENTITY, user.getId(), AuditAction.UPDATE, before, withEvent(snapshot(user), "PASSWORD_RESET"));

        return new PasswordResetResponse(user.getEmail(), password);
    }

    private static Map<String, Object> snapshot(User user) {
        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("email", user.getEmail());
        snapshot.put("mustChangePassword", user.isMustChangePassword());
        return snapshot;
    }

    private static Map<String, Object> withEvent(Map<String, Object> snapshot, String event) {
        snapshot.put("event", event);
        return snapshot;
    }
}
