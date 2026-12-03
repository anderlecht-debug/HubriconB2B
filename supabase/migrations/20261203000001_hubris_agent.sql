-- The agent (lib/agent.js, lib/agent_store.js; docs/build/SPEC.md section 7.8, task 5d).
--
-- 1. public.hubris_inputs: a client's own files as the importer read them (lib/importer.js contract
--    rows), one row per kind: 'setup', 'invoices', 'bills', 'statement'. The owner app writes them.
-- 2. public.hubris_calls: every call, its state and its body (lib/calls.js callFromFind plus state).
-- 3. public.hubris_records: each client's sealed Record (lib/calls.js), with its head, so two runs
--    for one client cannot both seal: the second's update finds the head moved and stops.
-- 4. public.hubris_log: every action the agent took, for the Forest's activity log.
-- 5. public.hubris_outbox: what others show or deliver: feed lines, push notices, the tree's states,
--    queued messages and anything broken. Nothing in this table is sent by the agent itself.
-- Every table is read and written by the service role only (RLS on, no policies), and every row
-- carries its client, so one client's data never reaches another's run.
-- Not applied: a production database change waits for Hagen's yes (CLAUDE.md).

create table if not exists public.hubris_inputs (
  client_id uuid not null references public.clients (id) on delete cascade,
  kind text not null check (kind in ('setup', 'invoices', 'bills', 'statement')),
  name text,
  rows jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (client_id, kind)
);

create table if not exists public.hubris_calls (
  id text primary key,
  client_id uuid not null references public.clients (id) on delete cascade,
  dedupe_key text not null,
  state text not null check (state in ('coming_up', 'needs_yes', 'called', 'out', 'due', 'landed', 'missed', 'stopped')),
  issued_at timestamptz not null,
  call jsonb not null,
  updated_at timestamptz not null default now()
);
create index if not exists hubris_calls_client on public.hubris_calls (client_id, state);

create table if not exists public.hubris_records (
  client_id uuid primary key references public.clients (id) on delete cascade,
  head text not null,
  record jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.hubris_log (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  at timestamptz not null,
  trigger text not null,
  what text not null,
  detail jsonb not null default '{}'::jsonb
);
create index if not exists hubris_log_client on public.hubris_log (client_id, at);

create table if not exists public.hubris_outbox (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  at timestamptz not null,
  type text not null check (type in ('feed', 'push', 'tree', 'send', 'forest')),
  body jsonb not null,
  delivered_at timestamptz
);
create index if not exists hubris_outbox_waiting on public.hubris_outbox (type, delivered_at);

alter table public.hubris_inputs enable row level security;
alter table public.hubris_calls enable row level security;
alter table public.hubris_records enable row level security;
alter table public.hubris_log enable row level security;
alter table public.hubris_outbox enable row level security;
