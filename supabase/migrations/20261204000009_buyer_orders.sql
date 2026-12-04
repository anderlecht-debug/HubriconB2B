-- The buyer ordering page (docs/build/SPEC.md section 11, task 11b): every order a distributor's buyer
-- places on hubricon.com/order. lib/agent_store.js reads and writes it; lib/order_route.js places them,
-- and the owner app grows each as a leaf on the account's branch (lib/ordering.js orderRows).
--
-- One row an order: its number (what the done screen shows the buyer and the email shows the owner), the
-- account it is for, its lines at that account's own prices, the delivery day, the buyer's note. The
-- buyers' names and orders are the distributor's data, held for the distributor (terms, card-buyers).
--
-- Read and written by the service role only (RLS on, no policies), and every row carries its client.

create table if not exists public.hubris_orders (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity (start with 1001) unique,
  client_id uuid not null references public.clients (id) on delete cascade,
  account text not null check (length(account) between 1 and 200),
  day date not null,
  delivery date not null,
  lines jsonb not null check (jsonb_typeof(lines) = 'array'),
  total_cents bigint not null check (total_cents >= 0),
  note text check (note is null or length(note) <= 300),
  placed_at timestamptz not null default now()
);
create index if not exists hubris_orders_client on public.hubris_orders (client_id, placed_at desc);

alter table public.hubris_orders enable row level security;
