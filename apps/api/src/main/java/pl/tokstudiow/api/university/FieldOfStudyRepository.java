package pl.tokstudiow.api.university;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface FieldOfStudyRepository extends JpaRepository<FieldOfStudy, UUID> {

    List<FieldOfStudy> findByFacultyIdOrderByNameAscLevelAscModeAsc(UUID facultyId);

    boolean existsByFacultyIdAndNameIgnoreCaseAndLevelAndMode(
            UUID facultyId, String name, StudyLevel level, StudyMode mode);

    boolean existsByFacultyIdAndNameIgnoreCaseAndLevelAndModeAndIdNot(
            UUID facultyId, String name, StudyLevel level, StudyMode mode, UUID id);

    /** Edycja i usuwanie kierunku – czeka na trwające dodawanie przedmiotów do niego. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select f from FieldOfStudy f where f.id = :id")
    Optional<FieldOfStudy> findByIdForUpdate(@Param("id") UUID id);

    /** Dodawanie przedmiotu – kierunek nie skróci się ani nie zniknie w trakcie. */
    @Lock(LockModeType.PESSIMISTIC_READ)
    @Query("select f from FieldOfStudy f where f.id = :id")
    Optional<FieldOfStudy> findByIdForShare(@Param("id") UUID id);
}
