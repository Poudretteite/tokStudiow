import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { normalizeServerUrl } from './serverUrl';

/**
 * Adres API (bez końcowego /). Domyślny trafia do aplikacji przy budowie (EXPO_PUBLIC_API_URL);
 * bez niego – frontend z Dockera: emulator Androida widzi komputer pod 10.0.2.2, symulator iOS pod localhost.
 * Adres wpisany w ukrytym ustawieniu (przytrzymanie nazwy aplikacji na ekranie logowania)
 * ma pierwszeństwo – po zmianie sieci nie trzeba budować aplikacji od nowa.
 */
const fallback = Platform.OS === 'android' ? 'http://10.0.2.2:8081' : 'http://localhost:8081';
export const DEFAULT_API_URL = normalizeServerUrl(process.env.EXPO_PUBLIC_API_URL ?? '') ?? fallback;

const KEY = 'tokstudiow.serverUrl';
let custom: string | null = null;

/** Adres, pod który idą zapytania. */
export const apiUrl = (): string => custom ?? DEFAULT_API_URL;

/** Czy obowiązuje adres wpisany ręcznie. */
export const hasCustomServer = (): boolean => custom !== null;

/** Odczyt zapisanego adresu – przed pierwszym zapytaniem po uruchomieniu aplikacji. */
export async function loadServerUrl(): Promise<void> {
    const saved = await SecureStore.getItemAsync(KEY).catch(() => null);
    custom = saved ? normalizeServerUrl(saved) : null;
}

/** Zapis adresu; null przywraca adres domyślny. */
export async function saveServerUrl(url: string | null): Promise<void> {
    custom = url === null || url === DEFAULT_API_URL ? null : url;
    await (custom === null ? SecureStore.deleteItemAsync(KEY) : SecureStore.setItemAsync(KEY, custom)).catch(() => undefined);
}
