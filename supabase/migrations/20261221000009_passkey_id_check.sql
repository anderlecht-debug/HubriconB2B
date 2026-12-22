-- Nobody could make a passkey, so nobody could sign in to /app (found 2026-12-21, scripts/trial/first_client.test.mjs).
-- The check on sign_in_passkeys.credential_id, from 20261219000001_own_sign_in.sql, counts letters with {16,1400}, and
-- Postgres counts to 255 at most. It takes such a pattern when the table is made and refuses it when a row is saved:
-- "invalid regular expression: invalid repetition count(s)". The same rule, with the length counted beside the pattern.
alter table public.sign_in_passkeys drop constraint sign_in_passkeys_credential_id_check;
alter table public.sign_in_passkeys add constraint sign_in_passkeys_credential_id_check
  check (credential_id ~ '^[A-Za-z0-9_-]+$' and char_length(credential_id) between 16 and 1400);
