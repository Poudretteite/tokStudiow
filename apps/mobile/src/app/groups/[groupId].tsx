import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import type { AssessmentItem, AttendanceStatus, ClassGroup, MyAttendance, PartialGrade } from '@tokstudiow/shared/api/types';
import { formatDate, formatTime } from '@tokstudiow/shared/i18n/format';
import { ATTENDANCE_LABELS, COMPONENT_LABELS } from '@tokstudiow/shared/i18n/labels';
import { attendanceSummary, itemGrades, itemWeight } from '@tokstudiow/shared/lib/studentGroup';
import { session } from '../../api';
import { QueryState } from '../../components/QueryState';
import { StaleNote } from '../../components/StaleNote';
import { colors, common } from '../../theme';

type Section = 'grades' | 'attendance';

const ATTENDANCE_COLORS: Record<AttendanceStatus, string> = {
    PRESENT: colors.accent,
    ABSENT: colors.danger,
    LATE: '#b54708',
    EXCUSED: '#175cd3',
};

/** Zajęcia studenta: informacje, oceny cząstkowe i obecności (jak w przeglądarce, packages/shared/lib/studentGroup). */
export default function GroupScreen() {
    const { groupId = '' } = useLocalSearchParams<{ groupId: string }>();
    const id = encodeURIComponent(groupId);
    const [section, setSection] = useState<Section>('grades');

    const groups = useQuery({ queryKey: ['me', 'groups'], queryFn: () => session.request<ClassGroup[]>('/api/me/groups') });
    const items = useQuery({
        queryKey: ['groups', groupId, 'items'],
        queryFn: () => session.request<AssessmentItem[]>(`/api/groups/${id}/assessment-items`),
    });
    const grades = useQuery({
        queryKey: ['me', 'groups', groupId, 'grades'],
        queryFn: () => session.request<PartialGrade[]>(`/api/me/groups/${id}/partial-grades`),
    });
    const attendance = useQuery({
        queryKey: ['me', 'groups', groupId, 'attendance'],
        queryFn: () => session.request<MyAttendance[]>(`/api/me/groups/${id}/attendance`),
    });

    const group = groups.data?.find((g) => g.id === groupId);
    const refreshing = items.isRefetching || grades.isRefetching || attendance.isRefetching;
    const refresh = () => {
        void items.refetch();
        void grades.refetch();
        void attendance.refetch();
    };

    return (
        <ScrollView
            contentContainerStyle={styles.content}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        >
            <Stack.Screen options={{ title: group?.courseName ?? 'Zajęcia' }} />

            {group && (
                <View style={styles.panel}>
                    <Info label="Forma zajęć" value={`${COMPONENT_LABELS[group.componentType]}, grupa ${group.groupNumber}`} />
                    <Info label="Prowadzący" value={`${group.lecturerFirstName} ${group.lecturerLastName}`} />
                    <Info label="Kod przedmiotu" value={group.courseCode} />
                    <Info label="Koniec sesji" value={formatDate(group.examSessionEnd)} />
                    <Info label="Koniec sesji poprawkowej" value={formatDate(group.retakeSessionEnd)} last />
                </View>
            )}

            <View style={styles.segments} accessibilityRole="tablist">
                <Segment label="Oceny cząstkowe" active={section === 'grades'} onPress={() => setSection('grades')} />
                <Segment label="Obecności" active={section === 'attendance'} onPress={() => setSection('attendance')} />
            </View>

            {section === 'grades' ? (
                <>
                    <StaleNote queries={[items, grades]} />
                    <QueryState query={items} staleNote={false}>
                        {(itemList) => (
                            <QueryState query={grades} staleNote={false}>
                                {(gradeList) => <Grades items={itemList} grades={gradeList} />}
                            </QueryState>
                        )}
                    </QueryState>
                </>
            ) : (
                <QueryState query={attendance}>{(records) => <Attendance records={records} />}</QueryState>
            )}
        </ScrollView>
    );
}

function Info({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
    return (
        <View style={[styles.infoRow, last && { borderBottomWidth: 0 }]}>
            <Text style={common.muted}>{label}</Text>
            <Text style={styles.infoValue}>{value}</Text>
        </View>
    );
}

function Segment({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={[styles.segment, active && styles.segmentActive]}
        >
            <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{label}</Text>
        </Pressable>
    );
}

function Grades({ items, grades }: { items: AssessmentItem[]; grades: PartialGrade[] }) {
    if (items.length === 0) {
        return <Text style={common.muted}>Prowadzący nie dodał jeszcze elementów zaliczenia.</Text>;
    }
    return (
        <View style={styles.panel}>
            {itemGrades(items, grades).map(({ item, current, earlier }, i, all) => (
                <View key={item.id} style={[styles.row, i === all.length - 1 && { borderBottomWidth: 0 }]}>
                    <View style={{ flex: 1, gap: 2 }}>
                        <Text style={styles.rowTitle}>{item.name}</Text>
                        <Text style={common.muted}>
                            Waga: {itemWeight(item)}
                            {earlier.length > 0 && ` · wcześniej: ${earlier.map((g) => g.gradeLabel).join(', ')}`}
                        </Text>
                    </View>
                    {current ? (
                        <Text style={[styles.grade, !current.passing && { color: colors.danger }]}>{current.gradeLabel}</Text>
                    ) : (
                        <Text style={common.muted}>brak</Text>
                    )}
                </View>
            ))}
        </View>
    );
}

function Attendance({ records }: { records: MyAttendance[] }) {
    if (records.length === 0) {
        return <Text style={common.muted}>Prowadzący nie wpisał jeszcze obecności.</Text>;
    }
    const { attended, total, percent } = attendanceSummary(records);
    return (
        <View style={{ gap: 10 }}>
            <Text style={common.text}>
                Obecność: {attended} z {total} zajęć ({percent}%)
            </Text>
            <View style={styles.panel}>
                {records.map((r, i) => (
                    <View key={r.sessionId} style={[styles.row, i === records.length - 1 && { borderBottomWidth: 0 }]}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.rowTitle}>{formatDate(r.date)}</Text>
                            <Text style={common.muted}>
                                {formatTime(r.startTime)}–{formatTime(r.endTime)}
                            </Text>
                        </View>
                        <Text style={[styles.status, { color: ATTENDANCE_COLORS[r.status] }]}>{ATTENDANCE_LABELS[r.status]}</Text>
                    </View>
                ))}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    content: { padding: 16, gap: 14 },
    panel: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 6 },
    infoRow: { paddingHorizontal: 14, paddingVertical: 10, borderBottomColor: colors.line, borderBottomWidth: 1, gap: 2 },
    infoValue: { fontSize: 15, color: colors.ink },
    segments: { flexDirection: 'row', backgroundColor: colors.head, borderRadius: 8, padding: 3 },
    segment: { flex: 1, paddingVertical: 9, borderRadius: 6, alignItems: 'center' },
    segmentActive: { backgroundColor: colors.white },
    segmentText: { fontSize: 15, color: colors.muted },
    segmentTextActive: { color: colors.navy, fontWeight: '600' },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderBottomColor: colors.line,
        borderBottomWidth: 1,
    },
    rowTitle: { fontSize: 16, color: colors.ink, fontWeight: '600' },
    grade: { fontSize: 20, fontWeight: '700', color: colors.ink, fontVariant: ['tabular-nums'] },
    status: { fontSize: 15, fontWeight: '600' },
});
