import { describe, expect, it } from 'vitest';
import { loginEmail } from './login';

describe('loginEmail', () => {
    it('dopisuje domenę uczelni do samego loginu', () => {
        expect(loginEmail(' an123456 ')).toBe('an123456@tokstudiow.pl');
        expect(loginEmail('jan.kowalski')).toBe('jan.kowalski@tokstudiow.pl');
    });

    it('pełny adres i puste pole zostawia bez zmian', () => {
        expect(loginEmail('Jan@Example.com ')).toBe('Jan@Example.com');
        expect(loginEmail('  ')).toBe('');
    });
});
