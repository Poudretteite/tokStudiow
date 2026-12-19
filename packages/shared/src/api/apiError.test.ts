import { describe, expect, it } from 'vitest';
import { apiErrorFrom } from './apiError';

function response(status: number, body: unknown, statusText = 'Bad Request') {
    return {
        status,
        statusText,
        json: () => (body instanceof Error ? Promise.reject(body) : Promise.resolve(body)),
    };
}

describe('apiErrorFrom', () => {
    it('reads code, detail, rows and conflicts from a ProblemDetail', async () => {
        const rows = [{ row: 2, field: 'email', code: 'EMAIL_TAKEN', message: 'taken' }];
        const error = await apiErrorFrom(
            response(409, { code: 'EMAIL_TAKEN', detail: 'Adres zajęty', rows, conflicts: [] }),
        );
        expect(error.status).toBe(409);
        expect(error.code).toBe('EMAIL_TAKEN');
        expect(error.message).toBe('Adres zajęty');
        expect(error.rows).toEqual(rows);
        expect(error.conflicts).toEqual([]);
    });

    it('keeps only the status when the body is not JSON (e.g. an nginx error page)', async () => {
        const error = await apiErrorFrom(response(502, new SyntaxError('not json'), 'Bad Gateway'));
        expect(error.status).toBe(502);
        expect(error.code).toBeNull();
        expect(error.message).toBe('Bad Gateway');
        expect(error.rows).toEqual([]);
    });

    it('ignores fields of the wrong type', async () => {
        const error = await apiErrorFrom(response(400, { code: 42, detail: null, rows: 'x' }));
        expect(error.code).toBeNull();
        expect(error.message).toBe('Bad Request');
        expect(error.rows).toEqual([]);
    });
});
