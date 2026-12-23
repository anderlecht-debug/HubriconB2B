-- Home as it was last worked out for one person (lib/home_kept.js), so opening it reads one saved screen and not every
-- invoice line the business has. One row a person: key says exactly what the screen was made from, and a row whose key no
-- longer fits is never shown. Everything in it is worked out from public.hubris_inputs and can be thrown away at any time.
--
-- It goes with its client (on delete cascade), and with any of its files: when one is deleted, as the 30-day promise asks,
-- no screen worked out from it stays. It adds one table and one trigger and changes no other table's rows, and the code before it and after it
-- works with or without it. Not applied by the build: a production database change waits for Hagen's yes (CLAUDE.md).
create table if not exists public.hubris_homes (
  client_id uuid not null references public.clients (id) on delete cascade,
  who text not null,
  key text not null,
  basis jsonb not null,
  view text not null,
  made_at timestamptz not null default now(),
  opened_at timestamptz not null default now(),
  primary key (client_id, who)
);
create index if not exists hubris_homes_opened on public.hubris_homes (opened_at);
alter table public.hubris_homes enable row level security;
-- no policy: only the service role (the server) reads and writes it
revoke all on public.hubris_homes from anon, authenticated;

create or replace function public.forget_kept_homes() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- should the table ever be taken away, a file can still be deleted
  if to_regclass('public.hubris_homes') is not null then delete from public.hubris_homes where client_id = old.client_id; end if;
  return old;
end $$;
revoke all on function public.forget_kept_homes() from public, anon, authenticated;
drop trigger if exists forget_kept_homes on public.hubris_inputs;
create trigger forget_kept_homes after delete on public.hubris_inputs for each row execute function public.forget_kept_homes();
