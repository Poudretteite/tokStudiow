import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View, type TextStyle } from 'react-native';
import { apiUrl, DEFAULT_API_URL, hasCustomServer, saveServerUrl } from '../api/server';
import { checkServer, normalizeServerUrl, SERVER_CHECK_MESSAGES } from '../api/serverUrl';
import { colors, common } from '../theme';
import { Button } from './Button';

/**
 * Ukryte ustawienie adresu serwera (otwierane przytrzymaniem nazwy aplikacji). Służy do pokazu,
 * gdy komputer z serwerem dostał w nowej sieci inny adres – zwykły użytkownik go nie widzi.
 * Adres jest zapisywany dopiero po sprawdzeniu, że odpowiada pod nim API tokStudiow.
 */
export function ServerAddressSheet({ visible, onClose, onSaved }: {
    visible: boolean;
    onClose: () => void;
    onSaved?: () => void;
}) {
    const [address, setAddress] = useState(apiUrl());
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const close = () => {
        setError(null);
        onClose();
    };

    const done = async (url: string | null) => {
        await saveServerUrl(url);
        setAddress(apiUrl());
        close();
        onSaved?.();
    };

    const save = async () => {
        const url = normalizeServerUrl(address);
        if (!url) {
            setError('Wpisz adres w postaci 192.168.1.20:8081 lub https://serwer.example.pl.');
            return;
        }
        setBusy(true);
        setError(null);
        const result = await checkServer(url);
        setBusy(false);
        if (result === 'ok') {
            await done(url);
        } else {
            setError(SERVER_CHECK_MESSAGES[result]);
        }
    };

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={close} onShow={() => setAddress(apiUrl())}>
            <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                <View style={styles.sheet} accessibilityViewIsModal>
                    <Text style={common.title}>Adres serwera</Text>
                    <Text style={common.muted}>Domyślny: {DEFAULT_API_URL}</Text>
                    {error && (
                        <Text style={common.error} accessibilityRole="alert">
                            {error}
                        </Text>
                    )}
                    <TextInput
                        style={common.input}
                        value={address}
                        onChangeText={setAddress}
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="url"
                        returnKeyType="done"
                        onSubmitEditing={save}
                        accessibilityLabel="Adres serwera"
                        placeholder="np. 192.168.1.20:8081"
                    />
                    <Button label={busy ? 'Sprawdzanie…' : 'Sprawdź i zapisz'} onPress={save} disabled={busy || !address.trim()} />
                    {hasCustomServer() && (
                        <Button label="Przywróć domyślny" variant="secondary" onPress={() => void done(null)} disabled={busy} />
                    )}
                    <Button label="Anuluj" variant="secondary" onPress={close} disabled={busy} />
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
}

/**
 * Tytuł ekranu, którego przytrzymanie (1,5 s) otwiera ustawienie adresu serwera.
 * Bez podpowiedzi w interfejsie – zwykłe stuknięcie nic nie robi.
 */
export function ServerSettingsTitle({ text, style, onSaved }: { text: string; style?: TextStyle; onSaved?: () => void }) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <Pressable onLongPress={() => setOpen(true)} delayLongPress={1500}>
                <Text style={[common.title, style]}>{text}</Text>
            </Pressable>
            <ServerAddressSheet visible={open} onClose={() => setOpen(false)} onSaved={onSaved} />
        </>
    );
}

const styles = StyleSheet.create({
    backdrop: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: 'rgba(23, 45, 74, 0.45)' },
    sheet: { backgroundColor: colors.page, borderRadius: 8, padding: 20, gap: 12 },
});
