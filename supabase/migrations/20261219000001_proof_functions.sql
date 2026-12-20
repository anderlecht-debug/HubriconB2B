-- The proof's two functions, under names that say "proof" (Hagen, 2026-12-19: never the word "records").
-- public_proof_seal() and mcp_proof(text) are public_record_seal() and mcp_record(text) under their new names,
-- with the same bodies, the same security and the same grants. The old two stay until the code that calls the
-- new names is live everywhere; a later migration drops them.

create or replace function public.public_proof_seal()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select jsonb_build_object('head', s.global_head,
                               'entries', s.global_seq,
                               'last_sealed_at', s.sealed_at)
       from public.record_seals s
      order by s.global_seq desc
      limit 1),
    jsonb_build_object('head', repeat('0', 64), 'entries', 0, 'last_sealed_at', null)
  );
$$;

revoke execute on function public.public_proof_seal() from public;
grant execute on function public.public_proof_seal() to anon, authenticated, service_role;

create or replace function public.mcp_proof(p_token_hash text)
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
    'public_head', public.public_proof_seal()
  );
end;
$$;

revoke execute on function public.mcp_proof(text) from public, anon, authenticated;
grant execute on function public.mcp_proof(text) to service_role;
