import { describe, expect, it } from 'vitest';
import { splitEvenly } from './split';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `s${i + 1}`);

describe('splitEvenly', () => {
    it('dzieli po równo kolejnymi blokami, nadwyżka trafia do pierwszych grup', () => {
        const parts = splitEvenly(ids(7), [
            { id: 'g1', enrolled: 0, capacity: null },
            { id: 'g2', enrolled: 0, capacity: null },
            { id: 'g3', enrolled: 0, capacity: null },
        ]);
        expect(parts).toEqual([
            { groupId: 'g1', studyIds: ['s1', 's2', 's3'] },
            { groupId: 'g2', studyIds: ['s4', 's5'] },
            { groupId: 'g3', studyIds: ['s6', 's7'] },
        ]);
    });

    it('wyrównuje liczebności z uwzględnieniem już zapisanych i pomija pełne grupy', () => {
        const parts = splitEvenly(ids(4), [
            { id: 'g1', enrolled: 3, capacity: null },
            { id: 'g2', enrolled: 0, capacity: null },
            { id: 'g3', enrolled: 1, capacity: 1 },
        ]);
        expect(parts).toEqual([
            { groupId: 'g1', studyIds: ['s1'] },
            { groupId: 'g2', studyIds: ['s2', 's3', 's4'] },
        ]);
    });

    it('zwraca null, gdy brakuje miejsc', () => {
        expect(splitEvenly(ids(3), [
            { id: 'g1', enrolled: 0, capacity: 1 },
            { id: 'g2', enrolled: 0, capacity: 1 },
        ])).toBeNull();
    });
});
