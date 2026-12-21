-- Hagen's private page (/admin) takes over from the older founder page (Hagen, 2026-12-21: "That's part of the old
-- build", then "Retire it, move the working parts"; docs/history/DECISIONS.md).
--
-- 1. public.forest_access() goes: it asked for a Supabase session with an authenticator code. The page now opens with
--    Hubricon's own sign-in (20261219000001_own_sign_in.sql), and lib/admin_data.js reads public.founders itself, with
--    the service role. The founders table stays as it is: RLS on, no policies, its rows added by hand.
-- 2. The outbox's messages for Hagen are typed 'founder' (lib/agent.js, lib/founder_push.js).
-- Not applied: a production database change waits for Hagen's yes (CLAUDE.md).

drop function if exists public.forest_access();

alter table public.hubris_outbox drop constraint if exists hubris_outbox_type_check;
update public.hubris_outbox set type = 'founder' where type = 'forest';
alter table public.hubris_outbox add constraint hubris_outbox_type_check check (type in ('feed', 'push', 'tree', 'send', 'founder'));
