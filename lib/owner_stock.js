/**
 * Today's stock card (docs/build/STOCK.md, "Where it shows"): the stock reading of lib/stock.js put in the owner's words.
 *
 *   stockView({ inputs })  -> null, or one of
 *     { state: "low", from, items: [{ what, days, out, arrives, supplier }], more, orders: [{ supplier, arrives, lines, text }] }
 *     { state: "fine", from, items: [] }
 *     { state: "count", selling: [{ what, aWeek, said }] }   (no stock count yet: what's selling, and the count to send)
 *
 * The owner's screens never say "run" or "runs" (lib/owner.js NEVER_SAY), so a product is "out around" a day. A day
 * out is an estimate at the product's recent pace, and the card says it starts from the owner's own count. Pure.
 */
import { AMOUNTS } from "./order_amounts.js";
import { draftText, OLD_DAYS, stockOf, trendSaid } from "./stock.js";
import { lastDay } from "./last_day.js";

const said = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
const short = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
/** A supplier as the bills write it ("LONE STAR OILS") in the case a person writes it ("Lone Star Oils"). */
export const nameOf = (s) => String(s ?? "").toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(And|Of|The)\b/g, (m) => m.toLowerCase()).replace(/^./, (m) => m.toUpperCase());

export function stockView({ inputs = null, business = "" } = {}) {
  if (!inputs?.rows?.length) return null;
  // no amounts are given (lib/order_amounts.js): the card names what is low and writes no order
  const bare = AMOUNTS.on ? {} : { bare: true };
  const s = stockOf(inputs, { asOf: lastDay(inputs.rows, inputs.today) });
  if (!s.products.length) return null;
  const counted = s.products.map((p) => p.countDay).filter(Boolean).sort().at(-1) ?? null;
  const paceDays = Math.max(...s.products.map((p) => p.paceDays ?? 112));
  const pace = paceDays >= 112 ? "the last 16 weeks" : paceDays >= 14 ? `the ${Math.floor(paceDays / 7)} weeks your invoices cover` : `the ${paceDays} day${paceDays === 1 ? "" : "s"} your invoices cover`;
  // A lead time the owner typed is an assumption, with no spread in it; the card says whose number it is.
  const told = [...new Map(s.low.filter((l) => !l.measured).map((l) => [l.supplier, l])).values()]
    .map((l) => ` ${nameOf(l.supplier)}'s ${Math.round(l.leadDays)} days to arrive is the time you told me, not yet measured: send its purchase orders and I'll measure it.`).join("");
  const from = counted ? `From your count on ${short(counted)}, plus what came in and went out since. An estimate at each item's pace over ${pace}.${told}` : null;
  // sales too old to order from: what looked low is named, with no day it runs out and no number to order
  const lag = Math.round((Date.parse(s.now) - Date.parse(s.asOf)) / 86400000);
  if (counted && lag > OLD_DAYS) return { state: "old", ...bare, said: `Your newest sales are ${lag} days old, too old to ${AMOUNTS.on ? "order from" : "say what is running low"}.`, since: short(s.asOf), items: s.low.slice(0, 6).map((l) => ({ what: l.who })), more: Math.max(0, s.low.length - 6) };
  // one whose box size nobody has said may not be low at all: This week's orders asks for it
  const low = s.low.filter((l) => !l.unknown);
  if (low.length) {
    const items = low.slice(0, 3).map((l) => ({ what: l.who, days: Math.round(l.coverDays), out: said(l.runsOut), arrives: said(l.arrives), supplier: nameOf(l.supplier), short: l.short,
      late: Math.round((Date.parse(l.arrives) - Date.parse(l.runsOut)) / 86400000) }));
    const orders = s.drafts.map((d) => ({ supplier: nameOf(d.supplier), arrives: said(d.arrives), lines: d.lines.map((l) => ({ what: l.what, qty: l.qty, ...(l.check ? { check: l.check } : l.about ? { about: l.about } : {}) })),
      text: draftText({ ...d, supplier: nameOf(d.supplier) }, { business: business || "We" }) }));
    return { state: "low", from, items, more: low.length - items.length, orders, ...bare };
  }
  // "Everything you counted lasts" is said only when every counted item that sells by the unit was read against a
  // lead time. A counted item with no lead time (no purchase orders, none quoted) could be at zero: say nothing.
  const unread = s.products.filter((p) => p.countDay && p.unit === "units" && p.perDay > 0 && p.reorder == null);
  // nor where one is out before an order made today would arrive, whatever is on its way, or its number rests on a guess
  const risky = s.products.some((p) => p.check || (p.perDay > 0 && p.dry && Date.parse(p.dry) < Date.parse(s.now) + p.leadDays * 86400000));
  if (counted) return unread.length || risky ? null : { state: "fine", from, items: [] };
  const units = s.products.filter((p) => p.unit === "units");
  const moving = units.filter((p) => p.trend !== "steady");
  const selling = [...moving, ...units.filter((p) => p.trend === "steady")].slice(0, 3)
    .map((p) => ({ what: p.what, aWeek: Math.round(p.perWeek), said: trendSaid(p) }));
  return { state: "count", selling, ...bare };
}
