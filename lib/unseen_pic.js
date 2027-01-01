/**
 * The picture beside each thing the owner's books don't say (lib/unseen.js), made of their own lines and nothing else.
 *
 * Hagen, 2026-12-22, of that screen in words alone: "it's still missing imagery. It's just all words, I can imagine being a
 * manufacturing founder and reading this stuff after spending $2,500 and be like, what the hell is this?" So a picture
 * carries the point and the words only name it. No stock photo and no drawing of a factory: the picture is the evidence.
 *
 *   picOf(key, row, inputs, asOf)   -> the picture's figures, or null where the lines can't carry one:
 *     { form: "wait", usual or longest, since, item }     how many days they usually go between orders (or the longest they had gone, where
 *                                              there is no steady pace), and how many it has been this time
 *     { form: "apart", cost, price, item }     how far their cost and this customer's price each moved in a year, in percent
 *     { form: "rise", then, now, item }        what the last bill charges, and the price before it, in cents
 *   drawPic(pic)                    -> its HTML: two names, two numbers, and a short bar beside each
 *   twoBars([[name, said, size], ...])   -> the same drawing from any two figures
 *
 * Two short bars and no more. A dot for every order was drawn first, and Hagen said the same day: "The dots. That's just
 * not, it's too much." Then bars and lines the width of the page: "the spacing is just off."
 *
 * Pure: no clock, no storage, no network.
 */
import { itemSaid } from "./attack.js";
import { inOnes } from "./came.js";
import { isBought } from "./orders.js";
import { habitIn } from "./rhythm.js";
import { centsEach, priceSaid } from "./unit_cost.js";

const DAY = 86400000;
const no = (iso) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / DAY), iso = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const middle = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
const days = (rows) => [...new Set(rows.filter(isBought).map((r) => r.when))].sort();
const gapOf = (ds) => middle(ds.slice(-10).slice(1).map((d, i, a) => no(d) - no(i ? a[i - 1] : ds.slice(-10)[0])));

/** The usual gap the row's own words say, or the longest where they say that, so the picture and the words never differ by a day; else worked out from the days. */
const held = (row, ds) => { const h = habitIn(row.says); return h.usual || h.longest ? h : { usual: gapOf(ds), longest: null }; };

function wait(row, inputs, asOf, item) {
  let mine = inputs.rows.filter((r) => r.who === row.who && r.when <= asOf), said = null;
  if (item) {
    const at = new Set(row.lines ?? []), one = mine.find((r) => at.has(r.line));
    if (!one) return null;
    mine = mine.filter((r) => (r.code ?? r.what) === (one.code ?? one.what)); said = itemSaid(inputs.rows)(one.what);
  }
  const ds = days(mine), h = held(row, ds), gap = Math.round(h.usual ?? h.longest ?? 0), since = ds.length ? no(asOf) - no(ds.at(-1)) : 0;
  // drawn only where it shows what the words say: longer than they ever usually go
  return ds.length >= 3 && gap > 0 && since > gap ? { form: "wait", ...(said ? { item: said } : {}), ...(h.usual ? { usual: gap } : { longest: gap }), since } : null;
}

/** What a price or a cost stood at on each day it was seen, the last of the day. */
const seen = (rows) => [...new Map(rows.filter((r) => centsEach(r) > 0 && !r.credit).sort((a, b) => a.when.localeCompare(b.when)).map((r) => [r.when, centsEach(r)]))];
const pct = (now, then) => Math.round((now / then - 1) * 1000) / 10;

/** A price or a percent as the row's own words say it: the picture shows those, so the two never differ. */
const inWords = (row, re) => { const m = String(row.says).match(re); return m && m.slice(1).map((v) => (/^[\d,.]+$/.test(v) ? Number(v.replace(/,/g, "")) : v)); };

