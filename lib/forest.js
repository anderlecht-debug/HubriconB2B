/**
 * The Forest's figures (docs/history/SPEC.md section 12, task 8a): Hagen's view of the whole business,
 * as a pure function of the rows lib/forest_data.js reads. The page (lib/forest_page.js), the browser
 * (assets/forest-app.js) and the still frames (scripts/forest-still.mjs) draw the same view.
 *
 *   forestView({ clients, calls, invoices, events, inputs, runs, log, cash }, { now }) -> view
 *
 * Every figure comes from a row:
 *   proven     the dollars graded as landed this month (America/Chicago), across every client
 *   billed     the invoices issued this month that are not drafts or void, at what they asked for
 *   cash       Stripe's available balance, or null when it could not be read
 *   pipeline   booked (a Meet booked, no demo yet), demoed (a demo, not yet a client), card saved (a
 *              client under $1,000 proven), first $1,000 (proven, not yet paid), paying (an invoice paid)
 *   slipping   a client that missed at least two of its last three graded calls in sixty days
 *   paused     a client whose latest pause has not yet run out
 *   alerts     a broken run not since mended, a stale file, a slipping client, an ordering fallback
 * The Meets and demos are counted from funnel_events kinds "meet_booked" and "demo_done", which the
 * caller (task 9) and the booking page (task 10) write; until then both read 0.
 */
import { STALE_AFTER_DAYS } from "./stale.js";
import { dayStats } from "./caller.js";

const DAY = 86400000;
export const FIRST_PROVEN_CENTS = 100_000;    // what a month's calls must prove for that month to be charged (the founder, 2026-12-12)
export const FEE_CENTS = 100_000;            // a proven month's fee; the first month is charged at signing and kept (data/offer.json monthly_fee_usd)
export const MONTH_DAYS = 30;          // a month's days: the calls made in a month after the first decide whether it is charged (data/offer.json)
export const MONTH_DECIDED_DAY = 75;      // a month is decided by this day after it began at the latest; not proven by then, it is free (lib/checkout.js and data/offer.json hold the same)
export const SLIP_WINDOW_DAYS = 60;
export const PIPELINE_DAYS = 30;
export const ALERT_DAYS = 7;
export const LEADS_PER_DAY = 300;   // Hagen's new calls a day (SPEC 13)
export const BUFFER_DAYS = 5;       // below this, the Forest and the caller warn (SPEC 13.1)
const TZ = "America/Chicago";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const KIND_WORDS = { invoices: "invoice export", bills: "supplier bills", statement: "bank statement" };

export const usd = (cents) => `$${Math.round((cents ?? 0) / 100).toLocaleString("en-US")}`;
const t = (iso) => (iso ? Date.parse(iso) : NaN);

/** The year and month a moment falls in, where Hagen is: "2026-12". */
export function monthOf(at, timeZone = TZ) {
  const p = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", timeZone }).format(new Date(at));
  return p.slice(0, 7);
}

/** When a call was graded: its measurement's day, else the last time its row changed. */
const gradedAt = (c) => c.measured?.at ?? c.updated_at ?? c.issued_at;

/** What a kept list's month is sealed as (lib/own_proof.js BUILT; the test holds the two to the same word). */
const BUILT_KIND = "built";

/**
 * At least two of the last three calls graded in the window were missed. A kept list's month that counted nothing is
 * not a call that missed: nothing was called and nothing was sent, so it is left out.
 */
export function isSlipping(calls, now) {
  const since = now.getTime() - SLIP_WINDOW_DAYS * DAY;
  const graded = calls.filter((c) => c.kind !== BUILT_KIND && (c.state === "landed" || c.state === "missed") && t(gradedAt(c)) > since)
    .sort((a, b) => t(gradedAt(b)) - t(gradedAt(a))).slice(0, 3);
  return graded.filter((c) => c.state === "missed").length >= 2;
}

/** The latest pause, while it still holds: its end, or null. */
export function pausedUntil(events, now) {
  const last = events.filter((e) => e.kind === "self_serve_paused").sort((a, b) => t(b.occurred_at) - t(a.occurred_at))[0];
  const until = last?.payload?.resumes_at;
  return until && t(until) > now.getTime() ? until : null;
}

const by = (rows, key = "client_id") => {
  const m = new Map();
  for (const r of rows) { if (!m.has(r[key])) m.set(r[key], []); m.get(r[key]).push(r); }
  return m;
};

