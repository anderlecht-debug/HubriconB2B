-- QuickBooks Online as a third kind of live connection (docs/build/LIVE.md, lib/qbo.js). Needs 20261222000001 first. Not
-- applied by the build: a production change waits for Hagen's yes (CLAUDE.md).
alter table public.hubris_connections drop constraint if exists hubris_connections_kind_check;
alter table public.hubris_connections add constraint hubris_connections_kind_check check (kind in ('folder', 'database', 'quickbooks'));
-- An owner on their way to Intuit and back: the hash of what they carry, who they are, and when it runs out (ten
-- minutes). Used once: the row is deleted by the request that uses it.
create table if not exists public.hubris_live_starts (
  id text primary key,
  client_id uuid not null references public.clients (id) on delete cascade,
  user_id uuid not null,
  until timestamptz not null
);
alter table public.hubris_live_starts enable row level security;
revoke all on public.hubris_live_starts from anon, authenticated;
-- no policy: only the service role (the server) reads and writes them
