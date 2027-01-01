/**
 * What the teams read and write, with the service role: the teams and their people, each rep's numbers for the day, and
 * the calls they log (lib/team_route.js for a lead or a rep, lib/admin_route.js for Hagen).
 *
 *   teamsView(store, links, { now })              -> Hagen's Team room: every team and everyone on it, their day and
 *                                                    their last seven days, their links, and what is left
 *   leadView(store, links, team, { now })         -> a lead's page: their people, each one's day so far and link
 *   repView(store, team, rep, { now })            -> a rep's page: the day's numbers, and what they made of them
 *   saveTeam(store, input) / addReps(store, team, names) / stopCalling(store, phone)
 *   markCall(store, caller, rep, call, { now })   -> a call logged by a rep, on a number that is theirs and no one else's
 *   linksOf(secret, base)                         -> { lead(team), rep(rep), closer(closer) }: their private links
 *   supabaseTeams(db)                             the store
 *
 * Opening a list fills it (give_numbers), so the day's numbers are there from the first time anyone looks, and nothing
 * has to run at night for them to be.
 */
import { OUTCOME_KEYS, dayOf } from "./caller.js";
import { Refused, saveCall } from "./caller_data.js";
import { digits, shownPhone } from "./phone.js";
import { ALL_STATES, MAX_REPS, PER_DAY, STATES, everyList, makerOf, namesIn } from "./team.js";
import { linkToken } from "./team_link.js";

export const linksOf = (secret, base = "https://www.hubricon.com") => ({
  lead: (t) => `${base}/team#${linkToken(secret, { kind: "lead", id: t.id, no: t.link_no })}`,
  rep: (r) => `${base}/team#${linkToken(secret, { kind: "rep", id: r.id, no: r.link_no })}`,
  closer: (c) => `${base}/team#${linkToken(secret, { kind: "closer", id: c.id, no: c.link_no })}`,
});

const byRep = (rows) => new Map(rows.map((r) => [r.rep_id, r]));
const count = (r) => ({ numbers: Number(r?.numbers ?? 0), called: Number(r?.called ?? 0), talked: Number(r?.talked ?? 0), booked: Number(r?.booked ?? 0) });

const none = () => ({ numbers: 0, called: 0, talked: 0, booked: 0 });
const plus = (a, b) => { for (const k of Object.keys(a)) a[k] += b[k]; return a; };
/** The last seven days, today last: "2026-12-16" to "2026-12-22". */
export const weekTo = (day) => Array.from({ length: 7 }, (_, i) => new Date(Date.parse(`${day}T12:00:00Z`) - (6 - i) * 86400e3).toISOString().slice(0, 10));

export async function teamsView(store, links, { now = new Date() } = {}) {
  const day = dayOf(now), days = weekTo(day);
  let [teams, reps, left] = await Promise.all([store.teams(), store.reps(), store.left()]);
  const ids = teams.map((t) => t.id), on = new Set(ids), poolOf = (t) => left.filter((s) => t.states.includes(s.state)).reduce((n, s) => n + Number(s.numbers), 0);
  const read = async (d) => byRep(ids.length ? await store.day(ids, d) : []);
  const week = await Promise.all(days.map(read));
  // someone with no numbers today, on a team nobody has opened yet or added since it was: given theirs here, as the lead
  // opening their page would, so nobody on a team reads as empty while there are numbers to give. Asked for even when no
  // new number is left: what they didn't reach yesterday is theirs again today
  const unfilled = teams.filter((t) => reps.some((r) => r.team_id === t.id && !count(week[6].get(r.id)).numbers));
  for (const t of unfilled) await store.give(t.id, day, PER_DAY);
  if (unfilled.length) [week[6], left] = await Promise.all([read(day), store.left()]);
  return {
    day, perDay: PER_DAY,
    days: days.map((d, i) => ({ day: d, ...reps.filter((r) => on.has(r.team_id)).reduce((n, r) => plus(n, count(week[i].get(r.id))), none()) })),
    left: left.map((s) => ({ state: s.state, name: STATES[s.state] ?? s.state, numbers: Number(s.numbers) })).sort((a, b) => a.name.localeCompare(b.name)),
    teams: teams.map((t) => {
      const people = reps.filter((r) => r.team_id === t.id).map((r) => {
        const { numbers: _n, ...sum } = week.reduce((n, d) => plus(n, count(d.get(r.id))), none());
        return { id: r.id, name: r.name, ...count(week[6].get(r.id)), week: sum, link: links.rep(r) };
      });
      const total = people.reduce((n, p) => plus(n, count(p)), none());
      return { id: t.id, name: t.name, lead: t.lead_name, states: t.states, every: everyList(t.states), people, ...total, left: poolOf(t), link: links.lead(t) };
    }),
  };
}

