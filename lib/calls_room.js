/**
 * The private page's Calls room: everyone's calls in one place, a pure function of the rows lib/admin_data.js callRows
 * and lib/team_data.js teamsView read, and its markup. The calling screen itself (one number at a time, the five steps, the
 * outcomes) is lib/caller_page.js, opened from here for real (#caller) or to practice on (#practice).
 *
 *   callsView({ days, recent, leads, reps, callbacks, events, others }, teams, { now })
 *       -> { today, week, days, people, others, recent, callbacks, said, any, team }
 *          A number called twice in a day (an outcome put right) is one call, here as in each person's row, so the
 *          figures at the top are the rows added up: the people on the teams, then others, the calls Hagen made and
 *          those of anyone who has left.
 *          team: someone on a team has called, or had before leaving
 *   callsRoom(view)     its markup
 *   rankPeople(teams)   everyone on every team, the most demos booked in seven days first, then talks, then calls
 */
import { DNC, OBJECTIONS, OUTCOMES, dayOf } from "./caller.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (n) => Number(n ?? 0).toLocaleString("en-US");
const zone = "America/Chicago";
const SAID = { ...Object.fromEntries([...OUTCOMES, DNC].map((o) => [o.outcome, o.label])), callback: "Call back", meet_booked: "Demo booked", dnc: "Never call again" };
const t = (iso) => (iso ? Date.parse(iso) : NaN);

export const rankPeople = (teams) => (teams?.teams ?? []).flatMap((x) => x.people.map((p) => ({ ...p, team: x.name, teamId: x.id })))
  .sort((a, b) => b.week.booked - a.week.booked || b.week.talked - a.week.talked || b.week.called - a.week.called || a.name.localeCompare(b.name));

export function callsView({ days = [], recent = [], leads = [], reps = [], callbacks = [], events = [], others = [] } = {}, teams = null, { now = new Date() } = {}) {
  const lead = new Map(leads.map((l) => [l.id, l])), rep = new Map(reps.map((r) => [r.id, r.name]));
  const day = (d) => ({ day: d?.day ?? null, dials: d?.dials ?? 0, talked: d?.pickups ?? 0, conversations: d?.conversations ?? 0, booked: d?.meets ?? 0 });
  const own = tallied(others.filter((a) => !a.rep_id)), left = tallied(others.filter((a) => a.rep_id));
  // where the teams could be read the day is their rows and the others' added up; else what the database counted
  const all = days.map(day).map((d) => {
    const t = teams?.days?.find((x) => x.day === d.day);
    if (!t) return d;
    const sum = (k) => t[k] + own(d.day)[k] + left(d.day)[k], talked = sum("talked");
    return { day: d.day, dials: sum("called"), talked, conversations: Math.min(d.conversations, talked), booked: sum("booked") };
  });
  const week = { dials: 0, talked: 0, conversations: 0, booked: 0 };
  for (const d of all) for (const k of Object.keys(week)) week[k] += d[k];
  const row = (key, name, by) => ({ id: key, name, team: "", ...by(all.at(-1)?.day), week: days.reduce((n, d) => { const x = by(d.day); for (const k of Object.keys(n)) n[k] += x[k]; return n; }, { called: 0, talked: 0, booked: 0 }) });
  const rest = teams ? [row("you", "You", own), row("left", "People who left", left)].filter((r) => r.week.called) : [];
  const who = (id) => (id ? rep.get(id) ?? "Someone who left" : "You");
  // what owners said no with, over 30 days: the flow's own objections counted, and anything new in their words
  const since = now.getTime() - 30 * 86400e3, tally = new Map();
  for (const e of events) {
    if (e.kind !== "call_logged" || !(t(e.occurred_at) > since)) continue;
    const known = (e.payload?.objections ?? []).map((k) => OBJECTIONS.find((o) => o.key === k)?.they).filter(Boolean);
    for (const s of known.length ? known : [e.payload?.objection].filter(Boolean)) tally.set(s, (tally.get(s) ?? 0) + 1);
  }
  return {
    any: recent.length > 0 || week.dials > 0, team: recent.some((a) => a.rep_id) || others.some((a) => a.rep_id) || (teams?.days ?? []).some((d) => d.called > 0),
    today: all.at(-1) ?? day(), week, days: all, people: rankPeople(teams), others: rest,
    recent: recent.map((a) => ({ at: a.at, when: when(a.at, now), who: who(a.rep_id), business: lead.get(a.lead_id)?.business ?? "A number", place: [lead.get(a.lead_id)?.city, lead.get(a.lead_id)?.state].filter(Boolean).join(", "), outcome: a.outcome, note: a.note ?? null })),
    callbacks: callbacks.map((c) => ({ at: c.callback_at, when: when(c.callback_at, now), who: c.rep_id || !c.set_by ? who(c.rep_id) : `Nobody yet: ${rep.get(c.set_by) ?? "whoever set it"} left`, business: c.business, place: [c.city, c.state].filter(Boolean).join(", "), late: t(c.callback_at) < now.getTime() })),
    said: [...tally].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([said, n]) => ({ said, n })),
  };
}

