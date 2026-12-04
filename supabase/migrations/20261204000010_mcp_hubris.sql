-- The distributor tools of the MCP connector (docs/build/SPEC.md section 15, task 13a; lib/mcp/hubris.js):
-- a distributor's own AI reads what Hubris holds for that business, through the business's key.
--
-- mcp_hubris(p_token_hash) returns, for the key's own client and no other:
--   inputs: the files as the importer read them (public.hubris_inputs: setup, invoices, bills, statement)
--   calls:  every call Hubris made, with its state (public.hubris_calls)
--   orders: the orders buyers placed on the ordering page (public.hubris_orders), in the shape
--           lib/agent_store.js reads them
--
-- Like 20261130000001_mcp_connector.sql and 20261201000002_mcp_useful.sql: it takes the key's hash, never a
-- client id, resolves the client with private.mcp_client (live mcp keys only), and belongs to the service
-- role only. Reading changes nothing. Not applied by the build: a production database change waits for
-- Hagen's yes (CLAUDE.md).

create or replace function public.mcp_hubris(p_token_hash text)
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
    'inputs', coalesce((
      select jsonb_agg(jsonb_build_object('kind', i.kind, 'name', i.name, 'rows', i.rows, 'updated_at', i.updated_at) order by i.kind)
        from public.hubris_inputs i
       where i.client_id = v_client), '[]'::jsonb),
    'calls', coalesce((
      select jsonb_agg(c.call order by c.issued_at)
        from public.hubris_calls c
       where c.client_id = v_client), '[]'::jsonb),
    'orders', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', o.id, 'number', o.number, 'client_id', o.client_id, 'account', o.account, 'date', o.day,
               'delivery', o.delivery, 'lines', o.lines, 'total', o.total_cents, 'note', coalesce(o.note, ''),
               'placed_at', o.placed_at)
             order by o.placed_at)
        from public.hubris_orders o
       where o.client_id = v_client), '[]'::jsonb));
end;
$$;

revoke execute on function public.mcp_hubris(text) from public, anon, authenticated;
grant execute on function public.mcp_hubris(text) to service_role;
