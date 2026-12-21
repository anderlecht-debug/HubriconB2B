-- Live connections (docs/build/LIVE.md, lib/live_store.js): a drop folder or a read-only database a business has let
-- Hubris read. sealed is the login, encrypted with LIVE_KEY, which is never in this database. state is what the last
-- read left (each file's tag, each table's last stamp), never a login. A row deleted is a connection cut: its login is
-- gone and nothing reads there again. Not applied by the build: a production change waits for Hagen's yes (CLAUDE.md).
create table if not exists public.hubris_connections (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  kind text not null check (kind in ('folder', 'database')),
  name text not null,
  sealed text not null,
  state jsonb not null default '{}'::jsonb,
  made_at timestamptz not null default now(),
  read_at timestamptz,
  said text
);
create index if not exists hubris_connections_client on public.hubris_connections (client_id);
alter table public.hubris_connections enable row level security;
revoke all on public.hubris_connections from anon, authenticated;
-- no policy: only the service role (the server) reads and writes it
