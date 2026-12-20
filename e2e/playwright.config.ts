import { defineConfig, devices } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Testy end-to-end: prawdziwa przeglądarka na całym systemie z danymi pokazowymi
 * (docker compose --profile app z SPRING_PROFILES_ACTIVE=dev). Hasło kont pokazowych
 * to DEV_ADMIN_PASSWORD – z E2E_PASSWORD albo z pliku .env w katalogu głównym.
 *
 * Uruchomienie: npm run e2e (system pod http://localhost:8081, adres zmienia E2E_BASE_URL).
 * Gdy Windows blokuje pobraną przeglądarkę (Smart App Control), testy idą w kontenerze Playwright
 * podłączonym do kontenera web – polecenie w README, sekcja „Testy”.
 */
function devPassword(): string {
    if (process.env.E2E_PASSWORD) {
        return process.env.E2E_PASSWORD;
    }
    try {
        const env = readFileSync(resolve(__dirname, '..', '.env'), 'utf8');
        const line = env.split(/\r?\n/).find((l) => l.startsWith('DEV_ADMIN_PASSWORD='));
        if (line) {
            return line.slice('DEV_ADMIN_PASSWORD='.length).trim();
        }
    } catch {
        // brak .env – zostaje zmienna środowiskowa
    }
    throw new Error('Ustaw E2E_PASSWORD albo DEV_ADMIN_PASSWORD w .env');
}
process.env.E2E_PASSWORD = devPassword();

const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:8081';

export default defineConfig({
    testDir: './tests',
    outputDir: resolve(__dirname, 'test-results'),
    // testy dzielą jedną bazę z danymi pokazowymi – po kolei, bez wyścigów
    workers: 1,
    fullyParallel: false,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI
        ? [['list'], ['html', { open: 'never', outputFolder: resolve(__dirname, 'playwright-report') }]]
        : 'list',
    use: {
        baseURL,
        locale: 'pl-PL',
        timezoneId: 'Europe/Warsaw',
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
    },
    projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
