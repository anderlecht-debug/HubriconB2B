-- People and access (docs/build/ACCESS.md): the people an owner adds to their business, each with a role and whether
-- they see costs and prices, and a log of who saw what. lib/people.js reads and writes both.
--
-- An owner's own seat stays in public.client_users. The people they add are kept apart on purpose: older tables let any
-- client_users seat read its business's rows straight from the database (row level security by client), which would
-- walk past a hidden cost. A row here gives no database access at all; /api/owner is the only way in.
--
-- Service role only: RLS on, no policies, and nothing granted to the public roles. The log can be added to and read,
-- never changed or cleared, by the server that writes it.
-- Not applied: a production database change waits for Hagen's yes (CLAUDE.md).

create table if not exists public.business_people (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  email text not null check (email = lower(email)),
  name text not null check (char_length(name) between 1 and 80),
  role text not null check (role in ('manager', 'sales', 'office', 'warehouse')),
  sees_costs boolean not null default false,
  sees_prices boolean not null default false,
  added_by text,
  added_at timestamptz not null default now(),
  removed_at timestamptz
);
-- one address opens one business at a time
create unique index if not exists business_people_live on public.business_people (user_id) where removed_at is null;
create index if not exists business_people_client on public.business_people (client_id) where removed_at is null;

create table if not exists public.access_log (
  id bigint generated always as identity primary key,
  client_id uuid not null references public.clients (id) on delete cascade,
  at timestamptz not null default now(),
  -- kept as plain values, so a line outlives the person's sign-in; both empty for a setup sitting (lib/sitting.js)
  user_id uuid,
  email text,
  role text not null check (role in ('owner', 'manager', 'sales', 'office', 'warehouse')),
  what text not null check (char_length(what) <= 40),
  kind text,
  key text check (char_length(key) <= 300),
  hidden text[] not null default '{}'
);
create index if not exists access_log_client on public.access_log (client_id, at desc);

alter table public.business_people enable row level security;
alter table public.access_log enable row level security;
revoke all on public.business_people, public.access_log from public, anon, authenticated, service_role;
grant select, insert, update on public.business_people to service_role;
grant select, insert on public.access_log to service_role;
