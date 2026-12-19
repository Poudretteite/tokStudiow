import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ROLE_LABELS } from '@tokstudiow/shared/i18n/labels';
import { ApiError } from './api';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { Button } from './components/Button';
import { LoginScreen } from './screens/LoginScreen';
import { MessageScreen } from './screens/MessageScreen';
import { ScheduleScreen } from './screens/ScheduleScreen';
import { colors, common } from './theme';

const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            // błąd z API (np. brak dostępu) nie zniknie po powtórce; brak sieci – może
            retry: (count, error) => !(error instanceof ApiError) && count < 2,
        },
    },
});

export default function App() {
    return (
        <SafeAreaProvider>
            <QueryClientProvider client={queryClient}>
                <AuthProvider>
                    <SafeAreaView style={common.screen}>
                        <StatusBar style="dark" />
                        <Root />
                    </SafeAreaView>
                </AuthProvider>
            </QueryClientProvider>
        </SafeAreaProvider>
    );
}

function Root() {
    const { status, user, logout, retry } = useAuth();

    if (status === 'checking') {
        return <MessageScreen loading text="Wczytywanie…" />;
    }
    if (status === 'offline') {
        return (
            <MessageScreen
                title="Brak połączenia"
                text="Nie udało się połączyć z serwerem uczelni. Sprawdź internet i spróbuj ponownie."
                actions={[
                    { label: 'Spróbuj ponownie', onPress: retry },
                    { label: 'Wyloguj', onPress: () => void logout() },
                ]}
            />
        );
    }
    if (status === 'signedOut' || !user) {
        return <LoginScreen />;
    }

    const signOut = { label: 'Wyloguj', onPress: () => void logout() };
    if (user.mustChangePassword) {
        return (
            <MessageScreen
                title="Ustaw własne hasło"
                text="Logujesz się hasłem startowym. Zmień je w wersji przeglądarkowej, a potem zaloguj się tutaj ponownie."
                actions={[signOut]}
            />
        );
    }
    if (user.role !== 'STUDENT' && user.role !== 'LECTURER') {
        return (
            <MessageScreen
                title="Aplikacja dla studentów i prowadzących"
                text={`Konto „${ROLE_LABELS[user.role]}” obsługuje wersja przeglądarkowa.`}
                actions={[signOut]}
            />
        );
    }

    return (
        <View style={common.screen}>
            <View style={styles.header}>
                <View style={{ flex: 1 }}>
                    <Text style={styles.name} numberOfLines={1}>
                        {user.firstName} {user.lastName}
                    </Text>
                    <Text style={common.muted}>{ROLE_LABELS[user.role]}</Text>
                </View>
                <Button label="Wyloguj" variant="secondary" onPress={signOut.onPress} />
            </View>
            {user.role === 'LECTURER' ? (
                <ScheduleScreen endpoint="/api/lecturer/schedule" showLecturer={false} />
            ) : (
                <ScheduleScreen endpoint="/api/me/schedule" showLecturer />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: colors.white,
        borderBottomColor: colors.line,
        borderBottomWidth: 1,
    },
    name: { fontSize: 17, fontWeight: '700', color: colors.ink },
});
