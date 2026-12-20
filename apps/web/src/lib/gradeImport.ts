/**
 * Import ocen cząstkowych z arkusza (wklejka z Excela albo plik CSV). Czysta logika bez Reacta,
 * z własnymi testami. Studenta rozpoznajemy po numerze albumu, kolumny ocen przypisujemy
 * do elementów zaliczenia po nagłówku albo ręcznie. Serwer sprawdza każdy wpis jeszcze raz.
 */

import type { AssessmentItem, GradeValue, GradingScale, PartialGrade, RosterEntry } from '@tokstudiow/shared/api/types';
import { parseGrade } from '@tokstudiow/shared/i18n/grades';
import { splitTable } from './csv';
import { splitAttempts } from '@tokstudiow/shared/lib/attempts';

/** Limity serwera: kolumn w jednym imporcie i ocen łącznie. */
export const MAX_IMPORT_COLUMNS = 30;
export const MAX_IMPORT_GRADES = 3000;

export interface Sheet {
    /** komórki pierwszego wiersza, jeśli był nagłówkiem */
    header: string[] | null;
    body: string[][];
    columnCount: number;
    /** kolumna z numerami albumów; null, gdy nie da się jej rozpoznać */
    albumColumn: number | null;
    /** podpowiedź: element zaliczenia dla każdej kolumny (null = pomiń) */
    suggested: (string | null)[];
}

export function normalizeAlbum(value: string): string {
    return value.replace(/\s+/g, '').toLowerCase();
}

