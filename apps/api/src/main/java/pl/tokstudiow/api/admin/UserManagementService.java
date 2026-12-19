package pl.tokstudiow.api.admin;

import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Sort;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.tokstudiow.api.audit.AuditAction;
import pl.tokstudiow.api.audit.AuditService;
import pl.tokstudiow.api.auth.PasswordPolicy;
import pl.tokstudiow.api.auth.PasswordResetResponse;
import pl.tokstudiow.api.auth.PasswordService;
import pl.tokstudiow.api.auth.RefreshTokenRepository;
import pl.tokstudiow.api.common.BusinessRuleException;
import pl.tokstudiow.api.common.ConflictException;
import pl.tokstudiow.api.common.ErrorCode;
import pl.tokstudiow.api.common.NotFoundException;
import pl.tokstudiow.api.people.DeanOfficeProfile;
import pl.tokstudiow.api.people.DeanOfficeProfileRepository;
import pl.tokstudiow.api.people.LecturerProfile;
import pl.tokstudiow.api.people.LecturerProfileRepository;
import pl.tokstudiow.api.people.StudentProfile;
import pl.tokstudiow.api.people.StudentProfileRepository;
import pl.tokstudiow.api.university.Faculty;
import pl.tokstudiow.api.university.FacultyRepository;
import pl.tokstudiow.api.user.Role;
import pl.tokstudiow.api.user.StudentEmailGenerator;
import pl.tokstudiow.api.user.User;
import pl.tokstudiow.api.user.UserRepository;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class UserManagementService {

    private static final String AUDIT_ENTITY = "user";

    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final RefreshTokenRepository refreshTokens;
    private final AuditService audit;
    private final FacultyRepository faculties;
    private final StudentProfileRepository studentProfiles;
    private final LecturerProfileRepository lecturerProfiles;
    private final DeanOfficeProfileRepository deanOfficeProfiles;
    private final StudentEmailGenerator emailGenerator;
    private final PasswordService passwords;

    public UserManagementService(UserRepository users,
                                 PasswordEncoder passwordEncoder,
                                 RefreshTokenRepository refreshTokens,
                                 AuditService audit,
                                 FacultyRepository faculties,
                                 StudentProfileRepository studentProfiles,
                                 LecturerProfileRepository lecturerProfiles,
                                 DeanOfficeProfileRepository deanOfficeProfiles,
                                 StudentEmailGenerator emailGenerator,
                                 PasswordService passwords) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.refreshTokens = refreshTokens;
        this.audit = audit;
        this.faculties = faculties;
        this.studentProfiles = studentProfiles;
        this.lecturerProfiles = lecturerProfiles;
        this.deanOfficeProfiles = deanOfficeProfiles;
        this.emailGenerator = emailGenerator;
        this.passwords = passwords;
    }

    @Transactional
    public UserResponse create(CreateUserRequest request) {
        // @Size liczy znaki, a BCrypt bajty: „ąę…” mieści się w 72 znakach, ale nie w 72 bajtach
        if (request.password().getBytes(StandardCharsets.UTF_8).length > PasswordPolicy.MAX_BYTES) {
            throw new BusinessRuleException(ErrorCode.PASSWORD_TOO_LONG);
        }

        // 1. Sprawdź wymagania profilu, zanim cokolwiek zapiszesz
        String albumNumber = null;
        Faculty faculty = null;
        String email;
        switch (request.role()) {
            case STUDENT -> {
                if (request.albumNumber() == null || request.albumNumber().isBlank()) {
                    throw new BusinessRuleException(ErrorCode.ALBUM_NUMBER_REQUIRED);
                }
                albumNumber = request.albumNumber().trim();
                if (studentProfiles.existsByAlbumNumber(albumNumber)) {
                    throw new ConflictException(ErrorCode.ALBUM_NUMBER_TAKEN);
                }
            }
            case LECTURER, DEAN_OFFICE -> {
                if (request.facultyId() == null) {
                    throw new BusinessRuleException(ErrorCode.FACULTY_REQUIRED);
                }
                faculty = faculties.findById(request.facultyId())
                        .orElseThrow(() -> new NotFoundException(ErrorCode.FACULTY_NOT_FOUND));
            }
            case ADMIN -> {
                // administrator nie ma profilu
            }
        }

        // Student dostaje adres uczelniany automatycznie; pozostałe role podają go same
        if (request.role() == Role.STUDENT) {
            email = emailGenerator.generate(request.firstName(), request.lastName(), albumNumber);
        } else if (request.email() == null || request.email().isBlank()) {
            throw new BusinessRuleException(ErrorCode.EMAIL_REQUIRED);
        } else {
            email = request.email().trim();
        }
        if (users.existsByEmailIgnoreCase(email)) {
            throw new ConflictException(ErrorCode.EMAIL_TAKEN);
        }

        // 2. Zapisz konto i profil w jednej transakcji
        User account = new User(
                request.firstName().trim(),
                request.lastName().trim(),
                email,
                passwordEncoder.encode(request.password()),
                request.role());
        account.requirePasswordChange();     // hasło zna administrator, więc jest tylko startowe
        User user = users.save(account);

        switch (request.role()) {
            case STUDENT -> studentProfiles.save(new StudentProfile(user, albumNumber, request.birthdate()));
            case LECTURER -> lecturerProfiles.save(new LecturerProfile(user, faculty, request.academicTitle()));
            case DEAN_OFFICE -> deanOfficeProfiles.save(new DeanOfficeProfile(user, faculty));
            case ADMIN -> { }
        }

        UUID facultyId = faculty == null ? null : faculty.getId();
        audit.record(AUDIT_ENTITY, user.getId(), AuditAction.CREATE, null, snapshot(user, albumNumber, facultyId));
        return UserResponse.from(user, albumNumber, facultyId);
    }

    @Transactional(readOnly = true)
    public List<UserResponse> list() {
        Map<UUID, String> albums = new HashMap<>();
        studentProfiles.findAll().forEach(p -> albums.put(p.getUserId(), p.getAlbumNumber()));

        Map<UUID, UUID> userFaculties = new HashMap<>();
        lecturerProfiles.findAll().forEach(p -> userFaculties.put(p.getUserId(), p.getFaculty().getId()));
        deanOfficeProfiles.findAll().forEach(p -> userFaculties.put(p.getUserId(), p.getFaculty().getId()));

        return users.findAll(Sort.by("lastName", "firstName")).stream()
                .map(u -> UserResponse.from(u, albums.get(u.getId()), userFaculties.get(u.getId())))
                .toList();
    }

    /** Własne hasło administrator zmienia jak każdy, podając obecne – reset służy innym kontom. */
    @Transactional
    public PasswordResetResponse resetPassword(UUID userId, UUID actingAdminId) {
        if (userId.equals(actingAdminId)) {
            throw new BusinessRuleException(ErrorCode.CANNOT_RESET_OWN_PASSWORD);
        }
        User user = users.findById(userId)
                .orElseThrow(() -> new NotFoundException(ErrorCode.USER_NOT_FOUND));
        return passwords.reset(user);
    }

    @Transactional
    public void deactivate(UUID userId, UUID actingAdminId) {
        if (userId.equals(actingAdminId)) {
            throw new BusinessRuleException(ErrorCode.CANNOT_DEACTIVATE_OWN_ACCOUNT);
        }
        User user = users.findById(userId)
                .orElseThrow(() -> new NotFoundException(ErrorCode.USER_NOT_FOUND));

        Map<String, Object> before = snapshot(user, null, null);
        user.deactivate();
        refreshTokens.revokeAllActiveForUser(userId, Instant.now());

        audit.record(AUDIT_ENTITY, userId, AuditAction.UPDATE, before, snapshot(user, null, null));
    }

    /**
     * Przywraca dostęp do konta. Hasło zostaje bez zmian, a sesje sprzed blokady nie wracają –
     * ich refresh tokeny unieważniono przy dezaktywacji. Gdy hasło mogło wyciec, administrator
     * dodatkowo je resetuje.
     */
    @Transactional
    public void activate(UUID userId, UUID actingAdminId) {
        if (userId.equals(actingAdminId)) {
            throw new BusinessRuleException(ErrorCode.CANNOT_ACTIVATE_OWN_ACCOUNT);
        }
        User user = users.findById(userId)
                .orElseThrow(() -> new NotFoundException(ErrorCode.USER_NOT_FOUND));
        if (user.isActive()) {
            return;
        }

        Map<String, Object> before = snapshot(user, null, null);
        user.activate();
        audit.record(AUDIT_ENTITY, userId, AuditAction.UPDATE, before, snapshot(user, null, null));
    }

    /** Pola zapisywane w dzienniku – jawna lista, nigdy hash hasła. */
    private static Map<String, Object> snapshot(User user, @Nullable String albumNumber, @Nullable UUID facultyId) {
        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("firstName", user.getFirstName());
        snapshot.put("lastName", user.getLastName());
        snapshot.put("email", user.getEmail());
        snapshot.put("role", user.getRole().name());
        snapshot.put("active", user.isActive());
        if (albumNumber != null) {
            snapshot.put("albumNumber", albumNumber);
        }
        if (facultyId != null) {
            snapshot.put("facultyId", facultyId.toString());
        }
        return snapshot;
    }
}
