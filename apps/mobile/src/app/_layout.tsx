import { StatusBar } from 'expo-status-bar';
import { Stack } from 'expo-router';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ROLE_LABELS } from '@tokstudiow/shared/i18n/labels';
import { ApiError } from '../api';
import { AuthProvider, useAuth } from '../auth/AuthContext';
import { LoginScreen } from '../screens/LoginScreen';
import { MessageScreen } from '../screens/MessageScreen';
import { colors, common } from '../theme';

const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            // błąd z API (np. brak dostępu) nie zniknie po powtórce; brak sieci – może
            retry: (count, error) => !(error instanceof ApiError) && count < 2,
        },
    },
});

/** Główny układ (Expo Router): dostawcy kontekstu i bramka logowania przed nawigacją. */
export default function RootLayout() {
    return (
        <SafeAreaProvider>
            <QueryClientProvider client={queryClient}>
                <AuthProvider>
                    <StatusBar style="dark" />
                    <Gate />
                </AuthProvider>
            </QueryClientProvider>
        </SafeAreaProvider>
    );
}

/**
 * Zanim pokażą się zakładki: odtworzenie sesji, logowanie i konta, których aplikacja nie obsługuje.
 * Nawigacja (Stack z zakładkami) powstaje dopiero dla zalogowanego studenta albo prowadzącego,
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
            />
        );
    } else if (status === 'signedOut' || !user) {
        screen = <LoginScreen />;
    } else if (user.mustChangePassword) {
        screen = (
            <MessageScreen
                title="Ustaw własne hasło"
                text="Logujesz się hasłem startowym. Zmień je w wersji przeglądarkowej, a potem zaloguj się tutaj ponownie."
                actions={[signOut]}
            />
        );
    } else if (user.role !== 'STUDENT' && user.role !== 'LECTURER') {
        screen = (
            <MessageScreen
                title="Aplikacja dla studentów i prowadzących"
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
        </Stack>
    );
}
