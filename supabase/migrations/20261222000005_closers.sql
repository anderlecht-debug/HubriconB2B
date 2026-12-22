-- Closers, and the demos each one runs (docs/foundation/SALES.md, "Setter and closer"; lib/closers.js). Hagen does not
-- close deals, so a booked demo is given to a closer, who opens it from a private link of their own.
--
-- closers: by name only. link_no is the number in their private link; raising it ends the old link.
-- meets.closer_id: who runs this demo; null while nobody has it. A closer's link reaches the demos that carry their id
-- and no others.
--
-- Read and written by the service role only (RLS on, no policies). Nothing that is there now changes.

create table if not exists public.closers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  link_no integer not null default 1,
  active boolean not null default true,
  made_at timestamptz not null default now()
);
create unique index if not exists closers_name on public.closers (lower(name)) where active;
alter table public.closers enable row level security;
revoke all on public.closers from anon, authenticated;

alter table public.meets add column if not exists closer_id uuid references public.closers (id) on delete set null;
create index if not exists meets_closer on public.meets (closer_id, starts_at desc) where closer_id is not null;
