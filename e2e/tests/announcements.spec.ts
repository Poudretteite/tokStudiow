import { expect, test } from '@playwright/test';
import { ACCOUNTS, login, loginInNewContext } from './helpers';

test('ogłoszenie prowadzącego widzi student, po usunięciu znika', async ({ page, browser }) => {
    const title = `E2E ogłoszenie ${Date.now()}`;
    await login(page, ACCOUNTS.lecturer);
    await page.goto('/announcements');

    await expect(page.getByLabel('Tytuł')).toBeVisible();
    // kilka grup: wszystkie naraz (jedno kliknięcie), jedna grupa: odbiorca wybrany sam
    const allTargets = page.getByLabel('Zaznacz wszystkie');
    if (await allTargets.count()) {
        await allTargets.check();
    }
    await page.getByLabel('Tytuł').fill(title);
    await page.getByLabel(/^Treść/).fill('Ogłoszenie z testu end-to-end – zostanie usunięte.');
    await page.getByRole('button', { name: /^Opublikuj/ }).click();
    const posted = page.getByRole('article').filter({ hasText: title });
    await expect(posted.first()).toBeVisible();

    try {
        const student = await loginInNewContext(browser, ACCOUNTS.student);
        await student.goto('/announcements');
        await expect(student.getByText(title).first()).toBeVisible();
        await student.context().close();
    } finally {
        // sprzątanie: każde utworzone ogłoszenie (po jednym na odbiorcę)
        while (await posted.count()) {
            await posted.first().getByRole('button', { name: 'Usuń' }).click();
            await page.getByRole('button', { name: 'Usuń ogłoszenie' }).click();
            await expect(page.getByRole('dialog')).toHaveCount(0);
        }
    }
    await expect(posted).toHaveCount(0);
});
