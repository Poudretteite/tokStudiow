import { describe, expect, it, vi } from 'vitest';
import { ApiError, createSession, OfflineError, type FetchFn, type TokenStorage } from './session';

function memoryStorage(initial: string | null = null): TokenStorage & { value: string | null } {
    return {
        value: initial,
        async get() {
            return this.value;
        },
        async set(token) {
            this.value = token;
        },
    };
}

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
    return new Response(status === 204 ? null : JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json', ...headers },
    });
}

const tokens = (n: number) => ({ accessToken: `access-${n}`, refreshToken: `refresh-${n}`, tokenType: 'Bearer', expiresIn: 900 });

/** Serwer w pamięci: ważny jest tylko ostatnio wydany refresh token, tak jak przy rotacji. */
function fakeServer() {
    let issued = 0;
    let validRefresh: string | null = null;
    let validAccess: string | null = null;
    const calls: { path: string; init?: RequestInit }[] = [];
    const issue = () => {
        issued++;
        validRefresh = `refresh-${issued}`;
        validAccess = `access-${issued}`;
        return json(200, tokens(issued));
    };
    const fetchFn: FetchFn = async (url, init) => {
        const path = url.replace('http://api.test', '');
        calls.push({ path, init });
        const body = init?.body ? JSON.parse(String(init.body)) : null;
        switch (path) {
            case '/api/auth/login':
                return body.password === 'dobre-haslo' ? issue() : json(401, { code: 'INVALID_CREDENTIALS' });
            case '/api/auth/refresh':
                return body?.refreshToken === validRefresh ? issue() : json(401, { code: 'INVALID_REFRESH_TOKEN' });
            case '/api/auth/password': {
                const auth = new Headers(init?.headers).get('Authorization');
                if (auth !== `Bearer ${validAccess}`) {
                    return json(401, { code: 'UNAUTHORIZED' });
                }
                return body.currentPassword === 'dobre-haslo' ? issue() : json(400, { code: 'CURRENT_PASSWORD_INCORRECT' });
            }
            case '/api/auth/logout':
                validRefresh = null;
                return json(204, null);
            default: {
                const auth = new Headers(init?.headers).get('Authorization');
                return auth === `Bearer ${validAccess}` ? json(200, { path }) : json(401, { code: 'UNAUTHORIZED' });
            }
        }
    };
    return {
        fetchFn,
        calls,
        expireAccess: () => {
            validAccess = null;
        },
        revokeRefresh: () => {
            validRefresh = null;
        },
    };
}

