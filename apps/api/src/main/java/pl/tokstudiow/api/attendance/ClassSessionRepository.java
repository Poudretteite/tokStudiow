package pl.tokstudiow.api.attendance;

import org.springframework.data.jpa.repository.Modifying;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ClassSessionRepository extends JpaRepository<ClassSession, UUID> {

    List<ClassSession> findByClassGroupIdOrderByDateAscStartTimeAsc(UUID classGroupId);

    /** Blokuje zajęcia do końca transakcji: dwa równoczesne zapisy listy nie nadpiszą się nawzajem. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from ClassSession s where s.id = :id")
    Optional<ClassSession> findByIdForUpdate(@Param("id") UUID id);

    @Modifying
    @Query("delete from ClassSession s where s.classGroup.id = :classGroupId")
    int deleteByGroup(@Param("classGroupId") UUID classGroupId);

    /** Zajęcia grup studenta w semestrze, także odwołane – do nałożenia na stały plan. */
    @Query("""
            select s from ClassSession s
            join fetch s.classGroup g
            join fetch g.courseComponent cc
            join fetch cc.course c
            join fetch g.lecturer l
            join fetch l.user
            left join fetch s.room
            where g.academicTerm.id = :termId
              and exists (select 1 from GroupEnrollment e where e.classGroup = g and e.study.student.userId = :studentId)
            order by s.date, s.startTime
            """)
    List<ClassSession> findForStudent(@Param("termId") UUID termId, @Param("studentId") UUID studentId);

    /** Zajęcia grup prowadzącego w semestrze, także odwołane – do nałożenia na stały plan. */
    @Query("""
            select s from ClassSession s
            join fetch s.classGroup g
            join fetch g.courseComponent cc
            join fetch cc.course c
            join fetch g.lecturer l
            join fetch l.user
            left join fetch s.room
            where g.academicTerm.id = :termId
              and l.userId = :lecturerId
            order by s.date, s.startTime
            """)
    List<ClassSession> findForLecturer(@Param("termId") UUID termId, @Param("lecturerId") UUID lecturerId);

    boolean existsByRoomId(UUID roomId);
}
