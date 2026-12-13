-- The connector's building blocks (docs/build/FDE.md, "The connector's building blocks (2026-12-12)"; lib/mcp/drafts.js):
-- two stores the owner's own assistant writes through the key, both inside Hubricon only.
--
-- 1. mcp_drafts + mcp_draft: a note to an account, a price change for an account, or an order to a supplier, kept as a
--    draft for the owner. Nothing here sends anything: a buyer or a supplier hears of a draft only when the owner taps
--    it in the signed-in app (the founder, 2026-12-12). lib/mcp/drafts.js checks every account, supplier and item it
--    names against the owner's own files before it is sent here; this function holds the shape and the daily cap.
-- 2. mcp_part_asks + mcp_part_ask: the owner's words for something no block does yet, kept for Hagen (the one rule:
--    a request no part covers is counted and built once, for everyone). Disclosed on /privacy (#llm) and /your-data.
--
-- Like every mcp_* function: each takes the key's hash, never a client id, resolves the client from live mcp keys only,
-- and belongs to the service role only. The tables have row level security on and no policy, so no signed-in user or
-- anon key reads them. Not applied by the build: a production database change waits for Hagen's yes (CLAUDE.md).

create table public.mcp_drafts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  key_id uuid,
  kind text not null check (kind in ('note', 'price', 'order')),
  -- the draft as lib/mcp/drafts.js checked it: { kind, to, words, items, asked, made_at }
  draft jsonb not null check (jsonb_typeof(draft) = 'object' and octet_length(draft::text) <= 16384),
  status text not null default 'waiting' check (status in ('waiting', 'sent', 'dropped')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
alter table public.mcp_drafts enable row level security;
revoke all on public.mcp_drafts from anon, authenticated;
create index mcp_drafts_client_created_idx on public.mcp_drafts (client_id, created_at desc);

comment on table public.mcp_drafts is
  'Drafts an owner''s own assistant kept through the MCP connector (draft). Nothing here is sent: the owner taps a draft in the signed-in app.';

create table public.mcp_part_asks (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  key_id uuid,
  -- the owner's own words, and what the assistant tried with the blocks
  words text not null check (char_length(words) between 1 and 1000),
  tried text check (tried is null or char_length(tried) <= 500),
  created_at timestamptz not null default now()
);
alter table public.mcp_part_asks enable row level security;
revoke all on public.mcp_part_asks from anon, authenticated;
create index mcp_part_asks_created_idx on public.mcp_part_asks (created_at desc);

comment on table public.mcp_part_asks is
  'What owners asked their assistant for that no block does yet (ask_for_a_part), in their own words, for Hagen.';

-- A draft kept: at most 30 a day per client.
create or replace function public.mcp_draft(p_token_hash text, p_kind text, p_draft jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key uuid;
  v_client uuid;
  v_today integer;
  v_row public.mcp_drafts;
begin
  select t.id, t.client_id into v_key, v_client
    from private.intake_tokens t
   where t.token_hash = p_token_hash and t.purpose = 'mcp' and t.revoked_at is null and t.expires_at > now();
  if v_client is null then
    return null;
  end if;
  if p_kind not in ('note', 'price', 'order') or jsonb_typeof(p_draft) <> 'object' or not (p_draft ? 'to') then
    raise exception 'mcp_draft: not a checked draft';
  end if;
  select count(*) into v_today from public.mcp_drafts
   where client_id = v_client and created_at > now() - interval '1 day';
  if v_today >= 30 then
    return jsonb_build_object('refused', 'daily_cap', 'cap', 30);
  end if;
  insert into public.mcp_drafts (client_id, key_id, kind, draft)
  values (v_client, v_key, p_kind, p_draft)
  returning * into v_row;
  return jsonb_build_object('id', v_row.id, 'status', v_row.status, 'created_at', v_row.created_at);
end;
$$;

revoke execute on function public.mcp_draft(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.mcp_draft(text, text, jsonb) to service_role;

-- The owner's words for a part no block covers: at most 20 a day per client.
create or replace function public.mcp_part_ask(p_token_hash text, p_words text, p_tried text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key uuid;
  v_client uuid;
  v_today integer;
  v_row public.mcp_part_asks;
begin
  select t.id, t.client_id into v_key, v_client
    from private.intake_tokens t
   where t.token_hash = p_token_hash and t.purpose = 'mcp' and t.revoked_at is null and t.expires_at > now();
  if v_client is null then
    return null;
  end if;
  select count(*) into v_today from public.mcp_part_asks
   where client_id = v_client and created_at > now() - interval '1 day';
  if v_today >= 20 then
    return jsonb_build_object('refused', 'daily_cap', 'cap', 20);
  end if;
  insert into public.mcp_part_asks (client_id, key_id, words, tried)
  values (v_client, v_key, left(btrim(p_words), 1000), nullif(left(btrim(coalesce(p_tried, '')), 500), ''))
  returning * into v_row;
  return jsonb_build_object('id', v_row.id, 'created_at', v_row.created_at);
end;
$$;

revoke execute on function public.mcp_part_ask(text, text, text) from public, anon, authenticated;
grant execute on function public.mcp_part_ask(text, text, text) to service_role;