export function forestView({ clients = [], calls = [], invoices = [], events = [], inputs = [], runs = [], log = [], cash = null, list = null } = {}, { now = new Date() } = {}) {
  const month = monthOf(now);
  const callsOf = by(calls), invoicesOf = by(invoices), eventsOf = by(events), inputsOf = by(inputs), runsOf = by(runs);
  const live = clients.filter((c) => c.status !== "churned")
    .sort((a, b) => t(a.created_at) - t(b.created_at) || String(a.company_name).localeCompare(String(b.company_name)));
  const nameOf = new Map(clients.map((c) => [c.id, c.company_name || "A client"]));

  // the north star: proven this month, beside what was billed
  const landed = calls.filter((c) => c.state === "landed");
  const provenCents = landed.filter((c) => monthOf(gradedAt(c)) === month).reduce((s, c) => s + (c.credited_cents ?? 0), 0);
  const billedCents = invoices.filter((i) => i.issued_at && monthOf(i.issued_at) === month && !["draft", "void"].includes(i.status))
    .reduce((s, i) => s + Math.round(Number(i.amount_due ?? 0) * 100), 0);

  // each client as a tree
  const trees = live.map((c) => {
    const own = callsOf.get(c.id) ?? [];
    const lifetime = own.filter((x) => x.state === "landed").reduce((s, x) => s + (x.credited_cents ?? 0), 0);
    const thisMonth = own.filter((x) => x.state === "landed" && monthOf(gradedAt(x)) === month).reduce((s, x) => s + (x.credited_cents ?? 0), 0);
    const paid = (invoicesOf.get(c.id) ?? []).some((i) => i.status === "paid");
    const paused = pausedUntil(eventsOf.get(c.id) ?? [], now);
    return {
      id: c.id, name: c.company_name || "A client", joined: c.created_at, proven: usd(thisMonth), provenCents: thisMonth, lifetimeCents: lifetime,
      sapling: lifetime < FIRST_PROVEN_CENTS, slipping: isSlipping(own, now), paused: Boolean(paused), pausedUntil: paused,
      stage: paid ? "paying" : lifetime >= FIRST_PROVEN_CENTS ? "first" : c.stripe_customer_id ? "card" : null,
    };
  });

  // the pipeline: prospects before they are clients, then the clients by how far they have come
  const since = now.getTime() - PIPELINE_DAYS * DAY;
  const recent = events.filter((e) => t(e.occurred_at) > since);
  const who = (e) => e.prospect_id ?? e.client_id ?? e.id;
  const demoed = new Set(recent.filter((e) => e.kind === "demo_done").map(who));
  const booked = new Set(recent.filter((e) => e.kind === "meet_booked").map(who).filter((k) => !demoed.has(k)));
  const asClient = new Set(clients.map((c) => c.id));
  const demoedOnly = [...demoed].filter((k) => !asClient.has(k) && !recent.some((e) => e.kind === "demo_done" && who(e) === k && e.client_id));
  const count = (stage) => trees.filter((x) => x.stage === stage).length;
  const pipeline = [
    { key: "booked", label: "Booked", count: booked.size },
    { key: "demoed", label: "Demoed", count: demoedOnly.length },
    { key: "card", label: "Signed", count: count("card") },
    { key: "first", label: "First $1,000", count: count("first") },
    { key: "paying", label: "Paying", count: count("paying") },
  ];

  const slipping = trees.filter((x) => x.slipping && !x.paused).map((x) => ({ id: x.id, name: x.name }));

  // alerts, worst first: broken, the ordering fallback, slipping, stale
  const alerts = [];
  const alertSince = now.getTime() - ALERT_DAYS * DAY;
  for (const c of live) {
    const name = nameOf.get(c.id);
    const lastRun = (runsOf.get(c.id) ?? []).sort((a, b) => t(b.at) - t(a.at))[0];
    if (lastRun?.what === "broken" && t(lastRun.at) > alertSince) {
      alerts.push({ client: c.id, name, rank: 0, say: `${name}'s last file didn't go through.`, fix: "See the file" });
    }
    const fallback = (eventsOf.get(c.id) ?? []).filter((e) => e.kind === "ordering_fallback" && t(e.occurred_at) > alertSince);
    if (fallback.length) {
      alerts.push({ client: c.id, name, rank: 1, say: `${name}'s buyers used the ordering fallback ${fallback.length === 1 ? "once" : `${fallback.length} times`} this week.`, fix: "See the orders" });
    }
  }
  for (const s of slipping) alerts.push({ client: s.id, name: s.name, rank: 2, say: `${s.name} missed two of its last three calls.`, fix: "See the calls" });
  for (const c of live) {
    for (const f of inputsOf.get(c.id) ?? []) {
      if (!(f.kind in STALE_AFTER_DAYS)) continue;
      const age = Math.floor((now.getTime() - t(f.updated_at)) / DAY);
      if (age > STALE_AFTER_DAYS[f.kind]) {
        alerts.push({ client: c.id, name: nameOf.get(c.id), rank: 3, say: `${nameOf.get(c.id)}'s ${KIND_WORDS[f.kind]} is ${age} days old.`, fix: "See the files" });
      }
    }
  }
  // the call list (task 9a): under five days of new leads, Hagen's day is at risk of stopping
  const bufferDays = list ? Math.round((list.leads / LEADS_PER_DAY) * 10) / 10 : null;
  if (bufferDays != null && bufferDays < BUFFER_DAYS) {
    alerts.push({ client: null, name: "", rank: 0.5, say: `The call list holds ${bufferDays} ${bufferDays === 1 ? "day" : "days"} of new leads. The nightly refill adds ${LEADS_PER_DAY}.`, fix: null });
  }
  alerts.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));

  // the five-second answer
  const broken = alerts.filter((a) => a.rank === 0).length;
  const health = !live.length ? "The first tree is planted when the first card is saved."
    : !broken && !slipping.length ? (alerts.length ? `Every client is healthy. ${alerts.length === 1 ? "One file is" : `${alerts.length} files are`} due.` : "Every client is healthy today.")
    : [broken ? `${broken === 1 ? "One client's" : `${broken} clients'`} last file didn't go through.` : "",
      slipping.length ? `${slipping.length === 1 ? "One client is" : `${slipping.length} clients are`} slipping.` : ""].filter(Boolean).join(" ");

  const activity = [...log].sort((a, b) => t(b.at) - t(a.at)).slice(0, 10).map((l) => ({ at: l.at, client: l.client_id, name: nameOf.get(l.client_id) ?? "", line: activityLine(l) }));

  return {
    month: MONTHS[+month.slice(5, 7) - 1],
    proven: usd(provenCents), provenCents, billed: usd(billedCents), billedCents,
    cash: cash == null ? null : usd(cash),
    pipeline, slipping, trees, alerts, health, healthy: !broken && !slipping.length,
    // today's dials, pickups, conversations and Meets from the caller's log (task 9b); the buffer is the list engine's
    calling: list ? { ...callsToday(list.attempts, now), bufferDays, ready: true } : null,
    activity,
  };
}

/** One line of the activity tail, in words. */
export function activityLine(l) {
  const d = l.detail ?? {};
  const cents = d.credited_cents ?? 0;
  switch (l.what) {
    case "read": return `Read ${Number(d.invoice_lines ?? 0).toLocaleString("en-US")} invoice lines.`;
    case "found": return d.finds ? `Found ${d.finds} ${d.finds === 1 ? "thing" : "things"} worth up to ${usd(d.worth_high_cents)}.` : "Found nothing new.";
    case "sealed": return "Sealed a call.";
    case "held": return "Held a move for the owner's yes.";
    case "called": return "A move went out.";
    case "due": return "A call came due.";
    case "graded": return d.state === "landed" ? `A call landed: ${usd(cents)} proven.` : d.state === "missed" ? "A call missed." : "A call was graded.";
    case "done": return d.sealed ? `Finished: ${d.sealed} ${d.sealed === 1 ? "call" : "calls"} sealed.` : "Finished a pass over the files.";
    case "broken": return "A file didn't go through.";
    case "stopped": return "The owner stopped a move.";
    case "pushed": return "Sent the owner an alert.";
    case "emailed": return "Emailed the owner an alert.";
    case "asked": return "The owner asked Hubris a question.";
    case "takeover_asked": return `The owner asked us to take over ${d.tool ?? "a tool"}.`;
    case "alerts_on": return "The owner turned alerts on.";
    case "alerts_off": return "The owner turned alerts off.";
    case "shared": return "The owner shared a win.";
    case "tap": return "The owner opened what Hubris made them.";
    case "mcp_key": return "The owner made a key for their LLM.";
    case "mcp_off": return "The owner turned their LLM's key off.";
    default: return String(l.what).replace(/_/g, " ");
  }
}

function callsToday(attempts = [], now) {
  const d = dayStats(attempts, { now });
  return { dials: d.dials, pickups: d.pickups, conversations: d.conversations, meets: d.meets };
}
