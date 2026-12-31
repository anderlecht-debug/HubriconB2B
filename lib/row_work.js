/**
 * The work on one row of a piece of software (docs/build/BUILD.md, "Working on it"): the action the thing on it really has on the map
 * (lib/ontology.js ACTIONS), asked for in as few boxes as it takes, kept with who and when, and taken back with one press.
 *
 *   rowWork(own, on, { ont, seat, href, at })   { label, hint, fields: [{ name, label, type, value, options }] }, { label, href }, or null
 *        on: { kind, key }, the thing the row is of; at: the row's own figures, { [column]: value }
 *   workDone(setup, list, on)               what was done on that row from this list: { id, said }, or null
 *   rowAnswer(inputs, asked, { day, at, seat, me })
 *        asked: { do: "row", list, kind, key, args } or { do: "unrow", id }  -> { setup, logs, said } or { say, field }
 *   changesBetween(before, after), undone(setup, changes)     what one action wrote in the setup, and the setup with it taken out again
 *
 * Nothing is sent and nothing in their accounting moves: the label and the answer say what was kept and where it is used.
 * Pure: no clock, no storage, no network.
 */
import { readPrice } from "./price_box.js";
import { ACTIONS, fold, mayTake } from "./ontology.js";
import { namedLists } from "./own.js";
import { WRITE, actAnswer } from "./owner_business.js";

const MOST = 400;
const money = (v) => `$${Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const objects = (xs) => (Array.isArray(xs) ? xs.filter((x) => x && typeof x === "object") : []);
const same = (a, b) => fold(a) === fold(b);

/** Which action a list's rows ask for. A list not here takes the one its kind of thing has. */
const BY_RECIPE = { supplier_rises: "price", cost_up_price_not: "price", margin_fell: "price", late_invoices: "statement", slow_payers: "statement", item_lapsed: "quote", gone_quiet: "heard", ordering_less: "heard", never_bought: "heard", prices_behind: "agreed", never_arrived: "order", price_slips: "agreed" };
const BY_KIND = { quote: "won", job: "job", purchase_order: "order" };
const ACT = { price: "set_price", agreed: "set_agreed_price", heard: "heard_from", order: "mark_order", won: "mark_quote", job: "finish_job" };

/** What a row of this list asks for: price, agreed, heard, statement, quote, order, won, job, or null. Today draws its own pane for some (lib/today_lists.js). */
export const asksFor = (own, on) => BY_RECIPE[own.recipe] ?? BY_KIND[on?.kind] ?? null;
const middle = (xs) => { const a = [...xs].sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : null; };
const NEAR = 90;
/**
 * The price that keeps the margin they had before the cost went up, from their own invoices: what most lines were charged at in the
 * 90 days before the last bill at the old cost, moved by as much as the cost has. { keep, was, then } or null where there is nothing to go by.
 */
export function keepsMargin(ont, x, then) {
  const cost = x.last_cost_usd;
  if (!(then > 0) || !(cost > then)) return null;
  const old = ont.linked(x, "bill_item").filter((b) => b.unit_cost_usd > 0 && b.unit_cost_usd <= then * 1.0001).map((b) => b.date).filter(Boolean).sort(), at = old.at(-1) ?? null, from = at && new Date(Date.parse(`${at}T00:00:00Z`) - NEAR * 86400000).toISOString().slice(0, 10);
  const was = !at ? null : middle(ont.linked(x, "line_item").filter((l) => l.unit_price_usd > 0 && l.date <= at && l.date > from).map((l) => l.unit_price_usd));
  return was > then ? { was, then, keep: Math.ceil(Math.round((was * cost * 1e4) / then) / 100) / 100 } : null;
}

export function rowWork(own, on, { ont, seat, href, at = {} }) {
  const x = on?.key ? ont.get(on.kind, on.key) : null, what = asksFor(own, on);
  if (!x || !what) return null;
  const act = ACT[what];
  if (act && !mayTake(seat.role, act)) return null;
  if (what === "price") {
    if (on.kind !== "item") return null;
const sell = x.list_price_usd ?? x.last_price_usd ?? null, both = seat.costs && seat.prices, cost = both ? x.last_cost_usd ?? null : null, k = both ? keepsMargin(ont, x, at.cost_then) : null;
    return { label: "Set my price", sell, cost, hint: k ? `You charged ${money(k.was)} when it cost ${money(k.then)}. ${money(k.keep)} keeps the same margin at ${money(cost)}.` : cost ? `It costs you ${money(cost)} now.` : "", fields: [{ name: "unit_price_usd", label: "My new price", type: "money", value: k ? k.keep.toFixed(2) : sell ? sell.toFixed(2) : "" }] };
  }
  if (what === "agreed") {
    if (on.kind !== "price" || !x.account || !x.item) return null;
    return { label: "Set their price", hint: `${x.account} pays ${money(x.unit_price_usd)} for it now. Your quotes to them will use the new one.`, fields: [{ name: "unit_price_usd", label: "Their price from today", type: "money", value: "" }] };
  }
  const account = on.kind === "customer" ? on.key : x.account ? ont.things("customer").find((c) => same(c.account, x.account))?._key : null;
  if (what === "statement") return account ? { label: "Get their statement", href: href({ thing: "customer", key: account, doc: "statement" }) } : null;
  if (what === "quote") return account ? { label: "Write them a quote", href: href({ thing: "customer", key: account, doc: WRITE }) } : null;
  if (what === "heard") return account ? { label: "What they said", hint: "Kept on their page, with the day you asked.", fields: [{ name: "said", label: "What did they say?", type: "text", value: "" }, { name: "until", label: "Look again on", type: "date", value: "", may: true }] } : null;
  if (ACTIONS[act].guard?.(x)) return null;
  if (what === "order") return { label: "What came of it", hint: "Your stock and this week's order will know.", fields: [{ name: "did", label: "This order", type: "pick", value: "it came", options: [["it came", "Came"], ["still coming", "Is still coming"], ["canceled", "Was canceled"]] }, { name: "day", label: "Coming on", type: "date", value: "", may: true }] };
  if (what === "won") return { label: "Won or lost", hint: "", fields: [{ name: "status", label: "This quote was", type: "pick", value: "won", options: [["won", "Won"], ["lost", "Lost"]] }] };
  return { label: "Mark it done", hint: "", fields: [] };
}

/** What the boxes come to as the action on the map, with what only the row knows filled in. */
function actOf(own, on, args, ont, day) {
  const what = BY_RECIPE[own.recipe] ?? BY_KIND[on.kind], x = ont.get(on.kind, on.key), name = ACT[what];
  if (what === "agreed") return { name, kind: "customer", key: ont.things("customer").find((c) => same(c.account, x.account))?._key ?? "", args: { item: x.code ?? x.item, unit_price_usd: args.unit_price_usd, from: day } };
  if (what === "heard") return { name, kind: "customer", key: on.key, args: { about: "an order", said: args.said, until: args.until } };
  return { name, kind: on.kind, key: on.key, args: { ...args, ...(what === "won" ? { decided: day } : what === "job" ? { done: day } : {}) } };
}
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trim()}…` : s);
const SAID = { price: (a) => `My price is ${money(a.unit_price_usd)}`, agreed: (a) => `Their price is ${money(a.unit_price_usd)}`, heard: (a) => `They said: ${cut(String(a.said), 60)}`, order: (a) => ({ "it came": "It came", "still coming": "Still coming", canceled: "Canceled" }[a.did] ?? "Kept"), won: (a) => (a.status === "won" ? "Won" : "Lost"), job: () => "Done" };

