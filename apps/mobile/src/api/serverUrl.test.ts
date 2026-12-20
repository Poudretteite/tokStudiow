import { describe, expect, it } from 'vitest';
import type { FetchFn } from './session';
import { checkServer, normalizeServerUrl } from './serverUrl';

describe('normalizeServerUrl', () => {
    it.each([
        ['192.168.68.101:8081', 'http://192.168.68.101:8081'],
        [' http://192.168.68.101:8081/ ', 'http://192.168.68.101:8081'],
        ['HTTPS://Uczelnia.Example.PL', 'https://uczelnia.example.pl'],
        ['laptop.tail1234.ts.net:8081', 'http://laptop.tail1234.ts.net:8081'],
        ['http://[fd7a:115c::1]:8081', 'http://[fd7a:115c::1]:8081'],
    ])('accepts %s', (input, expected) => {
        expect(normalizeServerUrl(input)).toBe(expected);
    });

    it.each(['', '   ', 'ftp://serwer', 'http://serwer/api', 'http://serwer:0', 'http://serwer:70000', 'http://a b', 'http://user@serwer'])(
        'rejects %j',
        (input) => {
            expect(normalizeServerUrl(input)).toBeNull();
        },
    );
});

const respond = (status: number, contentType: string): FetchFn => async () =>
    new Response('{}', { status, headers: { 'Content-Type': contentType } });

describe('checkServer', () => {
    it('recognises the tokStudiow API by its 401 JSON answer for /api/me', async () => {
        expect(await checkServer('http://serwer', respond(401, 'application/json'))).toBe('ok');
    });

    it('reports another service at the address', async () => {
        expect(await checkServer('http://serwer', respond(200, 'text/html'))).toBe('notApi');
        expect(await checkServer('http://serwer', respond(401, 'text/html'))).toBe('notApi');
    });

    it('reports an unreachable or silent server', async () => {
        const failing: FetchFn = async () => {
            throw new TypeError('Network request failed');
        };
        const hanging: FetchFn = (_url, init) =>
            new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))));
        expect(await checkServer('http://serwer', failing)).toBe('unreachable');
        expect(await checkServer('http://serwer', hanging, 10)).toBe('unreachable');
    });
});
