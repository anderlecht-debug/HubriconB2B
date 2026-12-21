-- The sealed proof and the month's count are gone (Hagen, 2026-12-21: "Delete the sealed proof", and of these tables
-- "Do it now"). No code reads them once the pull requests that deleted their code (#307 and the stack on it) are on
-- main. All three tables were empty when this was written (counted 2026-12-21). Nothing depends on them: no view and
-- no foreign key. No CASCADE, so anything that did would stop this rather than go with it.
drop function if exists public.mcp_proof(text);
drop function if exists public.mcp_record(text);
drop function if exists public.mcp_global(text);
drop function if exists public.public_proof_seal();
drop function if exists public.public_record_seal();
drop table if exists public.record_seals;
drop table if exists public.hubris_records;
drop table if exists public.hubris_calls;