/** A day's calls among these rows, each number once: called, talked, booked. */
const tallied = (rows) => {
  const by = new Map();
  for (const a of rows) { const d = dayOf(a.at); if (!by.has(d)) by.set(d, []); by.get(d).push(a); }
  const ids = (list) => new Set(list.map((a) => a.lead_id)).size;
  return (d) => { const r = by.get(d) ?? []; return { called: ids(r), talked: ids(r.filter((a) => a.picked_up)), booked: ids(r.filter((a) => a.outcome === "meet_booked")) }; };
};

// ── the markup ──
const quiet = (s) => `<p class="hq-quiet">${s}</p>`;
const card = (label, body, { flush = false, attr = "" } = {}) => `<section class="ws-card"${attr}><div class="ws-card-h"><h2 class="ws-label">${esc(label)}</h2></div>${flush ? body : `<div class="hq-b">${body}</div>`}</section>`;
const figure = (k, v, said) => `<div class="ws-figure"><p class="ws-label">${esc(k)}</p><p class="ws-figure-v">${esc(v)}</p>${said ? quiet(esc(said)) : ""}</div>`;
const cell = (label, v) => `<td class="ws-num" data-l="${esc(label)}">${num(v)}</td>`;
const dayWord = (d) => new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
// the weekday alone only for a day nobody could take for another: today and the days beside it
const when = (iso, now) => new Intl.DateTimeFormat("en-US", { weekday: "short", ...(Math.abs(t(iso) - now.getTime()) < 5 * 86400e3 ? {} : { month: "short", day: "numeric" }), hour: "numeric", minute: "2-digit", timeZone: zone }).format(new Date(iso));
const share = (n, of) => (of ? `${Math.round((n / of) * 100)}% of calls` : "");

/** Everyone who calls, today beside the last seven days: the Calls room's, and Today's in short. */
export function peopleTable(people, { max = 200, others = [], all = null } = {}) {
  const rows = [...people.slice(0, max), ...others].map((p) => `<tr data-person="${esc(p.id)}"><th scope="row">${esc(p.name)} <span class="hq-quiet">${esc(p.team)}</span></th>${cell("Called today", p.called)}${cell("Talked", p.talked)}${cell("Demos", p.booked)}${cell("Called, 7 days", p.week.called)}${cell("Talked", p.week.talked)}${cell("Demos", p.week.booked)}</tr>`);
  return `<div class="ws-scroll"><table class="ws-table hq-people"><thead><tr><th scope="col">Name</th><th scope="col" class="ws-num">Called today</th><th scope="col" class="ws-num">Talked</th><th scope="col" class="ws-num">Demos</th><th scope="col" class="ws-num">Called, 7 days</th><th scope="col" class="ws-num">Talked</th><th scope="col" class="ws-num">Demos</th></tr></thead><tbody>${rows.join("")}</tbody>${all && rows.length > 1 ? `<tfoot><tr><th scope="row">Everyone</th>${cell("Called today", all.called)}${cell("Talked", all.talked)}${cell("Demos", all.booked)}${cell("Called, 7 days", all.week.called)}${cell("Talked", all.week.talked)}${cell("Demos", all.week.booked)}</tr></tfoot>` : ""}</table></div>`;
}

