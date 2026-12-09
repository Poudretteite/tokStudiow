package pl.tokstudiow.api.university;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CourseComponentRepository extends JpaRepository<CourseComponent, UUID> {

    /** Edycja i usuwanie przedmiotu – czeka na trwające tworzenie grup jego zajęć. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from CourseComponent c where c.course.id = :courseId")
    List<CourseComponent> lockByCourseId(@Param("courseId") UUID courseId);

    /** Tworzenie grupy – forma zajęć nie zniknie ani nie zmieni skali ocen w trakcie. */
    @Lock(LockModeType.PESSIMISTIC_READ)
    @Query("select c from CourseComponent c where c.id = :id")
    Optional<CourseComponent> findByIdForShare(@Param("id") UUID id);
}
