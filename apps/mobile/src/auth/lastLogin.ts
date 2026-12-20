import * as SecureStore from 'expo-secure-store';

const KEY = 'tokstudiow.lastLogin';

/**
 * Ostatnio użyty login – po wylogowaniu lub wygaśnięciu sesji pole jest już wypełnione
 * i wystarczy wpisać hasło. Hasła nie zapisujemy nigdy.
 */
export const lastLogin = {
    get: () => SecureStore.getItemAsync(KEY).catch(() => null),
    set: (login: string) => SecureStore.setItemAsync(KEY, login).catch(() => undefined),
};
