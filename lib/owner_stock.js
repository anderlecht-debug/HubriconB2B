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
import { draftText, stock, trendSaid } from "./stock.js";

const said = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
const short = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
/** A supplier as the bills write it ("LONE STAR OILS") in the case a person writes it ("Lone Star Oils"). */
export const nameOf = (s) => String(s ?? "").toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(And|Of|The)\b/g, (m) => m.toLowerCase()).replace(/^./, (m) => m.toUpperCase());

export function stockView({ inputs = null, business = "" } = {}) {
  if (!inputs?.rows?.length) return null;
  const s = stock({ rows: inputs.rows, bills: inputs.bills, sheet: inputs.sheet, pos: inputs.pos });
  if (!s.products.length) return null;
  const counted = s.products.map((p) => p.countDay).filter(Boolean).sort().at(-1) ?? null;
  const from = counted ? `From your count on ${short(counted)}, plus what came in and went out since. An estimate at each item's pace over the last 16 weeks.` : null;
  if (s.low.length) {
    const items = s.low.slice(0, 3).map((l) => ({ what: l.who, days: Math.round(l.coverDays), out: said(l.runsOut), arrives: said(l.arrives), supplier: nameOf(l.supplier), short: l.short,
      late: Math.round((Date.parse(l.arrives) - Date.parse(l.runsOut)) / 86400000) }));
    const orders = s.drafts.map((d) => ({ supplier: nameOf(d.supplier), arrives: said(d.arrives), lines: d.lines.map((l) => ({ what: l.what, qty: l.qty })),
      text: draftText({ ...d, supplier: nameOf(d.supplier) }, { business: business || "We" }) }));
    return { state: "low", from, items, more: s.low.length - items.length, orders };
  }
  if (counted) return { state: "fine", from, items: [] };
  const units = s.products.filter((p) => p.unit === "units");
  const moving = units.filter((p) => p.trend !== "steady");
  const selling = [...moving, ...units.filter((p) => p.trend === "steady")].slice(0, 3)
    .map((p) => ({ what: p.what, aWeek: Math.round(p.perWeek), said: trendSaid(p) }));
  return { state: "count", selling };
}
