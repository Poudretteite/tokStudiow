import { createContext, useContext } from 'react';
import type { Me } from '@tokstudiow/shared/api/types';

/**
 * Stan sesji w osobnym pliku niż AuthProvider: plik z komponentem eksportuje tylko komponent,
 * więc odświeżanie na żywo (Fast Refresh) w trybie deweloperskim działa bez przeładowania strony.
 */
export interface AuthState {
    user: Me | null;
    loading: boolean;
    login: (email: string, password: string) => Promise<void>;
    logout: () => Promise<void>;
    /** zmienia hasło; serwer kończy inne sesje i wydaje nowe tokeny dla tej karty */
    changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
}

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used inside AuthProvider');
    }
    return context;
}
