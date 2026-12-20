import { StatusBar } from 'expo-status-bar';
import { Stack } from 'expo-router';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { focusManager, QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { ROLE_LABELS } from '@tokstudiow/shared/i18n/labels';
import { ApiError } from '../api';
import { AuthProvider, useAuth } from '../auth/AuthContext';
import { ChangePasswordScreen } from '../screens/ChangePasswordScreen';
import { LoginScreen } from '../screens/LoginScreen';
import { MessageScreen } from '../screens/MessageScreen';
import { colors, common } from '../theme';
import { OFFLINE_CACHE_VERSION, OFFLINE_MAX_AGE, offlinePersister, shouldKeepOffline } from '../offline/persister';

const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            // błąd z API (np. brak dostępu) nie zniknie po powtórce; brak sieci – może
            retry: (count, error) => !(error instanceof ApiError) && count < 2,
            // dane zostają w pamięci tak długo, jak w zapisie offline – inaczej zapis by je pomijał
            gcTime: OFFLINE_MAX_AGE,
        },
    },
});

const persistOptions = {
    persister: offlinePersister,
    maxAge: OFFLINE_MAX_AGE,
    buster: OFFLINE_CACHE_VERSION,
    dehydrateOptions: { shouldDehydrateQuery: shouldKeepOffline },
};

/** Powrót do aplikacji (z tła) odświeża nieaktualne dane – tak jak powrót do karty w przeglądarce. */
function useRefetchOnAppActive() {
    useEffect(() => {
        focusManager.setEventListener((handleFocus) => {
            const subscription = AppState.addEventListener('change', (state) => handleFocus(state === 'active'));
            return () => subscription.remove();
        });
    }, []);
}

/** Główny układ (Expo Router): dostawcy kontekstu i bramka logowania przed nawigacją. */
export default function RootLayout() {
    useRefetchOnAppActive();
    return (
        <SafeAreaProvider>
            <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
                <AuthProvider>
                    <StatusBar style="dark" />
                    <Gate />
                </AuthProvider>
            </PersistQueryClientProvider>
        </SafeAreaProvider>
    );
}

/**
 * Zanim pokażą się zakładki: odtworzenie sesji, logowanie i konta, których aplikacja nie obsługuje.
 * Nawigacja (Stack z zakładkami) powstaje dopiero dla zalogowanego studenta,
 * więc po wylogowaniu znika razem z historią ekranów.
 */
function Gate() {
    const { status, user, logout, retry } = useAuth();
    const signOut = { label: 'Wyloguj', onPress: () => void logout() };

    let screen = null;
    if (status === 'checking') {
        screen = <MessageScreen loading text="Wczytywanie…" />;
    } else if (status === 'offline') {
        screen = (
            <MessageScreen
                title="Brak połączenia"
                text="Nie udało się połączyć z serwerem uczelni. Sprawdź internet i spróbuj ponownie."
                actions={[{ label: 'Spróbuj ponownie', onPress: retry }, signOut]}
                onServerChanged={retry}
            />
        );
    } else if (status === 'signedOut' || !user) {
        screen = <LoginScreen />;
    } else if (user.mustChangePassword) {
        screen = <ChangePasswordScreen forced onSignOut={signOut.onPress} />;
    } else if (user.role !== 'STUDENT') {
        screen = (
            <MessageScreen
                title="Aplikacja dla studentów"
                text={`Konto „${ROLE_LABELS[user.role]}” obsługuje wersja przeglądarkowa.`}
                actions={[signOut]}
            />
        );
    }
    if (screen) {
        return <SafeAreaView style={common.screen}>{screen}</SafeAreaView>;
    }

    return (
        <Stack
            screenOptions={{
                headerTintColor: colors.navy,
                headerTitleStyle: { color: colors.ink },
                contentStyle: { backgroundColor: colors.page },
            }}
        >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="groups/[groupId]" options={{ title: 'Zajęcia', headerBackTitle: 'Wróć' }} />
            <Stack.Screen name="password" options={{ title: 'Zmiana hasła', headerBackTitle: 'Wróć' }} />
        </Stack>
    );
}
