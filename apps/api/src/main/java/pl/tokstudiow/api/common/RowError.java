package pl.tokstudiow.api.common;

/**
 * Błąd jednego wiersza w operacji na wielu rekordach (np. imporcie studentów).
 *
 * @param row   numer wiersza w żądaniu, od 1
 * @param field pole, którego dotyczy błąd
 * @param code  stały kod błędu; {@code message} to jego angielski opis
 */
public record RowError(int row, String field, ErrorCode code, String message) {

    public RowError(int row, String field, ErrorCode code) {
        this(row, field, code, code.detail());
    }
}
