-- Porządki w schemacie.
--
-- 1. Import ocen i studentów działa bez stanu po stronie serwera: podgląd sprawdza wiersze,
--    a zapis idzie jedną transakcją, ślad zostaje w audit_log. Tabele z V6 nigdy nie były
--    używane, więc znikają, zamiast udawać funkcję, której nie ma.
DROP TABLE import_jobs;
DROP TABLE import_templates;

-- 2. Urządzenia push zostają na później (aplikacja mobilna, etap po obronie).
COMMENT ON TABLE push_devices IS
    'Zarezerwowane dla powiadomień push w aplikacji mobilnej - jeszcze nieużywane.';

-- 3. Nocne sprzątanie wygasłych refresh tokenów szuka po dacie wygaśnięcia.
CREATE INDEX refresh_tokens_expires_idx ON refresh_tokens (expires_at);
