-- The owner's own assistant keeps or drops one of the owner's lists (lib/mcp/lists.js) without undoing what a person
-- saved in the same moment (docs/build/ACCESS.md). mcp_own_save (20261212000001_own_watches.sql) replaces the lists
-- whole, so a list kept in the app after the assistant read them was lost.
--
-- mcp_own_swap(p_token_hash, p_own, p_was) saves only while the lists are still the ones mcp_hubris answered with
-- updated_at p_was (null: none were kept yet). Otherwise nothing is written and it says { changed: true }, and the
-- connector reads them again and works its change out on those. The compare and the write are one statement, so of two
-- saves worked out from one read only the first goes through. The app's own saves compare on the same column
-- (lib/agent_store.js carefulStore).
--
-- Like every mcp_* function it takes the key's hash, never a client id, resolves the client from live mcp keys only,
-- and belongs to the service role only. It adds a function and touches no row, table or other function, so the code
-- before it keeps working: mcp_own_save stays until the code that calls this one is live. Not applied by the build: a
-- production database change waits for Hagen's yes (CLAUDE.md).

create or replace function public.mcp_own_swap(p_token_hash text, p_own jsonb, p_was timestamptz)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.mcp_client(p_token_hash);
  v_kept integer;
begin
  if v_client is null then
    return null;
  end if;
  if p_own is null or jsonb_typeof(p_own) <> 'array' then
    raise exception 'mcp_own_swap: not a list of lists';
  end if;
  if jsonb_array_length(p_own) > 12 or octet_length(p_own::text) > 65536 then
    return jsonb_build_object('refused', 'too_many', 'cap', 12);
  end if;
  if p_was is null then
    insert into public.hubris_inputs (client_id, kind, name, rows, updated_at)
    values (v_client, 'own', 'Your own', p_own, now())
    on conflict (client_id, kind) do nothing;
  else
    -- never the time it replaces, so the next save can tell the two apart
    update public.hubris_inputs i
       set rows = p_own, updated_at = greatest(now(), p_was + interval '1 millisecond')
     where i.client_id = v_client and i.kind = 'own' and i.updated_at = p_was;
  end if;
  get diagnostics v_kept = row_count;
  if v_kept = 0 then
    return jsonb_build_object('changed', true);
  end if;
  return jsonb_build_object('saved', jsonb_array_length(p_own));
end;
$$;

revoke execute on function public.mcp_own_swap(text, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.mcp_own_swap(text, jsonb, timestamptz) to service_role;
