import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, refreshAccessToken, setAccessToken, setSessionExpiredHandler } from '../api/client';
import type { Me } from '@tokstudiow/shared/api/types';
import { loginErrorMessage } from '@tokstudiow/shared/lib/loginError';

interface AuthState {
    user: Me | null;
    loading: boolean;
    login: (email: string, password: string) => Promise<void>;
    logout: () => Promise<void>;
    /** zmienia hasło; serwer kończy inne sesje i wydaje nowe tokeny dla tej karty */
    changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<Me | null>(null);
    const [loading, setLoading] = useState(true);

    const queryClient = useQueryClient();

    useEffect(() => {
        setSessionExpiredHandler(() => {
            setAccessToken(null);
            setUser(null);
            queryClient.clear();
        });
        return () => setSessionExpiredHandler(null);
    }, [queryClient]);

    // Po otwarciu lub odświeżeniu strony: spróbuj odtworzyć sesję z ciasteczka
    useEffect(() => {
        (async () => {
            if (await refreshAccessToken()) {
                try {
                    setUser(await api<Me>('/api/me'));
                } catch {
                    setUser(null);
                }
            }
            setLoading(false);
        })();
    }, []);

    const login = useCallback(async (email: string, password: string) => {
        const response = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Client': 'web' },
            body: JSON.stringify({ email, password }),
        });
        if (!response.ok) {
            throw new Error(loginErrorMessage(response.status, response.headers.get('Retry-After')));
        }
        setAccessToken((await response.json()).accessToken);
        setUser(await api<Me>('/api/me'));
    }, []);

    const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
        const tokens = await api<{ accessToken: string }>('/api/auth/password', {
            method: 'POST',
            headers: { 'X-Client': 'web' },
            body: JSON.stringify({ currentPassword, newPassword }),
        });
        setAccessToken(tokens.accessToken);
        queryClient.clear();
        setUser(await api<Me>('/api/me'));
    }, [queryClient]);

    const logout = useCallback(async () => {
        await fetch('/api/auth/logout', { method: 'POST', headers: { 'X-Client': 'web' } });
        setAccessToken(null);
        setUser(null);
        queryClient.clear();
    }, [queryClient]);

    const value = useMemo(
        () => ({ user, loading, login, logout, changePassword }),
        [user, loading, login, logout, changePassword],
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