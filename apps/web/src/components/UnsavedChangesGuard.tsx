import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { useBeforeUnload, useBlocker } from 'react-router';
import { UnsavedChangesContext } from '../lib/useUnsavedChanges';

const QUESTION = 'Masz niezapisane zmiany. Jeśli wyjdziesz, przepadną. Wyjść mimo to?';

/**
 * Jedyna blokada nawigacji w aplikacji: gdy któryś ekran zgłosił niezapisane dane, pyta przed
 * przejściem na inną stronę (zmiana samego ?tab= nie pyta – zakładki zachowują wpisane dane)
 * oraz przed odświeżeniem lub zamknięciem karty.
 */
export function UnsavedChangesGuard({ children }: { children: ReactNode }) {
    const dirty = useRef(new Set<string>());

    const blocker = useBlocker(
        ({ currentLocation, nextLocation }) =>
            dirty.current.size > 0 && currentLocation.pathname !== nextLocation.pathname,
    );

    useEffect(() => {
        if (blocker.state === 'blocked') {
            if (window.confirm(QUESTION)) {
                blocker.proceed();
            } else {
                blocker.reset();
            }
        }
    }, [blocker]);

    useBeforeUnload((event) => {
        if (dirty.current.size > 0) {
            // przeglądarka pokaże własne pytanie; treści komunikatu nie da się już ustawić
            event.preventDefault();
        }
    });

    const report = useCallback((id: string, isDirty: boolean) => {
        if (isDirty) {
            dirty.current.add(id);
        } else {
            dirty.current.delete(id);
        }
    }, []);

    return <UnsavedChangesContext.Provider value={report}>{children}</UnsavedChangesContext.Provider>;
}