/** For the item they buy most of: how far the owner's cost of it moved in a year, and how far this customer's price did. */
function apart(row, inputs, asOf) {
  const said = inWords(row, / has paid \$[\d,.]+ for (.+?) since .+? your cost of it rose (\d+)% since then/);
  if (said) return { form: "apart", item: String(said[0]), cost: said[1], price: 0 };
  const at = new Set(row.lines ?? []), from = iso(no(asOf) - 365), spent = new Map();
  for (const r of inputs.rows) if (r.who === row.who && at.has(r.line) && r.code) spent.set(r.code, (spent.get(r.code) ?? 0) + r.cents);
  for (const [code] of [...spent].sort((a, b) => b[1] - a[1])) {
    const [cost, price] = [inputs.bills ?? [], inputs.rows.filter((r) => r.who === row.who && isBought(r))].map((rows) => {
      const pts = seen(rows.filter((r) => r.code === code && r.when <= asOf)), base = (pts.findLast(([d]) => d <= from) ?? pts[0])?.[1];
      return base ? pct(pts.at(-1)[1], base) : null;
    });
    // drawn only where it shows what the words say: the cost up, and their price where it was
    if (cost >= 1 && price !== null && price <= 0.5) return { form: "apart", item: itemSaid(inputs.rows)(inputs.rows.find((r) => r.code === code).what), cost, price };
  }
  return null;
}

function rise(row, inputs, asOf) {
  // by the supplier and the item it names, never by line number: this row's lines are now in the bills and now in the
  // sales, and the same number is another item's in the other file
  const from = iso(no(asOf) - 365), [, what] = String(row.who).split(" · "), whose = row.at?.name;
  const one = whose && what && (inputs.bills ?? []).find((b) => b.supplier === whose && b.what === what && b.code);
  if (!one) return null;
  const pts = seen(inputs.bills.filter((b) => b.code === one.code && b.supplier === one.supplier && b.when <= asOf && b.when >= from)), now = pts.at(-1)?.[1];
  const then = pts.findLast(([, c]) => c !== now)?.[1], said = inWords(row, /\$([\d,.]+) then, \$([\d,.]+) now/);
  if (said) return { form: "rise", item: itemSaid(inputs.bills)(one.what), then: said[0] * 100, now: said[1] * 100 };
  return then && now > then ? { form: "rise", item: itemSaid(inputs.bills)(one.what), then, now } : null;
}

export function picOf(key, row, inputs, asOf) {
  if (!row || !inputs?.rows?.length || !asOf) return null;
  // a box's price is never drawn as the price of one
  if (key === "price" || key === "supplier") inputs = { ...inputs, ...inOnes(inputs) };
  return key === "dropped" ? wait(row, inputs, asOf, true) : key === "late" ? wait(row, inputs, asOf, false) : key === "price" ? apart(row, inputs, asOf) : key === "supplier" ? rise(row, inputs, asOf) : null;
}

const count = (n) => `${n} ${n === 1 ? "day" : "days"}`, each = (c) => priceSaid(c / 100), moved = (v) => `${v > 0 ? "+" : ""}${v}%`;
/** Two figures, each [its name, as said, its size]; the second is what is going on now. */
const FIGURES = {
  wait: (p) => [p.usual ? ["Usually every", count(p.usual), p.usual] : ["The longest before", count(p.longest), p.longest], ["This time", count(p.since), p.since]],
  apart: (p) => [["Their price", moved(p.price), Math.max(0, p.price)], ["Your cost", moved(p.cost), p.cost]],
  rise: (p) => [["Was", each(p.then), p.then], ["Now", each(p.now), p.now]],
};
export const drawPic = (p) => (p ? twoBars(FIGURES[p.form](p)) : "");
export function twoBars(two) {
  const most = Math.max(...two.map(([, , n]) => n));
  if (!(most > 0)) return "";
  return `<dl class="up">${two.map(([name, said, n], i) => `<div><dt>${esc(name)}</dt><dd class="up-v">${esc(said)}</dd><dd aria-hidden="true"><i class="${i ? "is-now" : ""}" style="width:${Math.round((n / most) * 1000) / 10}%"></i></dd></div>`).join("")}</dl>`;
}
