/**
 * The private page's first room, Today: what to do next, what needs a look, how the day is going and who is doing it,
 * from the same rows the other rooms read, and its markup. Each step of the way to a first client is crossed off by what
 * happened (a list added, a call logged, an invoice paid), never by a click, and the path goes once a client pays.
 *
 *   todayView({ view, demos, calls, teams }, { now })  -> { steps, next, roomless, alerts, everyone, people, coming, activity }
 *                              view: lib/admin.js adminView; demos: lib/admin_rooms.js demosView; calls: lib/calls_room.js
 *                              callsView; teams: lib/team_data.js teamsView; each may be null where it could not be read
 *                              roomless: the demos coming up whose owner has no video room to join yet
 *   todayRoom(today, { alerts, activity, roomSaid })          its markup, inside parts lib/admin_page.js draws
 */
import { peopleTable } from "./calls_room.js";
import { PER_DAY } from "./caller.js";
import { SIGNED_IN, joinCall, roomAsk } from "./closers_page.js";
import { PEOPLE } from "./practice.js";
import { rehearseLink } from "./rehearse.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (n) => Number(n ?? 0).toLocaleString("en-US");
const DAY = 86400e3;
/** Under this many days of numbers for everyone who calls, the page says so while there is time to add a list. */
export const RUNNING_OUT_DAYS = 3;

export function todayView({ view, demos = null, calls = null, teams = null } = {}, { now = new Date() } = {}) {
  const left = (teams?.left ?? []).reduce((n, s) => n + s.numbers, 0), out = (teams?.teams ?? []).reduce((n, t) => n + t.numbers, 0);
  const people = calls?.people ?? [], made = teams?.teams ?? [], stage = Object.fromEntries((view?.pipeline ?? []).map((p) => [p.key, p.count]));
  const coming = demos?.coming ?? [], held = [...coming, ...(demos?.past ?? [])].some((m) => m.state === "held") || stage.demoed > 0;
  const paying = view?.everPaid ?? stage.paying > 0;
  const firstLead = made[0]?.lead ?? null;
  const steps = [
    { key: "team", done: made.length > 0, name: "Add your first team", say: "Type the lead's name and who's on their team. It takes a minute.", go: ["Add your team", "#teams"] },
    { key: "people", done: people.length > 0, name: "Get their names in", say: firstLead ? `Add ${firstLead}'s people yourself, or send ${firstLead} their link and they type them.` : "Each person gets their own page and their own numbers.", go: ["Open the team", "#teams"] },
    { key: "lists", done: left > 0 || out > 0 || Boolean(calls?.team), name: "Add the call lists", say: "Pick the state files, all at once if you like. Everyone's numbers appear as they go in.", go: ["Add the lists", "#teams"] },
    { key: "links", done: Boolean(calls?.team), name: "Send everyone their link", say: `One tap copies the message for the team's chat. Each person opens their own link to ${num(PER_DAY)} numbers and the script. This is done when the first call comes in.`, go: ["Copy the links", "#teams"] },
    { key: "booked", done: coming.length > 0 || held || (demos?.past ?? []).length > 0 || stage.booked > 0, name: "First demo booked", say: "It shows here and under Demos the moment a caller marks it. Rehearse the demo while you wait.", go: ["Rehearse the demo", "#demos"] },
    { key: "held", done: held, name: "First demo held", say: "Give it to a closer under Demos. They open it from their own link, and what the owner says is saved with it.", go: ["Open the demos", "#demos"] },
    { key: "client", done: paying, name: "First client", say: "The closer sends the pay link from the demo. When it's paid, the client is under Clients.", go: ["See the demos", "#demos"] },
  ];
  // a step already behind a later one that happened is behind them too: a demo booked without a list still means the list is not what is next
  const last = steps.findLastIndex((s) => s.done);
  const path = steps.map((s, i) => ({ ...s, done: s.done || (i < last && ["booked", "held"].includes(s.key)) }));
  const next = paying ? null : path.find((s) => !s.done) ?? null;

  const alerts = [...(view?.alerts ?? [])];
  const days = people.length ? left / (people.length * PER_DAY) : null;
  if (days != null && days < RUNNING_OUT_DAYS && (left > 0 || out > 0)) {
    alerts.unshift({ client: null, say: left ? `${num(left)} new numbers are left, ${days < 1 ? "less than a day" : `about ${Math.floor(days) === 1 ? "a day" : `${Math.floor(days)} days`}`} for ${people.length === 1 ? "one person" : `${num(people.length)} people`}.` : "There are no new numbers left for tomorrow.", fix: "Add a state's list", href: "#teams" });
  }
  const late = (calls?.callbacks ?? []).filter((c) => c.late);
  if (late.length) alerts.push({ client: null, say: `${late.length === 1 ? "One owner asked" : `${num(late.length)} owners asked`} for a call back at a time that has passed.`, fix: "See who", href: "#calls" });
  // closers null: the live database has nowhere to keep them yet
  const nobody = demos?.closers ? coming.filter((m) => !m.closerId && m.state !== "held") : [];
  if (nobody.length) alerts.unshift({ client: null, say: nobody.length === 1 ? `Nobody is down to run ${nobody[0].business}'s demo.` : `Nobody is down to run ${num(nobody.length)} of the demos coming up.`, fix: "Pick a closer", href: "#demos" });
  const unmarked = (demos?.past ?? []).filter((m) => m.state == null && Date.parse(m.at) > now.getTime() - 3 * DAY);
  if (unmarked.length) alerts.push({ client: null, say: unmarked.length === 1 ? `${unmarked[0].business}'s demo was due and nothing is saved from it.` : `${num(unmarked.length)} demos were due and nothing is saved from them.`, fix: "See the demos", href: "#demos" });

  return {
    steps: paying ? [] : path, next, roomless: coming.filter((m) => m.noRoom), alerts, health: view?.health ?? "", any: Boolean(calls?.any),
    everyone: addUp([...people, ...(calls?.others ?? [])]),
    people: people.slice(0, 5), others: calls?.others ?? [], more: Math.max(0, people.length - 5), coming: coming.slice(0, 4), activity: view?.activity ?? [],
  };
}

