import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../components/Button';
import { common } from '../theme';

export function LoginScreen() {
    const { login } = useAuth();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const submit = async () => {
        setBusy(true);
        setError(null);
        try {
            await login(email.trim(), password);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Nie udało się zalogować.');
            setPassword('');
        } finally {
            setBusy(false);
        }
    };

    return (
        <KeyboardAvoidingView style={common.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={styles.form}>
                <Text style={common.title}>tokStudiow</Text>
                <Text style={common.muted}>Zaloguj się kontem uczelnianym.</Text>
                {error && (
                    <Text style={common.error} accessibilityRole="alert">
                        {error}
                    </Text>
                )}
                <View style={styles.field}>
                    <Text style={common.label}>Adres e-mail</Text>
                    <TextInput
                        style={common.input}
                        value={email}
                        onChangeText={setEmail}
                        autoCapitalize="none"
                        autoComplete="email"
                        keyboardType="email-address"
                        textContentType="username"
                        accessibilityLabel="Adres e-mail"
                    />
                </View>
                <View style={styles.field}>
                    <Text style={common.label}>Hasło</Text>
                    <TextInput
                        style={common.input}
                        value={password}
                        onChangeText={setPassword}
                        secureTextEntry
                        autoComplete="current-password"
                        textContentType="password"
                        onSubmitEditing={submit}
                        accessibilityLabel="Hasło"
                    />
                </View>
                <Button label={busy ? 'Logowanie…' : 'Zaloguj się'} onPress={submit} disabled={busy || !email || !password} />
            </View>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    form: { flex: 1, justifyContent: 'center', padding: 24, gap: 16 },
    field: { gap: 6 },
});
