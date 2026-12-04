-- Standing orders and the buyers' emails (docs/build/SPEC.md section 11, part two, task 15b).
-- lib/agent_store.js reads and writes them; lib/standing.js says when each run goes in; lib/order_place.js
-- places a run as an ordinary order before the cut-off, from the hourly catch-up (scripts/hubris-catchup.mjs);
-- lib/order_mail.js sends the buyer's confirmation, invoice and receipts, and the distributor's notices.
--
-- hubris_standing_orders: one row a standing order. Its lines (item, name, qty; never a price: each run is
-- priced at the account's own prices of its day), when it runs ("delivery": every delivery day; "week": one
-- ISO weekday), its state, the delivery days the buyer skipped, the first delivery it may place, the last
-- delivery the catch-up dealt with, the last delivery the buyer was reminded of, and its history (who changed
-- what, when; the owner's feed reads it). The id is the app's own ("st_..."), made when the buyer sets it up.
--
-- hubris_orders gains standing_id (the standing order a run came from) and dropped (the items left out of an
-- order, and why). The unique index is what makes a run go in once: a second catch-up pass for the same
-- standing order and delivery day is refused, and the store answers null.
--
-- hubris_buyer_contacts: the email a buyer left on their ordering page for confirmations, by client and
-- account, and when they unsubscribed (off_at). An email goes to a buyer only while off_at is empty.
--
-- All of it is the distributor's data, held for the distributor (terms, "Your buyers, and the messages sent for
-- you"; privacy, "Your buyers"). Read and written by the service role only (RLS on, no policies), and every row
-- carries its client.

create table if not exists public.hubris_standing_orders (
  id text primary key check (length(id) between 1 and 80),
  client_id uuid not null references public.clients (id) on delete cascade,
  account text not null check (length(account) between 1 and 200),
  lines jsonb not null check (jsonb_typeof(lines) = 'array'),
  every text not null check (every in ('delivery', 'week')),
  day smallint check (day is null or day between 1 and 7),
  note text check (note is null or length(note) <= 300),
  state text not null default 'active' check (state in ('active', 'paused', 'stopped')),
  skip jsonb not null default '[]'::jsonb check (jsonb_typeof(skip) = 'array'),
  starts date not null,
  through date,
  reminded date,
  history jsonb not null default '[]'::jsonb check (jsonb_typeof(history) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (every = 'delivery' or day is not null)
);
create index if not exists hubris_standing_orders_client on public.hubris_standing_orders (client_id, account);
alter table public.hubris_standing_orders enable row level security;

alter table public.hubris_orders add column if not exists standing_id text
  references public.hubris_standing_orders (id) on delete set null;
alter table public.hubris_orders add column if not exists dropped jsonb
  check (dropped is null or jsonb_typeof(dropped) = 'array');
create unique index if not exists hubris_orders_standing_run
  on public.hubris_orders (standing_id, delivery) where standing_id is not null;

create table if not exists public.hubris_buyer_contacts (
  client_id uuid not null references public.clients (id) on delete cascade,
  account text not null check (length(account) between 1 and 200),
  email text not null check (length(email) between 3 and 254),
  off_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (client_id, account)
);
alter table public.hubris_buyer_contacts enable row level security;
