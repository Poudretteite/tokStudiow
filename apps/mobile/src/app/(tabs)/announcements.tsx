import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { Announcement } from '@tokstudiow/shared/api/types';
import { formatInstant } from '@tokstudiow/shared/i18n/format';
import { ANNOUNCEMENTS_KEY, targetLabel, wasEdited } from '@tokstudiow/shared/lib/announcements';
import { session } from '../../api';
import { QueryState } from '../../components/QueryState';
import { colors, common } from '../../theme';

/**
 * Ogłoszenia, które dotyczą studenta (jego grup, kierunku, wydziału i całej uczelni), od najnowszych.
 * Treść to zwykły tekst – komponent Text nie interpretuje HTML.
 */
export default function AnnouncementsTab() {
    const announcements = useQuery({
        queryKey: ANNOUNCEMENTS_KEY,
        queryFn: () => session.request<Announcement[]>('/api/announcements'),
    });

    return (
        <QueryState query={announcements}>
            {(list) => (
                <FlatList
                    data={list}
                    keyExtractor={(a) => a.id}
                    contentContainerStyle={styles.list}
                    refreshControl={
                        <RefreshControl
                            refreshing={announcements.isRefetching}
                            onRefresh={() => void announcements.refetch()}
                        />
                    }
                    ListEmptyComponent={<Text style={common.muted}>Nie ma ogłoszeń.</Text>}
                    renderItem={({ item }) => <AnnouncementCard announcement={item} />}
                />
            )}
        </QueryState>
    );
}

function AnnouncementCard({ announcement: a }: { announcement: Announcement }) {
    return (
        <View style={styles.card}>
            <Text style={styles.title} accessibilityRole="header">
                {a.title}
            </Text>
            <Text style={common.muted}>
                {targetLabel(a.target)} · {a.authorName} · {formatInstant(a.createdAt)}
                {wasEdited(a) ? ` (edytowano ${formatInstant(a.updatedAt)})` : ''}
            </Text>
            <Text style={styles.content} selectable>
                {a.content}
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    list: { padding: 16, gap: 10 },
    card: {
        backgroundColor: colors.white,
        borderColor: colors.line,
        borderWidth: 1,
        borderRadius: 6,
        padding: 14,
        gap: 4,
    },
    title: { fontSize: 16, fontWeight: '600', color: colors.ink },
    content: { fontSize: 15, lineHeight: 21, color: colors.ink, marginTop: 4 },
});
