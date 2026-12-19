/**
 * The Forest's deeper views (docs/history/SPEC.md section 12, task 8b), each a pure function of rows that
 * lib/forest_data.js reads. The page draws them in lib/forest_page.js.
 *
 *   columnsView(rows, { now })   Attack, Defense and Infrastructure across every client, this month
 *   moneyView(rows, { now })     MRR, proven against billed by month, pauses and cancellations with their
 *                                exit answers, failed payments, and cost per client
 *   learningView(rows, { now })  discovery answers from demos, objections from calls, where buyers stop
 *                                on the ordering page
 *   activityLog(rows, { q })     every Hubris action, every MCP request and every funnel event across all
 *                                clients, newest first, searchable
 *
 * The rows each view reads that a later task writes, and so read nothing until then:
 *   funnel_events "demo_done" payload.answers   [{ question, answer }]   the demo (task 10)
 *   funnel_events "call_logged" payload.objection                        the caller (task 9)
 *   funnel_events "ordering_stuck" payload.step                          the ordering page (task 11)
 *   funnel_events "order_placed"                                         the ordering page (task 11)
 */
import { SIDE } from "./owner_calls.js";
import { STALE_AFTER_DAYS } from "./stale.js";
import { activityLine, monthOf, usd } from "./forest.js";
import { AI, budgetOf, costOf, rateOf } from "./ai_budget.js";

const DAY = 86400000;
const t = (iso) => (iso ? Date.parse(iso) : NaN);
const gradedAt = (c) => c.measured?.at ?? c.updated_at ?? c.issued_at;
const sideOf = (c) => SIDE[c.kind ?? c.find?.kind] ?? null;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const FEE_CENTS = 100_000;   // $1,000 a month (lib/checkout.js prices the card the same)
export const LOG_ROWS = 200;

/** Attack, Defense and Infrastructure: what Hubris did for every client this month. */
export function columnsView({ clients = [], calls = [], inputs = [], events = [], mcp = [] } = {}, { now = new Date() } = {}) {
  const month = monthOf(now);
  const inMonth = (iso) => iso && monthOf(iso) === month;
  const landed = calls.filter((c) => c.state === "landed" && inMonth(gradedAt(c)));
  const kind = (c) => c.kind ?? c.find?.kind;
  const sum = (xs) => xs.reduce((s, c) => s + (c.credited_cents ?? 0), 0);
  const defenseSealed = calls.filter((c) => sideOf(c) === "defense" && inMonth(c.issued_at));
  const defenseLanded = landed.filter((c) => sideOf(c) === "defense");
  const live = new Set(clients.filter((c) => c.status !== "churned").map((c) => c.id));
  const files = inputs.filter((f) => live.has(f.client_id) && f.kind in STALE_AFTER_DAYS);
  const fresh = files.filter((f) => (now.getTime() - t(f.updated_at)) / DAY <= STALE_AFTER_DAYS[f.kind]);
  const mcpMonth = mcp.filter((m) => inMonth(m.at));
  return {
    attack: [
      { k: "Accounts saved", v: String(landed.filter((c) => kind(c) === "slipping").length) },
      { k: "Accounts won back", v: String(landed.filter((c) => kind(c) === "lapsed").length) },
      { k: "Cross-sell", v: usd(sum(landed.filter((c) => kind(c) === "cross_sell"))), money: true },
    ],
    defense: [
      { k: "Leaks found", v: String(defenseSealed.length) },
      { k: "Leaks fixed", v: String(defenseLanded.length) },
      { k: "Dollars kept", v: usd(sum(defenseLanded)), money: true },
    ],
    infrastructure: [
      { k: "Files fresh", v: files.length ? `${fresh.length} of ${files.length}` : "0" },
      { k: "Tools taken over", v: String(landed.filter((c) => kind(c) === "tool").length) },
      { k: "Ordering page orders", v: String(events.filter((e) => e.kind === "order_placed" && inMonth(e.occurred_at)).length) },
      { k: "Their own AI", v: mcpMonth.length ? `${mcpMonth.length} requests from ${new Set(mcpMonth.map((m) => m.client_id)).size}` : "0" },
    ],
  };
}

