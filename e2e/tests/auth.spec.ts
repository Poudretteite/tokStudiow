import { expect, test } from '@playwright/test';
import { ACCOUNTS, login } from './helpers';

test('logowanie samym loginem prowadzi na stronę główną, wylogowanie na ekran logowania', async ({ page }) => {
    await login(page, ACCOUNTS.student);
    await expect(page.getByRole('heading', { name: 'Strona główna', level: 1 })).toBeVisible();
    await expect(page.getByText('Twoje dane')).toBeVisible();

    await page.getByRole('button', { name: 'Wyloguj' }).click();
    await expect(page).toHaveURL(/\/login$/);
    // po wylogowaniu chroniona strona znów wymaga logowania
    await page.goto('/transcript');
    await expect(page).toHaveURL(/\/login$/);
});

test('błędne dane logowania pokazują komunikat i nie wpuszczają', async ({ page }) => {
    await page.goto('/login');
    // konto spoza danych pokazowych – nie zbliża prawdziwych kont do limitu prób
    await page.getByLabel('Login lub adres e-mail').fill('e2e.nie.istnieje');
    await page.getByLabel('Hasło').fill('zle-haslo-e2e');
    await page.getByRole('button', { name: 'Zaloguj się' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
});

test('konto z hasłem startowym widzi tylko zmianę hasła', async ({ page }) => {
    await login(page, ACCOUNTS.forcedChange);
    await expect(page.getByRole('heading', { name: 'Zmiana hasła' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Indeks' })).toHaveCount(0);

    // wpisanie innego adresu nie omija wymuszonej zmiany
    await page.goto('/transcript');
    await expect(page.getByRole('heading', { name: 'Zmiana hasła' })).toBeVisible();
});

test('student nie wejdzie na strony dziekanatu', async ({ page }) => {
    await login(page, ACCOUNTS.student);
    await page.goto('/dean/groups');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { name: 'Strona główna', level: 1 })).toBeVisible();
});
