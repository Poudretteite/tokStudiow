/** Grupa biorąca udział w podziale: ilu ma już zapisanych i ile ma miejsc (null – bez limitu). */
export interface SplitGroup {
    id: string;
    enrolled: number;
    capacity: number | null;
}

export interface SplitPart {
    groupId: string;
    studyIds: string[];
}

/**
 * Równy podział studentów między grupy: po zapisie grupy mają jak najbardziej wyrównane liczebności
 * (z uwzględnieniem już zapisanych i limitów miejsc). Studenci trafiają do grup kolejnymi blokami
 * w podanej kolejności (np. alfabetycznie: A–K do grupy 1, L–Z do grupy 2).
 * Zwraca null, gdy wszystkie wolne miejsca nie wystarczą.
 */
export function splitEvenly(studyIds: string[], groups: SplitGroup[]): SplitPart[] | null {
    const counts = groups.map(() => 0);
    for (let n = 0; n < studyIds.length; n++) {
        let best = -1;
        groups.forEach((g, i) => {
            const size = g.enrolled + counts[i];
            const hasRoom = g.capacity === null || size < g.capacity;
            if (hasRoom && (best === -1 || size < groups[best].enrolled + counts[best])) {
                best = i;
            }
        });
        if (best === -1) {
            return null;
        }
        counts[best]++;
    }
    let next = 0;
    return groups
        .map((g, i) => {
            const part = { groupId: g.id, studyIds: studyIds.slice(next, next + counts[i]) };
            next += counts[i];
            return part;
        })
        .filter((p) => p.studyIds.length > 0);
}