/** Money: what comes in, against what Hubris proved, and what it costs to serve each client. */
export function moneyView({ clients = [], calls = [], invoices = [], events = [], usage = [], time = [], config = {} } = {}, { now = new Date() } = {}) {
  const nameOf = new Map(clients.map((c) => [c.id, c.company_name || "A client"]));
  const paused = new Set(events.filter((e) => e.kind === "self_serve_paused" && t(e.payload?.resumes_at) > now.getTime()).map((e) => e.client_id));
  const paying = clients.filter((c) => c.status !== "churned" && !paused.has(c.id) && invoices.some((i) => i.client_id === c.id && i.status === "paid"));

  // the last six months, oldest first: proven (graded landed) against billed (issued, not draft or void)
  const months = [];
  const [y, m] = monthOf(now).split("-").map(Number);
  for (let k = 5; k >= 0; k--) {
    const d = new Date(Date.UTC(y, m - 1 - k, 15));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const proven = calls.filter((c) => c.state === "landed" && monthOf(gradedAt(c)) === key).reduce((s, c) => s + (c.credited_cents ?? 0), 0);
    const billed = invoices.filter((i) => i.issued_at && monthOf(i.issued_at) === key && !["draft", "void"].includes(i.status))
      .reduce((s, i) => s + Math.round(Number(i.amount_due ?? 0) * 100), 0);
    months.push({ key, label: MONTHS[d.getUTCMonth()], provenCents: proven, billedCents: billed, proven: usd(proven), billed: usd(billed) });
  }

  // pauses and cancellations, newest first, each cancellation with the one exit answer when given
  const answers = events.filter((e) => e.kind === "exit_answer");
  const exits = events.filter((e) => e.kind === "self_serve_paused" || e.kind === "self_serve_cancel_requested")
    .sort((a, b) => t(b.occurred_at) - t(a.occurred_at)).map((e) => {
      const said = e.kind === "self_serve_cancel_requested"
        ? answers.filter((a) => a.client_id === e.client_id && Math.abs(t(a.occurred_at) - t(e.occurred_at)) < DAY).map((a) => a.note || a.payload?.why).find(Boolean) ?? null : null;
      return { client: e.client_id, name: nameOf.get(e.client_id) ?? "A client", at: e.occurred_at, what: e.kind === "self_serve_paused" ? "Paused" : "Cancelled", said };
    });

  // a payment that failed: Stripe gave up on it, or it has stood open past a week
  const failed = invoices.filter((i) => i.status === "uncollectible" || (i.status === "open" && now.getTime() - t(i.issued_at) > 7 * DAY))
    .sort((a, b) => t(b.issued_at) - t(a.issued_at))
    .map((i) => ({ client: i.client_id, name: nameOf.get(i.client_id) ?? "A client", at: i.issued_at, amount: usd(Math.round(Number(i.amount_due ?? 0) * 100)), state: i.status === "uncollectible" ? "Stripe gave up" : "Open past a week" }));

  // cost per client this month: Hagen's logged minutes at his hourly figure, and the model's tokens at
  // their list prices, both from cost_config; each says whether its rate is a placeholder
  const month = monthOf(now);
  const rate = config["founder.hourly_rate_usd"] ?? { value: 150, basis: "placeholder" };
  const tokenUsd = (u) => {
    const model = u.item ?? "";
    // a model cost_config does not price is priced from data/ai.json, the prices the AI limit counts with
    const per = (k) => config[`rate.anthropic.${model}.${k}_usd_per_mtok`]?.value ?? (AI.prices.models[model] ? rateOf(model)[k] : undefined);
    const q = Number(u.quantity ?? 0) / 1e6;
    if (u.unit === "input_tokens") return q * (per("input") ?? 0);
    if (u.unit === "output_tokens") return q * (per("output") ?? 0);
    if (u.unit === "cache_write_tokens") return q * (per("input") ?? 0) * (config["rate.anthropic.cache_write_multiplier"]?.value ?? 1.25);
    if (u.unit === "cache_read_tokens") return q * (per("input") ?? 0) * (config["rate.anthropic.cache_read_multiplier"]?.value ?? 0.1);
    return 0;
  };
  const costs = clients.filter((c) => c.status !== "churned").map((c) => {
    const minutes = time.filter((x) => x.client_id === c.id && String(x.occurred_on).slice(0, 7) === month).reduce((s, x) => s + Number(x.minutes ?? 0), 0);
    const model = usage.filter((u) => u.client_id === c.id && u.service === "anthropic" && monthOf(u.occurred_at) === month).reduce((s, u) => s + tokenUsd(u), 0);
    const cents = Math.round((minutes / 60) * Number(rate.value) * 100 + model * 100);
    return { client: c.id, name: nameOf.get(c.id), minutes: Math.round(minutes), cost: usd(cents), costCents: cents };
  }).sort((a, b) => b.costCents - a.costCents);

  // the AI each client used this month against its limit (data/ai.json, lib/ai_budget.js): the same prices and the same
  // calendar month (Chicago's) the builder counts before it starts a build, most spent first
  const ai = clients.filter((c) => c.status !== "churned").map((c) => {
    const rows = usage.filter((u) => u.client_id === c.id && u.service === "anthropic" && monthOf(u.occurred_at) === month);
    const b = budgetOf(costOf(rows));
    return { client: c.id, name: nameOf.get(c.id), ...b, said: `$${b.spent.toFixed(2)} of $${b.limit}`, builds: rows.filter((u) => u.component === "builder" && u.unit === "output_tokens").length };
  }).sort((a, b) => b.spent - a.spent || String(a.name).localeCompare(String(b.name)));

  return {
    mrr: usd(paying.length * FEE_CENTS), mrrCents: paying.length * FEE_CENTS, paying: paying.length,
    months, exits, failed, costs, ai,
    aiSaid: `Each client's AI this month, on your key, at Anthropic's list prices (data/ai.json); a build starts only if it still fits under $${AI.limit_usd_per_client_month}`,
    rateSaid: `Hagen's minutes at $${Number(rate.value).toLocaleString("en-US")} an hour (${rate.basis === "founder" ? "his own figure" : "a placeholder until he sets his own"}), and the model's tokens at list price`,
  };
}

