import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { loginEmail } from '@tokstudiow/shared/lib/login';
import { useAuth } from '../auth/AuthContext';
import { lastLogin } from '../auth/lastLogin';
import { Button } from '../components/Button';
import { ServerSettingsTitle } from '../components/ServerAddressSheet';
import { common } from '../theme';

export function LoginScreen() {
    const { login } = useAuth();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const passwordInput = useRef<ComponentRef<typeof TextInput>>(null);

    // zapamiętany login: od razu kursor w haśle
    useEffect(() => {
        let active = true;
        void lastLogin.get().then((saved) => {
            if (active && saved) {
                setEmail((current) => current || saved);
                passwordInput.current?.focus();
            }
        });
        return () => {
            active = false;
        };
    }, []);

    const submit = async () => {
        setBusy(true);
        setError(null);
        try {
            await login(loginEmail(email), password);
            void lastLogin.set(email.trim());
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
                <ServerSettingsTitle text="tokStudiow" onSaved={() => setError(null)} />
                <Text style={common.muted}>Zaloguj się kontem uczelnianym.</Text>
                {error && (
                    <Text style={common.error} accessibilityRole="alert">
                        {error}
                    </Text>
                )}
                <View style={styles.field}>
                    <Text style={common.label}>Login lub adres e-mail</Text>
                    <TextInput
                        style={common.input}
                        value={email}
                        onChangeText={setEmail}
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="username"
                        keyboardType="email-address"
                        textContentType="username"
                        placeholder="np. an123456"
                        returnKeyType="next"
                        onSubmitEditing={() => passwordInput.current?.focus()}
                        submitBehavior="submit"
                        accessibilityLabel="Login lub adres e-mail"
                    />
                </View>
                <View style={styles.field}>
                    <Text style={common.label}>Hasło</Text>
                    <TextInput
                        ref={passwordInput}
                        style={common.input}
                        value={password}
                        onChangeText={setPassword}
                        secureTextEntry
                        autoComplete="current-password"
                        textContentType="password"
                        returnKeyType="go"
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
