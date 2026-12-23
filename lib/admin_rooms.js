/**
 * The private page's other rooms, each a pure function of rows that lib/admin_data.js reads. The page draws them in
 * lib/admin_page.js.
 *
 *   workView(rows, { now })      the files and their own AI across every client, this month
 *   moneyView(rows, { now })     MRR, billed by month, pauses and cancellations with their
 *                                exit answers, failed payments, and cost per client
 *   demosView(rows, { now })     the demos booked and just held, and what buyers said on them and on calls
 *   argoView(rows, { now })      each business's release, files and kept lists
 *   activityLog(rows, { q })     every Hubris action, every MCP request and every funnel event across all
 *                                clients, newest first, searchable
 */
import { STALE_AFTER_DAYS } from "./stale.js";
import { activityLine, monthOf, usd } from "./admin.js";
import { AI, budgetOf, costOf, rateOf } from "./ai_budget.js";

const DAY = 86400000;
const t = (iso) => (iso ? Date.parse(iso) : NaN);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const FEE_CENTS = 250_000;   // the monthly fee (data/offer.json monthly_fee_usd; lib/checkout.js charges the same)
export const LOG_ROWS = 200;

/** The work across every client this month: how many of their files are fresh, and what their own AI asked. */
export function workView({ clients = [], inputs = [], mcp = [] } = {}, { now = new Date() } = {}) {
  const month = monthOf(now);
  const inMonth = (iso) => iso && monthOf(iso) === month;
  const live = new Set(clients.filter((c) => c.status !== "churned").map((c) => c.id));
  const files = inputs.filter((f) => live.has(f.client_id) && f.kind in STALE_AFTER_DAYS);
  const fresh = files.filter((f) => (now.getTime() - t(f.updated_at)) / DAY <= STALE_AFTER_DAYS[f.kind]);
  const mcpMonth = mcp.filter((m) => inMonth(m.at));
  return [
    { k: "Files fresh", v: files.length ? `${fresh.length} of ${files.length}` : "0" },
    { k: "Asked by their own AI", v: mcpMonth.length ? `${mcpMonth.length} requests from ${new Set(mcpMonth.map((m) => m.client_id)).size}` : "0" },
  ];
}

/** Money: what comes in, and what it costs to serve each client. */
export function moneyView({ clients = [], invoices = [], events = [], usage = [], time = [], config = {}, cash = null } = {}, { now = new Date() } = {}) {
  const nameOf = new Map(clients.map((c) => [c.id, c.company_name || "A client"]));
  const paused = new Set(events.filter((e) => e.kind === "self_serve_paused" && t(e.payload?.resumes_at) > now.getTime()).map((e) => e.client_id));
  const paying = clients.filter((c) => c.status !== "churned" && !paused.has(c.id) && invoices.some((i) => i.client_id === c.id && i.status === "paid"));

  // each at the fee on their own row, which is what they were charged at signing
  const mrrCents = paying.reduce((s, c) => s + (c.monthly_fee_usd == null ? FEE_CENTS : Math.round(Number(c.monthly_fee_usd) * 100)), 0);

  // the last six months, oldest first: billed (issued, not draft or void)
  const months = [];
  const [y, m] = monthOf(now).split("-").map(Number);
  for (let k = 5; k >= 0; k--) {
    const d = new Date(Date.UTC(y, m - 1 - k, 15));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const billed = invoices.filter((i) => i.issued_at && monthOf(i.issued_at) === key && !["draft", "void"].includes(i.status))
      .reduce((s, i) => s + Math.round(Number(i.amount_due ?? 0) * 100), 0);
    months.push({ key, label: MONTHS[d.getUTCMonth()], billedCents: billed, billed: usd(billed) });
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
    cash: cash == null ? null : usd(cash), mrr: usd(mrrCents), mrrCents, paying: paying.length,
    months, exits, failed, costs, ai,
    aiSaid: `Each client's AI this month, on your key, at Anthropic's list prices (data/ai.json); a build starts only if it still fits under $${AI.limit_usd_per_client_month}`,
    rateSaid: `Hagen's minutes at $${Number(rate.value).toLocaleString("en-US")} an hour (${rate.basis === "founder" ? "his own figure" : "a placeholder until he sets his own"}), and the model's tokens at list price`,
  };
}

/**
 * Demos: the ones coming, soonest first, then the last two weeks' newest first, each held (its answers were saved),
 * missed, cancelled, or not marked, with the closer it was given to (closers: lib/closers.js closersView, or null); then what buyers said, in their words, on demos and on calls.
 */
