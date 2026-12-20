import { expect, test } from '@playwright/test';
import { ACCOUNTS, login } from './helpers';

test('wyszukiwarka grup: Enter otwiera jedyny wynik', async ({ page }) => {
    await login(page, ACCOUNTS.dean);
    await page.goto('/dean/groups');
    const search = page.getByLabel('Szukaj grupy');
    await expect(search).toBeVisible();

    // przedmiot, forma i numer pierwszej grupy z listy – zapytanie, które pasuje tylko do niej
    const firstRow = page.getByRole('main').getByRole('table').getByRole('row').nth(1);
    const cells = firstRow.getByRole('cell');
    const course = (await cells.nth(0).getByRole('link').innerText()).trim();
    const form = (await cells.nth(1).innerText()).trim();
    const number = (await cells.nth(2).innerText()).trim();
    await search.fill(`${course} ${form} ${number}`);
    await expect(page.getByText('Enter – otwórz tę grupę.')).toBeVisible();
    await search.press('Enter');
    await expect(page).toHaveURL(/\/dean\/groups\/[0-9a-f-]+$/);
});
