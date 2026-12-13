-- The held-back twin (Hagen, 2026-12-13: "Build it"; lib/agent.js HOLD_BACK).
--
-- About one account in four of the kinds slipping, lapsed, item stopped and slow payer is held back when its call
-- is sealed: no note goes to it for 30 days, and what it does on its own is measured, so a win of that kind is
-- credited only above the held-back accounts that came back anyway (terms.html, "The accounts held back"). A held
-- back account is kept as a call in the state 'held_back': sealed, sent nothing, measured, credited nothing.
-- engine/src/hubricon_engine/golive.py month_proof skips it, so it neither holds a month open nor counts.
-- Not applied: a production database change waits for Hagen's yes (CLAUDE.md). Apply it with
-- 20261203000001_hubris_agent.sql, after it.

alter table public.hubris_calls drop constraint if exists hubris_calls_state_check;
alter table public.hubris_calls add constraint hubris_calls_state_check
  check (state in ('coming_up', 'needs_yes', 'called', 'out', 'due', 'landed', 'missed', 'stopped', 'held_back'));
