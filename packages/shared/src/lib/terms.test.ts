import { describe, expect, it } from 'vitest';
import type { AcademicTerm } from '../api/types';
import { suggestNextTerm } from './terms';

function term(type: AcademicTerm['type'], startDate: string, endDate: string): AcademicTerm {
    return {
        id: startDate,
        name: startDate,
        type,
        startDate,
        endDate,
        examSessionEnd: endDate,
        correctionDeadline: endDate,
        retakeSessionEnd: endDate,
        retakeCorrectionDeadline: endDate,
        current: false,
    };
}

describe('suggestNextTerm', () => {
    it('po zimowym proponuje letni od następnego dnia', () => {
        expect(suggestNextTerm([term('WINTER', '2026-10-01', '2027-02-20')])).toEqual({
            name: '2026/2027 letni',
            type: 'SUMMER',
            startDate: '2027-02-21',
            endDate: '2027-09-30',
        });
    });

    it('po letnim proponuje zimowy kolejnego roku akademickiego', () => {
        const terms = [term('WINTER', '2026-10-01', '2027-02-20'), term('SUMMER', '2027-02-21', '2027-09-30')];
        expect(suggestNextTerm(terms)).toEqual({
            name: '2027/2028 zimowy',
            type: 'WINTER',
            startDate: '2027-10-01',
            endDate: '2028-02-20',
        });
    });

    it('nie nachodzi na letni, który kończy się po 1 października', () => {
        expect(suggestNextTerm([term('SUMMER', '2027-02-21', '2027-10-05')]).startDate).toBe('2027-10-06');
    });

    it('bez semestrów bierze rok akademicki z dzisiejszej daty', () => {
        expect(suggestNextTerm([], new Date(2026, 10, 29)).name).toBe('2026/2027 zimowy');
        expect(suggestNextTerm([], new Date(2027, 0, 10)).name).toBe('2026/2027 zimowy');
        expect(suggestNextTerm([], new Date(2027, 3, 10)).name).toBe('2026/2027 letni');
    });
});
