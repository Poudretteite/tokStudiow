/**
 * Wspólne czytanie tabel wklejonych z Excela lub wczytanych z pliku CSV
 * (import studentów, import ocen). Czysta logika bez Reacta.
 */

export type Delimiter = '\t' | ';' | ',';

/** Tabulator (wklejka z Excela), a jeśli go nie ma – częstszy z ; i , w pierwszym wierszu. */
export function detectDelimiter(firstLine: string): Delimiter {
    if (firstLine.includes('\t')) {
        return '\t';
    }
    const semicolons = firstLine.split(';').length - 1;
    const commas = firstLine.split(',').length - 1;
    return semicolons >= commas && semicolons > 0 ? ';' : ',';
}

/** Jeden wiersz CSV z obsługą pól w cudzysłowach ("Kowalska, Anna") i podwójnych cudzysłowów. */
export function splitLine(line: string, delimiter: string): string[] {
    const cells: string[] = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (quoted) {
            if (ch === '"' && line[i + 1] === '"') {
                cell += '"';
                i++;
            } else if (ch === '"') {
                quoted = false;
            } else {
                cell += ch;
            }
        } else if (ch === '"' && cell.trim() === '') {
            quoted = true;
            cell = '';
        } else if (ch === delimiter) {
            cells.push(cell.trim());
            cell = '';
        } else {
            cell += ch;
        }
    }
    cells.push(cell.trim());
    return cells;
}

/** Cały tekst → komórki; puste wiersze i znak BOM są pomijane. */
export function splitTable(text: string): { table: string[][]; delimiter: Delimiter } {
    const lines = text
        .replace(/^﻿/, '')
        .split(/\r\n|\n|\r/)
        .filter((line) => line.trim() !== '');
    if (lines.length === 0) {
        return { table: [], delimiter: ',' };
    }
    const delimiter = detectDelimiter(lines[0]);
    return { table: lines.map((line) => splitLine(line, delimiter)), delimiter };
}

/**
 * Zawartość pliku CSV jako tekst. „CSV UTF-8” z Excela czyta się wprost; zwykłe „CSV”
 * z polskiego Excela jest w Windows-1250, więc gdy bajty nie są poprawnym UTF-8, próbujemy tego kodowania.
 */
export function decodeCsv(bytes: ArrayBuffer): string {
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
        return new TextDecoder('windows-1250').decode(bytes);
    }
}
