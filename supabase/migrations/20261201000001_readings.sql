-- The owner's page (lib/reading_api.js): a reading per client, behind a single-purpose link.
--
-- 1. private.intake_tokens gains the purpose 'reading'. A token whose label starts with "reading"
--    is a reading link (the same trigger that makes "consent..." labels consent links), so the
--    existing public.create_intake_token RPC mints it and validate_token_for resolves it for
--    this purpose only.
-- 2. public.readings: the snapshot Hagen approved (lib/reading.js), its sha256, when. A row exists
--    only once Hagen approved it; drafts stay on his machine (brands/<code>/, gitignored).
-- 3. public.reading_events: what the owner did on the page: opened (from the page's own script, so a
--    link preview never counts), yes or no on a move.
-- Both tables are read and written by the service role only (RLS on, no policies).

-- Applied to production on 30 Nov 2026 with 'mcp' kept in the list: the MCP connector migration
-- (20261130191900, applied before this one) added that purpose, and dropping it would break MCP keys.
alter table private.intake_tokens drop constraint if exists intake_tokens_purpose_check;
alter table private.intake_tokens add constraint intake_tokens_purpose_check
  check (purpose in ('upload', 'consent', 'mcp', 'reading'));

create or replace function private.intake_token_purpose()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.label ilike 'consent%' then
    new.purpose := 'consent';
  elsif new.label ilike 'reading%' then
    new.purpose := 'reading';
  end if;
  return new;
end;
$$;

create table if not exists public.readings (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  snapshot jsonb not null,
  sha256 text not null,
  approved_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists readings_client_approved on public.readings (client_id, approved_at desc);
alter table public.readings enable row level security;

create table if not exists public.reading_events (
  id bigint generated always as identity primary key,
  reading_id uuid not null references public.readings (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  kind text not null check (kind in ('opened', 'yes', 'no')),
  finding text,
  at timestamptz not null default now()
);
create index if not exists reading_events_reading on public.reading_events (reading_id, at desc);
alter table public.reading_events enable row level security;

revoke all on public.readings, public.reading_events from anon, authenticated;

-- 4. A lost phone: every reading link a client has stops working at once (scripts/reading.mjs reissue
--    mints the new one). Upload and consent links are left alone.
create or replace function public.revoke_reading_tokens(p_client_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update private.intake_tokens set revoked_at = now()
   where client_id = p_client_id and purpose = 'reading' and revoked_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.revoke_reading_tokens(uuid) from public, anon, authenticated;
grant execute on function public.revoke_reading_tokens(uuid) to service_role;
