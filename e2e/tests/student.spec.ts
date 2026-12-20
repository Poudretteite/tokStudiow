import { expect, test } from '@playwright/test';
import { ACCOUNTS, login } from './helpers';

test('indeks pokazuje kierunek, średnią i oceny', async ({ page }) => {
    await login(page, ACCOUNTS.student);
    await page.getByRole('link', { name: 'Indeks' }).first().click();
    await expect(page.getByRole('heading', { name: 'Indeks', level: 1 })).toBeVisible();
    await expect(page.getByText(/Średnia:/).first()).toBeVisible();
    await expect(page.getByRole('table').first()).toBeVisible();
});

test('plan zajęć pokazuje zajęcia tygodnia', async ({ page }) => {
    await login(page, ACCOUNTS.student);
    await page.goto('/schedule');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('link').filter({ hasText: /\d{1,2}:\d{2}/ }).first()).toBeVisible();
});