export const workDone = (setup, list, on) => objects(setup?.row_work).find((e) => same(e.list, list) && e.kind === on?.kind && e.key === on?.key) ?? null;

const J = JSON.stringify;
/** What an action wrote: for each kept list it touched, what is there now that was not, and what is gone. */
export function changesBetween(before, after) {
  const out = [], at = (path, was, is) => { const a = Array.isArray(was) ? was : [], b = Array.isArray(is) ? is : [], A = new Set(a.map(J)), B = new Set(b.map(J)); const put = b.filter((x) => !A.has(J(x))), gone = a.filter((x) => !B.has(J(x))); if (put.length || gone.length) out.push({ path, put, gone }); };
  for (const k of ["edits", "order_marks"]) at([k], before?.[k], after?.[k]);
  for (const k of Object.keys(after?.entered ?? {})) at(["entered", k], before?.entered?.[k], after.entered[k]);
  return out;
}
export function undone(setup, changes) {
  let s = setup;
  for (const { path: [k, sub], put, gone } of changes) {
    const off = new Set(put.map(J)), now = (sub ? s[k]?.[sub] : s[k]) ?? [], back = [...now.filter((x) => !off.has(J(x))), ...gone.filter((g) => !now.some((x) => J(x) === J(g)))];
    s = sub ? { ...s, [k]: { ...s[k], [sub]: back } } : { ...s, [k]: back };
  }
  return s;
}

export function rowAnswer(inputs, asked, { day, at, seat, me, ont }) {
  const setup = inputs.setup ?? {}, kept = objects(setup.row_work);
  if (asked.do === "unrow") {
    const e = kept.find((x) => x.id === asked.id);
    if (!e) return { say: "That one was taken back already." };
    return { setup: { ...undone(setup, objects(e.changes)), row_work: kept.filter((x) => x !== e) }, logs: [{ what: "row_undone", detail: { list: e.list, kind: e.kind, key: e.key, act: e.act } }], said: "Taken back." };
  }
  const own = namedLists(inputs.own).find((o) => same(o.name, asked.list)), on = { kind: String(asked.kind ?? ""), key: String(asked.key ?? "").slice(0, 300) };
  if (!own) return { say: "Turn it on first. Then this is kept." };
  const w = Object.hasOwn(ont.kinds, on.kind) ? rowWork(own, on, { ont, seat, href: () => "#" }) : null;
  if (!w?.fields) return { say: "That one isn't on your map any more." };
  const args = Object.fromEntries(w.fields.map((f) => [f.name, String(asked.args?.[f.name] ?? "").trim().slice(0, 300)]));
  if (Object.hasOwn(args, "unit_price_usd")) { const x = ont.get(on.kind, on.key), r = readPrice(args.unit_price_usd, x?.last_price_usd ?? x?.unit_price_usd ?? null); if (r.say) return { say: r.say, field: "unit_price_usd" }; args.unit_price_usd = String(r.price); }
  const act = actOf(own, on, args, ont, day), r = actAnswer(inputs, act, { day, at, seat, me });
  if (r.say) return { say: r.say, field: r.field };
  const what = Object.keys(ACT).find((k) => ACT[k] === act.name), was = workDone(setup, own.name, on), entry = { id: `w${1 + Math.max(0, ...kept.map((x) => Number(String(x.id).slice(1)) || 0))}`, list: own.name, ...on, act: act.name, said: SAID[what](args), by: me.id, at, changes: changesBetween(setup, r.setup) };
  return { setup: { ...r.setup, row_work: [...kept.filter((x) => x !== was), entry].slice(-MOST) }, logs: [r.log], said: `${r.said ?? entry.said}` };
}
