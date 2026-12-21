/**
 * What the Forest reads (docs/history/SPEC.md section 12, task 8a), with the service role, and only after
 * public.forest_access() has said the session is Hagen's with two-factor (lib/forest_route.js). It reads
 * each client's files by their kind and date only, never their lines, and a client's own screens only
 * when Hagen opens that client's tree.
 *
 *   forestRows(db, { now, stripe }) -> the rows lib/forest.js forestView and the three columns take
 *   moneyRows(db, { now })            -> what Money adds: usage, Hagen's logged minutes, the cost rates
 *   logRows(db, { now })              -> the activity log's last 30 days, every client's
 *   argoRows(db, { now })             -> Argo's reported state over the last 30 days: one line a day a client, and
 *                                        one on each change (names, states and counts; lib/argo.js listHealth),
 *                                        and each run that failed
 */
const DAY = 86400000;

const must = (r, what) => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data ?? [];
};

export async function forestRows(db, { now = new Date(), stripe = null } = {}) {
  const since = (days) => new Date(now.getTime() - days * DAY).toISOString();
  const [clients, invoices, events, inputs, runs, log, mcp, cash, list] = await Promise.all([
    db.from("clients").select("id, company_name, created_at, status, stripe_customer_id").then((r) => must(r, "reading the clients")),
    db.from("invoices").select("client_id, status, amount_due, amount_paid, issued_at, paid_at").gte("created_at", since(400)).then((r) => must(r, "reading the invoices")),
    db.from("funnel_events").select("id, kind, prospect_id, client_id, payload, occurred_at")
      .in("kind", FUNNEL_KINDS).gte("occurred_at", since(190)).then((r) => must(r, "reading the funnel")),
    db.from("hubris_inputs").select("client_id, kind, updated_at").then((r) => must(r, "reading the files")),
    db.from("hubris_log").select("client_id, at, what").in("what", ["done", "broken"]).gte("at", since(14)).then((r) => must(r, "reading the runs")),
    db.from("hubris_log").select("client_id, at, what, detail").order("at", { ascending: false }).limit(10).then((r) => must(r, "reading the log")),
    db.from("mcp_log").select("client_id, at").gte("at", since(32)).limit(20000).then((r) => must(r, "reading the MCP log")),
    cashOf(stripe),
    listOf(db, now),
  ]);
  return { clients, invoices, events, inputs, runs, log, mcp, cash, list };
}

/** The call list's new leads (task 9a) and the last two days' calls (task 9b), or null until the list is in place. */
async function listOf(db, now = new Date()) {
  const r = await db.from("call_leads").select("id", { count: "exact", head: true }).eq("qualified", true).eq("status", "new");
  if (r.error) return null;
  const a = await db.from("call_attempts").select("at, outcome, picked_up, step, objections, new_objection, block, first_dial").gte("at", new Date(now.getTime() - 2 * DAY).toISOString());
  return { leads: r.count ?? 0, attempts: a.error ? [] : a.data ?? [] };
}

/** The funnel events the Forest reads: the pipeline, pauses and exits, what buyers said. */
export const FUNNEL_KINDS = ["meet_booked", "demo_done", "call_logged", "self_serve_paid", "self_serve_paused", "self_serve_cancel_requested",
  "exit_answer"];

export async function moneyRows(db, { now = new Date() } = {}) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)).toISOString();
  const [usage, time, config] = await Promise.all([
    db.from("usage_events").select("client_id, occurred_at, service, unit, quantity, item, component").eq("service", "anthropic").not("client_id", "is", null).gte("occurred_at", start)
      .then((r) => must(r, "reading the usage")),
    db.from("founder_time").select("client_id, occurred_on, minutes").not("client_id", "is", null).gte("occurred_on", start.slice(0, 10)).then((r) => must(r, "reading the minutes")),
    db.from("cost_config").select("key, value, basis").then((r) => Object.fromEntries(must(r, "reading the rates").map((c) => [c.key, { value: Number(c.value), basis: c.basis }]))),
  ]);
  return { usage, time, config };
}

export async function logRows(db, { now = new Date() } = {}) {
  const since = new Date(now.getTime() - 30 * DAY).toISOString();
  const [log, mcp] = await Promise.all([
    db.from("hubris_log").select("client_id, at, what, detail").gte("at", since).order("at", { ascending: false }).limit(2000).then((r) => must(r, "reading the log")),
    db.from("mcp_log").select("client_id, at, method, tool").gte("at", since).order("at", { ascending: false }).limit(2000).then((r) => must(r, "reading the MCP log")),
  ]);
  return { log, mcp };
}

export async function argoRows(db, { now = new Date() } = {}) {
  const since = new Date(now.getTime() - 30 * DAY).toISOString();
  const argo = await db.from("hubris_log").select("client_id, at, what, detail").in("what", ["argo", "broken"]).gte("at", since)
    .order("at", { ascending: false }).limit(2000).then((r) => must(r, "reading Argo's state"));
  return { argo };
}

/** Stripe's available balance in US cents, or null when there is no key or it cannot be read. */
async function cashOf(stripe) {
  if (!stripe) return null;
  try {
    const b = await stripe.balance.retrieve();
    return (b.available ?? []).filter((x) => x.currency === "usd").reduce((s, x) => s + x.amount, 0);
  } catch { return null; }
}
