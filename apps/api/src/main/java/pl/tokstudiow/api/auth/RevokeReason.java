package pl.tokstudiow.api.auth;

/** Dlaczego refresh token przestał działać – od tego zależy, czy jego ponowne użycie to kradzież. */
public enum RevokeReason {
    /** Wymieniony na nowy przy odświeżeniu. */
    ROTATED,
    /** Zastąpiony, bo klient ponowił odświeżenie tym samym tokenem w krótkim czasie. */
    SUPERSEDED,
    /** Wylogowanie, zmiana lub reset hasła, blokada konta, wykryta kradzież. */
    REVOKED;

    /** Token wymieniony przy odświeżeniu – ktoś go już raz użył. */
    boolean isReplacement() {
        return this == ROTATED || this == SUPERSEDED;
    }
}
