package pl.tokstudiow.api.groups;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import org.jspecify.annotations.Nullable;

import java.util.UUID;

/** Kilka grup tych samych zajęć naraz; numery nadaje system (kolejne wolne). Wszystko albo nic. */
public record CreateClassGroupsRequest(
        @NotNull UUID courseComponentId,
        @NotNull UUID academicTermId,
        @NotNull UUID lecturerId,
        @NotNull @Min(1) @Max(20) Integer count,
        @Positive @Max(500) @Nullable Short capacity
) {
}
