import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { createSession, type TokenStorage } from './session';

/**
 * Adres API (bez końcowego /). Domyślnie frontend z Dockera (nginx przekazuje /api do API):
 * emulator Androida widzi komputer pod 10.0.2.2, symulator iOS – pod localhost.
 * Telefon w tej samej sieci Wi-Fi potrzebuje adresu komputera – zob. apps/mobile/.env.example.
 */
const defaultUrl = Platform.OS === 'android' ? 'http://10.0.2.2:8081' : 'http://localhost:8081';
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? defaultUrl).replace(/\/+$/, '');

const REFRESH_KEY = 'tokstudiow.refreshToken';
// te same opcje przy zapisie, odczycie i usuwaniu – na iOS są częścią klucza w Keychain
const OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

/** Refresh token w Keychain (iOS) / Keystore (Android), dostępny tylko na tym urządzeniu. */
const secureStorage: TokenStorage = {
    get: () => SecureStore.getItemAsync(REFRESH_KEY, OPTIONS),
    set: (token) =>
        token === null
            ? SecureStore.deleteItemAsync(REFRESH_KEY, OPTIONS)
            : SecureStore.setItemAsync(REFRESH_KEY, token, OPTIONS),
};

export const session = createSession({ baseUrl: API_URL, storage: secureStorage });

export { ApiError, OfflineError } from './session';