export function demosView({ clients = [], events = [], meets = [], reps = [], closers = null } = {}, { now = new Date() } = {}) {
  const nameOf = new Map(clients.map((c) => [c.id, c.company_name || ""]));
  const newest = (kind) => events.filter((e) => e.kind === kind).sort((a, b) => t(b.occurred_at) - t(a.occurred_at));
  const who = (e) => e.payload?.business || nameOf.get(e.client_id) || "A prospect";
  const callers = new Map(reps.map((r) => [r.id, r.name]));
  const runs = (m) => closers?.all.find((c) => c.id === closers.given[m.id]) ?? null;
  // the newest save of each demo is the one that counts: the presenter sends every answer each time
  const saves = newest("demo_done"), last = saves.filter((e) => !e.payload?.meet || saves.find((x) => x.payload?.meet === e.payload.meet) === e);
  const held = new Map(last.filter((e) => e.payload?.meet).map((e) => [e.payload.meet, e.payload]));
  const rows = meets.map((m) => ({ id: m.id, business: m.business, first: m.first_name ?? null, city: m.city ?? null, at: m.starts_at, tz: m.tz || "America/Chicago",
    from: m.source === "site" ? "The site" : "A call", by: m.rep_id ? callers.get(m.rep_id) ?? null : null,
    closerId: runs(m)?.id ?? null, room: closers?.rooms?.[m.id] ?? null, noRoom: closers?.rooms?.[m.id] === null, closer: held.get(m.id)?.by ?? runs(m)?.name ?? null,   // who ran it, over whoever it was given to since
   
    state: held.has(m.id) ? "held" : m.cancelled_at ? "cancelled" : m.no_show_at ? "missed" : null }));
  // a demo runs an hour at most: until then it is still the next one, and can be given to someone else, its answers saved or not
  const over = (m) => (m.state != null && m.state !== "held") || t(m.at) + 3600e3 <= now.getTime();
  const coming = rows.filter((m) => !over(m)).sort((a, b) => t(a.at) - t(b.at));
  return {
    closers: closers?.closers.map((c) => ({ ...c, coming: coming.filter((m) => m.closerId === c.id).length })) ?? null,
    coming,
    past: rows.filter(over).sort((a, b) => t(b.at) - t(a.at)),
    discovery: last.flatMap((e) => (e.payload?.answers ?? []).map((a) => ({ at: e.occurred_at, who: who(e), question: a.question, answer: a.answer }))),
    objections: newest("call_logged").filter((e) => e.payload?.objection).map((e) => ({ at: e.occurred_at, who: who(e), said: e.payload.objection })),
  };
}

