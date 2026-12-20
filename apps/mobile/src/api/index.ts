import * as SecureStore from 'expo-secure-store';
import { apiUrl } from './server';
import { createSession, type TokenStorage } from './session';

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

export const session = createSession({ baseUrl: apiUrl, storage: secureStorage });

export { ApiError, OfflineError } from './session';
