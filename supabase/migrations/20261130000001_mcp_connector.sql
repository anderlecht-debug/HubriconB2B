-- The MCP connector (docs/mcp/PLAN.md, api/mcp.js): a card client's own AI reads their Record.
--
-- 1. A key is one more purpose of the token table an upload link and a consent
--    link already use (20261001000007_token_purpose.sql): stored only as its
--    SHA-256, with an expiry and a revoke. 'mcp' keys open nothing else:
--    validate_token_for answers for the purpose asked, validate_intake_token
--    for upload links only, and revoke_intake_tokens revokes upload links only.
--
-- 2. Every function below takes the key's hash, never a client id, and finds
--    the client itself. Nothing an AI sends can name another client, so no
--    answer can hold another client's rows. They are the service role's only:
--    api/mcp.js holds that role, and resolves the key on every request.
--
-- 3. mcp_log keeps one line per request: which key, the method and the tool's
--    name. Never the arguments: a tool's input can be a whole bank statement.
--
-- Not applied by the build: Hagen applies it. Until it is, /mcp answers 503
-- "not switched on" and scripts/mcp-key.mjs says the same.

alter table private.intake_tokens drop constraint if exists intake_tokens_purpose_check;
alter table private.intake_tokens add constraint intake_tokens_purpose_check
  check (purpose in ('upload', 'consent', 'mcp'));

create index if not exists intake_tokens_client_purpose_idx
  on private.intake_tokens (client_id, purpose) where revoked_at is null;

create table public.mcp_log (
  id bigint generated always as identity primary key,
  client_id uuid not null references public.clients (id) on delete cascade,
  key_id uuid,
  method text not null,
  tool text,
  at timestamptz not null default now()
);
alter table public.mcp_log enable row level security;
-- No policies: only the service role reads or writes it. The grants go too, so a policy added
-- by mistake later still opens nothing to anon or a signed-in user.
revoke all on public.mcp_log from anon, authenticated;
create index mcp_log_client_at_idx on public.mcp_log (client_id, at desc);

comment on table public.mcp_log is
  'One line per MCP request (api/mcp.js): the key, the method and the tool''s name. Never the arguments.';

-- The client a live key belongs to, or no row. Touches last_used_at and logs
-- the request.
create or replace function public.mcp_auth(p_token_hash text, p_method text default null, p_tool text default null)
returns table (client_id uuid, company_name text, status text, key_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key uuid;
  v_client uuid;
begin
  update private.intake_tokens t
     set last_used_at = now()
   where t.token_hash = p_token_hash
     and t.purpose = 'mcp'
     and t.revoked_at is null
     and t.expires_at > now()
  returning t.id, t.client_id into v_key, v_client;
  if v_key is null then
    return;
  end if;
  insert into public.mcp_log (client_id, key_id, method, tool)
  values (v_client, v_key, left(coalesce(nullif(p_method, ''), 'unknown'), 64), left(p_tool, 64));
  return query
    select c.id, c.company_name, c.status, v_key
      from public.clients c
     where c.id = v_client;
end;
$$;

revoke execute on function public.mcp_auth(text, text, text) from public, anon, authenticated;
grant execute on function public.mcp_auth(text, text, text) to service_role;

-- The client a live key belongs to, for the read functions below.
create or replace function private.mcp_client(p_token_hash text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.client_id
    from private.intake_tokens t
   where t.token_hash = p_token_hash
     and t.purpose = 'mcp'
     and t.revoked_at is null
     and t.expires_at > now()
   limit 1;
$$;

revoke execute on function private.mcp_client(text) from public, anon, authenticated;

-- The Record for one key: the client, every call past draft, the Seal's
-- entries for the client, and the public head. Null for a key that is not live.
create or replace function public.mcp_record(p_token_hash text)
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
    'client', (select jsonb_build_object('company_name', c.company_name, 'status', c.status)
                 from public.clients c where c.id = v_client),
    'calls', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', d.id, 'status', d.status, 'kind', d.kind, 'module', d.module, 'channel', d.channel,
               'action_text', d.action_text, 'expected_impact_usd', d.expected_impact_usd,
               'evidence', d.evidence, 'issued_at', d.issued_at, 'notified_at', d.notified_at,
               'responded_at', d.responded_at, 'measured_impact_usd', d.measured_impact_usd,
               'measured_at', d.measured_at, 'attribution', d.attribution,
               'measurement_notes', d.measurement_notes, 'created_at', d.created_at)
             order by coalesce(d.issued_at, d.created_at), d.id)
        from public.directives d
       where d.client_id = v_client
         and d.status <> 'draft'), '[]'::jsonb),
    'seals', coalesce((
      select jsonb_agg(jsonb_build_object(
               'seq', s.seq, 'global_seq', s.global_seq, 'entry', s.entry, 'entry_key', s.entry_key,
               'directive_id', s.directive_id, 'document', s.document, 'leaf', s.leaf,
               'prev_head', s.prev_head, 'head', s.head, 'global_prev_head', s.global_prev_head,
               'global_head', s.global_head, 'sealed_at', s.sealed_at)
             order by s.seq)
        from public.record_seals s
       where s.client_id = v_client), '[]'::jsonb),
    'public_head', public.public_record_seal()
  );