/** The row under everyone: what the rows add up to, those past the first five included. */
const KEYS = ["called", "talked", "booked"], sums = (xs) => Object.fromEntries(KEYS.map((k) => [k, xs.reduce((n, x) => n + (x?.[k] ?? 0), 0)]));
const addUp = (people) => ({ ...sums(people), week: sums(people.map((p) => p.week)) });

// ── the markup ──
const REHEARSE = rehearseLink({ business: PEOPLE[0].business, first: PEOPLE[0].owner_first, city: PEOPLE[0].city, trade: PEOPLE[0].trade, file: true });
const quiet = (s) => `<p class="hq-quiet">${s}</p>`;
const card = (label, body, { flush = false, attr = "" } = {}) => `<section class="ws-card"${attr}><div class="ws-card-h"><h2 class="ws-label">${esc(label)}</h2></div>${flush ? body : `<div class="hq-b">${body}</div>`}</section>`;
const when = (iso, tz) => new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: tz || "America/Chicago", timeZoneName: "short" }).format(new Date(iso));

function path(t) {
  if (!t.steps.length) return "";
  const n = t.steps.filter((s) => s.done).length;
  const row = (s) => `<li class="${s.done ? "is-done" : s.key === t.next?.key ? "is-next" : "is-later"}"${s.key === t.next?.key ? ' aria-current="step"' : ""}><span class="hq-step-n" aria-hidden="true">${s.done ? "✓" : ""}</span><div><p class="hq-step-t">${esc(s.name)}${s.done ? `<span class="sr-only">, done</span>` : ""}</p>${s.key === t.next?.key ? `<p class="hq-quiet">${esc(s.say)}</p><a class="ow-action" href="${s.go[1]}">${esc(s.go[0])}</a>` : ""}</div></li>`;
  return card(`Your first client: ${n} of ${t.steps.length} done`, `<ol class="hq-path">${t.steps.map(row).join("")}</ol>`, { attr: " data-path" });
}

export function todayRoom(t, { alerts = "", activity = "", roomSaid = "" } = {}) {
  const head = (line) => `<header class="ow-head"><h1 class="ow-greeting">Today</h1><p class="ow-line" data-health>${esc(line)}</p></header>`;
  if (!t) return head("Reading the day.");
  const line = t.next ? `Next: ${t.next.name[0].toLowerCase()}${t.next.name.slice(1)}.` : t.health;
  const demos = t.coming.map((m) => `<li><span><a href="#meet=${encodeURIComponent(m.id)}">${esc(m.business)}</a>${m.by ? ` <span class="hq-quiet">booked by ${esc(m.by)}</span>` : ""}</span><span class="hq-v">${esc(when(m.at, m.tz))}</span>${joinCall(m.room)}</li>`).join("");
  return head(line)
    // an owner with nowhere to join is the one thing that can't wait, so it comes before everything else
    + roomAsk(t.roomless ?? [], { said: roomSaid })
    + `<div class="hq-cols"><div class="hq-main">${t.alerts?.length ? alerts + path(t) : path(t) + alerts}`
    + (t.people.length ? card("Your people", peopleTable(t.people, { others: t.more ? [] : t.others, all: t.everyone }) + (t.more ? `<p class="hq-foot"><a href="#calls">All ${num(t.people.length + t.more)}</a></p>` : ""), { flush: true, attr: " data-people" }) : "")
    + (demos ? card("Demos coming up", `<ul class="hq-list hq-demos">${demos}</ul>${t.coming.some((m) => m.room) ? quiet(esc(SIGNED_IN)) : ""}`) : "")
    + `</div><aside class="hq-side">${activity}`
    + card("Try it yourself", quiet("See what your team sees. Nothing you do in either is saved, and nobody is called.") + `<div class="hq-acts"><a class="ow-save" href="#practice">Practice a call</a><a class="ow-save" href="${esc(REHEARSE)}" target="_blank" rel="noopener">Rehearse the demo</a></div>`, { attr: " data-try" })
    + `</aside></div>`;
}
