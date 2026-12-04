-- The Forest's door (docs/build/SPEC.md section 12, task 8a): founder-only, enforced in the database.
--
-- 1. public.founders: the people who may open the Forest. One row today, Hagen's, added by hand
--    (docs/build/HAGEN.md); nothing in the app can write to it.
-- 2. public.forest_access(): what the signed-in session may do, decided here and not in the app:
--      'none'           not a founder
--      'second_factor'  a founder whose session has not passed two-factor (aal1)
--      'ok'             a founder signed in with two-factor (aal2)
--    /api/forest calls it with the founder's own session token, so a forged request cannot answer for
--    the database, and reads nothing until it says 'ok'.
-- RLS is on and the table has no policies: only the service role and this function read it.
-- Not applied: a production database change waits for Hagen's yes (CLAUDE.md).

create table if not exists public.founders (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.founders enable row level security;

create or replace function public.forest_access()
returns text
language sql
stable
security definer
set search_path = public, auth
as $$
  select case
    when auth.uid() is null or not exists (select 1 from public.founders f where f.user_id = auth.uid()) then 'none'
    when coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then 'second_factor'
    else 'ok'
  end;
$$;

revoke all on function public.forest_access() from public, anon;
grant execute on function public.forest_access() to authenticated;
