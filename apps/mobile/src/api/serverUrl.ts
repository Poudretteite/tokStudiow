import type { FetchFn } from './session';

/**
 * Adres serwera wpisany w ukrytym ustawieniu aplikacji. Moduł nie zależy od React Native,
 * więc da się go testować; zapis adresu jest w server.ts.
 */

const ADDRESS = /^(https?):\/\/([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?|\[[0-9a-f:]+\])(?::(\d{1,5}))?\/?$/i;

/**
 * Adres w postaci „http://host:port” albo null, gdy wpis nie jest adresem serwera.
 * Bez schematu przyjmowane jest http:// (adres komputera w sieci lokalnej, np. 192.168.1.20:8081).
 */
export function normalizeServerUrl(input: string): string | null {
    let text = input.trim();
    if (!text) {
        return null;
    }
    if (!/^[a-z]+:\/\//i.test(text)) {
        text = `http://${text}`;
    }
    const match = ADDRESS.exec(text);
    if (!match) {
        return null;
    }
    const [, scheme, host, port] = match;
    if (port !== undefined && (Number(port) < 1 || Number(port) > 65535)) {
        return null;
    }
    return `${scheme.toLowerCase()}://${host.toLowerCase()}${port ? `:${port}` : ''}`;
}

/** ok – pod adresem odpowiada API tokStudiow; notApi – odpowiada coś innego; unreachable – brak odpowiedzi. */
export type ServerCheck = 'ok' | 'notApi' | 'unreachable';

/**
 * Sprawdzenie adresu przed zapisem: /api/me bez tokenu to w API tokStudiow odpowiedź 401
 * z treścią JSON. Inna odpowiedź oznacza inne urządzenie lub stronę pod tym adresem.
 */
export async function checkServer(url: string, fetchFn: FetchFn = fetch, timeoutMs = 5000): Promise<ServerCheck> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const response = await fetchFn(`${url}/api/me`, { signal: controller.signal });
        const json = (response.headers.get('Content-Type') ?? '').includes('json');
        return response.status === 401 && json ? 'ok' : 'notApi';
    } catch {
        return 'unreachable';
    } finally {
        clearTimeout(timer);
    }
}

export const SERVER_CHECK_MESSAGES: Record<Exclude<ServerCheck, 'ok'>, string> = {
    notApi: 'Pod tym adresem działa inna usługa niż tokStudiow.',
    unreachable: 'Serwer nie odpowiada. Sprawdź adres i to, czy telefon ma dostęp do tej sieci.',
};
