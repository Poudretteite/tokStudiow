import type { AssessmentItem, MyAttendance, PartialGrade } from '../api/types';

/** Element zaliczenia z oceną studenta: obowiązuje ostatnia próba, wcześniejsze są dla informacji. */
export interface ItemGrade {
    item: AssessmentItem;
    current: PartialGrade | null;
    earlier: PartialGrade[];
}

/** Oceny cząstkowe studenta przy elementach zaliczenia (w kolejności z API, czyli ustalonej przez prowadzącego). */
export function itemGrades(items: AssessmentItem[], grades: PartialGrade[]): ItemGrade[] {
    return items.map((item) => {
        const attempts = grades.filter((g) => g.assessmentItemId === item.id).sort((a, b) => a.attempt - b.attempt);
        return { item, current: attempts.at(-1) ?? null, earlier: attempts.slice(0, -1) };
    });
}

/** Waga elementu jak w dzienniku: procent albo „zal/nzal” dla zaliczeń bez oceny liczbowej. */
export function itemWeight(item: Pick<AssessmentItem, 'gradingType' | 'weightPercent'>): string {
    return item.gradingType === 'PASS_FAIL' ? 'zal/nzal' : `${item.weightPercent}%`;
}

export interface AttendanceSummary {
    /** obecny lub spóźniony */
    attended: number;
    total: number;
    /** zaokrąglony procent; null, gdy nie ma jeszcze żadnych wpisów */
    percent: number | null;
}

/** Podsumowanie obecności: spóźnienie liczy się jako obecność. */
export function attendanceSummary(records: Pick<MyAttendance, 'status'>[]): AttendanceSummary {
    const attended = records.filter((r) => r.status === 'PRESENT' || r.status === 'LATE').length;
    return {
        attended,
        total: records.length,
        percent: records.length === 0 ? null : Math.round((attended / records.length) * 100),
    };
}
