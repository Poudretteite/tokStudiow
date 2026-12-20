import { File, Paths } from 'expo-file-system';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import type { Query } from '@tanstack/react-query';

/**
 * Dane do pracy bez internetu: ostatnie odpowiedzi API (plan, oceny, obecności, indeks, ogłoszenia)
 * zapisane w pliku w prywatnym katalogu aplikacji – innym aplikacjom niedostępnym. Plik znika przy
 * wylogowaniu i po wygaśnięciu sesji, więc na telefonie nie zostają dane poprzedniego użytkownika.
 * Refresh token nie trafia tutaj – jest osobno w SecureStore.
 */

/** Jak długo zapisane dane są przydatne (np. plan w czasie dłuższego wyjazdu). */
export const OFFLINE_MAX_AGE = 30 * 24 * 60 * 60 * 1000;

/** Zmiana kształtu danych w nowej wersji aplikacji – podbicie wersji odrzuca stary zapis. */
export const OFFLINE_CACHE_VERSION = '1';

const cacheFile = () => new File(Paths.document, 'tokstudiow-offline.json');

/** Interfejs AsyncStorage (wymagany przez persister) na jednym pliku. */
const fileStorage = {
    async getItem(): Promise<string | null> {
        const file = cacheFile();
        return file.exists ? file.text() : null;
    },
    async setItem(_key: string, value: string): Promise<void> {
        const file = cacheFile();
        if (!file.exists) {
            file.create();
        }
        await file.write(value);
    },
    async removeItem(): Promise<void> {
        const file = cacheFile();
        if (file.exists) {
            file.delete();
        }
    },
};

export const offlinePersister = createAsyncStoragePersister({
    storage: fileStorage,
    // zapis najwyżej co sekundę – kilka zapytań kończących się naraz daje jeden zapis pliku
    throttleTime: 1000,
});

/**
 * Zapisywane są zapytania z danymi – także te, których ostatnie odświeżenie się nie udało
 * (offline): ich poprzednie dane dalej są najlepszym, co aplikacja ma.
 */
export function shouldKeepOffline(query: Query): boolean {
    return query.state.data !== undefined;
}

/** Usunięcie zapisanych danych (wylogowanie, koniec sesji). */
export async function clearOfflineData(): Promise<void> {
    await offlinePersister.removeClient();
}
