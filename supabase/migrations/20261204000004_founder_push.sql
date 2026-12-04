-- Push to Hagen (docs/build/SPEC.md section 12, task 8c): a Meet booked, a card saved, a client's first
-- $1,000 proven, a broken connection, the ordering fallback used, and a client pausing or cancelling.
-- lib/founder_push.js reads the rows these already leave (funnel_events, hubris_outbox, hubris_calls)
-- and delivers each to the devices Hagen turned alerts on for from the Forest.
--
-- founder_push: one row a device of Hagen's, kept apart from owner_push (one browser can have alerts on
-- in a client's app and in the Forest with the same endpoint). A device the push service says is gone
-- (404 or 410) is deleted.
--
-- founder_alerts: each alert's key, written before it is sent, so the hourly pass and a pass after an
-- arrival never send one twice; deleted again when nothing took it, so the next pass tries once more.
--
-- Read and written by the service role only (RLS on, no policies).

create table if not exists public.founder_push (
  endpoint text primary key check (endpoint like 'https://%'),
  p256dh text not null,
  auth text not null,
  device text,
  created_at timestamptz not null default now()
);
alter table public.founder_push enable row level security;

create table if not exists public.founder_alerts (
  key text primary key,
  at timestamptz not null default now(),
  title text
);
alter table public.founder_alerts enable row level security;

