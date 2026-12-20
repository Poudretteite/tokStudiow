import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ROLE_LABELS } from '@tokstudiow/shared/i18n/labels';
import { useAuth } from '../../auth/AuthContext';
import { Button } from '../../components/Button';
import { colors, common } from '../../theme';

/** Dane konta, zmiana hasła i wylogowanie. */
export default function AccountTab() {
    const { user, logout } = useAuth();
    const router = useRouter();
    if (!user) {
        return null;
    }
    const rows: [string, string][] = [
        ['Rola', ROLE_LABELS[user.role]],
        ['Adres e-mail', user.email],
        ...(user.albumNumber ? ([['Numer albumu', user.albumNumber]] as [string, string][]) : []),
    ];

    return (
        <ScrollView contentContainerStyle={styles.content}>
            <Text style={common.title}>
                {user.academicTitle ? `${user.academicTitle} ` : ''}
                {user.firstName} {user.lastName}
            </Text>
            <View style={styles.panel}>
                {rows.map(([label, value], i) => (
                    <View key={label} style={[styles.row, i === rows.length - 1 && { borderBottomWidth: 0 }]}>
                        <Text style={common.muted}>{label}</Text>
                        <Text style={styles.value}>{value}</Text>
                    </View>
                ))}
            </View>
            <Button label="Zmień hasło" variant="secondary" onPress={() => router.push('/password')} />
            <Button label="Wyloguj" onPress={() => void logout()} />
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    content: { padding: 16, gap: 14 },
    panel: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 6 },
    row: { paddingHorizontal: 14, paddingVertical: 10, borderBottomColor: colors.line, borderBottomWidth: 1, gap: 2 },
    value: { fontSize: 15, color: colors.ink },
});
