/**
 * What the Forest reads (docs/build/SPEC.md section 12, task 8a), with the service role, and only after
 * public.forest_access() has said the session is Hagen's with two-factor (lib/forest_route.js). It reads
 * each client's files by their kind and date only, never their lines, and a client's own screens only
 * when Hagen opens that client's tree.
 *
 *   forestRows(db, { now, stripe }) -> the rows lib/forest.js forestView takes
 */
const DAY = 86400000;

const must = (r, what) => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data ?? [];
};

export async function forestRows(db, { now = new Date(), stripe = null } = {}) {
  const since = (days) => new Date(now.getTime() - days * DAY).toISOString();
  const [clients, calls, invoices, events, inputs, runs, log, cash] = await Promise.all([
    db.from("clients").select("id, company_name, created_at, status, stripe_customer_id").then((r) => must(r, "reading the clients")),
    db.from("hubris_calls").select("client_id, state, call").then((r) => must(r, "reading the calls").map((x) => ({ ...x.call, client_id: x.client_id, state: x.state }))),
    db.from("invoices").select("client_id, status, amount_due, amount_paid, issued_at, paid_at").gte("created_at", since(400)).then((r) => must(r, "reading the invoices")),
    db.from("funnel_events").select("id, kind, prospect_id, client_id, payload, occurred_at")
      .in("kind", ["meet_booked", "demo_done", "self_serve_paused", "ordering_fallback"]).gte("occurred_at", since(90)).then((r) => must(r, "reading the funnel")),
    db.from("hubris_inputs").select("client_id, kind, updated_at").then((r) => must(r, "reading the files")),
    db.from("hubris_log").select("client_id, at, what").in("what", ["done", "broken"]).gte("at", since(14)).then((r) => must(r, "reading the runs")),
    db.from("hubris_log").select("client_id, at, what, detail").order("at", { ascending: false }).limit(10).then((r) => must(r, "reading the log")),
    cashOf(stripe),
  ]);
  return { clients, calls, invoices, events, inputs, runs, log, cash };
}

/** Stripe's available balance in US cents, or null when there is no key or it cannot be read. */
async function cashOf(stripe) {
  if (!stripe) return null;
  try {
    const b = await stripe.balance.retrieve();
    return (b.available ?? []).filter((x) => x.currency === "usd").reduce((s, x) => s + x.amount, 0);
  } catch { return null; }
}
