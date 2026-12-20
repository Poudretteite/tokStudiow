import { describe, expect, it } from 'vitest';
import { formatSyncTime, staleNote } from './staleNote';

const now = new Date(2026, 11, 20, 18, 0).getTime();

describe('formatSyncTime', () => {
    it('ten sam rok – dzień, miesiąc i godzina', () => {
        expect(formatSyncTime(new Date(2026, 11, 20, 14, 5).getTime(), now)).toBe('20.12, 14:05');
    });

    it('inny rok – z rokiem', () => {
        expect(formatSyncTime(new Date(2025, 0, 3, 9, 30).getTime(), now)).toBe('3.01.2025, 9:30');
    });
});

describe('staleNote', () => {
    const updatedAt = new Date(2026, 11, 20, 14, 5).getTime();

    it('aktualne dane – bez notki', () => {
        expect(staleNote(false, false, updatedAt, now)).toBeNull();
    });

    it('brak sieci – zapisane dane z godziną zapisu', () => {
        expect(staleNote(true, true, updatedAt, now)).toBe(
            'Brak połączenia – dane zapisane 20.12, 14:05. Pociągnij w dół, aby odświeżyć.',
        );
    });

    it('błąd serwera – poprzednie dane', () => {
        expect(staleNote(true, false, updatedAt, now)).toBe('Nie udało się odświeżyć – dane z 20.12, 14:05.');
    });

    it('nigdy niepobrane – bez notki (ekran pokaże błąd)', () => {
        expect(staleNote(true, true, 0, now)).toBeNull();
    });
});
