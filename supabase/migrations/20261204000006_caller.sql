-- The caller dashboard (docs/build/SPEC.md section 13.2, task 9b): every call Hagen makes from the Forest's
-- caller, and the one fact a call adds to a lead.
--
-- call_attempts: one row a call. outcome is one of the seven across the dashboard's bottom; picked_up is
-- whether anyone answered; step is where in the script's nine steps (0 to 8) a call that was picked up
-- ended; objections are the keys of section 13.4's objections pressed on it, and new_objection is anything
-- not on that list, word for word. block is the 50-minute block of Hagen's day it was made in. first_dial
-- marks the lead's first call, which is what "112 of 300" counts.
--
-- call_leads gains ok_to_text: the lead said yes to "Can I text you the link?" (section 8). Hagen texts the
-- link himself; nothing here sends a text.
--
-- The caller's settings (the number its voicemail leaves, the fixed Meet link, and whether step 3 may say
-- "We work with distributors") live in operator_state under the key 'caller'.
--
-- Read and written by the service role only (RLS on, no policies), behind the Forest's door.

alter table public.call_leads add column if not exists ok_to_text boolean not null default false;

create table if not exists public.call_attempts (
  id bigint generated always as identity primary key,
  lead_id uuid not null references public.call_leads (id) on delete cascade,
  at timestamptz not null default now(),
  outcome text not null check (outcome in ('no_answer', 'voicemail', 'wrong_number', 'not_interested', 'callback', 'meet_booked', 'dnc')),
  picked_up boolean not null,
  step smallint check (step is null or step between 0 and 8),
  objections text[] not null default '{}',
  new_objection text,
  note text,
  block smallint,
  callback_at timestamptz,
  ok_to_text boolean not null default false,
  first_dial boolean not null default true
);
create index if not exists call_attempts_at on public.call_attempts (at desc);
create index if not exists call_attempts_lead on public.call_attempts (lead_id, at desc);
alter table public.call_attempts enable row level security;
