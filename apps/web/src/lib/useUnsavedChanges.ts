import { createContext, useContext, useEffect, useId } from 'react';

/** Zgłoszenie z ekranu: czy ma wpisane, niezapisane dane (klucz – identyfikator ekranu). */
export type ReportUnsaved = (id: string, dirty: boolean) => void;

export const UnsavedChangesContext = createContext<ReportUnsaved>(() => undefined);

/**
 * Ekran z formularzem zgłasza niezapisane dane (oceny, lista obecności). Jeden wspólny strażnik
 * (UnsavedChangesGuard) pyta wtedy przed przejściem na inną stronę i przed zamknięciem karty –
 * React Router pozwala tylko na jedną blokadę nawigacji naraz, a zakładki grupy są zamontowane razem.
 */
export function useUnsavedChanges(dirty: boolean) {
    const report = useContext(UnsavedChangesContext);
    const id = useId();
    useEffect(() => {
        report(id, dirty);
        return () => report(id, false);
    }, [report, id, dirty]);
}
