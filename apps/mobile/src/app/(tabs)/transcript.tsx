import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { StudyTranscript, TranscriptEntry } from '@tokstudiow/shared/api/types';
import { formatAverage } from '@tokstudiow/shared/i18n/format';
import { ATTEMPT_LABELS, COMPONENT_LABELS } from '@tokstudiow/shared/i18n/labels';
import { transcriptByTerm } from '@tokstudiow/shared/lib/transcript';
import { session } from '../../api';
import { QueryState } from '../../components/QueryState';
import { colors, common } from '../../theme';

/** Indeks: zatwierdzone oceny końcowe na każdym kierunku, pogrupowane po semestrze, ze średnią. */
export default function TranscriptTab() {
    const transcript = useQuery({
        queryKey: ['me', 'transcript'],
        queryFn: () => session.request<StudyTranscript[]>('/api/me/transcript'),
    });

    return (
        <QueryState query={transcript}>
            {(studies) => (
                <ScrollView
                    contentContainerStyle={styles.content}
                    refreshControl={
                        <RefreshControl refreshing={transcript.isRefetching} onRefresh={() => void transcript.refetch()} />
                    }
                >
                    {studies.length === 0 && <Text style={common.muted}>Nie masz jeszcze przypisanych studiów.</Text>}
                    {studies.map((study) => (
                        <View key={study.studyId} style={styles.study}>
                            <View style={styles.studyHeader}>
                                <Text style={styles.field}>{study.fieldOfStudyName}</Text>
                                <Text style={common.text}>
                                    Średnia:{' '}
                                    <Text style={styles.strong}>
                                        {study.average === null ? 'brak' : formatAverage(study.average)}
                                    </Text>
                                </Text>
                            </View>
                            {study.entries.length === 0 ? (
                                <Text style={common.muted}>Brak zatwierdzonych ocen.</Text>
                            ) : (
                                transcriptByTerm(study.entries).map((term) => (
                                    <View key={term.academicTermName} style={styles.term}>
                                        <Text style={styles.termName}>{term.academicTermName}</Text>
                                        <View style={styles.panel}>
                                            {term.entries.map((entry, i) => (
                                                <EntryRow
                                                    key={`${entry.courseCode}-${entry.componentType}-${entry.attempt}`}
                                                    entry={entry}
                                                    last={i === term.entries.length - 1}
                                                />
                                            ))}
                                        </View>
                                    </View>
                                ))
                            )}
                        </View>
                    ))}
                </ScrollView>
            )}
        </QueryState>
    );
}

function EntryRow({ entry, last }: { entry: TranscriptEntry; last: boolean }) {
    return (
        <View
            style={[styles.row, last && styles.lastRow]}
            accessible
            accessibilityLabel={`${entry.courseName}, ${COMPONENT_LABELS[entry.componentType]}, ${ATTEMPT_LABELS[entry.attempt]}, ocena ${entry.gradeLabel}${entry.passing ? '' : ', niezaliczone'}, ${entry.ects} ECTS`}
        >
            <View style={styles.course}>
                <Text style={styles.courseName}>{entry.courseName}</Text>
                <Text style={common.muted}>
                    {COMPONENT_LABELS[entry.componentType]} · {ATTEMPT_LABELS[entry.attempt]} · {entry.ects} ECTS
                </Text>
            </View>
            <Text style={[styles.grade, !entry.passing && styles.failed]}>{entry.gradeLabel}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    content: { padding: 16, gap: 24 },
    study: { gap: 12 },
    studyHeader: { gap: 2 },
    field: { fontSize: 18, fontWeight: '700', color: colors.ink },
    strong: { fontWeight: '700' },
    term: { gap: 6 },
    termName: { fontSize: 15, fontWeight: '600', color: colors.muted },
    panel: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 6 },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderBottomColor: colors.line,
        borderBottomWidth: 1,
    },
    lastRow: { borderBottomWidth: 0 },
    course: { flex: 1, gap: 2 },
    courseName: { fontSize: 15, fontWeight: '600', color: colors.ink },
    grade: { fontSize: 17, fontWeight: '700', color: colors.ink },
    failed: { color: colors.danger },
});
