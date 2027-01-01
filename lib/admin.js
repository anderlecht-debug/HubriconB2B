/**
 * The private page's figures: Hagen's view of the whole business, as a pure function of the rows lib/admin_data.js
 * reads. The page (lib/admin_page.js), the browser (assets/admin-app.js) and the still frames (scripts/admin-still.mjs)
 * draw the same view. It took over from the older founder page on 2026-12-21 (docs/history/DECISIONS.md).
 *
 *   adminView({ clients, invoices, events, inputs, runs, log, cash }, { now }) -> view
 *
 * Every figure comes from a row:
 *   billed     the invoices issued this month (America/Chicago) that are not drafts or void, at what they asked for
 *   cash       Stripe's available balance, or null when it could not be read
 *   pipeline   booked (a Meet booked, no demo yet), demoed (a demo, not yet a client), signed (a card
 *              saved, no invoice paid yet), paying (an invoice paid)
 *   clients    everyone who has not left, oldest first: where they stand, a pause that has not run out, their files
 *   alerts     a broken run not since mended, a stale file (a call list running short is Today's, lib/today_room.js)
 * The Meets and demos are counted from funnel_events kinds "meet_booked" and "demo_done", which the calls room, the
 * booking page (lib/book.js) and the demo write.
 */
import { STALE_AFTER_DAYS } from "./stale.js";

const DAY = 86400000;
export const FEE_CENTS = 250_000;            // the monthly fee, charged every month (data/offer.json monthly_fee_usd, lib/checkout.js MONTHLY_FEE_USD)
export const PIPELINE_DAYS = 30;
export const ALERT_DAYS = 7;
export const LEADS_PER_DAY = 300;   // what one caller's list is refilled with a night (docs/foundation/SALES.md)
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

