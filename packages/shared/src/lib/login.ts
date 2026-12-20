/** Domena kont uczelnianych – ta sama co app.student-email-domain na serwerze. */
export const UNIVERSITY_EMAIL_DOMAIN = 'tokstudiow.pl';

/**
 * Login bez domeny wystarczy: „an123456” → an123456@tokstudiow.pl. Pełny adres zostaje bez zmian
 * (np. konto spoza domeny uczelni). Spacje na brzegach są usuwane.
 */
export function loginEmail(input: string): string {
    const login = input.trim();
    return login === '' || login.includes('@') ? login : `${login}@${UNIVERSITY_EMAIL_DOMAIN}`;
}
