import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Me } from '@tokstudiow/shared/api/types';
import { ApiError, session } from '../api';
import type { RefreshResult } from '../api/session';

/** checking – odtwarzanie sesji po starcie; offline – jest zapisana sesja, ale serwer nie odpowiada. */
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

    const signOutLocally = useCallback(() => {
        setUser(null);
        setStatus('signedOut');
        queryClient.clear();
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
            setStatus('offline');
            return;
        }
        try {
            setUser(await session.request<Me>('/api/me'));
            setStatus('signedIn');
        } catch (e) {
            // 401 – sesję już zamknął setExpiredHandler; inne błędy (sieć, 5xx) – ekran ponownej próby
            if (e instanceof ApiError && e.status === 401) {
                signOutLocally();
            } else {
                setStatus('offline');
            }
        }
    }, [signOutLocally]);

    // po uruchomieniu aplikacji: sesja z zapisanego refresh tokenu (stan ustawia się dopiero po odpowiedzi)
    useEffect(() => {
        session.restore().then(apply, () => setStatus('offline'));
    }, [apply]);

    const login = useCallback(async (email: string, password: string) => {
        await session.login(email, password);
        setUser(await session.request<Me>('/api/me'));
        setStatus('signedIn');
    }, []);

    const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
        await session.changePassword(currentPassword, newPassword);
        queryClient.clear();
        setUser(await session.request<Me>('/api/me'));
    }, [queryClient]);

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
