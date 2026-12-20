import { ApiError, apiErrorFrom } from '@tokstudiow/shared/api/apiError';
import { loginErrorMessage } from '@tokstudiow/shared/lib/loginError';

/**
 * Sesja aplikacji mobilnej. API bez nagłówka X-Client: web oddaje refresh token w treści odpowiedzi
 * (nie w ciasteczku), więc aplikacja trzyma go sama – w zaszyfrowanym magazynie systemu (SecureStore).
 * Token dostępu (15 min) żyje tylko w pamięci.
 *
 * Moduł nie zależy od React Native: magazyn i fetch są wstrzykiwane, dzięki czemu da się go testować.
 */

/** Miejsce na refresh token; w aplikacji – SecureStore, w testach – zwykła zmienna. */
export interface TokenStorage {
    get(): Promise<string | null>;
    set(token: string | null): Promise<void>;
}

export type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

/** Wynik odświeżenia: offline to brak połączenia – refresh token zostaje, sesja może jeszcze wrócić. */
export type RefreshResult = 'ok' | 'invalid' | 'offline';

/** Brak połączenia z serwerem (np. telefon poza siecią albo zły adres API). */
export class OfflineError extends Error {
    constructor() {
        super('Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.');
        this.name = 'OfflineError';
    }
}

interface Tokens {
    accessToken: string;
    refreshToken: string | null;
}

export interface SessionOptions {
    /** adres API; funkcja – gdy adres może się zmienić w trakcie działania aplikacji */
    baseUrl: string | (() => string);
    storage: TokenStorage;
    fetchFn?: FetchFn;
    /** po tym czasie bez odpowiedzi zapytanie kończy się jak brak połączenia */
    timeoutMs?: number;
}

export function createSession({ baseUrl, storage, fetchFn = fetch, timeoutMs = 15000 }: SessionOptions) {
    let accessToken: string | null = null;
    let refreshInFlight: Promise<RefreshResult> | null = null;
    let onExpired: (() => void) | null = null;

    /**
     * Słaby zasięg potrafi zawiesić połączenie na minuty – limit czasu zamienia je w zwykły brak sieci,
     * po którym aplikacja pokazuje zapisane dane i może spróbować ponownie.
     */
    async function send(path: string, init: RequestInit = {}): Promise<Response> {
        const base = typeof baseUrl === 'function' ? baseUrl() : baseUrl;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            return await fetchFn(base + path, { ...init, signal: init.signal ?? controller.signal });
        } catch {
            throw new OfflineError();
        } finally {
            clearTimeout(timer);
        }
    }

    async function keep(tokens: Tokens) {
        accessToken = tokens.accessToken;
        await storage.set(tokens.refreshToken);
    }

    async function forget() {
        accessToken = null;
        await storage.set(null);
    }

    /**
     * Nowa para tokenów z zapisanego refresh tokenu. Serwer rotuje refresh tokeny i dwa równoległe
     * odświeżenia tym samym tokenem uznałby za kradzież – stąd jedno odświeżanie naraz.
     */
    function refresh(): Promise<RefreshResult> {
        refreshInFlight ??= (async (): Promise<RefreshResult> => {
            const refreshToken = await storage.get();
            if (!refreshToken) {
                accessToken = null;
                return 'invalid';
            }
            let response: Response;
            try {
                response = await send('/api/auth/refresh', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ refreshToken }),
                });
            } catch {
                return 'offline';
            }
            if (response.status === 400 || response.status === 401) {
                await forget();
                return 'invalid';
            }
            if (!response.ok) {
                // błąd serwera lub proxy – token może być nadal ważny
                return 'offline';
            }
            await keep(await response.json());
            return 'ok';
        })().finally(() => {
            refreshInFlight = null;
        });
        return refreshInFlight;
    }

    const api = {
        /** Wywoływane, gdy sesji nie da się odnowić – interfejs wraca do logowania. */
        setExpiredHandler(handler: (() => void) | null) {
            onExpired = handler;
        },

        /** Odtworzenie sesji po uruchomieniu aplikacji. */
        restore: refresh,

        async login(email: string, password: string): Promise<void> {
            const response = await send('/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password }),
            });
            if (!response.ok) {
                throw new Error(loginErrorMessage(response.status, response.headers.get('Retry-After')));
            }
            await keep(await response.json());
        },

        /** Wylogowanie także na serwerze; lokalnie sesja znika nawet bez połączenia. */
        async logout(): Promise<void> {
            const refreshToken = await storage.get();
            await forget();
            if (refreshToken) {
                await send('/api/auth/logout', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ refreshToken }),
                }).catch(() => undefined);
            }
        },

        /**
         * Zmiana własnego hasła (także startowego). Serwer kończy pozostałe sesje konta i oddaje
         * nową parę tokenów dla tego urządzenia – stary refresh token przestaje działać.
         */
        async changePassword(currentPassword: string, newPassword: string): Promise<void> {
            const tokens = await api.request<Tokens>('/api/auth/password', {
                method: 'POST',
                body: JSON.stringify({ currentPassword, newPassword }),
            });
            await keep(tokens);
        },

        /** Zapytanie do API z tokenem; po 401 jedno odświeżenie i powtórka. */
        async request<T>(path: string, init: RequestInit = {}): Promise<T> {
            const attempt = () => {
                const headers = new Headers(init.headers);
                if (accessToken) {
                    headers.set('Authorization', `Bearer ${accessToken}`);
                }
                if (init.body && !headers.has('Content-Type')) {
                    headers.set('Content-Type', 'application/json');
                }
                return send(path, { ...init, headers });
            };

            let response = await attempt();
            if (response.status === 401) {
                const result = await refresh();
                if (result === 'offline') {
                    throw new OfflineError();
                }
                if (result === 'ok') {
                    response = await attempt();
                }
                if (response.status === 401) {
                    onExpired?.();
                }
            }
            if (!response.ok) {
                throw await apiErrorFrom(response);
            }
            if (response.status === 204) {
                return undefined as T;
            }
            return (await response.json()) as T;
        },
    };
    return api;
}

export type Session = ReturnType<typeof createSession>;

export { ApiError };
