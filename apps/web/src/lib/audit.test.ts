import { describe, expect, it } from 'vitest';
import { ENTITY_LABELS, FIELD_LABELS, nestedParts, valueLabel } from './audit';

const sources = Object.values(
    import.meta.glob<string>('../../../api/src/main/java/pl/tokstudiow/api/**/*.java', {
        query: '?raw',
        import: 'default',
        eager: true,
    }),
).filter((source) => /AuditService audit/.test(source));

function found(pattern: RegExp): string[] {
    return [...new Set(sources.flatMap((source) => [...source.matchAll(pattern)].map((m) => m[1])))];
}

describe('audit log labels', () => {
    it('cover every field the server writes to the log', () => {
        const fields = found(/(?:snapshot|value|after|before)\.put\("(\w+)"/g);
        expect(fields.length).toBeGreaterThan(50);
        expect(fields.filter((field) => !FIELD_LABELS[field])).toEqual([]);
    });

    it('cover every kind of object', () => {
        const entities = found(/(?:audit\.record\(|AUDIT_ENTITY = )"(\w+)"/g);
        expect(entities.length).toBeGreaterThan(10);
        expect(entities.filter((entity) => !ENTITY_LABELS[entity])).toEqual([]);
    });

    it('do not touch ordinary text', () => {
        expect(valueLabel('WEEKLY')).toBe('co tydzień');
        expect(valueLabel('Bazy danych')).toBeUndefined();
        expect(valueLabel('constructor')).toBeUndefined();
    });
});

describe('nestedParts', () => {
    it('flattens a list of objects and keeps values separate', () => {
        expect(nestedParts([{ type: 'LAB', hours: 30 }, { type: 'LECTURE' }])).toEqual([
            { label: 'rodzaj', value: 'LAB', startsGroup: true },
            { label: 'godziny', value: 30, startsGroup: false },
            { label: 'rodzaj', value: 'LECTURE', startsGroup: true },
        ]);
    });

    it('handles plain lists, empty lists and simple values', () => {
        expect(nestedParts([1, 3])?.map((p) => p.value)).toEqual([1, 3]);
        expect(nestedParts([])).toEqual([]);
        expect(nestedParts('tekst')).toBeNull();
        expect(nestedParts(null)).toBeNull();
    });
});
