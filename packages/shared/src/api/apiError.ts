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

/** Tyle z odpowiedzi fetch, ile potrzeba do odczytania błędu – bez zależności od typów DOM. */
export interface ErrorResponse {
    status: number;
    statusText: string;
    json(): Promise<unknown>;
}

/**
 * Błąd z odpowiedzi API (ProblemDetail z kodem). Gdy treść nie jest JSON-em (np. strona błędu nginx),
 * zostaje sam status, a komunikat dobiera errorMessage().
 */
export async function apiErrorFrom(response: ErrorResponse): Promise<ApiError> {
    try {
        const body = (await response.json()) as Record<string, unknown> | null;
        return new ApiError(
            response.status,
            typeof body?.code === 'string' ? body.code : null,
            typeof body?.detail === 'string' ? body.detail : response.statusText,
            Array.isArray(body?.rows) ? (body.rows as RowError[]) : [],
            Array.isArray(body?.conflicts) ? (body.conflicts as ScheduleConflict[]) : [],
        );
    } catch {
        return new ApiError(response.status, null, response.statusText);
    }
}
