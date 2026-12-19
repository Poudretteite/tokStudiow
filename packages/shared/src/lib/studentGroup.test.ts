import { describe, expect, it } from 'vitest';
import type { AssessmentItem, PartialGrade } from '../api/types';
import { attendanceSummary, itemGrades, itemWeight } from './studentGroup';

const item = (id: string, overrides: Partial<AssessmentItem> = {}): AssessmentItem => ({
    id,
    name: `Element ${id}`,
    gradingType: 'NUMERIC',
    gradingScaleId: 'scale',
    weightPercent: 50,
    orderIndex: 0,
    plannedDate: null,
    ...overrides,
});

const grade = (assessmentItemId: string, attempt: number, gradeLabel: string): PartialGrade => ({
    id: `${assessmentItemId}-${attempt}`,
    enrollmentId: 'e',
    studentId: 's',
    studentFirstName: 'Anna',
    studentLastName: 'Nowak',
    albumNumber: '123456',
    assessmentItemId,
    assessmentItemName: `Element ${assessmentItemId}`,
    gradeLabel,
    numericValue: null,
    passing: gradeLabel !== '2.0',
    attempt,
    issuedAt: '2026-11-20T10:00:00Z',
});

describe('itemGrades', () => {
    it('takes the latest attempt as the grade and keeps earlier ones, whatever order they come in', () => {
        const [kolokwium] = itemGrades([item('k')], [grade('k', 2, '3.5'), grade('k', 1, '2.0')]);

        expect(kolokwium.current?.gradeLabel).toBe('3.5');
        expect(kolokwium.earlier.map((g) => g.gradeLabel)).toEqual(['2.0']);
    });

    it('lists items without a grade too, in the order from the API', () => {
        const rows = itemGrades([item('b'), item('a')], [grade('a', 1, '4.0')]);

        expect(rows.map((r) => r.item.id)).toEqual(['b', 'a']);
        expect(rows[0].current).toBeNull();
        expect(rows[0].earlier).toEqual([]);
        expect(rows[1].current?.gradeLabel).toBe('4.0');
    });
});

describe('itemWeight', () => {
    it('shows a percentage, or pass/fail for items without a numeric grade', () => {
        expect(itemWeight({ gradingType: 'NUMERIC', weightPercent: 40 })).toBe('40%');
        expect(itemWeight({ gradingType: 'PASS_FAIL', weightPercent: 0 })).toBe('zal/nzal');
    });
});

describe('attendanceSummary', () => {
    it('counts being late as attending', () => {
        expect(
            attendanceSummary([{ status: 'PRESENT' }, { status: 'LATE' }, { status: 'ABSENT' }, { status: 'EXCUSED' }]),
        ).toEqual({ attended: 2, total: 4, percent: 50 });
    });

    it('rounds the percentage', () => {
        expect(attendanceSummary([{ status: 'PRESENT' }, { status: 'PRESENT' }, { status: 'ABSENT' }]).percent).toBe(67);
    });

    it('has no percentage before the first entry', () => {
        expect(attendanceSummary([])).toEqual({ attended: 0, total: 0, percent: null });
    });
});