end;
$$;

revoke execute on function public.mcp_record(text) from public, anon, authenticated;
grant execute on function public.mcp_record(text) to service_role;

-- The public chain from the key's client's first entry to the head: hashes
-- only, as a Record export carries them (engine seal.bundle). Other clients'
-- leaves are hashes of documents keyed by random ids: they say how many
-- entries exist and nothing else. Null for a key that is not live.
create or replace function public.mcp_global(p_token_hash text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.mcp_client(p_token_hash);
  v_from bigint;
begin
  if v_client is null then
    return null;
  end if;
  select min(s.global_seq) into v_from from public.record_seals s where s.client_id = v_client;
  return (
    select jsonb_build_object(
             'from_seq', v_from,
             'leaves', coalesce((select jsonb_agg(g.leaf order by g.global_seq)
                                   from public.record_seals g
                                  where v_from is not null and g.global_seq >= v_from), '[]'::jsonb),
             'head', t.global_head,
             'entries', t.global_seq,
             'last_sealed_at', t.sealed_at)
      from (select s.global_head, s.global_seq, s.sealed_at
              from public.record_seals s
             order by s.global_seq desc
             limit 1) t
  );
end;
$$;

revoke execute on function public.mcp_global(text) from public, anon, authenticated;
grant execute on function public.mcp_global(text) to service_role;

-- A new key for a client: every live key of theirs is revoked first, so one
-- key is live at a time and a new one replaces a leaked one at once.
create or replace function public.mcp_issue_key(
  p_client_id uuid,
  p_token_hash text,
  p_label text default 'mcp key',
  p_expires_at timestamptz default now() + interval '400 days'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'p_token_hash must be a SHA-256 in lowercase hex';
  end if;
  update private.intake_tokens
     set revoked_at = now()
   where client_id = p_client_id
     and purpose = 'mcp'
     and revoked_at is null;
  insert into private.intake_tokens (client_id, token_hash, label, expires_at, purpose)
  values (p_client_id, p_token_hash, coalesce(p_label, 'mcp key'), p_expires_at, 'mcp')
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.mcp_issue_key(uuid, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.mcp_issue_key(uuid, text, text, timestamptz) to service_role;

-- Every live key of a client, revoked; how many.
create or replace function public.mcp_revoke_keys(p_client_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update private.intake_tokens
     set revoked_at = now()
   where client_id = p_client_id
     and purpose = 'mcp'
     and revoked_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.mcp_revoke_keys(uuid) from public, anon, authenticated;
grant execute on function public.mcp_revoke_keys(uuid) to service_role;
