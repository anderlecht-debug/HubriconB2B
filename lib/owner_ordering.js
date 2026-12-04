/**
 * Turning the ordering page on, and the buyers' links (docs/build/SPEC.md section 11, "What the page needs before
 * it is switched on", task 11c). The owner turns ordering on from The Wiring in one screen: the delivery days,
 * the cut-off, the phone number buyers call, and any items to hide. Until then no link is created. Then each
 * buyer's link is shared from the owner's own phone and can be revoked, and an item can be marked out of stock
 * with one tap. Orders export as a file an accounting system can import.
 *
 *   orderingView({ setup, inputs })                     -> what The Wiring's ORDERING PAGE panel draws
 *   readOrderingSettings(sent, products)                -> { settings } or { say }
 *   orderingAnswer({ store, clientId, body, setup, inputs, env, now })  -> { status, body }
 *   ordersCsv(rows)                                     -> the orders placed on the page, as invoice lines in a .csv
 *
 * Settings live in the client's setup (setup.ordering, lib/ordering.js), with setup.phone and an ordering_page
 * connection, which grows the ORDERING PAGE root on the tree (lib/tree_data.js).
 */
import { orderToken, orderUrl } from "./order_link.js";
import { siteBase } from "./checkout.js";
import { USUAL_DAYS, pageOrdersOf } from "./ordering.js";

const DAY = 86400000;
const dayNo = (iso) => Date.parse(`${iso}T00:00:00Z`) / DAY;
export const WEEKDAYS = [[1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"], [6, "Sat"], [7, "Sun"]];
const DEFAULTS = { days: [1, 2, 3, 4, 5], cutoff: "14:00" };
const localDate = (now, timeZone) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

/** The products and accounts of the last six months of invoices (orders placed on the page included). */
function catalog(rows = []) {
  const end = rows.reduce((m, r) => (r.when > m ? r.when : m), "");
  const recent = rows.filter((r) => end && dayNo(end) - dayNo(r.when) < USUAL_DAYS);
  const products = new Map();
  for (const r of recent) products.set(r.code ?? r.what, r.what);
  return {
    products: [...products].map(([item, name]) => ({ item, name })).sort((a, b) => a.name.localeCompare(b.name)),
    accounts: [...new Set(rows.map((r) => r.who))].sort((a, b) => a.localeCompare(b)),
  };
}

/** "Mon and Thu", "Mon to Fri", "Mon, Wed and Fri". */
export function daysSaid(days) {
  const d = [...new Set(days)].sort((a, b) => a - b);
  const name = (n) => WEEKDAYS[n - 1][1];
  if (d.length > 2 && d.every((x, i) => i === 0 || x === d[i - 1] + 1)) return `${name(d[0])} to ${name(d.at(-1))}`;
  return d.length === 1 ? name(d[0]) : `${d.slice(0, -1).map(name).join(", ")} and ${name(d.at(-1))}`;
}
const timeSaid = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };

export function orderingView({ setup = {}, inputs = null } = {}) {
  const o = setup.ordering ?? {};
  const { products, accounts } = catalog(inputs?.rows ?? []);
  const on = Boolean(o.since);
  const days = o.days ?? DEFAULTS.days, cutoff = o.cutoff ?? DEFAULTS.cutoff;
  return {
    on, since: o.since ?? null, days, cutoff, phone: setup.phone ?? "",
    said: on ? `Delivering ${daysSaid(days)}. Orders in by ${timeSaid(cutoff)} go on the next delivery day from tomorrow.` : "No buyer link exists until you turn it on.",
    products: products.map((p) => ({ ...p, hidden: (o.hidden ?? []).includes(p.item), out: (o.out ?? []).includes(p.item) })),
    buyers: accounts.map((a) => ({ account: a, live: Boolean(o.buyers?.[a] && !o.buyers[a].revoked), revoked: Boolean(o.buyers?.[a]?.revoked) })),
    orders: pageOrdersOf(inputs?.rows ?? []).length,
  };
}

export function readOrderingSettings(sent = {}, products = []) {
  const days = [...new Set((Array.isArray(sent.days) ? sent.days : []).map(Number))].filter((d) => Number.isInteger(d) && d >= 1 && d <= 7).sort((a, b) => a - b);
  if (!days.length) return { say: "Pick at least one delivery day." };
  const cutoff = String(sent.cutoff ?? "");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(cutoff)) return { say: "Give the cut-off as a time, like 14:00." };
  const phone = String(sent.phone ?? "").trim();
  if (phone.replace(/\D/g, "").length < 10 || phone.length > 30) return { say: "Give the phone number your buyers call, with its area code." };
  const known = new Set(products.map((p) => p.item));
  const hidden = [...new Set((Array.isArray(sent.hidden) ? sent.hidden : []).map(String))].filter((i) => known.has(i));
  return { settings: { days, cutoff, phone, hidden } };
}

