import { router } from 'expo-router';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import type { ClassGroup } from '@tokstudiow/shared/api/types';
import { COMPONENT_LABELS } from '@tokstudiow/shared/i18n/labels';
import { session } from '../../api';
import { QueryState } from '../../components/QueryState';
import { colors, common } from '../../theme';

/** Zajęcia, na które student jest zapisany; dotknięcie otwiera oceny i obecności. */
export default function GroupsTab() {
    const groups = useQuery({ queryKey: ['me', 'groups'], queryFn: () => session.request<ClassGroup[]>('/api/me/groups') });

    return (
        <QueryState query={groups}>
            {(list) => (
                <FlatList
                    data={list}
                    keyExtractor={(g) => g.id}
                    contentContainerStyle={styles.list}
                    refreshControl={<RefreshControl refreshing={groups.isRefetching} onRefresh={() => void groups.refetch()} />}
                    ListEmptyComponent={
                        <Text style={common.muted}>Nie jesteś zapisany do żadnych zajęć. Zapisy prowadzi dziekanat.</Text>
                    }
                    renderItem={({ item: g }) => (
                        // Pressable z router.push, nie <Link asChild>: Link gubi styl podany jako funkcja (karta traciła tło i układ w wierszu)
                        <Pressable
                            onPress={() => router.push({ pathname: '/groups/[groupId]', params: { groupId: g.id } })}
                            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
                            accessibilityRole="button"
                            accessibilityLabel={`${g.courseName}, ${COMPONENT_LABELS[g.componentType].toLowerCase()}, grupa ${g.groupNumber}`}
                        >
                            <View style={{ flex: 1, gap: 2 }}>
                                <Text style={styles.course}>{g.courseName}</Text>
                                <Text style={common.muted}>
                                    {COMPONENT_LABELS[g.componentType]}, grupa {g.groupNumber}
                                </Text>
                                <Text style={common.muted}>
                                    {g.lecturerFirstName} {g.lecturerLastName} · {g.academicTermName}
                                </Text>
                            </View>
                            <Ionicons name="chevron-forward" size={20} color={colors.muted} />
                        </Pressable>
                    )}
                />
            )}
        </QueryState>
    );
}

const styles = StyleSheet.create({
    list: { padding: 16, gap: 10 },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: colors.white,
        borderColor: colors.line,
        borderWidth: 1,
        borderRadius: 6,
        padding: 14,
    },
    pressed: { backgroundColor: colors.head },
    course: { fontSize: 16, fontWeight: '600', color: colors.ink },
});
