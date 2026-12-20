import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import type { Schedule } from '@tokstudiow/shared/api/types';
import { formatDate } from '@tokstudiow/shared/i18n/format';
import {
    DAYS,
    frequencyText,
    groupLabel,
    termWeek,
    timeRange,
    todayIso,
    toMinutes,
    weekLetter,
    weekMonday,
    weekPlan,
    type PlanItem,
} from '@tokstudiow/shared/lib/schedule';
import { session } from '../api';
import { Button } from '../components/Button';
import { loadErrorMessage } from '../components/QueryState';
import { StaleNote } from '../components/StaleNote';
import { colors, common } from '../theme';

/** Data dnia tygodnia jako „23.11” (poniedziałek tygodnia + przesunięcie). */
function dayDate(monday: string, day: number): string {
    const d = new Date(`${monday}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + day - 1);
    return `${d.getUTCDate()}.${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/**
 * Plan zajęć na bieżący tydzień – ta sama logika co w przeglądarce (packages/shared/lib/schedule):
 * tygodnie A/B, zajęcia odwołane i dodatkowe.
 */
export function ScheduleScreen() {
    const schedule = useQuery({
        queryKey: ['me', 'schedule'],
        queryFn: () => session.request<Schedule>('/api/me/schedule'),
    });
    const [weekShift, setWeekShift] = useState(0);

    if (schedule.isPending) {
        return <Text style={[common.muted, styles.padded]}>Wczytywanie planu…</Text>;
    }
    if (schedule.data === undefined) {
        return (
            <View style={[styles.padded, { gap: 12 }]}>
                <Text style={common.error} accessibilityRole="alert">
                    {loadErrorMessage(schedule.error)}
                </Text>
                <Button label="Spróbuj ponownie" variant="secondary" onPress={() => void schedule.refetch()} />
            </View>
        );
    }

    const { term, entries, sessions } = schedule.data;
    if (!term) {
        return <Text style={[common.muted, styles.padded]}>Nie ma bieżącego semestru – plan pojawi się, gdy dziekanat go ustawi.</Text>;
    }

    const lastWeek = termWeek(term.startDate, term.endDate);
    const todayWeek = Math.min(Math.max(termWeek(term.startDate, todayIso()), 1), lastWeek);
    const week = Math.min(Math.max(todayWeek + weekShift, 1), lastWeek);
    const monday = weekMonday(term.startDate, week);
    const plan = weekPlan(entries, sessions, term.startDate, week);
    const days = DAYS.map((d) => ({
        ...d,
        items: plan.filter((e) => e.dayOfWeek === d.day).sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime)),
    })).filter((d) => d.items.length > 0);

    return (
        <ScrollView
            contentContainerStyle={styles.content}
            refreshControl={<RefreshControl refreshing={schedule.isRefetching} onRefresh={() => void schedule.refetch()} />}
        >
            <StaleNote queries={[schedule]} />
            <Text style={styles.week}>
                Tydzień {week} ({weekLetter(week)}), od {formatDate(monday)}
            </Text>
            <View style={styles.weekNav}>
                <Button
                    label="‹"
                    accessibilityLabel="Poprzedni tydzień"
                    variant="secondary"
                    disabled={week <= 1}
                    onPress={() => setWeekShift(week - 1 - todayWeek)}
                />
                <Button label="Dziś" variant="secondary" disabled={week === todayWeek} onPress={() => setWeekShift(0)} />
                <Button
                    label="›"
                    accessibilityLabel="Następny tydzień"
                    variant="secondary"
                    disabled={week >= lastWeek}
                    onPress={() => setWeekShift(week + 1 - todayWeek)}
                />
            </View>

            {entries.length === 0 && sessions.length === 0 ? (
                <Text style={common.muted}>Dziekanat nie ułożył jeszcze planu Twoich zajęć w tym semestrze.</Text>
            ) : days.length === 0 ? (
                <Text style={common.muted}>W tym tygodniu nie masz zajęć.</Text>
            ) : (
                days.map((d) => (
                    <View key={d.day} style={styles.day}>
                        <Text style={styles.dayName} accessibilityRole="header">
                            {d.name}, {dayDate(monday, d.day)}
                        </Text>
                        {d.items.map((item) => (
                            <ClassCard key={item.id} item={item} />
                        ))}
                    </View>
                ))
            )}
        </ScrollView>
    );
}

/** Zajęcia w planie; dotknięcie otwiera oceny i obecności grupy. */
function ClassCard({ item }: { item: PlanItem }) {
    const struck = item.cancelled ? styles.struck : null;
    return (
        // Pressable z router.push, nie <Link asChild>: Link gubi styl podany jako funkcja
        <Pressable
            onPress={() => router.push({ pathname: '/groups/[groupId]', params: { groupId: item.groupId } })}
            style={({ pressed }) => [styles.card, item.cancelled && styles.cancelledCard, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityHint="Otwiera oceny i obecności"
            accessibilityLabel={`${item.cancelled ? 'Odwołane: ' : ''}${item.courseName}, ${groupLabel(item)}, ${timeRange(item)}, ${item.roomLabel}`}
        >
            <Text style={[styles.time, struck]}>{timeRange(item)}</Text>
            {item.cancelled && <Text style={styles.cancelled}>Odwołane</Text>}
            <Text style={[styles.course, struck]}>{item.courseName}</Text>
            {item.extra && <Text style={common.muted}>poza stałym planem</Text>}
            <Text style={common.muted}>
                {groupLabel(item)}, {item.roomLabel}
            </Text>
            {item.frequency !== 'WEEKLY' && <Text style={common.muted}>{frequencyText(item)}</Text>}
            <Text style={common.muted}>{item.lecturerName}</Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    padded: { padding: 16 },
    week: { fontSize: 17, fontWeight: '600', color: colors.ink },
    content: { padding: 16, gap: 12 },
    weekNav: { flexDirection: 'row', gap: 8 },
    day: { gap: 8, marginTop: 4 },
    dayName: { fontSize: 17, fontWeight: '700', color: colors.ink },
    card: {
        backgroundColor: colors.white,
        borderColor: colors.line,
        borderWidth: 1,
        borderLeftWidth: 4,
        borderLeftColor: colors.navy,
        borderRadius: 6,
        padding: 12,
        gap: 2,
    },
    cancelledCard: { borderLeftColor: colors.danger, backgroundColor: colors.head },
    pressed: { backgroundColor: colors.head },
    time: { fontSize: 15, fontWeight: '700', color: colors.ink, fontVariant: ['tabular-nums'] },
    course: { fontSize: 16, fontWeight: '600', color: colors.ink },
    cancelled: { fontSize: 14, fontWeight: '700', color: colors.danger },
    struck: { textDecorationLine: 'line-through', color: colors.muted },
});
