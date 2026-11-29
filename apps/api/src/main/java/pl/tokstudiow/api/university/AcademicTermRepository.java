package pl.tokstudiow.api.university;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AcademicTermRepository extends JpaRepository<AcademicTerm, UUID> {

    List<AcademicTerm> findAllByOrderByStartDateDesc();

    Optional<AcademicTerm> findByCurrentTermTrue();

    boolean existsByNameIgnoreCase(String name);

    @Query("""
            select count(t) > 0 from AcademicTerm t
            where t.startDate <= :endDate and t.endDate >= :startDate
            """)
    boolean existsOverlapping(@Param("startDate") LocalDate startDate, @Param("endDate") LocalDate endDate);

    @Modifying(flushAutomatically = true)
    @Query("update AcademicTerm t set t.currentTerm = false where t.currentTerm = true")
    int clearCurrent();

    boolean existsByNameIgnoreCaseAndIdNot(String name, UUID id);

    @Query("""
            select count(t) > 0 from AcademicTerm t
            where t.startDate <= :endDate and t.endDate >= :startDate and t.id <> :id
            """)
    boolean existsOverlappingOther(@Param("startDate") LocalDate startDate, @Param("endDate") LocalDate endDate,
                                   @Param("id") UUID id);

    /** Edycja i usuwanie semestru – czeka na trwające tworzenie grup w tym semestrze. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from AcademicTerm t where t.id = :id")
    Optional<AcademicTerm> findByIdForUpdate(@Param("id") UUID id);

    /** Tworzenie grupy – semestr nie zmieni dat ani nie zniknie, zanim grupa zostanie zapisana. */
    @Lock(LockModeType.PESSIMISTIC_READ)
    @Query("select t from AcademicTerm t where t.id = :id")
    Optional<AcademicTerm> findByIdForShare(@Param("id") UUID id);
}
