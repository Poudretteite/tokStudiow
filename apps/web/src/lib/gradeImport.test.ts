import { describe, expect, it } from 'vitest';
import type { AssessmentItem, GradingScale, PartialGrade, RosterEntry } from '@tokstudiow/shared/api/types';
import { checkImport, normalizeName, parseCell, pasteColumn, readSheet, type ImportContext } from './gradeImport';

const numeric: GradingScale = {
    id: 'num',
    name: 'Ocena',
    type: 'NUMERIC',
    values: ['2,0', '3,0', '3,5', '4,0', '4,5', '5,0'].map((label) => ({
        id: `n${label}`,
        label,
        numericValue: Number(label.replace(',', '.')),
        passing: label !== '2,0',
    })),
};
const passFail: GradingScale = {
    id: 'pf',
    name: 'Zaliczenie',
    type: 'PASS_FAIL',
    values: [
        { id: 'pzal', label: 'zal', numericValue: null, passing: true },
        { id: 'pnzal', label: 'nzal', numericValue: null, passing: false },
    ],
};

const student = (enrollmentId: string, albumNumber: string, lastName: string): RosterEntry => ({
    enrollmentId,
    studyId: `s${enrollmentId}`,
    studentId: `u${enrollmentId}`,
    firstName: 'Anna',
    lastName,
    albumNumber,
    enrolledAt: '2026-10-01',
});
const roster = [student('e1', '1001', 'Nowak'), student('e2', '1002', 'Kowalska'), student('e3', '1003', 'Wiśniewska')];

const item = (id: string, name: string, scale: GradingScale): AssessmentItem => ({
    id,
    name,
    gradingType: scale.type,
    gradingScaleId: scale.id,
    weightPercent: 50,
    orderIndex: 1,
    plannedDate: null,
});
const items = [item('k1', 'Kolokwium 1', numeric), item('k2', 'Kolokwium 2', numeric), item('spr', 'Sprawozdania', passFail)];

const grade = (enrollmentId: string, assessmentItemId: string, gradeLabel: string, attempt = 1) =>
    ({ enrollmentId, assessmentItemId, gradeLabel, attempt }) as PartialGrade;

const context = (overrides: Partial<ImportContext> = {}): ImportContext => ({
    roster,
    items,
    scales: [numeric, passFail],
    grades: [],
    lockedEnrollments: new Set(),
    ...overrides,
});

describe('parseCell', () => {
    it('rozumie zapisy liczbowe i słowne z dzienników', () => {
        const label = (input: string) => parseCell(input, numeric)?.label;
        expect(label('4')).toBe('4,0');
        expect(label('45')).toBe('4,5');
        expect(label('3.5')).toBe('3,5');
        expect(label('3,50')).toBe('3,5');
        expect(label('4+')).toBe('4,5');
        expect(label('dst')).toBe('3,0');
        expect(label('db+')).toBe('4,5');
        expect(label('bdb')).toBe('5,0');
        expect(label('ndst')).toBe('2,0');
    });

    it('odróżnia pustą komórkę od wartości spoza skali', () => {
        expect(parseCell('  ', numeric)).toBeUndefined();
        expect(parseCell('2,5', numeric)).toBeNull();
        expect(parseCell('6', numeric)).toBeNull();
        expect(parseCell('5+', numeric)).toBeNull();
        expect(parseCell('zal', numeric)).toBeNull();
    });

    it('rozumie zaliczenia z kropką i spacją', () => {
        expect(parseCell('zal.', passFail)?.label).toBe('zal');
        expect(parseCell('Zaliczone', passFail)?.label).toBe('zal');
        expect(parseCell('nie zal.', passFail)?.label).toBe('nzal');
        expect(parseCell('n', passFail)?.label).toBe('nzal');
        expect(parseCell('4,0', passFail)).toBeNull();
    });
});

describe('readSheet', () => {
    it('rozpoznaje nagłówek, kolumnę albumów i elementy po nazwach', () => {
        const sheet = readSheet(
            'Nazwisko\tNr albumu\tKOLOKWIUM 2\tSprawozdania\tUwagi\nNowak\t1001\t4\tzal\t\nKowalska\t1002\t3,5\tnzal\tpoprawa',
            roster,
            items,
        );
        expect(sheet.header).not.toBeNull();
        expect(sheet.albumColumn).toBe(1);
        expect(sheet.body).toHaveLength(2);
        expect(sheet.suggested).toEqual([null, null, 'k2', 'spr', null]);
    });

    it('bez nagłówka znajduje album po numerach z grupy', () => {
        const sheet = readSheet('4;1002;Kowalska\n5;1001;Nowak', roster, items);
        expect(sheet.header).toBeNull();
        expect(sheet.albumColumn).toBe(1);
        expect(sheet.suggested).toEqual([null, null, null]);
    });

    it('normalizuje nazwy bez polskich znaków i interpunkcji', () => {
        expect(normalizeName('  Ćwiczenia – Łódź!  ')).toBe('cwiczenia lodz');
    });
});

