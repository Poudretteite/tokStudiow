import { describe, expect, it } from 'vitest';
import type { ClassGroup } from '../api/types';
import { matchesGroup } from './groupSearch';

const group = {
    courseName: 'Bazy danych',
    courseCode: 'INF-BD',
    componentType: 'LAB',
    lecturerFirstName: 'Marta',
    lecturerLastName: 'Zielińska',
    groupNumber: 2,
} as ClassGroup;

describe('matchesGroup', () => {
    it('każde słowo musi pasować: przedmiot, forma, numer grupy, prowadzący, kod', () => {
        expect(matchesGroup(group, 'bazy lab 2')).toBe(true);
        expect(matchesGroup(group, 'inf-bd')).toBe(true);
        expect(matchesGroup(group, 'zielinska')).toBe(true);
        expect(matchesGroup(group, 'gr. 2')).toBe(true);
        expect(matchesGroup(group, '')).toBe(true);
    });

    it('numer grupy musi się zgadzać dokładnie, a nieznane słowo wyklucza', () => {
        expect(matchesGroup(group, 'bazy 1')).toBe(false);
        expect(matchesGroup(group, 'bazy 12')).toBe(false);
        expect(matchesGroup(group, 'bazy wykład')).toBe(false);
    });
});
