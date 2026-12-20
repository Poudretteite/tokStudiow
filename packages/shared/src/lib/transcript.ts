import type { TranscriptEntry } from '../api/types';

export interface TranscriptTerm {
    academicTermName: string;
    entries: TranscriptEntry[];
}

/**
 * Wpisy indeksu pogrupowane po semestrze. API zwraca je już posortowane (semestr od najstarszego,
 * przedmiot, termin), więc grupy i wpisy zachowują tę kolejność.
 */
export function transcriptByTerm(entries: TranscriptEntry[]): TranscriptTerm[] {
    const terms: TranscriptTerm[] = [];
    for (const entry of entries) {
        const last = terms.at(-1);
        if (last?.academicTermName === entry.academicTermName) {
            last.entries.push(entry);
        } else {
            terms.push({ academicTermName: entry.academicTermName, entries: [entry] });
        }
    }
    return terms;
}
