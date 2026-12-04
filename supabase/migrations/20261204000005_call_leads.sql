-- Hagen's call list (docs/build/SPEC.md section 13.1, task 9a). engine/src/hubricon_engine/leads/ writes
-- it every night; the caller dashboard (task 9b) reads it and records each call's outcome on it.
--
-- call_leads: one row for every business the list engine has read, qualified or not, so no night reads
-- one twice. A qualified row is a lead: a published phone, the lines its card shows, and its biggest
-- local competitor with one true fact from that competitor's own website. out_reason says why any other
-- row is not a lead. status, attempts, pickups and callback_at belong to the caller.
--
-- lead_cursors: where each source resumes, per metro (the permit list's offset, the Places search's
-- term and page).
--
-- suppressions gains a phone column: the do-not-call list. Its meaning is the table's own (people who
-- must not be contacted); the list engine never offers a suppressed number and the dashboard refuses one.
--
-- Read and written by the service role only (RLS on, no policies).

create table if not exists public.call_leads (
  id uuid primary key default gen_random_uuid(),
  source_key text not null unique,
  source text not null,
  metro text not null,
  tz text not null,
  business text not null,
  legal_name text,
  owner_name text,
  owner_first text,
  phone text check (phone is null or phone ~ '^[0-9]{10}$'),
  phone_kind text check (phone_kind is null or phone_kind in ('direct', 'main')),
  city text,
  state text,
  naics text,
  category text,
  sells text,
  employees integer,
  website text,
  domain text,
  ordering_app text,
  fact text,
  why text,
  qualified boolean not null default false,
  out_reason text,
  competitor text,
  competitor_fact text,
  competitor_url text,
  priority integer not null default 0,
  status text not null default 'new' check (status in ('new', 'callback', 'calling', 'done', 'dnc')),
  attempts integer not null default 0,
  pickups integer not null default 0,
  last_outcome text,
  last_called_at timestamptz,
  callback_at timestamptz,
  notes text,
  referred_by uuid references public.call_leads (id) on delete set null,
  read_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create unique index if not exists call_leads_phone on public.call_leads (phone) where qualified and phone is not null;
create index if not exists call_leads_offer on public.call_leads (metro, qualified, status, priority desc);
create index if not exists call_leads_callback on public.call_leads (callback_at) where status = 'callback';
alter table public.call_leads enable row level security;

create table if not exists public.lead_cursors (
  source text not null,
  metro text not null,
  cursor jsonb,
  updated_at timestamptz not null default now(),
  primary key (source, metro)
);
alter table public.lead_cursors enable row level security;

alter table public.suppressions add column if not exists phone text;
create unique index if not exists suppressions_phone_idx on public.suppressions (phone) where phone is not null;