export function adminView({ clients = [], invoices = [], events = [], inputs = [], runs = [], log = [], cash = null } = {}, { now = new Date() } = {}) {
  const month = monthOf(now);
  const invoicesOf = by(invoices), eventsOf = by(events), inputsOf = by(inputs), runsOf = by(runs);
  const live = clients.filter((c) => c.status !== "churned")
    .sort((a, b) => t(a.created_at) - t(b.created_at) || String(a.company_name).localeCompare(String(b.company_name)));
  const nameOf = new Map(clients.map((c) => [c.id, c.company_name || "A client"]));

  // what was billed this month
  const billedCents = invoices.filter((i) => i.issued_at && monthOf(i.issued_at) === month && !["draft", "void"].includes(i.status))
    .reduce((s, i) => s + Math.round(Number(i.amount_due ?? 0) * 100), 0);

  // each client: where they stand, and whether the files Hubris reads are fresh
  const people = live.map((c) => {
    const paid = (invoicesOf.get(c.id) ?? []).some((i) => i.status === "paid");
    const paused = pausedUntil(eventsOf.get(c.id) ?? [], now);
    return {
      id: c.id, name: c.company_name || "A client", joined: c.created_at, paused: Boolean(paused), pausedUntil: paused,
      stage: paid ? "paying" : c.stripe_customer_id ? "card" : null, files: filesSaid(inputsOf.get(c.id) ?? [], now),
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
  const count = (stage) => people.filter((x) => x.stage === stage).length;
  const pipeline = [
    { key: "booked", label: "Booked", count: booked.size },
    { key: "demoed", label: "Demoed", count: demoedOnly.length },
    { key: "card", label: "Signed", count: count("card") },
    { key: "paying", label: "Paying", count: people.filter((x) => x.stage === "paying" && !x.paused).length },
  ];

  // alerts, worst first: broken, then stale
  const alerts = [];
  const alertSince = now.getTime() - ALERT_DAYS * DAY;
  for (const c of live) {
    const name = nameOf.get(c.id);
    const lastRun = (runsOf.get(c.id) ?? []).sort((a, b) => t(b.at) - t(a.at))[0];
    if (lastRun?.what === "broken" && t(lastRun.at) > alertSince) {
      alerts.push({ client: c.id, name, rank: 0, say: `${name}'s last file didn't go through.`, fix: "See the file" });
    }
  }
  for (const c of live) {
    for (const f of inputsOf.get(c.id) ?? []) {
      if (!(f.kind in STALE_AFTER_DAYS)) continue;
      const age = Math.floor((now.getTime() - t(f.updated_at)) / DAY);
      if (age > STALE_AFTER_DAYS[f.kind]) {
        alerts.push({ client: c.id, name: nameOf.get(c.id), rank: 3, say: `${nameOf.get(c.id)}'s ${KIND_WORDS[f.kind]} is ${age} days old.`, fix: "See the files" });
      }
    }
  }
  alerts.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));

  // the five-second answer
  const broken = alerts.filter((a) => a.rank === 0).length;
  const health = !live.length ? "No clients yet. The first shows here when they pay."
    : !broken ? (alerts.length ? `Every client is healthy. ${alerts.length === 1 ? "One file is" : `${alerts.length} files are`} due.` : "Every client is healthy today.")
    : `${broken === 1 ? "One client's" : `${broken} clients'`} last file didn't go through.`;

  const activity = [...log].sort((a, b) => t(b.at) - t(a.at)).slice(0, 10).map((l) => ({ at: l.at, client: l.client_id, name: nameOf.get(l.client_id) ?? "", line: activityLine(l) }));

  return {
    month: MONTHS[+month.slice(5, 7) - 1],
    billed: usd(billedCents), billedCents,
    cash: cash == null ? null : usd(cash),
    pipeline, clients: people, alerts, health, healthy: !broken, everPaid: invoices.some((i) => i.status === "paid"),
    activity,
  };
}

/** A client's files in words: the oldest one that is due, else that they are fresh. */
function filesSaid(files, now) {
  const kept = files.filter((f) => f.kind in STALE_AFTER_DAYS).map((f) => ({ kind: f.kind, age: Math.floor((now.getTime() - t(f.updated_at)) / DAY) }));
  if (!kept.length) return { due: false, say: "None yet" };
  const due = kept.filter((f) => f.age > STALE_AFTER_DAYS[f.kind]).sort((a, b) => b.age - a.age)[0];
  return due ? { due: true, say: `Due: ${KIND_WORDS[due.kind]}, ${due.age} days old` } : { due: false, say: "Fresh" };
}

/** One line of the activity tail, in words. */
export function activityLine(l) {
  const d = l.detail ?? {};
  switch (l.what) {
    case "read": return `Read ${Number(d.invoice_lines ?? 0).toLocaleString("en-US")} invoice lines.`;
    case "found": return d.finds ? `Found ${d.finds} ${d.finds === 1 ? "thing" : "things"}.` : "Found nothing new.";
    case "done": return "Finished a pass over the files.";
    case "broken": return "A file didn't go through.";
    case "argo": {
      const n = d.lists?.length ?? 0, off = (d.held ?? 0) + (d.recalled ?? 0);
      return !n ? "Checked in. No lists kept yet." : `Checked ${n} kept ${n === 1 ? "list" : "lists"}: ${off ? `${off} can't be worked out as kept` : n === 1 ? "it works" : "all work"}.`;
    }
    case "own_shaped": return d.grouped ? `The owner put a tool ${d.group ? "in a group" : "back in no group"}.` : `The owner ${d.was ? "changed a tool" : "built a tool of their own"}.`;
    case "page_kept": return `The owner ${d.was ? "changed" : "made"} a page of ${d.parts} ${d.parts === 1 ? "part" : "parts"}.`;
    case "page_off": return "The owner took a page out.";
    case "page_back": return "The owner put a page back.";
    case "rule_kept": return `The owner ${d.changed ? "changed" : "set"} a rule.`;
    case "rule_ran": return `A rule acted on ${Number(d.did ?? 0).toLocaleString("en-US")} ${d.did === 1 ? "thing" : "things"}${d.more ? `, ${Number(d.more).toLocaleString("en-US")} left for the next pass` : ""}.`;
    case "rule_stopped": return "A rule stopped: it can't be done as it was set any more.";
    case "rule_switched": return `The owner switched a rule ${d.on ? "on" : "off"}.`;
    case "rule_undone": return "The owner undid what a rule did.";
    case "rule_dropped": return "The owner took a rule out.";
    case "month_rows": return "Noted what moved on the kept lists.";
    case "names_said": return `The owner said what ${Object.keys(d.names ?? {}).length} of the names on their invoices are.`;
    case "file_in": return `The owner sent a file: ${Number(d.lines ?? 0).toLocaleString("en-US")} lines.`;
    case "own_put_back": return "The owner put a list back to its earlier version.";
    case "pushed": return "Sent the owner an alert.";
    case "emailed": return "Emailed the owner an alert.";
    case "asked": return "The owner asked Hubris a question.";
    case "alerts_on": return "The owner turned alerts on.";
    case "alerts_off": return "The owner turned alerts off.";
    case "tap": return "The owner opened what Hubris made them.";
    case "mcp_key": return "The owner made a key for their LLM.";
    case "mcp_app": return "The owner connected another LLM.";
    case "mcp_off": return "The owner turned their LLM's key off.";
    default: return String(l.what).replace(/_/g, " ");
  }
}
