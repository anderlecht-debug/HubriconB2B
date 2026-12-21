-- Changes the owner's own assistant proposes, waiting for the owner's yes (docs/build/SYSTEMS.md, Hermes;
-- lib/mcp/proposals.js, lib/owner_proposals.js): a quote logged, a price agreed, a job marked done.
--
-- mcp_changes holds each one as lib/mcp/proposals.js checked it against the owner's own map. Nothing on the map
-- changes from here: the owner's own tap in the signed-in app does that (lib/owner_route.js), which checks it again on
-- the files as they stand that day. The function holds what one key can leave waiting:
--   the same change already waiting           the one there is answered, nothing new is kept
--   the same change the owner said no to       refused for 30 days, so an assistant cannot keep asking
--   20 waiting, or 30 in a day                 refused
--
-- Like every mcp_* function: it takes the key's hash, never a client id, resolves the client from live mcp keys only,
-- and belongs to the service role only. The table has row level security on and no policy, so no signed-in user or anon
-- key reads it. Not applied by the build: a production database change waits for Hagen's yes (CLAUDE.md).
--
-- The names are new on purpose: mcp_proposals and mcp_propose (20261201000002_mcp_useful.sql) are an earlier offer's,
-- still in production with its rows, and nothing here touches them.

create table public.mcp_changes (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  key_id uuid,
  -- as lib/mcp/proposals.js checked it: { action, target: { kind, key, title }, args, why }
  change jsonb not null check (jsonb_typeof(change) = 'object' and octet_length(change::text) <= 16384),
  status text not null default 'waiting' check (status in ('waiting', 'kept', 'refused')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
alter table public.mcp_changes enable row level security;
revoke all on public.mcp_changes from anon, authenticated;
-- the owner app reads what waits and marks it answered (lib/agent_store.js)
grant select, update on public.mcp_changes to service_role;
create index mcp_changes_client_created_idx on public.mcp_changes (client_id, created_at desc);

comment on table public.mcp_changes is
  'Changes an owner''s own assistant proposed through the MCP connector (propose). Each waits for the owner''s yes in the signed-in app.';

create or replace function public.mcp_change_propose(p_token_hash text, p_change jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key uuid;
  v_client uuid;
  v_same public.mcp_changes;
  v_row public.mcp_changes;
begin
  select t.id, t.client_id into v_key, v_client
    from private.intake_tokens t
   where t.token_hash = p_token_hash and t.purpose = 'mcp' and t.revoked_at is null and t.expires_at > now();
  if v_client is null then
    return null;
  end if;
  if p_change is null or jsonb_typeof(p_change) <> 'object' or not (p_change ? 'action' and p_change ? 'target' and p_change ? 'args') then
    raise exception 'mcp_change_propose: not a checked change';
  end if;
  -- one at a time for a client, so two requests at once cannot both keep the same change or pass a cap
  perform pg_advisory_xact_lock(hashtextextended('mcp_change_propose:' || v_client::text, 0));
  select * into v_same from public.mcp_changes p
   where p.client_id = v_client
     and p.change->'action' = p_change->'action'
     and p.change->'target'->'kind' = p_change->'target'->'kind'
     and p.change->'target'->'key' = p_change->'target'->'key'
     and p.change->'args' = p_change->'args'
     and (p.status = 'waiting' or (p.status = 'refused' and p.decided_at > now() - interval '30 days'))
   order by (p.status = 'waiting') desc, p.created_at desc
   limit 1;
  if v_same.id is not null then
    if v_same.status = 'waiting' then
      return jsonb_build_object('id', v_same.id, 'status', v_same.status, 'created_at', v_same.created_at, 'already', true);
    end if;
    return jsonb_build_object('refused', 'said_no', 'decided_at', v_same.decided_at);
  end if;
  if (select count(*) from public.mcp_changes p where p.client_id = v_client and p.status = 'waiting') >= 20 then
    return jsonb_build_object('refused', 'full', 'cap', 20);
  end if;
  if (select count(*) from public.mcp_changes p where p.client_id = v_client and p.created_at > now() - interval '1 day') >= 30 then
    return jsonb_build_object('refused', 'daily_cap', 'cap', 30);
  end if;
  insert into public.mcp_changes (client_id, key_id, change)
  values (v_client, v_key, p_change)
  returning * into v_row;
  return jsonb_build_object('id', v_row.id, 'status', v_row.status, 'created_at', v_row.created_at);
end;
$$;

revoke execute on function public.mcp_change_propose(text, jsonb) from public, anon, authenticated;
grant execute on function public.mcp_change_propose(text, jsonb) to service_role;
