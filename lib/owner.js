/**
 * The owner app's view of one client (docs/build/SPEC.md section 10, task 7a): what Home shows, as a
 * pure function of that client's own files, calls and log. It reads no clock but the `now` handed in.
 *
 *   ownerView({ inputs, calls, log, owner, now }) -> {
 *     business, greeting, state, line, action, tree, rooms
 *   }
 *
 * state is one of section 9.5's: empty (nothing sent yet: a seedling), loading (a file arrived and
 * Hubris is reading it), broken (a connection stopped, or a file could not be read), stale (a file
 * is overdue), quiet (every account on rhythm this week) or live. Each comes with one plain sentence
 * in Hubris's voice (section 9.7) and one action.
 */
import { treeFrom } from "./tree_data.js";

const DAY = 86400000;
const dayNo = (d) => Math.floor(Date.parse(`${String(d).slice(0, 10)}T00:00:00Z`) / DAY);
const usd = (cents) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const said = (iso) => `${SHORT[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;

/** The rooms built so far, in the rail's order. Each later part of task 7 adds its own. */
export const ROOMS = [{ key: "home", name: "Home", label: "THE TAPESTRY" }];

/** How long each kind of file may go unsent before Home says so: invoices weekly, the rest monthly. */
export const STALE_AFTER_DAYS = { invoices: 10, bills: 45, statement: 45 };
const KIND_WORDS = { invoices: "invoice export", bills: "supplier bills", statement: "bank statement" };
const READING = { invoices: "invoices", bills: "supplier bills", statement: "bank statement" };
const ROOT_OF = { invoices: "invoices", bills: "bills", statement: "bank" };

/** Morning, afternoon or evening where the owner is (Texas first, so Central time unless set). */
export function partOfDay(now, timeZone = "America/Chicago") {
  const h = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone }).format(now));
  return h < 12 ? "Morning" : h < 17 ? "Afternoon" : "Evening";
}

/** The money graded as landed in the last seven days, in cents: what Hubris made and kept this week. */
export function madeThisWeek(calls, now) {
  const since = now.getTime() - 7 * DAY;
  return calls.filter((c) => c.state === "landed" && Date.parse(c.updated_at) > since).reduce((s, c) => s + (c.credited_cents ?? 0), 0);
}

/** "Morning, Mike. $1,240 made and kept this week." (section 9.7). */
export function greeting({ name, now, calls = [], timeZone }) {
  const hello = `${partOfDay(now, timeZone)}${name ? `, ${name}` : ""}.`;
  const week = madeThisWeek(calls, now);
  return week > 0 ? `${hello} ${usd(week)} made and kept this week.` : hello;
}

/** The calls in the shape the tree draws them: sealed day, account, move, and how it was graded. */
export function treeCalls(calls) {
  return calls.filter((c) => c.evidence?.account && !["coming_up", "needs_yes", "stopped"].includes(c.state)).map((c) => ({
    sealed: c.issued_at.slice(0, 10),
    account: c.evidence.account,
    move: c.action_text,
    outcome: c.state === "landed" || c.state === "missed" ? c.state : null,
    made_usd: (c.credited_cents ?? 0) / 100,
  }));
}

/** Each file's health: live, stale (overdue) or broken (it could not be read on the last run). */
export function fileHealth({ received = {}, log = [], now }) {
  const out = {};
  const lastBroken = [...log].reverse().find((l) => l.what === "broken" || l.what === "done");
  for (const [kind, at] of Object.entries(received)) {
    const age = at ? Math.floor((now.getTime() - Date.parse(at)) / DAY) : 0;
    out[kind] = { at, age, health: age > STALE_AFTER_DAYS[kind] ? "stale" : "live" };
  }
  if (lastBroken?.what === "broken") {
    // the file that arrived last is the one it could not read
    const newest = Object.entries(received).sort((a, b) => Date.parse(b[1] ?? 0) - Date.parse(a[1] ?? 0))[0];
    if (newest) out[newest[0]] = { ...out[newest[0]], health: "broken", brokenAt: lastBroken.at };
  }
  return out;
}

/** True when a file arrived after the agent last finished: Hubris is reading it now. */
function readingNow({ received = {}, log = [] }) {
  const lastRun = [...log].reverse().find((l) => l.what === "done" || l.what === "broken" || l.what === "stopped");
  const newest = Object.entries(received).filter(([, at]) => at).sort((a, b) => Date.parse(b[1]) - Date.parse(a[1]))[0];
  if (!newest) return null;
  return !lastRun || Date.parse(newest[1]) > Date.parse(lastRun.at) ? newest[0] : null;
}

const UPLOAD = (label) => ({ label, kind: "upload" });

/**
 * Home for one client. inputs is the store's (null when nothing has been sent); calls the client's
 * calls; log its recent log, oldest first; owner { name, business }.
 */
export function ownerView({ inputs = null, calls = [], log = [], owner = {}, now = new Date() }) {
  const setup = inputs?.setup ?? owner.setup ?? {};
  const business = setup.business ?? owner.business ?? "";
  const name = owner.name ?? setup.owner_first_name ?? null;
  const base = { business, greeting: greeting({ name, now, calls, timeZone: setup.timezone }), rooms: ROOMS };

  if (!inputs) {
    const tree = treeFrom({ setup: { ...setup, business }, rows: [] });
    return { ...base, state: "empty", line: "Drop your first file and Hubris starts growing your tree.", action: UPLOAD("Drop your first file"), tree };
  }

  const health = fileHealth({ received: inputs.received, log, now });
  const tree = treeFrom({
    rows: inputs.rows, bills: inputs.bills, statement: inputs.statement, setup: { ...setup, business },
    calls: treeCalls(calls), files: inputs.files, asOf: inputs.rows.length ? null : now.toISOString().slice(0, 10),
  });
  // a direct connection that stops (QuickBooks and the like) joins this with The Wiring (task 7f),
  // where its "Fix this" leads; today every source is a file, and a file is fixed by sending it again
  for (const r of tree.roots) {
    const kind = Object.keys(ROOT_OF).find((k) => ROOT_OF[k] === r.key);
    r.health = kind ? health[kind]?.health ?? "live" : "live";
  }

  // a file arrived and the agent has not finished with it
  const reading = readingNow({ received: inputs.received, log });
  if (reading) {
    const n = (reading === "invoices" ? inputs.rows : inputs[reading])?.length ?? 0;
    return { ...base, tree, state: "loading", line: `Reading your ${READING[reading]}: ${n.toLocaleString("en-US")} lines.`, action: UPLOAD("Add another file"), reading: { kind: reading, lines: n } };
  }
  // a file it could not read
  const broken = Object.entries(health).find(([, h]) => h.health === "broken");
  if (broken) {
    return { ...base, tree, state: "broken", line: `I couldn't read the ${KIND_WORDS[broken[0]]} that arrived on ${said(broken[1].at ?? broken[1].brokenAt)}. Send it again and I'll pick up from there.`, action: UPLOAD("Send it again") };
  }
  // the stalest overdue file
  const stale = Object.entries(health).filter(([, h]) => h.health === "stale").sort((a, b) => b[1].age - a[1].age)[0];
  if (stale) {
    return { ...base, tree, state: "stale", line: `Your last ${KIND_WORDS[stale[0]]} arrived ${stale[1].age} days ago.`, action: UPLOAD(`Send this ${stale[0] === "invoices" ? "week" : "month"}'s file`) };
  }
  // the week: an account late or lost, or a move waiting for a yes, is news; otherwise it is quiet
  const late = tree.accounts.filter((a) => a.state === "slipping").sort((a, b) => b.yearCents - a.yearCents);
  const waiting = calls.filter((c) => c.state === "needs_yes");
  if (!late.length && !waiting.length) {
    return { ...base, tree, state: "quiet", line: "All accounts on rhythm this week.", action: UPLOAD("Send this week's file") };
  }
  const first = late[0];
  const lateBy = first ? dayNo(tree.asOf) - dayNo(first.last) - first.gap : 0;
  const line = first
    ? `${first.name} is ${lateBy} day${lateBy === 1 ? "" : "s"} late on its usual order.${waiting.length ? ` ${waiting.length} move${waiting.length === 1 ? " waits" : "s wait"} for your yes.` : ""}`
    : `${waiting.length} move${waiting.length === 1 ? " waits" : "s wait"} for your yes.`;
  return { ...base, tree, state: "live", line, action: UPLOAD("Send this week's file") };
}

/** Words the owner must never meet (section 10): the engineering vocabulary and the machine's tone. */
export const NEVER_SAY = /\b(?:module|modules|find|finds|run|runs|importer|error|errors|failed|failure|invalid|sync|AI|data|dataset|null|undefined|NaN)\b/i;