describe('checkImport', () => {
    const sheet = readSheet(
        [
            'Album;Kolokwium 1;Sprawozdania',
            '1001;4,5;zal',
            '1002;6;zal',
            '9999;3;zal',
            '1003;;',
            ';;',
        ].join('\n'),
        roster,
        items,
    );

    it('składa kolumny tylko z poprawnych wierszy i opisuje błędy', () => {
        const plan = checkImport(sheet, sheet.albumColumn, sheet.suggested, context(), { skipSame: true });
        expect(plan.mappingError).toBeUndefined();
        expect(plan.rows.map((r) => [r.line, r.error])).toEqual([
            [2, undefined],
            [3, 'Wartość spoza skali ocen.'],
            [4, 'Nie ma takiego studenta w tej grupie.'],
            [5, undefined],
        ]);
        expect(plan.columns).toEqual([
            { assessmentItemId: 'k1', entries: [{ enrollmentId: 'e1', gradeValueId: 'n4,5' }] },
            { assessmentItemId: 'spr', entries: [{ enrollmentId: 'e1', gradeValueId: 'pzal' }] },
        ]);
        expect(plan.gradeCount).toBe(2);
        expect(plan.errorRows).toBe(2);
    });

    it('oznacza poprawy i pomija oceny identyczne z wpisanymi', () => {
        const grades = [grade('e1', 'k1', '3,0'), grade('e1', 'k1', '4,5', 2), grade('e1', 'spr', 'nzal')];
        const plan = checkImport(sheet, sheet.albumColumn, sheet.suggested, context({ grades }), { skipSame: true });
        expect(plan.rows[0].cells.map((c) => [c.state, c.previous])).toEqual([
            ['same', '4,5'],
            ['retake', 'nzal'],
        ]);
        expect(plan.sameSkipped).toBe(1);
        expect(plan.gradeCount).toBe(1);

        const all = checkImport(sheet, sheet.albumColumn, sheet.suggested, context({ grades }), { skipSame: false });
        expect(all.gradeCount).toBe(2);
    });

    it('nie przyjmuje ocen studenta z zatwierdzoną oceną końcową', () => {
        const plan = checkImport(sheet, sheet.albumColumn, sheet.suggested, context({ lockedEnrollments: new Set(['e1']) }), {
            skipSame: true,
        });
        expect(plan.rows[0].error).toMatch(/zatwierdzona/);
        expect(plan.gradeCount).toBe(0);
    });

    it('wykrywa powtórzony album w arkuszu', () => {
        const twice = readSheet('1001;4\n1001;5', roster, items);
        const plan = checkImport(twice, 0, [null, 'k1'], context(), { skipSame: true });
        expect(plan.rows.every((r) => r.error === 'Numer albumu powtarza się w arkuszu.')).toBe(true);
        expect(plan.gradeCount).toBe(0);
    });

    it('blokuje zapis przy złym przypisaniu kolumn', () => {
        const twice = readSheet('1001;4;5', roster, items);
        expect(checkImport(twice, 0, [null, 'k1', 'k1'], context(), { skipSame: true }).mappingError).toMatch(/tylko do jednej/);
        expect(checkImport(twice, 0, [null, null, null], context(), { skipSame: true }).mappingError).toMatch(/co najmniej/);
        expect(checkImport(twice, null, [null, 'k1', null], context(), { skipSame: true }).mappingError).toMatch(/albumów/);
    });
});

describe('pasteColumn', () => {
    it('fills the following students from the field the column was pasted into', () => {
        expect(pasteColumn('4,5\n3\n', roster, 1)).toEqual({ drafts: { e2: '4,5', e3: '3' }, byAlbum: false, skipped: 0 });
    });

    it('counts rows that do not fit below the last student', () => {
        expect(pasteColumn('5\n4\n3', roster, 1)?.skipped).toBe(1);
    });

    it('matches rows by album number regardless of their order', () => {
        const text = '1003\tWiśniewska\t5,0\r\n1001\tNowak\t3,5\r\n9999\tObcy\t4\r\n';
        expect(pasteColumn(text, roster, 0)).toEqual({ drafts: { e3: '5,0', e1: '3,5' }, byAlbum: true, skipped: 1 });
    });

    it('leaves a single value to the normal paste', () => {
        expect(pasteColumn('4,5', roster, 0)).toBeNull();
    });
});