/** Learning: what buyers said, in their words. */
export function learningView({ clients = [], events = [] } = {}) {
  const nameOf = new Map(clients.map((c) => [c.id, c.company_name || ""]));
  const newest = (kind) => events.filter((e) => e.kind === kind).sort((a, b) => t(b.occurred_at) - t(a.occurred_at));
  const who = (e) => e.payload?.business || nameOf.get(e.client_id) || "A prospect";
  const discovery = newest("demo_done").flatMap((e) => (e.payload?.answers ?? []).map((a) => ({ at: e.occurred_at, who: who(e), question: a.question, answer: a.answer })));
  const objections = newest("call_logged").filter((e) => e.payload?.objection).map((e) => ({ at: e.occurred_at, who: who(e), said: e.payload.objection }));
  const counts = new Map();
  for (const e of events.filter((x) => x.kind === "ordering_stuck" && x.payload?.step)) counts.set(e.payload.step, (counts.get(e.payload.step) ?? 0) + 1);
  const stuck = [...counts].sort((a, b) => b[1] - a[1]).map(([step, n]) => ({ step, n }));
  return { discovery, objections, stuck };
}

/** One line per thing that happened, newest first; a search matches the client, the words or the kind. */
export function activityLog({ clients = [], log = [], mcp = [], events = [] } = {}, { q = "" } = {}) {
  const nameOf = new Map(clients.map((c) => [c.id, c.company_name || ""]));
  const FUNNEL = { self_serve_paid: "Card saved and paid.", self_serve_paused: "Paused their plan.", self_serve_cancel_requested: "Asked to cancel.",
    exit_answer: "Said why they left.", meet_booked: "A Meet was booked.", demo_done: "A demo was done.", order_placed: "A buyer ordered through the ordering page.",
    ordering_fallback: "A buyer used the ordering fallback.", call_logged: "A call was logged." };
  const rows = [
    ...log.map((l) => ({ at: l.at, client: l.client_id, kind: "hubris", line: activityLine(l) })),
    ...mcp.map((m) => ({ at: m.at, client: m.client_id, kind: "mcp", line: `Their AI asked through the MCP${m.tool ? `: ${m.tool.replace(/_/g, " ")}` : ` (${m.method})`}.` })),
    ...events.filter((e) => FUNNEL[e.kind]).map((e) => ({ at: e.occurred_at, client: e.client_id, kind: "funnel", line: FUNNEL[e.kind] })),
  ].map((r) => ({ ...r, name: nameOf.get(r.client) ?? "" })).sort((a, b) => t(b.at) - t(a.at));
  const words = String(q).trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (r) => words.every((w) => `${r.name} ${r.line} ${r.kind}`.toLowerCase().includes(w));
  const found = rows.filter(hit);
  return { q: String(q).trim(), total: found.length, rows: found.slice(0, LOG_ROWS) };
}
