import { Text, View } from 'react-native';
import { OfflineError } from '../api/session';
import { staleNote } from '../offline/staleNote';
import { colors } from '../theme';

interface Props {
    /** zapytania pokazane na ekranie; notka bierze najstarszy stan spośród nieodświeżonych */
    queries: { error: Error | null; data: unknown; dataUpdatedAt: number }[];
}

/** Notka nad danymi zapisanymi przy ostatnim połączeniu, gdy odświeżenie się nie udało. */
export function StaleNote({ queries }: Props) {
    const failed = queries.filter((q) => q.error && q.data !== undefined);
    if (failed.length === 0) {
        return null;
    }
    const offline = failed.some((q) => q.error instanceof OfflineError);
    const oldest = Math.min(...failed.map((q) => q.dataUpdatedAt));
    const text = staleNote(true, offline, oldest);
    if (!text) {
        return null;
    }
    return (
        <View
            accessibilityRole="alert"
            style={{
                backgroundColor: '#fff4e5',
                borderColor: '#f0c47a',
                borderWidth: 1,
                borderRadius: 4,
                paddingVertical: 8,
                paddingHorizontal: 12,
                marginBottom: 12,
            }}
        >
            <Text style={{ fontSize: 14, color: colors.ink }}>{text}</Text>
        </View>
    );
}
