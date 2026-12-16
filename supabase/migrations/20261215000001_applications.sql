-- The booking funnel (the overhaul of 2026-12-15; lib/book.js, lib/book_mail.js): apply, pick a time, confirmed.
--
-- applications    one row per application started on /book, saved when its first screen (who to follow up with)
--                 is done and updated screen by screen, so a half-finished one can still be followed up. The
--                 server decides it on the last screen: 'qualified' (the open times are sent, and a call can be
--                 booked), or 'not_qualified' (the visitor goes to /book/not-a-fit and is never sent a time).
--                 The revenue, team, industry and start answers are the ids in data/booking.json.
--                 consent_email / consent_sms are the reminders box, unticked unless the visitor ticked it;
--                 consent_text is the sentence they ticked, word for word, and consent_at when.
-- meets           a booked call gains its application, the two consents as they stood when it was booked
--                 (ok_to_text, there since task 10a, is the text consent; reminders_ok the email one), and three
--                 marks: cancelled_at (its time opens again), moved_at (the last time it was rescheduled) and
--                 no_show_at, which is only ever set by hand or by POST /api/book { task: "no_show" }: nothing
--                 guesses who showed, and that mark alone sends the one follow-up.
-- meet_messages   what was sent for a call, claimed before it is sent: one row per call, kind of message and the
--                 time it was about (slot: the call's start, or 'once' for the no-show follow-up), so a pass that
--                 runs twice, or two passes at once, never send the same message twice.
--
-- Read and written by the service role only (RLS on, no policies), like public.meets.

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'started' check (status in ('started', 'qualified', 'not_qualified', 'booked')),
  first_name text,
  email text,
  phone text,
  business text,
  website text,
  industry text,
  revenue text,
  team text,
  pain text,
  software text,
  start_when text,
  consent_email boolean not null default false,
  consent_sms boolean not null default false,
  consent_text text,
  consent_at timestamptz,
  tz text,
  source_code text,
  meet_id uuid references public.meets (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  submitted_at timestamptz
);
create index if not exists applications_created on public.applications (created_at desc);
create index if not exists applications_status on public.applications (status, created_at desc);
alter table public.applications enable row level security;

alter table public.meets add column if not exists application_id uuid references public.applications (id) on delete set null;
alter table public.meets add column if not exists reminders_ok boolean not null default false;
alter table public.meets add column if not exists cancelled_at timestamptz;
alter table public.meets add column if not exists moved_at timestamptz;
alter table public.meets add column if not exists no_show_at timestamptz;

-- One site booking per time: two visitors who press Book on the same time at the same moment cannot both get it.
-- Left out, with a notice, if two site bookings already share a time; lib/book.js checks the open times either way.
do $$
begin
  create unique index if not exists meets_site_time_once on public.meets (starts_at) where source = 'site' and cancelled_at is null;
exception when unique_violation then
  raise notice 'meets_site_time_once was not created: two site bookings already share a time';
end $$;

create table if not exists public.meet_messages (
  meet_id uuid not null references public.meets (id) on delete cascade,
  kind text not null,
  slot text not null,
  channel text not null check (channel in ('email', 'sms')),
  sent_at timestamptz not null default now(),
  primary key (meet_id, kind, slot)
);
alter table public.meet_messages enable row level security;
