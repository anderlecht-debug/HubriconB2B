-- Your own (docs/build/OWN.md, lib/own.js, lib/mcp/own.js): what an owner asks Hubris to keep an eye on, in their own
-- words, saved through their own assistant with Hubricon connected. The watches live as one more row of
-- public.hubris_inputs, kind 'own' (rows: the list, at most 12), so mcp_hubris and the owner app read them with the
-- files they already read. Never read by the agent: a watch shows on the owner's Today and sends nothing.
--
-- mcp_own_save(p_token_hash, p_own) replaces the key's own client's list, and no other client's: like every mcp_*
-- function it takes the key's hash, never a client id, resolves the client with private.mcp_client (live mcp keys
-- only), and belongs to the service role only. lib/own.js readOwn checks each watch before it is sent here; this
-- function holds the list's size. Not applied by the build: a production database change waits for Hagen's yes
-- (CLAUDE.md).

alter table public.hubris_inputs drop constraint if exists hubris_inputs_kind_check;
alter table public.hubris_inputs add constraint hubris_inputs_kind_check
  check (kind in ('setup', 'invoices', 'bills', 'statement', 'stock_count', 'purchase_orders', 'own'));

create or replace function public.mcp_own_save(p_token_hash text, p_own jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.mcp_client(p_token_hash);
begin
  if v_client is null then
    return null;
  end if;
  if jsonb_typeof(p_own) <> 'array' or jsonb_array_length(p_own) > 12 or octet_length(p_own::text) > 65536 then
    return jsonb_build_object('refused', 'too_many', 'cap', 12);
  end if;
  insert into public.hubris_inputs (client_id, kind, name, rows, updated_at)
  values (v_client, 'own', 'Your own', p_own, now())
  on conflict (client_id, kind) do update set rows = excluded.rows, updated_at = excluded.updated_at;
  return jsonb_build_object('saved', jsonb_array_length(p_own));
end;
$$;

revoke execute on function public.mcp_own_save(text, jsonb) from public, anon, authenticated;
grant execute on function public.mcp_own_save(text, jsonb) to service_role;
