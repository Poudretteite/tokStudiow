import type { RowError, ScheduleConflict } from './types';

/** Błąd odpowiedzi API, wspólny dla webu i aplikacji mobilnej; polski komunikat daje errorMessage() z i18n/errors. */
export class ApiError extends Error {
    readonly status: number;
    /** stały kod błędu z serwera; null, gdy odpowiedź nie pochodzi z API (np. błąd nginx) */
    readonly code: string | null;
    /** błędy poszczególnych wierszy przy operacjach na wielu rekordach (np. imporcie) */
    readonly rows: RowError[];
    /** kolizje terminu w planie zajęć (409 SCHEDULE_CONFLICT) */
    readonly conflicts: ScheduleConflict[];

    constructor(
        status: number,
        code: string | null,
        detail: string,
        rows: RowError[] = [],
        conflicts: ScheduleConflict[] = [],
    ) {
        super(detail);
        this.status = status;
        this.code = code;
        this.rows = rows;
        this.conflicts = conflicts;
    }
}
