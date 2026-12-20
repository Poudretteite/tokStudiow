package pl.tokstudiow.api.studies;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.UUID;

/**
 * Przypisanie wielu nowych studentów naraz do jednego kierunku, z tym samym rokiem
 * rozpoczęcia i semestrem (np. cały nabór na pierwszy rok). Wszystko albo nic.
 */
public record CreateStudiesRequest(
        @NotEmpty @Size(max = 500) List<@NotNull UUID> studentIds,
        @NotNull UUID fieldOfStudyId,
        @NotNull @Min(2000) @Max(2100) Short startYear,
        @NotNull @Min(1) @Max(12) Short currentSemester
) {
}