const json = (status, body) => ({ status, body });

export async function orderingAnswer({ store, clientId, body, setup = {}, inputs = null, env = {}, now = new Date() }) {
  const at = now.toISOString();
  const timeZone = setup.time_zone ?? setup.timezone ?? "America/Chicago";
  const o = setup.ordering ?? {};
  const { products, accounts } = catalog(inputs?.rows ?? []);
  const save = async (next, what, detail) => {
    await store.putInput(clientId, "setup", { rows: next, at });
    await store.log({ client_id: clientId, at, trigger: "owner", what, detail });
  };
  const business = setup.business ?? "";

  if (body.do === "on") {
    if (!inputs?.rows?.length) return json(422, { say: "Send your invoice export first: the page is built from it." });
    const r = readOrderingSettings(body, products);
    if (r.say) return json(422, { say: r.say });
    const since = o.since ?? localDate(now, timeZone);
    const connections = (setup.connections ?? []).some((c) => c.kind === "ordering_page")
      ? setup.connections : [...(setup.connections ?? []), { kind: "ordering_page", since }];
    const next = { ...setup, phone: r.settings.phone, connections,
      ordering: { ...o, since, days: r.settings.days, cutoff: r.settings.cutoff, hidden: r.settings.hidden, out: o.out ?? [], buyers: o.buyers ?? {} } };
    await save(next, o.since ? "ordering_changed" : "ordering_on", { days: r.settings.days, cutoff: r.settings.cutoff, hidden: r.settings.hidden.length });
    return json(200, { said: o.since ? "Saved. Your buyers' pages follow it now." : "Your ordering page is on. Share each buyer's link from here." });
  }
  if (!o.since) return json(409, { say: "Turn your ordering page on first." });
  const account = typeof body.account === "string" ? body.account.slice(0, 200) : "";

  if (body.do === "link") {
    if (!accounts.includes(account)) return json(404, { say: "I can't find that account in your invoices." });
    if (!env.ORDER_LINK_SECRET) return json(503, { say: "Buyer links aren't switched on here yet. Hagen will tell you when they are." });
    const b = o.buyers?.[account];
    let v = b?.v ?? 1;
    if (!b || b.revoked) {
      v = b ? b.v + 1 : 1;
      await save({ ...setup, ordering: { ...o, buyers: { ...(o.buyers ?? {}), [account]: { v, since: at } } } }, "ordering_link", { account, v });
    }
    const url = orderUrl(siteBase(env), orderToken(env.ORDER_LINK_SECRET, { clientId, account, v, business, phone: setup.phone ?? "" }));
    return json(200, { link: { account, url, text: `Hi, it's ${business || "us"}. You can order from us here any time, in two taps: ${url}` } });
  }
  if (body.do === "revoke") {
    const b = o.buyers?.[account];
    if (!b || b.revoked) return json(200, { said: `${account} has no live link.` });
    await save({ ...setup, ordering: { ...o, buyers: { ...o.buyers, [account]: { ...b, revoked: true, revoked_at: at } } } }, "ordering_revoked", { account });
    return json(200, { said: `${account}'s link no longer opens. Share a new one when you're ready.` });
  }
  if (body.do === "out") {
    const item = String(body.item ?? "");
    if (!products.some((p) => p.item === item)) return json(404, { say: "I can't find that item." });
    const out = new Set(o.out ?? []);
    if (body.out) out.add(item); else out.delete(item);
    await save({ ...setup, ordering: { ...o, out: [...out] } }, "ordering_stock", { item, out: Boolean(body.out) });
    const name = products.find((p) => p.item === item).name;
    return json(200, { said: body.out ? `${name} is marked out of stock and stops showing.` : `${name} shows again.` });
  }
  return json(400, { say: "Not here." });
}

const cell = (v) => {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;   // a buyer's note never runs as a spreadsheet formula
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** The orders placed on the ordering page, one invoice line a row, in the columns invoicing software imports. */
export function ordersCsv(rows = []) {
  const head = ["Invoice No", "Invoice Date", "Customer", "Product Code", "Product", "Qty", "Unit Price", "Line Amount", "Delivery Date", "Note"];
  const lines = rows.filter((r) => r.source === "ordering_page").sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
    .map((r) => [r.invoice, r.when, r.who, r.code ?? "", r.what, r.qty, (r.unitCents / 100).toFixed(2), (r.cents / 100).toFixed(2), r.delivery ?? "", r.note ?? ""].map(cell).join(","));
  return [head.join(","), ...lines].join("\r\n") + "\r\n";
}