/** One line per thing that happened, newest first; a search matches the client, the words or the kind. */
export function activityLog({ clients = [], log = [], mcp = [], events = [] } = {}, { q = "" } = {}) {
  const nameOf = new Map(clients.map((c) => [c.id, c.company_name || ""]));
  const FUNNEL = { self_serve_paid: "Card saved and paid.", self_serve_paused: "Paused their plan.", self_serve_cancel_requested: "Asked to cancel.",
    exit_answer: "Said why they left.", meet_booked: "A Meet was booked.", demo_done: "A demo was done.",
    call_logged: "A call was logged." };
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

/** A business whose agent has not reported for this many days has gone silent: the hourly pass reports once a day. */
export const SILENT_AFTER_DAYS = 2;

/** One business's month, from its agent's own lines: only what changed from one report to the next. */
const HISTORY = 12;
export function historyOf(lines) {
  const out = [];
  let was = null, broke = false;
  for (const l of [...lines].sort((a, b) => t(a.at) - t(b.at))) {
    if (l.what === "broken") { if (!broke) out.push({ at: l.at, said: "Its run failed." }); broke = true; continue; }
    const d = l.detail ?? {}, all = Array.isArray(d.lists) ? d.lists : [], off = all.filter((x) => x.state === "held" || x.state === "recalled").map((x) => String(x.name ?? "")), release = d.release ?? "unknown";
    const says = [broke ? "Its runs work again." : null, !was ? `First report this month, on release ${release}.` : release !== was.release ? `Moved to release ${release}.` : null,
      ...(was ? all.filter((x) => !was.names.has(x.name)).map((x) => `New list: ${x.name}.`) : []),
      ...off.filter((n) => !was?.off.includes(n)).map((n) => `${n} stopped working as kept.`), ...(was?.off ?? []).filter((n) => !off.includes(n)).map((n) => `${n} works again.`)].filter(Boolean);
    if (says.length) out.push({ at: l.at, said: says.join(" ") });
    was = { release, off, names: new Set(all.map((x) => x.name)) }; broke = false;
  }
  return out.reverse().slice(0, HISTORY);
}

/**
 * Argo (docs/build/ARGO.md): every client who has not left, the release its last run was on, whether its files are
 * fresh (lib/stale.js, as every other room counts them) and each kept list's state, the ones needing a look first. Read
 * from the agent's own "argo" log lines (lib/agent.js), names and counts only.
 *
 *   argoView({ clients, inputs, argo }, { now }) -> { releases: [{ release, businesses }], held, recalled, silent, broken,
 *     businesses: [{ id, business, at, release, files_to, stale, silent, broken, held, recalled, lists, history }] }
 *   history is what changed over the 30 days read, newest first: a new release, lists that stopped or came back, a run that failed
 *   at is null for a business whose agent has never reported; broken is when its last run failed, null when it didn't
 */
export function argoView({ clients = [], inputs = [], argo = [] } = {}, { now = new Date() } = {}) {
  const last = new Map();
  const failed = new Map();
  for (const l of argo) if (l?.client_id && l.what === "broken" && !(t(failed.get(l.client_id)) >= t(l.at))) failed.set(l.client_id, l.at);
  for (const l of argo) if (l?.client_id && l.what !== "broken" && l.detail && (!last.has(l.client_id) || t(l.at) > t(last.get(l.client_id).at))) last.set(l.client_id, l);
  const old = new Set(inputs.filter((f) => f.kind in STALE_AFTER_DAYS && (now.getTime() - t(f.updated_at)) / DAY > STALE_AFTER_DAYS[f.kind]).map((f) => f.client_id));
  // a business that sent a file and has never been heard from is silent too, counted from its first file
  const waited = new Map();
  for (const f of inputs) if (f.kind in STALE_AFTER_DAYS) waited.set(f.client_id, Math.max(waited.get(f.client_id) ?? 0, (now.getTime() - t(f.updated_at)) / DAY));
  const logs = new Map();
  for (const l of argo) if (l?.client_id) { if (!logs.has(l.client_id)) logs.set(l.client_id, []); logs.get(l.client_id).push(l); }
  const rank = { held: 0, recalled: 1, needs: 2, quiet: 3, shows: 4 };
  const businesses = clients.filter((c) => c.status !== "churned").map((c) => {
    const l = last.get(c.id), d = l?.detail ?? {};
    const lists = (Array.isArray(d.lists) ? d.lists : []).map((x) => ({ name: String(x.name ?? ""), state: x.state, total: x.total ?? 0, why: x.why ?? null }))
      .sort((a, b) => (rank[a.state] ?? 9) - (rank[b.state] ?? 9) || a.name.localeCompare(b.name));
    const n = (state) => lists.filter((x) => x.state === state).length;
    // a run that failed after the last good one: the lists above are from before it
    const broke = failed.get(c.id) && !(l && t(l.at) >= t(failed.get(c.id))) ? failed.get(c.id) : null;
    return { id: c.id, business: c.company_name ?? "A business", at: l?.at ?? null, release: l ? d.release ?? "unknown" : null, files_to: d.files_to ?? null, broken: broke,
      stale: old.has(c.id), silent: (l ? (now.getTime() - t(l.at)) / DAY : broke ? 0 : waited.get(c.id) ?? 0) > SILENT_AFTER_DAYS, held: n("held"), recalled: n("recalled"), lists, history: historyOf(logs.get(c.id) ?? []) };
  });
  const look = (b) => (b.broken ? -1 : b.held ? 0 : b.recalled ? 1 : b.silent ? 2 : b.stale ? 3 : b.at ? 4 : 5);
  businesses.sort((a, b) => look(a) - look(b) || a.business.localeCompare(b.business));
  const on = businesses.filter((b) => b.release);
  const releases = [...on.reduce((m, b) => m.set(b.release, (m.get(b.release) ?? 0) + 1), new Map())].map(([release, n]) => ({ release, businesses: n }))
    .sort((a, b) => b.businesses - a.businesses || a.release.localeCompare(b.release));
  const sum = (k) => businesses.reduce((n, b) => n + Number(b[k]), 0);
  return { releases, businesses, held: sum("held"), recalled: sum("recalled"), silent: sum("silent"), broken: businesses.filter((b) => b.broken).length };
}
