package pl.tokstudiow.api.announcements;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.jspecify.annotations.Nullable;

import java.util.List;
import java.util.UUID;

/**
 * To samo ogłoszenie do kilku odbiorców naraz (np. do wszystkich swoich grup) – jedno wysłanie
 * zamiast kopiowania treści. Zapis wszystko albo nic: brak prawa do jednego odbiorcy cofa całość.
 */
public record AnnouncementBatchRequest(
        @NotBlank @Size(max = 200) String title,
        @NotBlank @Size(max = 5000) String content,
        @NotEmpty @Size(max = 100) List<@NotNull @Valid Target> targets
) {
    public record Target(@NotNull TargetType targetType, @Nullable UUID targetId) {
    }
}
