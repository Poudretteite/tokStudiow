import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/apiError';
import serverCodes from '../../../../apps/api/src/main/java/pl/tokstudiow/api/common/ErrorCode.java?raw';
import { ERROR_MESSAGES, codeMessage, errorMessage } from './errors';

describe('error messages', () => {
    it('translate exactly the codes the server can send', () => {
        const codes = [...serverCodes.matchAll(/^ {4}([A-Z][A-Z0-9_]+)\("/gm)].map((m) => m[1]);
        expect(codes.length).toBeGreaterThan(100);
        expect(Object.keys(ERROR_MESSAGES).sort()).toEqual(codes.sort());
    });

    it('depend on the code, not on the English description', () => {
        expect(errorMessage(new ApiError(409, 'GROUP_FULL', 'whatever'))).toBe(ERROR_MESSAGES.GROUP_FULL);
        expect(codeMessage('IMPORT_DUPLICATE_EMAIL')).toBe(ERROR_MESSAGES.IMPORT_DUPLICATE_EMAIL);
    });

    it('fall back to a general text for unknown or missing codes', () => {
        expect(errorMessage(new ApiError(400, 'CODE_FROM_THE_FUTURE', 'x'))).toBe(ERROR_MESSAGES.VALIDATION_FAILED);
        expect(errorMessage(new ApiError(404, null, 'x'))).toBe(ERROR_MESSAGES.ACCESS_DENIED);
        expect(errorMessage(new ApiError(502, null, 'Bad Gateway'))).toContain('Spróbuj ponownie');
        expect(errorMessage(new TypeError('Failed to fetch'))).toContain('Spróbuj ponownie');
        expect(errorMessage(new ApiError(400, 'toString', 'x'))).toBe(ERROR_MESSAGES.VALIDATION_FAILED);
    });
});