export async function leadView(store, links, team, { now = new Date() } = {}) {
  const day = dayOf(now);
  await store.give(team.id, day, PER_DAY);
  const [reps, rows, left] = await Promise.all([store.reps(team.id), store.day([team.id], day), store.left()]);
  const done = byRep(rows), pool = left.filter((s) => team.states.includes(s.state)).reduce((n, s) => n + Number(s.numbers), 0);
  return { team: team.name, lead: team.lead_name, day, perDay: PER_DAY, states: everyList(team.states) ? [] : team.states.map((s) => STATES[s] ?? s), left: pool,
    reps: reps.map((r) => ({ id: r.id, name: r.name, ...count(done.get(r.id)), link: links.rep(r) })) };
}

const shown = (l, attempts) => ({
  id: l.id, business: l.business, owner: l.owner_name, first: l.owner_first, role: l.contact_role, phone: l.phone, city: l.city, state: l.state, tz: l.tz,
  makes: l.category, employees: l.employees, website: l.website, tried: l.attempts, notes: l.notes,
  // a time the owner asked for; a number simply tried again has none to show
  callAt: l.status === "callback" && l.last_outcome === "callback" ? l.callback_at : null,
  outcome: attempts.get(l.id) ?? null,
});
export async function repView(store, team, rep, { now = new Date(), give = true } = {}) {
  const day = dayOf(now);
  if (give) await store.give(team.id, day, PER_DAY);
  const [numbers, calls] = await Promise.all([store.numbers(rep.id, day), store.calls(rep.id, now)]);
  const made = new Map();
  for (const c of calls) if (dayOf(c.at) === day && !made.has(c.lead_id)) made.set(c.lead_id, c.outcome);   // newest first
  return { id: rep.id, rep: rep.name, team: team.name, day, perDay: PER_DAY, numbers: numbers.map((l) => shown(l, made)) };
}

export async function saveTeam(store, input = {}) {
  const lead = String(input.lead ?? "").trim().slice(0, 60);
  if (!lead) throw new Refused("Say who leads the team.");
  // the lead's name is all a team needs: it is called after them, and calls from every list, until Hagen says otherwise
  const name = String(input.name ?? "").trim().slice(0, 60) || `${lead.split(/\s+/)[0]}'s team`;
  const picked = [...new Set(Array.isArray(input.states) ? input.states : [])].filter((s) => Object.hasOwn(STATES, s));
  const states = picked.length ? picked : ALL_STATES;
  // the names are read before the team is made, so a list that can't be used never leaves half a team behind
  const typed = String(input.names ?? "").trim(), names = namesIn(typed);
  if (typed && !names.length) throw new Refused("Type at least one name.");
  if (names.length > MAX_REPS) throw new Refused(`A team holds ${MAX_REPS} people. This would make ${names.length}.`);
  const row = { name, lead_name: lead, states };
  const team = input.id ? await store.putTeam(input.id, row) : await store.addTeam(row);
  if (!team) throw new Refused("That team isn't there any more.");
  if (names.length) await addReps(store, team, input.names);
  return team;
}

export async function addReps(store, team, text) {
  const have = await store.reps(team.id), taken = new Set(have.map((r) => r.name.toLowerCase()));
  const names = namesIn(text).filter((n) => !taken.has(n.toLowerCase()));
  if (!names.length) throw new Refused(namesIn(text).length ? "Everyone there is on the team already." : "Type at least one name.");
  if (have.length + names.length > MAX_REPS) throw new Refused(`A team holds ${MAX_REPS} people. This would make ${have.length + names.length}.`);
  await store.addReps(team.id, names);
  return names;
}

export async function stopCalling(store, phone) {
  const d = digits(phone);
  if (!d) throw new Refused("That number needs 10 digits.");
  await store.stop(d);
  return shownPhone(d);
}