/** Nagłówek bez wielkości liter, polskich znaków, interpunkcji i nadmiarowych spacji. */
export function normalizeName(value: string): string {
    return value
        .toLowerCase()
        .replace(/ł/g, 'l')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

const ALBUM_HEADERS = ['album', 'nr albumu', 'numer albumu', 'nr indeksu', 'numer indeksu', 'indeks'];

/** Tekst arkusza → kolumny z rozpoznaną kolumną albumów, nagłówkiem i podpowiedzią przypisania. */
export function readSheet(text: string, roster: RosterEntry[], items: AssessmentItem[]): Sheet {
    const { table } = splitTable(text);
    const columnCount = Math.max(0, ...table.map((row) => row.length));
    if (table.length === 0) {
        return { header: null, body: [], columnCount: 0, albumColumn: null, suggested: [] };
    }

    const albums = new Set(roster.map((r) => normalizeAlbum(r.albumNumber)));
    const isAlbum = (cell: string | undefined) => cell !== undefined && albums.has(normalizeAlbum(cell));

    // kolumna albumów: ta, w której najwięcej komórek to numery albumów studentów z grupy
    let albumColumn: number | null = null;
    let best = 0;
    for (let c = 0; c < columnCount; c++) {
        const hits = table.filter((row) => isAlbum(row[c])).length;
        if (hits > best) {
            best = hits;
            albumColumn = c;
        }
    }

    const first = table[0];
    const firstNames = first.map(normalizeName);
    const headerAlbum = firstNames.findIndex((name) => ALBUM_HEADERS.includes(name));
    if (albumColumn === null && headerAlbum >= 0) {
        albumColumn = headerAlbum;
    }
    // nagłówek: pierwszy wiersz bez numeru albumu z grupy, a przy tym nie wygląda jak wiersz danych
    const headerDetected =
        !first.some(isAlbum) && (headerAlbum >= 0 || first.some((cell) => /[a-ząćęłńóśźż]{3,}/i.test(cell)));
    const header = headerDetected ? first : null;
    const body = headerDetected ? table.slice(1) : table;

    const byName = new Map(items.map((item) => [normalizeName(item.name), item.id]));
    const used = new Set<string>();
    const suggested = Array.from({ length: columnCount }, (_, c) => {
        if (!header || c === albumColumn) return null;
        const id = byName.get(normalizeName(header[c] ?? ''));
        if (!id || used.has(id)) return null;
        used.add(id);
        return id;
    });

    return { header, body, columnCount, albumColumn, suggested };
}

const NUMERIC_WORDS: Record<string, string> = {
    ndst: '2,0',
    nd: '2,0',
    dst: '3,0',
    'dst+': '3,5',
    '+dst': '3,5',
    db: '4,0',
    'db+': '4,5',
    '+db': '4,5',
    bdb: '5,0',
};
const PASS_WORDS = ['zal', 'zaliczone', 'zaliczono', 'zaliczenie', 'tak'];
const FAIL_WORDS = ['nzal', 'niezal', 'niezaliczone', 'niezaliczono', 'nie', 'brakzal', 'brakzaliczenia'];

/**
 * Komórka arkusza → wartość ze skali. Oprócz zapisu z klawiatury (parseGrade) rozumie
 * zapisy z dzienników: „3.5”, „3,50”, „4+”, „db+”, „bdb”, „zal.”, „nie zal.”.
 * undefined – pusta komórka (pomijamy), null – wartości nie ma w skali.
 */
export function parseCell(input: string, scale: GradingScale): GradeValue | null | undefined {
    const text = input.trim().toLowerCase();
    if (!text) {
        return undefined;
    }
    const byLabel = (label: string) => scale.values.find((v) => v.label.toLowerCase() === label) ?? null;

    if (scale.type === 'PASS_FAIL') {
        const word = text.replace(/[\s.]/g, '');
        if (PASS_WORDS.includes(word)) return byLabel('zal');
        if (FAIL_WORDS.includes(word)) return byLabel('nzal');
        return parseGrade(text, scale) ?? null;
    }

    const word = text.replace(/[\s.]/g, '');
    if (NUMERIC_WORDS[word]) return byLabel(NUMERIC_WORDS[word]);
    const plus = /^([34])\+$/.exec(word);
    if (plus) return byLabel(`${plus[1]},5`);
    if (/^\d([.,]\d+)?$/.test(text)) {
        const number = Number(text.replace(',', '.'));
        return scale.values.find((v) => v.numericValue !== null && Math.abs(v.numericValue - number) < 1e-9) ?? null;
    }
    return parseGrade(text, scale) ?? null;
}

export type CellState = 'new' | 'retake' | 'same' | 'invalid' | 'empty';

export interface CheckedCell {
    itemId: string;
    raw: string;
    value?: GradeValue;
    state: CellState;
    /** poprzednia (liczona) ocena z tego elementu */
    previous?: string;
}

export interface CheckedImportRow {
    /** numer wiersza w arkuszu, od 1 */
    line: number;
    album: string;
    student?: RosterEntry;
    error?: string;
    cells: CheckedCell[];
}

export interface ImportPlan {
    rows: CheckedImportRow[];
    columns: { assessmentItemId: string; entries: { enrollmentId: string; gradeValueId: string }[] }[];
    gradeCount: number;
    errorRows: number;
    sameSkipped: number;
    /** błąd przypisania kolumn – blokuje zapis */
    mappingError?: string;
}

export interface ImportContext {
    roster: RosterEntry[];
    items: AssessmentItem[];
    scales: GradingScale[];
    grades: PartialGrade[];
    /** zapisy z zatwierdzoną oceną końcową – ich ocen cząstkowych nie można już zmieniać */
    lockedEnrollments: Set<string>;
}

/**
 * Sprawdza każdy wiersz według przypisania kolumn i składa żądanie importu.
 * Wiersz z jakimkolwiek błędem jest pomijany w całości, żeby nie zapisać połowy ocen studenta.
 */
export function checkImport(
    sheet: Sheet,
    albumColumn: number | null,
    mapping: (string | null)[],
    context: ImportContext,
    options: { skipSame: boolean },
): ImportPlan {
    const empty: ImportPlan = { rows: [], columns: [], gradeCount: 0, errorRows: 0, sameSkipped: 0 };
    if (albumColumn === null) {
        return { ...empty, mappingError: 'Wskaż kolumnę z numerami albumów.' };
    }
    const mapped = mapping
        .map((itemId, column) => ({ itemId, column }))
        .filter((m): m is { itemId: string; column: number } => m.itemId !== null && m.column !== albumColumn);
    if (mapped.length === 0) {
        return { ...empty, mappingError: 'Przypisz co najmniej jedną kolumnę do elementu zaliczenia.' };
    }
    const itemIds = mapped.map((m) => m.itemId);
    if (new Set(itemIds).size !== itemIds.length) {
        return { ...empty, mappingError: 'Każdy element zaliczenia można przypisać tylko do jednej kolumny.' };
    }
    if (mapped.length > MAX_IMPORT_COLUMNS) {
        return { ...empty, mappingError: `Jeden import może mieć najwyżej ${MAX_IMPORT_COLUMNS} kolumn ocen.` };
    }

    const studentByAlbum = new Map(context.roster.map((r) => [normalizeAlbum(r.albumNumber), r]));
    const albumCount = new Map<string, number>();
    sheet.body.forEach((row) => {
        const album = normalizeAlbum(row[albumColumn] ?? '');
        if (album) albumCount.set(album, (albumCount.get(album) ?? 0) + 1);
    });
    const itemById = new Map(context.items.map((i) => [i.id, i]));
    const scaleById = new Map(context.scales.map((s) => [s.id, s]));
    const offset = sheet.header ? 2 : 1;

    const rows: CheckedImportRow[] = [];
    sheet.body.forEach((cells, index) => {
        const album = (cells[albumColumn] ?? '').trim();
        const checked: CheckedCell[] = mapped.map(({ itemId, column }) => {
            const raw = (cells[column] ?? '').trim();
            const scale = scaleById.get(itemById.get(itemId)?.gradingScaleId ?? '');
            const value = scale ? parseCell(raw, scale) : null;
            if (value === undefined) return { itemId, raw, state: 'empty' };
            if (value === null) return { itemId, raw, state: 'invalid' };
            return { itemId, raw, value, state: 'new' };
        });
        // wiersz bez albumu i bez ocen (np. podsumowanie pod tabelą) pomijamy bez komunikatu
        if (!album && checked.every((c) => c.state === 'empty')) {
            return;
        }

        const student = studentByAlbum.get(normalizeAlbum(album));
        let error: string | undefined;
        if (!album) {
            error = 'Brak numeru albumu.';
        } else if (!student) {
            error = 'Nie ma takiego studenta w tej grupie.';
        } else if ((albumCount.get(normalizeAlbum(album)) ?? 0) > 1) {
            error = 'Numer albumu powtarza się w arkuszu.';
        } else if (context.lockedEnrollments.has(student.enrollmentId) && checked.some((c) => c.state !== 'empty')) {
            error = 'Ocena końcowa jest zatwierdzona – ocen cząstkowych nie można już zmieniać.';
        } else if (checked.some((c) => c.state === 'invalid')) {
            error = 'Wartość spoza skali ocen.';
        }

        if (student) {
            for (const cell of checked) {
                const { current } = splitAttempts(
                    context.grades.filter((g) => g.enrollmentId === student.enrollmentId && g.assessmentItemId === cell.itemId),
                );
                if (current) {
                    cell.previous = current.gradeLabel;
                    if (cell.value) {
                        cell.state = current.gradeLabel === cell.value.label ? 'same' : 'retake';
                    }
                }
            }
        }
        rows.push({ line: index + offset, album, student, error, cells: checked });
    });

    let sameSkipped = 0;
    const columns = mapped.map(({ itemId }) => ({ assessmentItemId: itemId, entries: [] as { enrollmentId: string; gradeValueId: string }[] }));
    for (const row of rows) {
        if (row.error || !row.student) continue;
        row.cells.forEach((cell, i) => {
            if (!cell.value) return;
            if (cell.state === 'same' && options.skipSame) {
                sameSkipped++;
                return;
            }
            columns[i].entries.push({ enrollmentId: row.student!.enrollmentId, gradeValueId: cell.value.id });
        });
    }
    const nonEmpty = columns.filter((c) => c.entries.length > 0);
    const gradeCount = nonEmpty.reduce((sum, c) => sum + c.entries.length, 0);
    const plan: ImportPlan = {
        rows,
        columns: nonEmpty,
        gradeCount,
        errorRows: rows.filter((r) => r.error).length,
        sameSkipped,
    };
    if (gradeCount > MAX_IMPORT_GRADES) {
        plan.mappingError = `Jeden import może mieć najwyżej ${MAX_IMPORT_GRADES} ocen – podziel arkusz.`;
    }
    return plan;
}

export interface PastedColumn {
    /** tekst oceny dla zapisu w grupie (enrollmentId → wpis) */
    drafts: Record<string, string>;
    /** true – wiersze dopasowano po numerze albumu, false – po kolei od wskazanej osoby */
    byAlbum: boolean;
    /** wiersze, których nie udało się przypisać (nieznany album albo więcej wierszy niż osób) */
    skipped: number;
}

/**
 * Wklejenie z arkusza w kolumnę „Wpisz oceny”. Gdy wiersze mają numer albumu (np. „123456⇥4,5”),
 * oceny trafiają do właściwych osób niezależnie od kolejności. Sama kolumna ocen wypełnia
 * kolejne osoby od pola, w które wklejono. Pojedynczej wartości nie obsługujemy (zwykłe wklejenie).
 */
export function pasteColumn(text: string, roster: RosterEntry[], startIndex: number): PastedColumn | null {
    const lines = text.replace(/\r/g, '').split('\n');
    if (lines.at(-1)?.trim() === '') {
        lines.pop();
    }
    const rows = lines.map((line) => line.split(/\t|;/).map((cell) => cell.trim()));
    if (rows.length < 2 && (rows[0]?.length ?? 0) < 2) {
        return null;
    }

    const byAlbumNumber = new Map(roster.map((s) => [normalizeAlbum(s.albumNumber), s.enrollmentId]));
    const albumCell = (row: string[]) => row.findIndex((cell) => byAlbumNumber.has(normalizeAlbum(cell)));
    const drafts: Record<string, string> = {};
    let skipped = 0;

    if (rows.some((row) => row.length >= 2 && albumCell(row) >= 0)) {
        for (const row of rows) {
            const index = albumCell(row);
            // ocena to ostatnia niepusta komórka obok albumu (zwykle po nazwisku i imieniu)
            const grade = row.filter((cell, i) => i !== index && cell !== '').at(-1);
            if (index < 0 || grade === undefined) {
                skipped++;
            } else {
                drafts[byAlbumNumber.get(normalizeAlbum(row[index]))!] = grade;
            }
        }
        return { drafts, byAlbum: true, skipped };
    }

    rows.forEach((row, i) => {
        const student = roster[startIndex + i];
        if (student) {
            drafts[student.enrollmentId] = row[0];
        } else {
            skipped++;
        }
    });
    return { drafts, byAlbum: false, skipped };
}
