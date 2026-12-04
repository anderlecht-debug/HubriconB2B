-- Push (docs/build/SPEC.md section 8, task 7g-2): the devices an owner turned alerts on for, from
-- The Wiring. lib/agent_store.js reads and writes it; lib/owner_push.js delivers the outbox's push
-- events to it.
--
-- One row a device: the browser's push endpoint and the two keys that seal a message for it alone
-- (RFC 8291). email is the signed-in owner's, lowercased: while TEST_MODE is on, every push goes only
-- to the devices signed in with FOUNDER_EMAIL, whoever it was meant for. A device the push service
-- says is gone (404 or 410) is deleted.
--
-- Read and written by the service role only (RLS on, no policies), and every row carries its client.

create table if not exists public.owner_push (
  endpoint text primary key check (endpoint like 'https://%'),
  client_id uuid not null references public.clients (id) on delete cascade,
  email text,
  p256dh text not null,
  auth text not null,
  device text,
  created_at timestamptz not null default now()
);
create index if not exists owner_push_client on public.owner_push (client_id);
create index if not exists owner_push_email on public.owner_push (email);

alter table public.owner_push enable row level security;