export async function markCall(store, caller, rep, call = {}, { now = new Date() } = {}) {
  if (!OUTCOME_KEYS.has(call.outcome)) throw new Refused("That isn't one of the outcomes.");
  if (!(await store.isTheirs(rep.id, call.lead))) return null;
  const { lead, outcome, note, callbackAt, meet } = call;
  if (outcome === "callback" && !(Date.parse(callbackAt ?? "") > now.getTime() && Date.parse(callbackAt) < now.getTime() + 90 * 86400e3)) throw new Refused("Pick a time to call back, in the next three months.");
  // the same rules a call from Hagen's calls room follows, with the rep's name on the call and on the demo
  return saveCall(caller, lead, { outcome, note, callbackAt, meet }, { now, rep: rep.id });
}

/** A part of a state's list: every row checked again here, then added. */
export async function addMakers(store, rows) {
  const ok = rows.map(makerOf).filter(Boolean);
  return { added: ok.length ? await store.addMakers(ok) : 0, read: ok.length };
}

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const NUMBER = "id, business, owner_name, owner_first, contact_role, phone, city, state, tz, category, employees, website, attempts, notes, status, callback_at, last_outcome, priority";
export function supabaseTeams(db) {
  const team = "id, name, lead_name, states, link_no", rep = "id, team_id, name, link_no";
  return {
    async teams() { return must(await db.from("call_teams").select(team).eq("active", true).order("made_at"), "reading the teams"); },
    async team(id) { return must(await db.from("call_teams").select(team).eq("id", id).eq("active", true).maybeSingle(), "reading the team"); },
    async addTeam(row) { return must(await db.from("call_teams").insert(row).select(team).single(), "adding the team"); },
    async putTeam(id, row) { return must(await db.from("call_teams").update(row).eq("id", id).eq("active", true).select(team).maybeSingle(), "saving the team"); },
    async newLink(t) { must(await db.from("call_teams").update({ link_no: t.link_no + 1 }).eq("id", t.id), "making a new link"); },
    async endTeam(id) {
      must(await db.from("call_teams").update({ active: false }).eq("id", id), "stopping the team");
      const people = await this.reps(id);
      if (people.length) await this.letGo(people.map((r) => r.id));
    },
    async reps(teamId = null) {
      const q = db.from("call_reps").select(rep).eq("active", true);
      return must(await (teamId ? q.eq("team_id", teamId) : q).order("made_at").order("name"), "reading the people");
    },
    async rep(id) { return must(await db.from("call_reps").select(rep).eq("id", id).eq("active", true).maybeSingle(), "reading the person"); },
    async addReps(teamId, names) { must(await db.from("call_reps").insert(names.map((name) => ({ team_id: teamId, name }))), "adding the people"); },
    async letGo(ids) { must(await db.rpc("let_go", { p_reps: ids }), "taking someone off the team"); },
    async give(teamId, day, per) { must(await db.rpc("give_numbers", { p_team: teamId, p_day: day, p_per: per }), "giving out the day's numbers"); },
    async day(teamIds, day) { return must(await db.rpc("team_day", { p_teams: teamIds, p_day: day }), "reading the day"); },
    async left() { return must(await db.rpc("numbers_left"), "counting the numbers left"); },
    async numbers(repId, day) {
      return must(await db.from("call_leads").select(NUMBER).eq("rep_id", repId).eq("given_on", day).neq("status", "dnc").order("priority", { ascending: false }).order("id").limit(1000), "reading the numbers");
    },
    async calls(repId, now) {
      return must(await db.from("call_attempts").select("lead_id, at, outcome").eq("rep_id", repId).gte("at", new Date(now.getTime() - 26 * 3600e3).toISOString())
        .order("at", { ascending: false }).limit(1000), "reading the calls");
    },
    async isTheirs(repId, leadId) {
      return Boolean(must(await db.from("call_leads").select("id").eq("id", leadId).eq("rep_id", repId).neq("status", "dnc").maybeSingle(), "reading the number"));
    },
    // these numbers left in a file: tomorrow's list does not hold them again (the ones not called here)
    async filed(repId, day) { must(await db.from("call_leads").update({ filed_on: day }).eq("rep_id", repId).eq("given_on", day).eq("status", "new"), "marking the file"); },
    // the do-not-call list first: whatever fails after it, the number is never handed out again
    async stop(phone) {
      const r = await db.from("suppressions").insert({ phone, reason: "do not call: added by a call team" });
      if (r.error && r.error.code !== "23505") throw new Error(`adding to the do-not-call list: ${r.error.message}`);
      must(await db.from("call_leads").update({ status: "dnc", callback_at: null }).eq("phone", phone), "taking the number off the lists");
    },
    async addMakers(rows) { return must(await db.rpc("add_makers", { p_rows: rows }), "adding the list"); },
  };
}