export function callsRoom(v) {
  const doors = `<div class="hq-acts"><a class="ow-action" href="#practice">Practice a call</a><a class="ow-save" href="#caller">Call the list yourself</a></div>`;
  const head = (line) => `<header class="ow-head hq-head"><div><h1 class="ow-greeting">Calls</h1><p class="ow-line">${line}</p></div>${doors}</header>`;
  if (!v) return head("Reading the calls.");
  const top = Math.max(1, ...v.days.map((d) => d.dials));
  const bars = v.days.map((d) => `<li><span class="hq-at">${esc(dayWord(d.day))}</span><span class="hq-bar"><i style="width:${((d.dials / top) * 100).toFixed(1)}%"></i></span><span class="hq-bar-v">${num(d.dials)}${d.booked ? ` · ${num(d.booked)} ${d.booked === 1 ? "demo" : "demos"}` : ""}</span></li>`).join("");
  const w = v.week, line = !v.any ? "Nobody has called yet. Every call your team marks shows here as it happens."
    : w.dials ? `${num(w.dials)} ${w.dials === 1 ? "call" : "calls"} in the last seven days, ${num(w.booked)} ${w.booked === 1 ? "demo" : "demos"} booked.` : "No calls in the last seven days.";
  return head(line)
    + `<div class="ws-figures">${figure("Called today", num(v.today.dials))}${figure("Picked up", num(v.today.talked), share(v.today.talked, v.today.dials))}${figure("Real conversations", num(v.today.conversations), share(v.today.conversations, v.today.dials))}${figure("Demos booked", num(v.today.booked))}</div>`
    + card("Who's calling", v.people.length || v.others.length ? peopleTable(v.people, { others: v.others }) : `<div class="hq-b">${quiet("Everyone on your teams shows here, the most demos booked first.")}<a class="ow-save" href="#teams">Add your team</a></div>`, { flush: true, attr: " data-people" })
    + (!v.any ? card("Once the calls start", `<ul class="hq-list"><li><span>The last seven days, side by side.</span></li><li><span>Every new call: who made it, what happened and their note.</span></li><li><span>The owners who asked for a call back, and who owes it.</span></li><li><span>What owners push back with most.</span></li></ul>`)
    : `<div class="hq-two"><div>`
    + card("The last seven days", `<ol class="hq-months">${bars}</ol>`)
    + card("Call these back", v.callbacks.length ? `<ul class="hq-list">${v.callbacks.map((c) => `<li><span class="hq-when${c.late ? " is-late" : ""}">${esc(c.when)}</span><span><b>${esc(c.business)}</b>${c.place ? `, ${esc(c.place)}` : ""}. ${esc(c.who)}${c.late ? ". Past its time" : ""}.</span></li>`).join("")}</ul>` : quiet("When an owner asks for a call at a time, it shows here with who owes it."))
    + (v.said.length ? card("What owners push back with", `<ul class="hq-list">${v.said.map((o) => `<li><span><q>${esc(o.said)}</q></span><span class="hq-v">${num(o.n)}</span></li>`).join("")}</ul>`) : "")
    + `</div><div>`
    + card("Newest calls", v.recent.length ? `<ol class="hq-calls-log">${v.recent.map((r) => `<li><p><b>${esc(r.business)}</b>${r.place ? ` <span class="hq-quiet">${esc(r.place)}</span>` : ""}</p><p><span class="ws-state${r.outcome === "meet_booked" ? " is-good" : ""}">${esc(SAID[r.outcome] ?? r.outcome)}</span> ${esc(r.who)}, ${esc(r.when)}</p>${r.note ? `<p class="hq-quiet">${esc(r.note)}</p>` : ""}</li>`).join("")}</ol>` : quiet("None yet."), { attr: " data-newest" })
    + `</div></div>`);
}
