package pl.tokstudiow.api.university;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface RoomRepository extends JpaRepository<Room, UUID> {

    List<Room> findAllByOrderByBuildingAscNumberAsc();

    boolean existsByBuildingIgnoreCaseAndNumberIgnoreCase(String building, String number);

    boolean existsByBuildingIgnoreCaseAndNumberIgnoreCaseAndIdNot(String building, String number, UUID id);

    /** Edycja i usuwanie sali – czeka na trwające dodawanie zajęć w tej sali. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from Room r where r.id = :id")
    Optional<Room> findByIdForUpdate(@Param("id") UUID id);

    /** Dodawanie zajęć do planu – pojemność sali nie zmieni się, zanim termin zostanie zapisany. */
    @Lock(LockModeType.PESSIMISTIC_READ)
    @Query("select r from Room r where r.id = :id")
    Optional<Room> findByIdForShare(@Param("id") UUID id);
}
