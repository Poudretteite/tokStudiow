import { expect, type Browser, type Page } from '@playwright/test';

/** Konta z danych pokazowych (DevDataInitializer). */
export const ACCOUNTS = {
    student: 'an123456',
    lecturer: 'jan.kowalski',
    dean: 'dziekanat.wnsit',
    forcedChange: 'nk123464',
} as const;

/** Logowanie samym loginem – domena uczelni dopisuje się sama. */
export async function login(page: Page, loginName: string): Promise<void> {
    await page.goto('/login');
    await page.getByLabel('Login lub adres e-mail').fill(loginName);
    await page.getByLabel('Hasło').fill(process.env.E2E_PASSWORD!);
    await page.getByRole('button', { name: 'Zaloguj się' }).click();
    await expect(page.getByRole('button', { name: 'Wyloguj' }).or(page.getByRole('heading', { name: 'Zmiana hasła' })).first())
        .toBeVisible();
}

/** Osobna przeglądarka (osobne ciasteczka) dla drugiej osoby w tym samym teście. */
export async function loginInNewContext(browser: Browser, loginName: string): Promise<Page> {
    const context = await browser.newContext();
    const page = await context.newPage();
    await login(page, loginName);
    return page;
}
