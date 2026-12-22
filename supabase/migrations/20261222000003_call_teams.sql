-- Teams of callers and each rep's numbers for the day (docs/foundation/SALES.md, "The list and the work";
-- lib/team_data.js). Hagen, 2026-12-21: "it has to be easy for the lead to get access and to segment 300 numbers per
-- day to each employee."
--
-- call_teams: a team, its lead, and the states its numbers come from. call_reps: the people on it, by name only.
-- link_no is the number in a lead's or a rep's private link; raising it ends the old link.
--
-- call_leads gains who a number is with and the day it was given. A number belongs to one rep at a time: phone is
-- unique among the leads, and give_numbers is the only thing that hands one out.
--   rep_id    the rep it is with; null while nobody has it
--   given_on  the day's list it is on (Central time)
--   filed_on  the day it left in a file for a dialer. What happened to it may never be marked here, so it is not
--             put on the next day's list; after 30 days unmarked it goes back to be handed out
--
-- Read and written by the service role only (RLS on, no policies).

create table if not exists public.call_teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  lead_name text not null,
  states text[] not null check (cardinality(states) > 0),
  link_no integer not null default 1,
  active boolean not null default true,
  made_at timestamptz not null default now()
);
create table if not exists public.call_reps (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.call_teams (id) on delete cascade,
  name text not null,
  link_no integer not null default 1,
  active boolean not null default true,
  made_at timestamptz not null default now()
);
create unique index if not exists call_reps_name on public.call_reps (team_id, lower(name)) where active;
alter table public.call_teams enable row level security;
alter table public.call_reps enable row level security;
revoke all on public.call_teams, public.call_reps from anon, authenticated;

alter table public.call_leads
  add column if not exists rep_id uuid references public.call_reps (id) on delete set null,
  add column if not exists given_on date,
  add column if not exists filed_on date,
  add column if not exists contact_role text;
alter table public.call_attempts add column if not exists rep_id uuid references public.call_reps (id) on delete set null;
alter table public.meets add column if not exists rep_id uuid references public.call_reps (id) on delete set null;

create index if not exists call_leads_rep_day on public.call_leads (rep_id, given_on) where rep_id is not null;
create index if not exists call_leads_free on public.call_leads (state, priority desc, id)
  where source = 'makers' and qualified and rep_id is null and status in ('new', 'callback');
create index if not exists call_attempts_rep on public.call_attempts (rep_id, at desc) where rep_id is not null;

-- A state's list of manufacturers, added a part at a time. A number already on the list is left as it is, so the same
-- file sent twice changes nothing; one an earlier search found and nobody has called becomes the manufacturer's.
create or replace function public.add_makers(p_rows jsonb) returns integer
language sql security definer set search_path = '' as $$
  with put as (
    insert into public.call_leads as l (source_key, source, metro, tz, business, owner_name, owner_first, contact_role, phone, phone_kind,
      city, state, category, employees, website, priority, qualified, status)
    select distinct on (r.phone) 'maker:' || r.phone, 'makers', r.state, r.tz, r.business, r.owner_name, r.owner_first, r.contact_role, r.phone, 'main',
      r.city, r.state, r.category, r.employees, r.website, r.priority, true, 'new'
    from jsonb_to_recordset(p_rows) as r(phone text, state text, tz text, business text, owner_name text, owner_first text, contact_role text,
      city text, category text, employees integer, website text, priority integer)
    order by r.phone, r.priority desc
    on conflict (phone) where qualified and phone is not null do update set
      source_key = excluded.source_key, source = excluded.source, metro = excluded.metro, tz = excluded.tz, business = excluded.business,
      owner_name = excluded.owner_name, owner_first = excluded.owner_first, contact_role = excluded.contact_role, phone_kind = excluded.phone_kind,
      city = excluded.city, state = excluded.state, category = excluded.category, employees = excluded.employees, website = excluded.website,
      priority = excluded.priority, sells = null, why = null, fact = null, ordering_app = null, competitor = null, competitor_fact = null, competitor_url = null
      where l.source <> 'makers' and l.status = 'new' and l.attempts = 0 and l.rep_id is null
    returning 1)
  select count(*)::integer from put;
$$;

