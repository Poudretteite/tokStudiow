import { expect, test } from '@playwright/test';
import { ACCOUNTS, login } from './helpers';

test('niezapisane oceny: system pyta przed wyjściem ze strony, zakładki ich nie gubią', async ({ page }) => {
    await login(page, ACCOUNTS.lecturer);
    await page.goto('/teaching');

    // pierwsza grupa, która ma już element zaliczenia (kolumnę w dzienniku)
    const groups = page.getByRole('main').getByRole('table').getByRole('link');
    await expect(groups.first()).toBeVisible();
    const enterGrades = page.getByRole('button', { name: 'Wpisz oceny' }).first();
    let found = false;
    const count = await groups.count();
    for (let i = 0; i < count && !found; i++) {
        await page.goto('/teaching');
        await groups.nth(i).click();
        await expect(page.getByRole('tab', { name: 'Oceny cząstkowe' })).toBeVisible();
        // dziennik wczytany: kolumny z przyciskiem albo podpowiedź, że trzeba dodać element
        await expect(enterGrades.or(page.getByText('Dodaj element zaliczenia, aby wystawiać oceny.'))).toBeVisible();
        found = await enterGrades.isVisible();
    }
    expect(found, 'żadna grupa prowadzącego nie ma elementu zaliczenia').toBe(true);

    await enterGrades.click();
    const cell = page.getByLabel(/^Ocena: /).and(page.locator(':enabled')).first();
    // skala ocen albo zaliczenie – wpis zgodny z tym, co przyjmuje kolumna
    await cell.fill('4');
    if ((await cell.getAttribute('aria-invalid')) === 'true') {
        await cell.fill('zal');
    }
    const save = page.getByRole('button', { name: 'Zapisz oceny (1)' });
    await expect(save).toBeVisible();

    // zmiana zakładki i powrót – wpisana ocena zostaje
    await page.getByRole('tab', { name: 'Obecności' }).click();
    await page.getByRole('tab', { name: 'Oceny cząstkowe' }).click();
    await expect(save).toBeVisible();

    // wyjście ze strony: pytanie, "Anuluj" zostawia na miejscu
    let question = '';
    page.once('dialog', (dialog) => {
        question = dialog.message();
        void dialog.dismiss();
    });
    const toGroups = page.getByRole('navigation', { name: 'Ścieżka nawigacji' }).getByRole('link', { name: 'Moje grupy' });
    await toGroups.click();
    await expect.poll(() => question).toContain('niezapisane zmiany');
    await expect(save).toBeVisible();

    // "OK" – wychodzi bez zapisu
    page.once('dialog', (dialog) => void dialog.accept());
    await toGroups.click();
    await expect(page).toHaveURL(/\/teaching$/);
});
