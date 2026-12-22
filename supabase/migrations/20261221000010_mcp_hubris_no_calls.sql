-- A client's own AI could read nothing (found 2026-12-21, scripts/trial/first_client.test.mjs): every read through the
-- connector starts with mcp_hubris, which still read public.hubris_calls, the table 20261221000001_drop_sealed_proof.sql
-- dropped. Postgres does not check a function's tables when one of them goes, so the drop went through and the first
-- call failed: relation "public.hubris_calls" does not exist. The same function (20261204000010_mcp_hubris.sql) without
-- the calls, which nothing reads.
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
