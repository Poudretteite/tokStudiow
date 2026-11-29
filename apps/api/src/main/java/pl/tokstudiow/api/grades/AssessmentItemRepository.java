package pl.tokstudiow.api.grades;

import org.springframework.data.jpa.repository.Modifying;
import org.jspecify.annotations.Nullable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public interface AssessmentItemRepository extends JpaRepository<AssessmentItem, UUID> {

    List<AssessmentItem> findByClassGroupIdOrderByOrderIndex(UUID classGroupId);

    long countByClassGroupId(UUID classGroupId);

    @Query("select sum(a.weightPercent) from AssessmentItem a where a.classGroup.id = :classGroupId")
    @Nullable BigDecimal sumWeights(@Param("classGroupId") UUID classGroupId);

    @Query("select coalesce(max(a.orderIndex), 0) from AssessmentItem a where a.classGroup.id = :classGroupId")
    short maxOrderIndex(@Param("classGroupId") UUID classGroupId);

    @Modifying
    @Query("delete from AssessmentItem a where a.classGroup.id = :classGroupId")
    int deleteByGroup(@Param("classGroupId") UUID classGroupId);
}
