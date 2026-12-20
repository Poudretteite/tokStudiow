/**
 * Krótka informacja nad danymi, których nie udało się odświeżyć – aplikacja pokazuje wtedy to,
 * co zapisała przy ostatnim połączeniu, i mówi z kiedy to jest. Bez zależności od React Native (testy).
 */

/** „20.12, 14:05”; data z innego roku – z rokiem. */
export function formatSyncTime(timestamp: number, now: number = Date.now()): string {
    const d = new Date(timestamp);
    const day = `${d.getDate()}.${String(d.getMonth() + 1).padStart(2, '0')}`;
    const year = d.getFullYear() === new Date(now).getFullYear() ? '' : `.${d.getFullYear()}`;
    const time = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
    return `${day}${year}, ${time}`;
}

/**
 * Tekst notki albo null, gdy dane są aktualne (ostatnie odświeżenie się udało).
 * offline – brak sieci; inaczej serwer odpowiedział błędem, a na ekranie zostają poprzednie dane.
 */
export function staleNote(failed: boolean, offline: boolean, updatedAt: number, now: number = Date.now()): string | null {
    if (!failed || updatedAt === 0) {
        return null;
    }
    const when = formatSyncTime(updatedAt, now);
    return offline
        ? `Brak połączenia – dane zapisane ${when}. Pociągnij w dół, aby odświeżyć.`
        : `Nie udało się odświeżyć – dane z ${when}.`;
}
