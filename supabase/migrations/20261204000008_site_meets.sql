-- Booking a Meet from the site (docs/build/SPEC.md section 14.3, task 10a): /book writes the same
-- public.meets row a Meet booked on a call does, with what the visitor told the page.
--
--   source         'call' (the caller, task 9c) or 'site' (/book)
--   accounts_said  their answer to "How many active accounts do you have?"
--   tools_said     their answer to "Which tools do you pay for now?"
--   figures        what Hubris found in the file they dropped, computed in their browser: the yearly
--                  range in cents, the accounts counted, the weekly cost of waiting and up to eleven
--                  finds (kind, account, range, one sentence). Never a row of the file.
--   ok_to_text     their yes to a text about the Meet, beside the phone number they gave
--
-- Still read and written by the service role only (RLS on, no policies).

alter table public.meets add column if not exists source text not null default 'call';
alter table public.meets add column if not exists accounts_said integer;
alter table public.meets add column if not exists tools_said text;
alter table public.meets add column if not exists figures jsonb;
alter table public.meets add column if not exists ok_to_text boolean not null default false;
alter table public.meets drop constraint if exists meets_source_check;
alter table public.meets add constraint meets_source_check check (source in ('call', 'site'));
