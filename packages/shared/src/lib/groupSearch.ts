import type { ClassGroup } from '../api/types';
import { COMPONENT_LABELS } from '../i18n/labels';

/** Małe litery bez polskich znaków: „Zielińska” znajdzie się także po „zielinska”. */
function normalize(text: string): string {
    return text
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .replace(/ł/g, 'l');
}

/**
 * Wyszukiwanie grup: każde słowo zapytania musi pasować do przedmiotu, kodu, formy zajęć,
 * prowadzącego albo numeru grupy (np. „bazy lab 2”, „INF-BD”, „zielinska”, „gr 1”).
 */
export function matchesGroup(group: ClassGroup, query: string): boolean {
    const words = normalize(query).split(/\s+/).filter((w) => w !== '' && w !== 'gr' && w !== 'gr.');
    if (words.length === 0) {
        return true;
    }
    const fields = normalize(
        [
            group.courseName,
            group.courseCode,
            COMPONENT_LABELS[group.componentType],
            group.lecturerFirstName,
            group.lecturerLastName,
        ].join(' '),
    ).split(/\s+/);
    const number = String(group.groupNumber);
    return words.every((w) => (/^\d+$/.test(w) ? w === number : fields.some((f) => f.includes(w))));
}
