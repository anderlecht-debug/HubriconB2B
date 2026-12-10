/**
 * The Wiring (docs/build/SPEC.md section 10.7, task 7f): below ground. Each root is a source with its
 * health and a plate that says it in one sentence; a grey root is a tool Hubris could take over; the
 * house rules are edited in place; and the plan (section 5) can be paused, cancelled or given a new
 * card in two clicks, with no call.
 *
 *   wiringView({ tree, inputs, setup, rules, now }) -> { roots, add, rules }   rules: lib/owner.js rulesView
 *   planView({ client, sub, card, now })     -> { fee, state, next, card, can: { card, pause, cancel } }
 *   readPlan({ db, stripe, clientId, now })  -> planView from the client's row and Stripe, or null
 *
 * The views are pure; readPlan asks the database and Stripe and changes nothing.
 */
import { PLAN, MONTHLY_FEE_USD as FEE_USD } from "./checkout.js";

const DAY = 86400000;
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const said = (iso) => `${SHORT[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;
const n = (x) => Number(x).toLocaleString("en-US");
const KIND_OF = { invoices: "invoices", bills: "bills", bank: "statement" };

/** "today", "yesterday", "3 days ago", or the date. */
function ago(iso, now) {
  const d = Math.floor((Date.parse(now.toISOString().slice(0, 10)) - Date.parse(iso.slice(0, 10))) / DAY);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : d < 14 ? `${d} days ago` : `on ${said(iso)}`;
}

export function wiringView({ tree, inputs = null, setup = {}, rules = [], now = new Date() }) {
  const roots = (tree?.roots ?? []).map((r) => {
    const kind = KIND_OF[r.key];
    if (kind) {
      const at = inputs?.received?.[kind];
      const lines = kind === "invoices" ? inputs?.rows?.length : inputs?.[kind]?.length;
      const last = at ? `Last file ${ago(at, now)}${lines ? `, ${n(lines)} lines` : ""}.` : "";
      const health = r.health ?? "live";
      const state = health === "broken" ? `Broken. I couldn't read the last file.` : health === "stale" ? `Stale. ${last}` : `Live. ${last}`;
      return { key: r.key, name: r.label, health, said: state.trim(), fix: health === "live" ? null : { label: health === "broken" ? "Fix this" : "Send the new file" } };
    }
    // the plaque's date is engraved in capitals ("NOV 2026"); the plate says it as a sentence does
    const on = (s) => String(s ?? "").replace(/\b([A-Z])([A-Z]+)\b/g, (_, a, b) => a + b.toLowerCase());
    if (r.plaque) return { key: r.key, name: r.label, health: "live", said: `Taken over in ${on(r.plaque.on)}. Its $${n(r.plaque.monthly)} a month stopped.` };
    if (r.key === "ordering_page") return { key: r.key, name: r.label, health: "live", said: `Live since ${r.since ? said(r.since) : "it was set up"}.` };
    if (r.key === "llm") return { key: r.key, name: r.label, health: "live", said: `Connected since ${r.since ? said(r.since) : "it was set up"}.` };
    return { key: r.key, name: r.label, health: r.health ?? "live", said: "Live." };
  });
  // the grey roots: tools the owner pays for that Hubris could take over
  for (const g of tree?.grey ?? []) {
    const name = g.key.replace(/^tool:/, "");
    const tool = (setup.tools ?? []).find((t) => t.name === name) ?? {};
    roots.push({
      key: g.key, name: name.toUpperCase(), health: "grey", said: `$${n(g.monthly)} a month on your bank statement. Hubris could do it instead.`,
      takeOver: {
        label: `Save $${n(g.monthly)} a month`,
        why: `Hubricon would do what ${name} does for you${tool.does ? `: ${tool.does}` : ""}. You would cancel ${name}, and its $${n(g.monthly)} a month stops on your statement.`,
      },
    });
  }
  return { roots, add: { label: "Add a source" }, rules };
}

/** The plan as the owner reads it: the fee, the next charge, the card, and what can be done now. */
export function planView({ client, sub = null, card = null, now = new Date() }) {
  if (!client) return null;
  const fee = `$${n(FEE_USD)} a month`;
  const at = (unix) => (unix ? said(new Date(unix * 1000).toISOString()) : null);
  let state, next;
  if (client.status === "churned" || sub?.status === "canceled") { state = "ended"; next = "Cancelled. Nothing more is charged."; }
  else if (!client.stripe_subscription_id) { state = "waiting"; next = `Charged when your first $${n(FEE_USD)} is proven.`; }
  else if (sub?.pause_collection) { state = "paused"; next = `Paused until ${at(sub.pause_collection.resumes_at) ?? "you start it again"}.`; }
  else if (sub?.cancel_at_period_end) { state = "ending"; next = `Ends ${at(sub.cancel_at ?? sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end)}. Nothing more is charged.`; }
  else { state = "live"; const end = at(sub?.current_period_end ?? sub?.items?.data?.[0]?.current_period_end); next = end ? `Next charge ${end}.` : "Charged monthly."; }
  return {
    fee, state, next,
    card: card ? `${card.brand ? card.brand[0].toUpperCase() + card.brand.slice(1) : "Card"} ending ${card.last4}` : null,
    can: { card: state !== "ended", pause: state === "live", cancel: !["ended", "ending"].includes(state) },
  };
}

/** The client's plan from its row and Stripe; null for a business with no card on file. */
export async function readPlan({ db, stripe, clientId, now = new Date() }) {
  const { data: client, error } = await db.from("clients").select("id, plan, status, stripe_customer_id, stripe_subscription_id").eq("id", clientId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!client || client.plan !== PLAN || !client.stripe_customer_id) return null;
  let sub = null, card = null;
  try { if (client.stripe_subscription_id) sub = await stripe.subscriptions.retrieve(client.stripe_subscription_id); } catch { sub = null; }
  try {
    const listed = await stripe.paymentMethods.list({ customer: client.stripe_customer_id, type: "card", limit: 1 });
    card = listed?.data?.[0]?.card ?? null;
  } catch { card = null; }
  return { client, sub, view: planView({ client, sub, card, now }) };
}
