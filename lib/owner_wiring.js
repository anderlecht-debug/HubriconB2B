/**
 * The Wiring (docs/history/SPEC.md section 10.7, task 7f): below ground. Each root is a source with its
 * health and a plate that says it in one sentence; and the plan (section 5) can be paused, cancelled or given a new card
 * in two clicks, with no call.
 *
 *   wiringView({ tree, inputs, setup, now }) -> { roots, more, counted, add }
 *   planView({ client, sub, card, now })     -> { fee, state, next, card, can: { card, pause, cancel } }
 *   readPlan({ db, stripe, clientId, now })  -> planView from the client's row and Stripe, or null
 *
 * The views are pure; readPlan asks the database and Stripe and changes nothing.
 */
import { lastFile } from "./last_file.js";
import { PLAN, dollars } from "./checkout.js";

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

/** What else can be sent, and what each one brings. A kind is named only while none of it is on file. */
const SEND = [
  { key: "bills", name: "Supplier bills", brings: "which costs went up, and what you make on each item" },
  { key: "sheet", name: "A stock count", brings: "what is running low, and the order to send each supplier" },
  { key: "pos", name: "Purchase orders", brings: "how long each supplier really takes, and orders that never came" },
  { key: "owed", name: "Your unpaid invoices report", brings: "who owes you, and what is late" },
  { key: "statement", name: "A bank statement", brings: "what came in and went out" },
];
/** The last day a file reaches, "Reaches Aug 21, 2026, 9 days ago.": what is newer is not in it, whenever it was sent. */
function reaches(kind, rows, now) {
  const last = (rows ?? []).reduce((m, r) => { const d = r[kind === "statement" ? "date" : "when"]; return d > m ? d : m; }, "");
  if (!last) return "";
  const d = Math.floor((Date.parse(now.toISOString().slice(0, 10)) - Date.parse(last)) / DAY);
  return `Reaches ${said(last)}${d === 1 ? ", yesterday" : d > 1 ? `, ${n(d)} days ago` : ""}. `;
}

export function wiringView({ tree, inputs = null, setup = {}, now = new Date() }) {
  const roots = (tree?.roots ?? []).map((r) => {
    const kind = KIND_OF[r.key];
    if (kind) {
      const at = inputs?.received?.[kind];
      const lines = kind === "invoices" ? inputs?.rows?.length : inputs?.[kind]?.length;
      const last = at ? `Last file ${ago(at, now)}${lines ? `, ${n(lines)} lines` : ""}.` : "", upTo = reaches(kind, kind === "invoices" ? inputs?.rows : inputs?.[kind], now);
      const health = r.health ?? "live";
      const state = health === "broken" ? `Broken. I couldn't read the last file.` : health === "stale" ? `Stale. ${last}` : `${upTo}${last}`;
      const sent = lastFile(inputs, setup, kind);
      return { key: r.key, name: r.label, health, said: state.trim(), ...(sent ? { sent: { kind, name: sent.name, lines: sent.lines } } : {}), fix: health === "live" ? null : { label: health === "broken" ? "Fix this" : "Send the new file" } };
    }
    if (r.key === "llm") return { key: r.key, name: r.label, health: "live", said: `Connected since ${r.since ? said(r.since) : "it was set up"}.` };
    return { key: r.key, name: r.label, health: r.health ?? "live", said: "Live." };
  });
  const has = (k) => (k === "owed" ? inputs?.rows?.some((r) => r.due || r.paid) : inputs?.[k]?.length);
  const counted = inputs?.sheet?.length ? inputs.sheet.reduce((m, r) => (r.counted > m ? r.counted : m), "") : "";
  // the kinds with nothing on file, and how the newest stock count stands: it goes stale the fastest
  const more = inputs?.rows?.length ? SEND.filter((x) => !has(x.key)).map(({ name, brings }) => ({ name, brings })) : [];
  return { roots, more, ...(counted ? { counted: `Your stock count is from ${said(counted)}, ${n(inputs.sheet.length)} ${inputs.sheet.length === 1 ? "item" : "items"}. A new one takes its place.` } : {}), add: { label: "Add a source" } };
}

/** The plan as the owner reads it: the fee, the next charge, the card, and what can be done now. */
export function planView({ client, sub = null, card = null, now = new Date() }) {
  if (!client) return null;
  // what this client is charged: the subscription's own price, else the fee on their row; never a figure from the code
  const cents = sub?.items?.data?.[0]?.price?.unit_amount;
  const usd = Number.isFinite(cents) ? cents / 100 : Number(client.monthly_fee_usd) || null;
  const fee = usd ? `${dollars(usd)} a month` : "Billed monthly";
  const at = (unix) => (unix ? said(new Date(unix * 1000).toISOString()) : null);
  let state, next;
  if (client.status === "churned" || sub?.status === "canceled") { state = "ended"; next = "Cancelled. Nothing more is charged."; }
  else if (!client.stripe_subscription_id) { state = "ended"; next = "No plan is running. Nothing is charged."; }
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
  const { data: client, error } = await db.from("clients").select("id, plan, status, monthly_fee_usd, stripe_customer_id, stripe_subscription_id").eq("id", clientId).maybeSingle();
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
