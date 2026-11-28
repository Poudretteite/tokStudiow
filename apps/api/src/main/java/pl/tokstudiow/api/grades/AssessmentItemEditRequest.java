package pl.tokstudiow.api.grades;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.jspecify.annotations.Nullable;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Poprawka elementu zaliczenia. Rodzaju oceniania (ocena albo zal/nzal) nie da się zmienić,
 * bo zależą od niego wpisane oceny – element bez ocen można usunąć i dodać na nowo.
 *
 * @param weightPercent waga – wymagana dla ocen, pomijana dla zal/nzal
 */
public record AssessmentItemEditRequest(
        @NotBlank @Size(max = 100) String name,
        @DecimalMin("0") @DecimalMax("100.00") @Digits(integer = 3, fraction = 2) @Nullable BigDecimal weightPercent,
        @Nullable LocalDate plannedDate
) {
}
