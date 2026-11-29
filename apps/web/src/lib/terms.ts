import type { AcademicTerm } from '../api/types';

export type TermType = AcademicTerm['type'];

export interface TermDraft {
    name: string;
    type: TermType;
    startDate: string;
    endDate: string;
}

export const TERM_TYPE_LABELS: Record<TermType, string> = { WINTER: 'zimowy', SUMMER: 'letni' };

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(day)}`;

/** Dzień po podanej dacie RRRR-MM-DD (bez stref czasowych – liczymy na datach UTC). */
function dayAfter(date: string): string {
    const d = new Date(`${date}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
}

function winter(year: number): TermDraft {
    return { name: `${year}/${year + 1} zimowy`, type: 'WINTER', startDate: iso(year, 10, 1), endDate: iso(year + 1, 2, 20) };
}

function summer(year: number, startDate = iso(year + 1, 2, 21)): TermDraft {
    return { name: `${year}/${year + 1} letni`, type: 'SUMMER', startDate, endDate: iso(year + 1, 9, 30) };
}

/**
 * Propozycja kolejnego semestru, żeby administrator zwykle tylko zatwierdził formularz:
 * po zimowym – letni tego samego roku akademickiego od następnego dnia, po letnim – zimowy następnego roku.
 * Bez semestrów – rok akademicki z dzisiejszej daty (od września zimowy, od marca letni).
 */
export function suggestNextTerm(terms: AcademicTerm[], today: Date = new Date()): TermDraft {
    const latest = [...terms].sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
    if (!latest) {
        const year = today.getFullYear();
        const month = today.getMonth() + 1;
        if (month >= 9) {
            return winter(year);
        }
        return month <= 2 ? winter(year - 1) : summer(year - 1);
    }
    const startYear = Number(latest.startDate.slice(0, 4));
    if (latest.type === 'WINTER') {
        return summer(startYear, dayAfter(latest.endDate));
    }
    // letni zaczyna się w drugim roku kalendarzowym roku akademickiego – kolejny zimowy startuje w tym samym
    const next = winter(startYear);
    const afterLatest = dayAfter(latest.endDate);
    return afterLatest > next.startDate ? { ...next, startDate: afterLatest } : next;
}
