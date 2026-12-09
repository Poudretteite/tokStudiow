package pl.tokstudiow.api.grades;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

/** Import z arkusza: jedna kolumna ocen na element zaliczenia. */
public record PartialGradeImportRequest(
        @NotEmpty @Size(max = 30) List<@Valid @NotNull PartialGradeBatchRequest> columns
) {
}
