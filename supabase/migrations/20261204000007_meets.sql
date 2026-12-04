-- Meet booked (docs/build/SPEC.md section 13.2, task 9c): each Google Meet Hagen books on a cold call.
--
-- meets: who it is with (the lead, their business, first name and city, which fill the demo), when it
-- starts, the Meet link it uses (Hagen's fixed link from the caller's settings until his calendar is
-- connected), and the email the invite goes to, if the owner gave one. The pipeline entry is a
-- funnel_events row of kind 'meet_booked' with payload.meet, written with it.
--
-- Read and written by the service role only (RLS on, no policies), behind the Forest's door.

create table if not exists public.meets (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references public.call_leads (id) on delete set null,
  business text not null,
  first_name text,
  city text,
  phone text,
  tz text not null default 'America/Chicago',
  email text,
  starts_at timestamptz not null,
  meet_link text,
  created_at timestamptz not null default now()
);
create index if not exists meets_starts on public.meets (starts_at desc);
alter table public.meets enable row level security;
