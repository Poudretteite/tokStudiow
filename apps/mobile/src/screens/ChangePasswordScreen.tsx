import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { isPasswordAcceptable, passwordRules } from '@tokstudiow/shared/lib/passwordPolicy';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../components/Button';
import { loadErrorMessage } from '../components/QueryState';
import { colors, common } from '../theme';

/**
 * Zmiana własnego hasła – te same zasady i podpowiedzi co w przeglądarce (packages/shared/lib/passwordPolicy).
 * Z `forced` – po zalogowaniu hasłem startowym, zanim pokażą się zakładki (serwer blokuje resztę API).
 */
export function ChangePasswordScreen({ forced = false, onSignOut }: { forced?: boolean; onSignOut?: () => void }) {
    const { user, changePassword } = useAuth();
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    const [repeat, setRepeat] = useState('');
    const [visible, setVisible] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState(false);

    if (!user) {
        return null;
    }
    const rules = passwordRules(next, user);
    const mismatch = repeat !== '' && repeat !== next;
    const canSubmit = current !== '' && isPasswordAcceptable(next, user) && next === repeat && next !== current;

    const submit = async () => {
        if (!canSubmit || busy) {
            return;
        }
        setBusy(true);
        setError(null);
        setDone(false);
        try {
            await changePassword(current, next);
            setCurrent('');
            setNext('');
            setRepeat('');
            setDone(true);
        } catch (e) {
            setError(loadErrorMessage(e, 'Nie udało się zmienić hasła. Spróbuj ponownie.'));
        } finally {
            setBusy(false);
        }
    };

    const field = {
        secureTextEntry: !visible,
        autoCapitalize: 'none' as const,
        autoCorrect: false,
        spellCheck: false,
        maxLength: 200,
        style: common.input,
    };

    return (
        <KeyboardAvoidingView style={common.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                {forced && (
                    <>
                        <Text style={common.title}>Ustaw własne hasło</Text>
                        <Text style={common.text}>
                            Logujesz się hasłem startowym, które zna osoba zakładająca konto. Ustaw własne hasło, żeby
                            korzystać z aplikacji.
                        </Text>
                    </>
                )}
                {done && (
                    <Text style={styles.success} accessibilityRole="alert">
                        Hasło zostało zmienione. Na innych urządzeniach trzeba zalogować się ponownie.
                    </Text>
                )}
                {error && (
                    <Text style={common.error} accessibilityRole="alert">
                        {error}
                    </Text>
                )}

                <View style={styles.field}>
                    <Text style={common.label}>{forced ? 'Hasło startowe' : 'Obecne hasło'}</Text>
                    <TextInput
                        {...field}
                        value={current}
                        onChangeText={setCurrent}
                        autoComplete="current-password"
                        textContentType="password"
                        accessibilityLabel={forced ? 'Hasło startowe' : 'Obecne hasło'}
                    />
                </View>

                <View style={styles.field}>
                    <Text style={common.label}>Nowe hasło</Text>
                    <TextInput
                        {...field}
                        value={next}
                        onChangeText={setNext}
                        autoComplete="new-password"
                        textContentType="newPassword"
                        accessibilityLabel="Nowe hasło"
                    />
                    <View style={styles.rules}>
                        {rules.map((rule) => (
                            <Text
                                key={rule.id}
                                style={[common.muted, rule.ok && styles.ruleOk]}
                                accessibilityLabel={`${rule.label} – ${rule.ok ? 'spełnione' : 'niespełnione'}`}
                            >
                                {rule.ok ? '✓' : '○'} {rule.label}
                            </Text>
                        ))}
                        {next !== '' && next === current && (
                            <Text style={styles.problem}>nowe hasło musi różnić się od obecnego</Text>
                        )}
                    </View>
                </View>

                <View style={styles.field}>
                    <Text style={common.label}>Powtórz nowe hasło</Text>
                    <TextInput
                        {...field}
                        value={repeat}
                        onChangeText={setRepeat}
                        autoComplete="new-password"
                        textContentType="newPassword"
                        onSubmitEditing={submit}
                        accessibilityLabel="Powtórz nowe hasło"
                    />
                    {mismatch && <Text style={styles.problem}>Hasła się różnią.</Text>}
                </View>

                <View style={styles.toggle}>
                    <Switch
                        value={visible}
                        onValueChange={setVisible}
                        trackColor={{ true: colors.navy }}
                        accessibilityLabel="Pokaż hasła"
                    />
                    <Text style={common.text}>Pokaż hasła</Text>
                </View>

                <Text style={common.muted}>
                    Najłatwiej o mocne hasło z kilku słów, np. „zielony-rower-nad-Wisłą”. Nie musi zawierać cyfr ani
                    znaków specjalnych – liczy się długość. Po zmianie inne urządzenia zostaną wylogowane.
                </Text>

                <Button label={busy ? 'Zmiana hasła…' : 'Zmień hasło'} onPress={submit} disabled={!canSubmit || busy} />
                {onSignOut && <Button label="Wyloguj" variant="secondary" onPress={onSignOut} />}
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    content: { padding: 24, gap: 16 },
    field: { gap: 6 },
    rules: { gap: 2, marginTop: 2 },
    ruleOk: { color: colors.accent },
    problem: { fontSize: 14, color: colors.danger },
    toggle: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    success: {
        color: colors.accent,
        backgroundColor: colors.accentBg,
        padding: 12,
        borderRadius: 6,
        fontSize: 15,
    },
});