describe('mobile session', () => {
    it('keeps the refresh token from the login response in storage', async () => {
        const server = fakeServer();
        const storage = memoryStorage();
        const session = createSession({ baseUrl: 'http://api.test', storage, fetchFn: server.fetchFn });

        await session.login('anna@uczelnia.pl', 'dobre-haslo');

        expect(storage.value).toBe('refresh-1');
        expect(await session.request('/api/me')).toEqual({ path: '/api/me' });
        // bez X-Client: web – inaczej serwer schowałby refresh token w ciasteczku
        expect(new Headers(server.calls[0].init?.headers).has('X-Client')).toBe(false);
    });

    it('shows the shared login message for wrong credentials', async () => {
        const session = createSession({ baseUrl: 'http://api.test', storage: memoryStorage(), fetchFn: fakeServer().fetchFn });

        await expect(session.login('anna@uczelnia.pl', 'zle')).rejects.toThrow('Nieprawidłowy adres e-mail lub hasło.');
    });

    it('refreshes once after an expired access token and repeats the request', async () => {
        const server = fakeServer();
        const storage = memoryStorage();
        const session = createSession({ baseUrl: 'http://api.test', storage, fetchFn: server.fetchFn });
        await session.login('anna@uczelnia.pl', 'dobre-haslo');
        server.expireAccess();

        expect(await session.request('/api/me/schedule')).toEqual({ path: '/api/me/schedule' });
        expect(storage.value).toBe('refresh-2');
    });

    it('sends one refresh for parallel requests, because the server rotates refresh tokens', async () => {
        const server = fakeServer();
        const session = createSession({ baseUrl: 'http://api.test', storage: memoryStorage(), fetchFn: server.fetchFn });
        await session.login('anna@uczelnia.pl', 'dobre-haslo');
        server.expireAccess();

        await Promise.all([session.request('/api/me'), session.request('/api/me/schedule'), session.request('/api/me/groups')]);

        expect(server.calls.filter((c) => c.path === '/api/auth/refresh')).toHaveLength(1);
    });

    it('restores the session from the stored token after a restart', async () => {
        const server = fakeServer();
        const storage = memoryStorage();
        await createSession({ baseUrl: 'http://api.test', storage, fetchFn: server.fetchFn }).login('anna@uczelnia.pl', 'dobre-haslo');

        const restarted = createSession({ baseUrl: 'http://api.test', storage, fetchFn: server.fetchFn });

        expect(await restarted.restore()).toBe('ok');
        expect(await restarted.request('/api/me')).toEqual({ path: '/api/me' });
    });

    it('forgets a revoked refresh token and reports the expired session', async () => {
        const server = fakeServer();
        const storage = memoryStorage();
        const session = createSession({ baseUrl: 'http://api.test', storage, fetchFn: server.fetchFn });
        const expired = vi.fn();
        session.setExpiredHandler(expired);
        await session.login('anna@uczelnia.pl', 'dobre-haslo');
        server.expireAccess();
        server.revokeRefresh();

        await expect(session.request('/api/me')).rejects.toBeInstanceOf(ApiError);
        expect(expired).toHaveBeenCalledOnce();
        expect(storage.value).toBeNull();
    });

    it('keeps the refresh token when the server cannot be reached', async () => {
        const storage = memoryStorage('refresh-7');
        const session = createSession({
            baseUrl: 'http://api.test',
            storage,
            fetchFn: () => Promise.reject(new TypeError('Network request failed')),
        });

        expect(await session.restore()).toBe('offline');
        await expect(session.request('/api/me')).rejects.toBeInstanceOf(OfflineError);
        expect(storage.value).toBe('refresh-7');
    });

    it('keeps the new tokens after a password change, so the old refresh token is not reused', async () => {
        const server = fakeServer();
        const storage = memoryStorage();
        const session = createSession({ baseUrl: 'http://api.test', storage, fetchFn: server.fetchFn });
        await session.login('anna@uczelnia.pl', 'dobre-haslo');

        await session.changePassword('dobre-haslo', 'zielony-rower-nad-wisla');

        expect(storage.value).toBe('refresh-2');
        expect(await session.request('/api/me')).toEqual({ path: '/api/me' });
    });

    it('reports a wrong current password without ending the session', async () => {
        const server = fakeServer();
        const storage = memoryStorage();
        const session = createSession({ baseUrl: 'http://api.test', storage, fetchFn: server.fetchFn });
        const expired = vi.fn();
        session.setExpiredHandler(expired);
        await session.login('anna@uczelnia.pl', 'dobre-haslo');

        await expect(session.changePassword('zle', 'zielony-rower-nad-wisla')).rejects.toMatchObject({
            code: 'CURRENT_PASSWORD_INCORRECT',
        });
        expect(expired).not.toHaveBeenCalled();
        expect(storage.value).toBe('refresh-1');
    });

    it('logs out on the server with the stored token and clears it locally', async () => {
        const server = fakeServer();
        const storage = memoryStorage();
        const session = createSession({ baseUrl: 'http://api.test', storage, fetchFn: server.fetchFn });
        await session.login('anna@uczelnia.pl', 'dobre-haslo');

        await session.logout();

        const logout = server.calls.find((c) => c.path === '/api/auth/logout');
        expect(JSON.parse(String(logout?.init?.body))).toEqual({ refreshToken: 'refresh-1' });
        expect(storage.value).toBeNull();
        expect(await session.restore()).toBe('invalid');
    });

    it('reads the server address on every request, so a changed address applies at once', async () => {
        const urls: string[] = [];
        let base = 'http://stary:8081';
        const fetchFn: FetchFn = async (url) => {
            urls.push(url);
            return json(200, tokens(1));
        };
        const session = createSession({ baseUrl: () => base, storage: memoryStorage(), fetchFn });

        await session.login('anna@uczelnia.pl', 'dobre-haslo');
        base = 'http://nowy:8081';
        await session.request('/api/me');

        expect(urls).toEqual(['http://stary:8081/api/auth/login', 'http://nowy:8081/api/me']);
    });

    it('treats a request without an answer in time as offline', async () => {
        const hanging: FetchFn = (_url, init) =>
            new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))));
        const session = createSession({ baseUrl: 'http://api.test', storage: memoryStorage(), fetchFn: hanging, timeoutMs: 10 });

        await expect(session.login('anna@uczelnia.pl', 'dobre-haslo')).rejects.toBeInstanceOf(OfflineError);
    });
});
