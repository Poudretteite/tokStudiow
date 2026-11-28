import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Nagłówki bezpieczeństwa z konfiguracji nginx (jedno źródło prawdy): `npm run preview` serwuje
 * zbudowaną aplikację z tymi samymi nagłówkami co produkcja, więc naruszenie CSP widać lokalnie.
 * Serwer deweloperski (`npm run dev`) ich nie ma – odświeżanie na żywo wymaga skryptów inline.
 */
function productionHeaders(): Record<string, string> {
    const config = readFileSync(new URL('./nginx/security-headers.conf', import.meta.url), 'utf8');
    const headers: Record<string, string> = {};
    for (const match of config.matchAll(/^add_header\s+(\S+)\s+"([^"]*)"\s+always;$/gm)) {
        headers[match[1]] = match[2];
    }
    return headers;
}

export default defineConfig({
    plugins: [react(), tailwindcss()],
    server: {
        port: 5173,
        proxy: {
            '/api': 'http://localhost:8080',
        },
    },
    preview: {
        port: 4173,
        headers: productionHeaders(),
        proxy: {
            '/api': 'http://localhost:8080',
        },
    },
});
