package pl.tokstudiow.api.auth;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface RefreshTokenRepository extends JpaRepository<RefreshToken, UUID> {

    Optional<RefreshToken> findByTokenHash(String tokenHash);

    /** Sama rodzina tokenu, bez wczytywania encji – potrzebna, zanim weźmiemy blokadę rodziny. */
    @Query("select t.familyId from RefreshToken t where t.tokenHash = :tokenHash")
    Optional<UUID> findFamilyIdByTokenHash(@Param("tokenHash") String tokenHash);

    @Query("select count(t) > 0 from RefreshToken t where t.familyId = :familyId and t.revokedAt is null")
    boolean existsActiveInFamily(@Param("familyId") UUID familyId);

    /** Wylogowanie, zmiana lub reset hasła, blokada konta: wszystkie sesje, bez podejrzenia kradzieży. */
    @Modifying
    @Query("""
            update RefreshToken t set t.revokedAt = :now, t.revokeReason = pl.tokstudiow.api.auth.RevokeReason.REVOKED
            where t.user.id = :userId and t.revokedAt is null
            """)
    int revokeAllActiveForUser(@Param("userId") UUID userId, @Param("now") Instant now);

    /** Kończy jedną sesję (jedno urządzenie). */
    @Modifying(flushAutomatically = true)
    @Query("""
            update RefreshToken t set t.revokedAt = :now, t.revokeReason = :reason
            where t.familyId = :familyId and t.revokedAt is null
            """)
    int revokeActiveInFamily(@Param("familyId") UUID familyId, @Param("now") Instant now,
                             @Param("reason") RevokeReason reason);

    @Modifying
    @Query("delete from RefreshToken t where t.expiresAt < :before")
    int deleteExpiredBefore(@Param("before") Instant before);
}
