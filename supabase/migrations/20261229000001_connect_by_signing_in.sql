-- An owner's LLM connects by signing in (lib/connect.js, docs/build/SIGN_IN.md). Functions only: no table is made or changed, no row is
-- touched, and running it twice does no harm.
--
-- Until now one key was live at a time: making one turned the last one off, so connecting Claude would have cut off Claude Code without a
-- word. An app that signs in now gets a key of its own beside the others. Its label says so ('signed in: <the app's address>'), and
-- a key made by hand replaces only other keys made by hand. "Turn it off" (mcp_revoke_keys) still turns every one off.
--
-- Not applied by the build: Hagen applies it. Until it is, an app can sign in only where nothing is connected yet (lib/connect.js giveKey).

create or replace function public.mcp_connect_key(p_client_id uuid, p_token_hash text, p_app text, p_expires_at timestamptz)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'p_token_hash must be a SHA-256 in lowercase hex';
  end if;
  insert into private.intake_tokens (client_id, token_hash, label, expires_at, purpose)
  values (p_client_id, p_token_hash, 'signed in: ' || left(coalesce(p_app, ''), 200), p_expires_at, 'mcp')
  returning id into v_id;
  -- twenty at most: past that, the ones used longest ago go
  update private.intake_tokens
     set revoked_at = now()
   where id in (
     select t.id from private.intake_tokens t
      where t.client_id = p_client_id and t.purpose = 'mcp' and t.revoked_at is null and t.label like 'signed in: %'
      order by (t.id = v_id) desc, coalesce(t.last_used_at, t.created_at) desc
     offset 20);
  return v_id;
end;
$$;
revoke execute on function public.mcp_connect_key(uuid, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.mcp_connect_key(uuid, text, text, timestamptz) to service_role;

-- One key turned off by its hash: an app that disconnects gives its own back.
create or replace function public.mcp_revoke_key(p_token_hash text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update private.intake_tokens set revoked_at = now()
   where token_hash = p_token_hash and purpose = 'mcp' and revoked_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke execute on function public.mcp_revoke_key(text) from public, anon, authenticated;
grant execute on function public.mcp_revoke_key(text) to service_role;

-- As in 20261130000001_mcp_connector.sql, but for the one line that leaves an app that signed in connected.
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
     and revoked_at is null
     and coalesce(label, '') not like 'signed in: %';
  insert into private.intake_tokens (client_id, token_hash, label, expires_at, purpose)
  values (p_client_id, p_token_hash, coalesce(p_label, 'mcp key'), p_expires_at, 'mcp')
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.mcp_issue_key(uuid, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.mcp_issue_key(uuid, text, text, timestamptz) to service_role;
