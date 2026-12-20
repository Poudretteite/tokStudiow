import { describe, expect, it } from 'vitest';
import type { TranscriptEntry } from '../api/types';
import { transcriptByTerm } from './transcript';

const entry = (courseName: string, academicTermName: string, overrides: Partial<TranscriptEntry> = {}): TranscriptEntry => ({
    courseCode: courseName.slice(0, 3).toUpperCase(),
    courseName,
    componentType: 'LECTURE',
    ects: 5,
    academicTermName,
    attempt: 'FIRST',
    gradeLabel: '4,0',
    numericValue: 4,
    passing: true,
    approvedAt: '2026-02-10T10:00:00Z',
    ...overrides,
});

describe('transcriptByTerm', () => {
    it('groups entries by term and keeps the order from the API', () => {
        const entries = [
            entry('Analiza', 'Zima 2025/26'),
            entry('Bazy danych', 'Zima 2025/26', { attempt: 'FIRST', gradeLabel: '2,0', passing: false }),
            entry('Bazy danych', 'Zima 2025/26', { attempt: 'SECOND' }),
            entry('Sieci', 'Lato 2025/26'),
        ];

        const terms = transcriptByTerm(entries);

        expect(terms.map((t) => t.academicTermName)).toEqual(['Zima 2025/26', 'Lato 2025/26']);
        expect(terms[0].entries.map((e) => `${e.courseName} ${e.attempt}`)).toEqual([
            'Analiza FIRST',
            'Bazy danych FIRST',
            'Bazy danych SECOND',
        ]);
        expect(terms[1].entries).toHaveLength(1);
    });

    it('returns no terms for an empty transcript', () => {
        expect(transcriptByTerm([])).toEqual([]);
    });
});
