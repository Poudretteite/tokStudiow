import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { useIsRestoring, useQueryClient } from '@tanstack/react-query';
import type { Me } from '@tokstudiow/shared/api/types';
import { ApiError, session } from '../api';
import { loadServerUrl } from '../api/server';
import type { RefreshResult } from '../api/session';
import { clearOfflineData } from '../offline/persister';

/** Dane konta w zapisanym stanie – bez sieci aplikacja otwiera się na nich zamiast ekranu błędu. */
const ME_KEY = ['me', 'account'] as const;

/**
 * checking – odtwarzanie sesji po starcie; offline – jest zapisana sesja, ale serwer nie odpowiada
 * i nie ma danych z poprzedniego połączenia (z nimi aplikacja działa normalnie, tylko z notką na ekranach).
 */
type Status = 'checking' | 'offline' | 'signedOut' | 'signedIn';

interface AuthState {
    status: Status;
    user: Me | null;
    login: (email: string, password: string) => Promise<void>;
    logout: () => Promise<void>;
    /** zmiana własnego hasła; po niej dane konta są wczytywane od nowa (znika „hasło startowe”) */
    changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
    /** ponowna próba odtworzenia sesji po braku połączenia */
    retry: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [status, setStatus] = useState<Status>('checking');
    const [user, setUser] = useState<Me | null>(null);
    const queryClient = useQueryClient();
    // zapisane dane (persister) wczytują się z pliku po starcie – decyzja „offline” czeka na nie
    const isRestoring = useIsRestoring();

    const signOutLocally = useCallback(() => {
        setUser(null);
        setStatus('signedOut');
        queryClient.clear();
        void clearOfflineData();
    }, [queryClient]);

    const signIn = useCallback((me: Me) => {
        queryClient.setQueryData(ME_KEY, me);
        setUser(me);
        setStatus('signedIn');
    }, [queryClient]);

    /** Brak sieci: z danymi konta z ostatniego połączenia – zwykła praca na zapisanych danych. */
    const offline = useCallback(() => {
        const cached = queryClient.getQueryData<Me>(ME_KEY);
        if (cached) {
            setUser(cached);
            setStatus('signedIn');
        } else {
            setStatus('offline');
        }
    }, [queryClient]);

    useEffect(() => {
        session.setExpiredHandler(signOutLocally);
        return () => session.setExpiredHandler(null);
    }, [signOutLocally]);

    /** Stan po próbie odtworzenia sesji. */
    const apply = useCallback(async (result: RefreshResult) => {
        if (result === 'invalid') {
            signOutLocally();
            return;
        }
        if (result === 'offline') {
            offline();
            return;
        }
        try {
            signIn(await session.request<Me>('/api/me'));
        } catch (e) {
            // 401 – sesję już zamknął setExpiredHandler; inne błędy (sieć, 5xx) – zapisane dane albo ekran ponownej próby
            if (e instanceof ApiError && e.status === 401) {
                signOutLocally();
            } else {
                offline();
            }
        }
    }, [signOutLocally, signIn, offline]);

    // po uruchomieniu aplikacji (i wczytaniu zapisanych danych): adres serwera, potem sesja z zapisanego refresh tokenu
    useEffect(() => {
        if (!isRestoring) {
            loadServerUrl()
                .then(() => session.restore())
                .then(apply, offline);
        }
    }, [apply, offline, isRestoring]);

    /**
     * Ekran „Brak połączenia” nie czeka na przycisk: co 15 s i po powrocie do aplikacji następuje
     * cicha próba – gdy telefon odzyska internet, aplikacja sama wraca do pracy.
     */
    useEffect(() => {
        if (status !== 'offline') {
            return;
        }
        const attempt = () => {
            void session.restore().then((result) => {
                if (result !== 'offline') {
                    void apply(result);
                }
            });
        };
        const timer = setInterval(attempt, 15000);
        const subscription = AppState.addEventListener('change', (state) => state === 'active' && attempt());
        return () => {
            clearInterval(timer);
            subscription.remove();
        };
    }, [status, apply]);

    const login = useCallback(async (email: string, password: string) => {
        await session.login(email, password);
        // inne konto niż poprzednio na tym telefonie – żadnych cudzych danych z pamięci
        queryClient.clear();
        signIn(await session.request<Me>('/api/me'));
    }, [queryClient, signIn]);

    const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
        await session.changePassword(currentPassword, newPassword);
        queryClient.clear();
        signIn(await session.request<Me>('/api/me'));
    }, [queryClient, signIn]);

    const logout = useCallback(async () => {
        await session.logout();
        signOutLocally();
    }, [signOutLocally]);

    const value = useMemo(
        () => ({ status, user, login, logout, changePassword, retry: () => {
            setStatus('checking');
            void session.restore().then(apply);
        } }),
        [status, user, login, logout, changePassword, apply],
    );
    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used inside AuthProvider');
    }
    return context;
}