-- Fill each rep's list for the day, up to p_per numbers. Asked every time a list is opened: once a list is full,
-- asking again changes nothing. First what is already the rep's: calls to make again that are due, then numbers they
-- did not get to. Then numbers nobody has, dealt round the team like cards, so no rep gets all the best ones.
-- One team is filled at a time, so two teams on one state never take the same number.
create or replace function public.give_numbers(p_team uuid, p_day date, p_per integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  day_end timestamptz := (p_day + 1)::timestamp at time zone 'America/Chicago';
  team_states text[];
begin
  if p_per < 1 or p_per > 1000 then raise exception 'numbers a day must be 1 to 1000'; end if;
  perform pg_advisory_xact_lock(hashtext('give_numbers'));
  select t.states into team_states from public.call_teams t where t.id = p_team and t.active;
  if team_states is null then return; end if;

  with need as (
    select r.id, p_per - (select count(*) from public.call_leads l where l.rep_id = r.id and l.given_on = p_day) as n
    from public.call_reps r where r.team_id = p_team and r.active
  ), theirs as (
    select l.id, need.n, row_number() over (partition by l.rep_id order by (l.status = 'callback') desc, l.callback_at, l.priority desc, l.id) as k
    from public.call_leads l join need on need.id = l.rep_id
    where l.given_on is distinct from p_day and l.qualified
      and ((l.status = 'callback' and l.callback_at < day_end) or (l.status = 'new' and l.filed_on is null))
      and not exists (select 1 from public.suppressions s where s.phone = l.phone)
  )
  update public.call_leads l set given_on = p_day, filed_on = null from theirs where theirs.id = l.id and theirs.k <= theirs.n;

  with need as (
    select r.id, r.made_at, p_per - (select count(*) from public.call_leads l where l.rep_id = r.id and l.given_on = p_day) as n
    from public.call_reps r where r.team_id = p_team and r.active
  ), seats as (
    select need.id as rep, row_number() over (order by s.turn, need.made_at, need.id) as k
    from need cross join lateral generate_series(1, need.n) as s(turn)
  ), free as (
    select l.id, row_number() over (order by (l.status = 'callback') desc, l.priority desc, l.id) as k
    from public.call_leads l
    where l.source = 'makers' and l.qualified and l.state = any (team_states)
      and ((l.rep_id is null and (l.status = 'new' or (l.status = 'callback' and l.callback_at < day_end)))
        or (l.status = 'new' and l.filed_on < p_day - 30))
      and not exists (select 1 from public.suppressions s where s.phone = l.phone)
    order by k limit (select count(*) from seats)
  )
  update public.call_leads l set rep_id = seats.rep, given_on = p_day, filed_on = null
  from free join seats on seats.k = free.k where free.id = l.id;
end $$;

-- What each rep has done with the day's list.
create or replace function public.team_day(p_teams uuid[], p_day date)
returns table (rep_id uuid, numbers bigint, called bigint, talked bigint, booked bigint)
language sql stable security definer set search_path = '' as $$
  select r.id,
    (select count(*) from public.call_leads l where l.rep_id = r.id and l.given_on = p_day and l.status <> 'dnc'),
    count(distinct a.lead_id), count(distinct a.lead_id) filter (where a.picked_up), count(distinct a.lead_id) filter (where a.outcome = 'meet_booked')
  from public.call_reps r
  left join public.call_attempts a on a.rep_id = r.id
    and a.at >= p_day::timestamp at time zone 'America/Chicago' and a.at < (p_day + 1)::timestamp at time zone 'America/Chicago'
  where r.team_id = any (p_teams) and r.active group by r.id;
$$;

-- How many numbers nobody has yet, a state at a time.
create or replace function public.numbers_left() returns table (state text, numbers bigint)
language sql stable security definer set search_path = '' as $$
  select l.state, count(*) from public.call_leads l
  where l.source = 'makers' and l.qualified and l.status = 'new' and l.rep_id is null
    and not exists (select 1 from public.suppressions s where s.phone = l.phone) group by l.state;
$$;

-- The day's calls by everyone, counted here: the server reads at most 1,000 rows at a time and a team passes that by noon.
create or replace function public.calls_on(p_day date) returns table (dials bigint, pickups bigint, conversations bigint, meets bigint)
language sql stable security definer set search_path = '' as $$
  select count(*), count(*) filter (where a.picked_up),
    count(*) filter (where a.picked_up and (a.step >= 2 or cardinality(a.objections) > 0 or a.new_objection is not null or a.outcome in ('meet_booked', 'callback'))),
    count(*) filter (where a.outcome = 'meet_booked')
  from public.call_attempts a
  where a.at >= p_day::timestamp at time zone 'America/Chicago' and a.at < (p_day + 1)::timestamp at time zone 'America/Chicago';
$$;

-- Someone leaves a team, or a team stops: what they had not called goes back to be handed out. A number that left in
-- a file stays with them for its 30 days, since it may have been dialled from there.
create or replace function public.let_go(p_reps uuid[]) returns void
language sql security definer set search_path = '' as $$
  update public.call_reps set active = false, link_no = link_no + 1 where id = any (p_reps);
  update public.call_leads set rep_id = null, given_on = null
  where rep_id = any (p_reps) and ((status = 'new' and filed_on is null) or status = 'callback');
$$;

revoke all on function public.add_makers(jsonb), public.give_numbers(uuid, date, integer), public.team_day(uuid[], date), public.numbers_left(),
  public.calls_on(date), public.let_go(uuid[]) from public, anon, authenticated;
grant execute on function public.add_makers(jsonb), public.give_numbers(uuid, date, integer), public.team_day(uuid[], date), public.numbers_left(),
  public.calls_on(date), public.let_go(uuid[]) to service_role;
