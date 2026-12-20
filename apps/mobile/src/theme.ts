import { StyleSheet } from 'react-native';

/** Kolory jak w wersji przeglądarkowej (apps/web/src/index.css). */
export const colors = {
    navy: '#1f3a5f',
    navyDark: '#172d4a',
    page: '#f3f5f8',
    line: '#d7dde5',
    ink: '#1d2430',
    muted: '#5b6676',
    head: '#eef1f5',
    white: '#ffffff',
    danger: '#b42318',
    dangerBg: '#fdecea',
    accent: '#1f7a4d',
    accentBg: '#e8f5ee',
};

export const common = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.page },
    centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
    title: { fontSize: 22, fontWeight: '700', color: colors.ink },
    text: { fontSize: 16, color: colors.ink },
    muted: { fontSize: 14, color: colors.muted },
    label: { fontSize: 15, fontWeight: '600', color: colors.ink },
    input: {
        borderWidth: 1,
        borderColor: colors.line,
        borderRadius: 6,
        backgroundColor: colors.white,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 16,
        color: colors.ink,
    },
    button: {
        backgroundColor: colors.navy,
        borderRadius: 6,
        paddingVertical: 12,
        paddingHorizontal: 20,
        alignItems: 'center',
    },
    buttonPressed: { backgroundColor: colors.navyDark },
    buttonDisabled: { opacity: 0.5 },
    buttonText: { color: colors.white, fontSize: 16, fontWeight: '600' },
    secondaryButton: {
        borderColor: colors.line,
        borderWidth: 1,
        borderRadius: 6,
        paddingVertical: 8,
        paddingHorizontal: 14,
        backgroundColor: colors.white,
        alignItems: 'center',
    },
    secondaryText: { color: colors.ink, fontSize: 15 },
    error: {
        color: colors.danger,
        backgroundColor: colors.dangerBg,
        padding: 12,
        borderRadius: 6,
        fontSize: 15,
    },
});
