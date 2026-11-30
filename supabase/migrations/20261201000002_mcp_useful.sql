-- The MCP connector, made useful (docs/mcp/PLAN.md, "Step 2b"): a client's own AI reads what Hubricon
-- already holds for them, and sends a move to be called.
--
-- 1. mcp_uploads: the client's verified files (bank statement, invoices, prices) as the upload page
--    stored them, so their AI reads them without passing the file again. The storage path is for the
--    server only; the connector never shows it.
-- 2. mcp_reading: the client's latest reading Hagen approved (lib/reading.js; public.readings from
--    20261201000001_readings.sql). The connector serves it only when its fingerprint and wording
--    still check, as the reading page does.
-- 3. mcp_proposals + mcp_propose + mcp_my_proposals: a move the client's AI proposes is stored,
--    checked against the referee's rules (lib/mcp/move.js, held to referee.check by a golden file),
--    and waits for Hagen. Nothing is sealed, sent or charged: Hagen reads it with
--    `npm run mcp-proposals` and calls it, or not, with `hubricon call`. At most 10 a day per client.
--
-- Like 20261130000001_mcp_connector.sql: every function takes the key's hash, never a client id, and
-- belongs to the service role only. Not applied by the build.

-- 20261201000001_readings.sql rewrote this check as ('upload', 'consent', 'reading') and so, replayed
-- on a fresh database, would refuse every connector key. Production already holds all four (checked
-- 2026-12-01); this states it, so a replay gives the same table.
alter table private.intake_tokens drop constraint if exists intake_tokens_purpose_check;
alter table private.intake_tokens add constraint intake_tokens_purpose_check
  check (purpose in ('upload', 'consent', 'mcp', 'reading'));

create table public.mcp_proposals (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  key_id uuid,
  -- the move exactly as lib/mcp/move.js tidied it: the shape `hubricon call --file` reads
  move jsonb not null,
  -- who advised it, in the client's words ("my accountant", "ChatGPT"); optional
  source text check (source is null or char_length(source) <= 200),
  status text not null default 'waiting' check (status in ('waiting', 'called', 'declined', 'withdrawn')),
  -- Hagen's word back, shown to the client's AI
  note text check (note is null or char_length(note) <= 1000),
  -- the directive the call became, once called
  directive_id uuid references public.directives (id) on delete set null,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
alter table public.mcp_proposals enable row level security;
revoke all on public.mcp_proposals from anon, authenticated;
create index mcp_proposals_client_created_idx on public.mcp_proposals (client_id, created_at desc);
create index mcp_proposals_waiting_idx on public.mcp_proposals (created_at) where status = 'waiting';

comment on table public.mcp_proposals is
  'Moves a client''s own AI proposed through the MCP connector (propose_move). Waiting for Hagen; nothing here is sealed or sent.';

-- The client's verified files, newest first.
create or replace function public.mcp_uploads(p_token_hash text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.mcp_client(p_token_hash);
begin
  if v_client is null then
    return null;
  end if;
  return jsonb_build_object(
    'client_id', v_client,
    'files', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', u.id, 'report_type', u.report_type, 'original_filename', u.original_filename,
               'row_count', u.row_count, 'period_start', u.period_start, 'period_end', u.period_end,
               'uploaded_at', u.uploaded_at, 'storage_path', u.storage_path)
             order by u.uploaded_at desc nulls last, u.created_at desc)
        from public.uploads u
       where u.client_id = v_client
         and u.status = 'parsed'), '[]'::jsonb));
end;
$$;

revoke execute on function public.mcp_uploads(text) from public, anon, authenticated;
grant execute on function public.mcp_uploads(text) to service_role;

-- The client's latest approved reading, or a null reading.
create or replace function public.mcp_reading(p_token_hash text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.mcp_client(p_token_hash);
begin
  if v_client is null then
    return null;
  end if;
  return jsonb_build_object('reading', (
    select jsonb_build_object('id', r.id, 'snapshot', r.snapshot, 'sha256', r.sha256, 'approved_at', r.approved_at)
      from public.readings r
     where r.client_id = v_client
     order by r.approved_at desc
     limit 1));
end;
$$;

revoke execute on function public.mcp_reading(text) from public, anon, authenticated;
grant execute on function public.mcp_reading(text) to service_role;

-- A move proposed: stored, waiting for Hagen. The move arrives already checked by lib/mcp/move.js;
-- this holds the daily cap and the shape of what is stored.
create or replace function public.mcp_propose(p_token_hash text, p_move jsonb, p_source text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key uuid;
  v_client uuid;
  v_today integer;
  v_row public.mcp_proposals;
begin
  select t.id, t.client_id into v_key, v_client
    from private.intake_tokens t
   where t.token_hash = p_token_hash and t.purpose = 'mcp' and t.revoked_at is null and t.expires_at > now();
  if v_client is null then
    return null;
  end if;
  if jsonb_typeof(p_move) <> 'object' or not (p_move ? 'move' and p_move ? 'grade' and p_move ? 'rests_on') then
    raise exception 'mcp_propose: not a checked move';
  end if;
  select count(*) into v_today from public.mcp_proposals
   where client_id = v_client and created_at > now() - interval '1 day';
  if v_today >= 10 then
    return jsonb_build_object('refused', 'daily_cap', 'cap', 10);
  end if;
  insert into public.mcp_proposals (client_id, key_id, move, source)
  values (v_client, v_key, p_move, nullif(left(btrim(coalesce(p_source, '')), 200), ''))
  returning * into v_row;
  return jsonb_build_object('id', v_row.id, 'status', v_row.status, 'created_at', v_row.created_at);
end;
$$;

revoke execute on function public.mcp_propose(text, jsonb, text) from public, anon, authenticated;
grant execute on function public.mcp_propose(text, jsonb, text) to service_role;

-- The client's proposals and where each stands, newest first (at most 50).
create or replace function public.mcp_my_proposals(p_token_hash text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.mcp_client(p_token_hash);
begin
  if v_client is null then
    return null;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', p.id, 'move', p.move, 'source', p.source, 'status', p.status, 'note', p.note,
             'directive_id', p.directive_id, 'created_at', p.created_at, 'decided_at', p.decided_at)
           order by p.created_at desc)
      from (select * from public.mcp_proposals where client_id = v_client order by created_at desc limit 50) p),
    '[]'::jsonb);
end;
$$;

revoke execute on function public.mcp_my_proposals(text) from public, anon, authenticated;
grant execute on function public.mcp_my_proposals(text) to service_role;
