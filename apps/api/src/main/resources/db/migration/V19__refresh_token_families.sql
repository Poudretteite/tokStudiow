-- Refresh tokeny w „rodzinach”: jedna rodzina to jedno logowanie na jednym urządzeniu, kolejne tokeny
-- z rotacji dziedziczą jej identyfikator. Ponowne użycie zużytego tokenu kończy już tylko tę sesję,
-- a nie wszystkie sesje konta.
--
-- revoke_reason mówi, dlaczego token przestał działać:
--   ROTATED    – wymieniony na nowy przy odświeżeniu (ponowne użycie może oznaczać kradzież),
--   SUPERSEDED – zastąpiony po ponowieniu odświeżenia w krótkim czasie (np. utracona odpowiedź),
--   REVOKED    – wylogowanie, zmiana lub reset hasła, blokada konta (ponowne użycie to nie kradzież).

ALTER TABLE refresh_tokens
    ADD COLUMN family_id     UUID        NOT NULL DEFAULT gen_random_uuid(),
    ADD COLUMN revoke_reason VARCHAR(30);

-- Istniejące unieważnione tokeny: nie wiadomo, dlaczego – traktujemy je jak zwykłe unieważnienie.
UPDATE refresh_tokens SET revoke_reason = 'REVOKED' WHERE revoked_at IS NOT NULL;

ALTER TABLE refresh_tokens ADD CONSTRAINT refresh_tokens_revoke_check CHECK (
    (revoked_at IS NULL AND revoke_reason IS NULL)
    OR (revoked_at IS NOT NULL AND revoke_reason IN ('ROTATED', 'SUPERSEDED', 'REVOKED'))
);

CREATE INDEX refresh_tokens_family_idx ON refresh_tokens (family_id);
