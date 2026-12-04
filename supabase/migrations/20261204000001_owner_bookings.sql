-- The Audience (docs/build/SPEC.md section 10.6, task 7f-2): a client's bookings, in place of a tool
-- like Calendly. lib/agent_store.js reads and writes it; lib/owner_audience.js says what it means.
--
-- A new table, not public.bookings: that one holds the Calendly bookings parsed from the founder's
-- inbox (20260902000001_funnel.sql), and an old table never takes a second meaning (SPEC section 3).
--
-- One row a booking. day and time_of_day are the owner's own calendar day and clock (their time
-- zone, kept in their setup), as the owner or the buyer picked them. made_by says who booked it:
-- the owner from The Audience, or a buyer from their ordering link (task 15). A cancelled booking is
-- kept, its state 'cancelled', so a buyer's history stays whole.
--
-- Read and written by the service role only (RLS on, no policies), and every row carries its client,
-- so one client's bookings never reach another's app.
-- Not applied: a production database change waits for Hagen's yes (CLAUDE.md).

create table if not exists public.owner_bookings (
  id text primary key,
  client_id uuid not null references public.clients (id) on delete cascade,
  day date not null,
  time_of_day text not null check (time_of_day ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  type text not null check (char_length(type) between 1 and 24),
  account text not null check (char_length(account) between 1 and 80),
  note text check (char_length(note) <= 500),
  made_by text not null check (made_by in ('owner', 'buyer')),
  state text not null default 'booked' check (state in ('booked', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists owner_bookings_client_day on public.owner_bookings (client_id, day);

alter table public.owner_bookings enable row level security;
