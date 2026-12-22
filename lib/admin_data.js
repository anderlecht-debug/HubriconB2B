/**
 * What the private page reads, with the service role, and only after lib/admin_route.js has found the session is a
 * founder's. It reads each client's files by their kind and date only, never their lines, and a client's own screens
 * only when Hagen opens that client.
 *
 *   adminRows(db, { now, stripe }) -> the rows lib/admin.js adminView and the three columns take
 *   moneyRows(db, { now })            -> what Money adds: usage, Hagen's logged minutes, the cost rates
 *   meetRows(db, { now })             -> the demos booked, from two weeks back on (lib/admin_rooms.js demosView)
 *   logRows(db, { now })              -> the activity log's last 30 days, every client's
 *   argoRows(db, { now })             -> Argo's reported state over the last 30 days: one line a day a client, and
 *                                        one on each change (names, states and counts; lib/argo.js listHealth),
 *                                        and each run that failed
 */
import { dayOf } from "./caller.js";
import { sessionOf } from "./sign_in_server.js";

const DAY = 86400000;

const must = (r, what) => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data ?? [];
};

export async function adminRows(db, { now = new Date(), stripe = null } = {}) {
  const since = (days) => new Date(now.getTime() - days * DAY).toISOString();
  const [clients, invoices, events, inputs, runs, log, mcp, cash, list] = await Promise.all([
    db.from("clients").select("id, company_name, created_at, status, stripe_customer_id, monthly_fee_usd").then((r) => must(r, "reading the clients")),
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
  const r = await db.from("call_leads").select("id", { count: "exact", head: true }).eq("qualified", true).eq("status", "new").is("rep_id", null);
  if (r.error) return null;
  // the teams' calls and Hagen's, counted in the database: a read stops at 1,000 rows, and a team makes that many by noon
  const day = await db.rpc("calls_on", { p_day: dayOf(now) });
  if (!day.error && day.data?.[0]) return { leads: r.count ?? 0, today: Object.fromEntries(Object.entries(day.data[0]).map(([k, v]) => [k, Number(v)])) };
  const a = await db.from("call_attempts").select("at, outcome, picked_up, step, objections, new_objection, block, first_dial").gte("at", new Date(now.getTime() - 2 * DAY).toISOString());
  return { leads: r.count ?? 0, attempts: a.error ? [] : a.data ?? [] };
}

/** The funnel events the page reads: the pipeline, pauses and exits, what buyers said. */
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

export async function meetRows(db, { now = new Date() } = {}) {
  const since = new Date(now.getTime() - 14 * DAY).toISOString();
  const meets = await db.from("meets").select("id, business, first_name, city, tz, starts_at, source, cancelled_at, no_show_at").gte("starts_at", since)
    .order("starts_at").limit(500).then((r) => must(r, "reading the booked demos"));
  return { meets };
}

export async function argoRows(db, { now = new Date() } = {}) {
  const since = new Date(now.getTime() - 30 * DAY).toISOString();
  const argo = await db.from("hubris_log").select("client_id, at, what, detail").in("what", ["argo", "broken"]).gte("at", since)
    .order("at", { ascending: false }).limit(2000).then((r) => must(r, "reading Argo's state"));
  return { argo };
}

/**
 * Whether this request is a founder's: Hubricon's own sign-in (lib/sign_in_server.js) names the person from the
 * session cookie a passkey opened, and public.founders says whether they may see this page. Nothing in the app can
 * write to that table; a row is added by hand (docs/build/HAGEN.md).
 */
export async function founderSession(db, signIn, request, now) {
  const s = await sessionOf(signIn, request, now);
  if (!s) return "signin";
  const r = await db.from("founders").select("user_id").eq("user_id", s.userId).limit(1);
  return must(r, "reading who may open the page").length ? "ok" : "none";
}

/** Stripe's available balance in US cents, or null when there is no key or it cannot be read. */
async function cashOf(stripe) {
  if (!stripe) return null;
  try {
    const b = await stripe.balance.retrieve();
    return (b.available ?? []).filter((x) => x.currency === "usd").reduce((s, x) => s + x.amount, 0);
  } catch { return null; }
}
