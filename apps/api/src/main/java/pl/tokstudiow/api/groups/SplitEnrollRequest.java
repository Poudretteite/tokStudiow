package pl.tokstudiow.api.groups;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.UUID;

/**
 * Zapis do kilku grup naraz (np. równy podział rocznika między grupy laboratoryjne).
 * Wszystko albo nic: jeden konflikt lub brak miejsca cofa cały podział.
 */
public record SplitEnrollRequest(@NotEmpty @Size(max = 20) List<@NotNull @Valid Part> parts) {

    public record Part(@NotNull UUID groupId, @NotEmpty @Size(max = 500) List<@NotNull UUID> studyIds) {
    }
}
