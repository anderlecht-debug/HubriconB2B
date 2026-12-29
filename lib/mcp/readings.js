/**
 * The connector's `readings`: what Hubris reads in the owner's files, picked with a `which` list:
 *
 *   gaps    what is wrong today: who is behind on paying, who went quiet or stopped buying an item, costs that rose past
 *           prices, orders that never came, lines that look wrong. Then what can't be told from the files sent.
 *   stock   what each item sells and to whom, what's running low, supplier lead times, a draft order per supplier where amounts are given (lib/order_amounts.js)
 *
 * gaps are lib/gaps_now.js gapsNow, the one list the owner's map, setup and Today draw, in the same words, and stock is
 * lib/stock.js, which Today's stock card draws. So an answer here can't contradict the screen (lib/mcp/readings.test.mjs).
 * Until 2026-12-29 this had slipping, lapsed, stale_prices, slow_payers and account, worked out by lib/agent.js on
 * rules of its own: one said every account pays as usual while the screen said a customer was behind. One customer in
 * full is `objects` with its key: the map again.
 *
 * as_of reads every reading as the files stood at the end of a day (lib/model.js cutAt): "YYYY-MM-DD" or "N days ago",
 * from the invoices' last day. No row or paid date after it is read.
 *
 * Nothing here writes, sends or charges: a draft order is text for the owner to send.
 */
import { gapsNow } from "../gaps_now.js";
import { ontologyOf } from "../ontology.js";
import { boxesSaid } from "../units.js";
import { AMOUNTS } from "../order_amounts.js";
import { draftText, leadSaid, OLD_DAYS, stockOf, trendSaid } from "../stock.js";
import { ToolError } from "./protocol.js";
import { hubrisOf } from "./data.js";
import { day, dollars, join, table, usd } from "./report.js";
import { cited, whereSaid } from "../cite.js";
import { asOfFrom, cutAt } from "../model.js";

export const WHICH = ["gaps", "stock"];
const DAY_ASKED = /^(?:\d{4}-\d{2}-\d{2}|\d{1,4} days? ago)$/i;
/** The most rows each reading shows (gaps, products) unless `limit` asks for more, up to MAX_LIMIT;
 *  the text says how many more there are. An assistant reads every row it is sent, on the owner's own plan (2026-12-12). */
export const DEFAULT_LIMIT = 10;
export const MAX_LIMIT = 200;
const moreSaid = (n, what) => (n > 0 ? `${n} more ${what}: raise limit (up to ${MAX_LIMIT}) to see them.` : "");


/** What a find rests on: its lines, in the file or table each is in, and any other file it rests on (lib/cite.js). */
const citedOf = (ev, inputs) => ({ ...cited(ev, inputs), ...(ev?.also?.length ? { also: ev.also.map((a) => cited(a, inputs)) } : {}) });
/** Where the owner finds a row: "lines 4, 9 and 3 more of henderson-invoices.csv", and any other file it rests on. */
const whereIs = (c) => [c, ...(c.also ?? [])].map((x) => whereSaid(x)).filter(Boolean).join("; ");

/** What each file not sent leaves untold. An empty list of gaps must never read as word that all is well. */
function untold({ rows, bills, pos }) {
  return [
    !rows.some((r) => r.paid) && "who is behind on paying, which needs an invoice export with the day each invoice was paid",
    !bills?.length && "costs that rose past prices, and what a supplier billed wrong, which need supplier bills with unit costs",
    !pos?.length && "orders that never came, which needs the purchase orders",
  ].filter(Boolean);
}

const SECTIONS = {
  gaps(h, { limit, today }) {
    const all = gapsNow({ inputs: h.inputs, ont: ontologyOf(h.inputs, h.asOf), asOf: h.asOf, today, whole: true }), cant = untold(h.inputs);
    const gaps = all.slice(0, limit).map((g) => ({ title: g.title, says: g.says, what_to_do: g.act, usd: g.worth == null ? null : Math.round(g.worth), usd_is: g.worth == null ? null : g.stake || null, on: g.on ?? null }));
    return { text: join("### What is wrong today, as the owner's own screens say it",
      gaps.length ? table(["Gap", "What Hubris sees", "What to do", "Dollars", "On the map"], gaps.map((g) => [g.title, g.says, g.what_to_do, g.usd == null ? "" : `${usd(g.usd)} ${g.usd_is ?? ""}`.trim(), g.on ? `${g.on.kind}, key ${g.on.key}` : ""]))
        : `Hubris found nothing it can call a gap in these files as of ${day(h.asOf)}. Don't tell the owner that all is well: say what it looked at.`,
      moreSaid(all.length - gaps.length, "gaps"),
      all.left > 0 ? `And ${all.left} smaller ones than these.` : "",
      cant.length ? `Not known from the files sent: ${cant.join("; ")}. The owner sends a file from Settings.` : "",
      "One the owner put away stays out until it is due back. objects, with a gap's kind and key, gives that one in full with the lines it rests on."),
    data: { gaps, more: all.length - gaps.length + Math.max(0, all.left ?? 0), not_known: cant } };
  },
  stock(h, { limit }) {
    const f = h.inputs.files;
    const s = stockOf(h.inputs, { asOf: h.asOf,
      file: h.file, sheetFile: f.sheet ?? "your stock count", posFile: f.pos ?? "your purchase orders" });
    const n = (x) => (x == null ? "" : x.toLocaleString("en-US")), lag = Math.round((Date.parse(s.now) - Date.parse(s.asOf)) / 864e5);
    // a count that may be in cases, and a bill that says no size, leave what is on the shelf not known (lib/stock.js FIRST)
    const unread = (p) => s.came.asks?.has(p.code) || ["unit", "shelf_unit"].includes(p.check?.id);
    const products = s.products.slice(0, limit).map((p) => ({ product: p.what, code: p.code, a_week: Math.round(p.perWeek), unit: p.unit, trend: trendSaid(p) ?? "steady",
      accounts: p.accounts, biggest_buyer: p.top[0] ? { account: p.top[0].who, share_pct: Math.round(p.top[0].share * 100) } : null, supplier: p.supplier,
      on_hand: unread(p) ? null : p.onHand, days_left: p.coverDays == null || unread(p) ? null : Math.round(p.coverDays), running_low: s.came.asks?.has(p.code) ? null : Boolean(p.low) }));
    // every counted item read against how long its supplier takes, and none of them resting on a guess
    const open = s.products.filter((p) => p.check && !p.low).slice(0, limit), sure = !s.products.some((p) => p.countDay && (p.check || p.unit !== "units" || (p.perDay > 0 && (p.reorder == null || (p.dry && Date.parse(p.dry) < Date.parse(s.now) + p.leadDays * 864e5)))));
    const unnamed = s.products.filter((p) => p.low && p.unnamed).slice(0, limit).map((p) => p.what), counted = [...new Set(s.products.map((p) => p.countDay).filter(Boolean))];
    const low = s.low.slice(0, limit).map((l) => ({ product: l.who, supplier: l.supplier, on_hand: l.unknown ? null : l.onHand, on_order: l.unsaid ? null : l.onOrder, days_left: l.unknown ? null : Math.round(l.coverDays),
      lead_days_measured: l.measured, what_hubris_sees: l.detail, move: l.move, label: "Estimate", rule: l.rule, evidence: citedOf(l.evidence, h.inputs) }));
    const drafts = s.drafts.map((d) => ({ supplier: d.supplier, arrives_about: d.arrives, at_last_cost_usd: dollars(d.cents),
      lines: d.lines.map((l) => ({ product: l.what, code: l.code, qty: l.qty, needed: l.need, case_pack: l.casePack, min_order: l.minOrder, in_boxes: l.box ? boxesSaid(l.qty, l.box) : null, check_the_number: l.check ?? null, worth_knowing: l.about ?? null })), text: draftText(d, { business: h.business }) }));
    const draftSaid = (d) => `To ${d.supplier}, arriving about ${day(d.arrives_about)}, ${usd(d.at_last_cost_usd)} at the last cost. `
      + `${d.lines.map((l) => `${l.code ?? l.product}: ${n(l.qty)}${l.in_boxes ? `, which is ${l.in_boxes}` : ""} (${n(l.needed)} needed${l.case_pack ? `, in cases of ${n(l.case_pack)}` : ""}${l.min_order ? `, minimum order ${n(l.min_order)}` : ""})${l.check_the_number ? ` Check this number: ${l.check_the_number}` : l.about ? ` Worth knowing: ${l.about}` : ""}`).join("; ")}.`;
    const leads = s.suppliers.map((t) => ({ supplier: t.supplier, days: t.days == null ? null : Math.round(t.days * 10) / 10, slow_week_days: t.p90 == null ? null : Math.round(t.p90), orders: t.n, measured: t.measured, quoted_days: t.quoted, said: leadSaid(t) }));
    const text = join(
      "### Stock",
      h.inputs.sheet ? `On hand starts from ${f.sheet ?? "your stock count"}${counted.length ? ` (counted ${counted.map((c) => day(c)).join(", ")})` : ""}, plus the supplier bills since, less the invoices since: only as good as that count.` : "",
      lag > OLD_DAYS ? `The newest sales are ${lag} days old, too old to ${AMOUNTS.on ? "order from, so no quantity is given" : "say what is low now"}. The owner sends the sales since ${day(s.asOf)}.` : "",
      low.length ? "#### Running low" : "",
      low.length
        ? table(["Product", "Supplier", "On hand", "On order", "Days left (Estimate)", "What Hubris sees", "Move", "Where"],
          low.map((l) => [l.product, l.supplier, n(l.on_hand), l.on_order == null ? "Not known" : n(l.on_order), n(l.days_left), l.what_hubris_sees, l.move, whereIs(l.evidence)]))
        : (h.inputs.sheet && lag <= OLD_DAYS ? (sure ? "Nothing is running low: every counted product lasts until a new order would arrive." : "Nothing is known to be running low, and not every counted product can be told.") : ""),
      open.length ? `#### Not certain yet\n\n${open.map((p) => `- ${p.what}: ${p.check.plain ?? p.check.says} ${p.check.plainLook ?? p.check.look}`).join("\n")}` : "",
      unnamed.length ? `No bill or purchase order names ${unnamed.join(", ")}, so anything that came of ${unnamed.length === 1 ? "it" : "them"} since the count isn't counted.` : "",
      moreSaid(s.low.length - low.length, "products running low"),
      drafts.length ? "#### Draft orders, for the owner to send" : "",
      drafts.map((d) => `${draftSaid(d)}\n\n\`\`\`\n${d.text}\n\`\`\``).join("\n\n"),
      "#### What each product sells",
      table(["Product", "Code", "A week", "Accounts", "Biggest buyer", "Trend", "Supplier", "On hand", "Days left"], products.map((p) => [p.product, p.code ?? "",
        p.unit === "units" ? n(p.a_week) : usd(p.a_week), n(p.accounts), p.biggest_buyer ? `${p.biggest_buyer.account}, ${p.biggest_buyer.share_pct}%` : "", p.trend,
        p.supplier ?? "", n(p.on_hand), p.days_left == null ? "" : `${n(p.days_left)}${p.running_low ? ", running low" : ""}`])),
      moreSaid(s.products.length - products.length, "products, slower sellers"),
      leads.length ? "#### Supplier lead times" : "",
      leads.map((t) => `- ${t.said}`).join("\n"),
      s.needs.length ? `To read more, Hubris needs ${s.needs.join("; ")}. The owner sends them from Settings, like the invoices.` : "",
      "A running-low line is an estimate of when a product runs out at its recent pace. A stockout avoided can't be seen, so it is never billed.",
      AMOUNTS.on ? "" : "Hubris gives no amount to order: the owner says how many of each.",
    );
    return { text, data: { counted_from: f.sheet ?? null, counted_on: counted, running_low: low, more_running_low: s.low.length - low.length, drafts, products,
      more_products: s.products.length - products.length, lead_times: leads, needs: s.needs } };
  },
};

/** The day the readings are read as of, from as_of, and the files cut back to it. */
function cutBack(h0, asked) {
  const r = asOfFrom(asked, h0.inputs);
  if (r.say) throw new ToolError(r.say);
  if (r.asOf >= h0.asOf) return { h: h0, cut: null };
  return { h: { ...h0, inputs: { ...cutAt(h0.inputs, r.asOf), today: r.asOf }, asOf: r.asOf }, cut: r.asOf };
}
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

export async function readings(ctx, { which = [], limit = DEFAULT_LIMIT, as_of = null } = {}) {
  const want = WHICH.filter((w) => which.includes(w));
  if (!want.length) throw new ToolError(`which is a list of one or more of ${WHICH.join(", ")}.`);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) throw new ToolError(`limit is a whole number from 1 to ${MAX_LIMIT}.`);
  if (as_of != null && !DAY_ASKED.test(String(as_of).trim())) throw new ToolError(`as_of is a day: YYYY-MM-DD, or "N days ago" from the last day in the invoices.`);
  const h0 = await hubrisOf(ctx);
  const { h, cut } = as_of == null ? { h: h0, cut: null } : cutBack(h0, String(as_of).trim());
  const parts = want.map((w) => [w, SECTIONS[w](h, { limit, today: cut ?? h.inputs.today ?? null })]);
  const text = join(
    `## Readings at ${h.business}`,
    cut
      ? `As of ${day(cut)}, ${daysBetween(cut, h0.asOf)} days before the last day in ${h.file} (${day(h0.asOf)}): only rows up to ${day(cut)} are read.`
      : `As of ${day(h.asOf)}, the last day in ${h.file}. From your invoices${h.inputs.bills ? " and supplier bills" : ""}.`,
    parts.map(([, s]) => s.text),
    want.includes("stock") ? "Every running-low day is an estimate, at the recent pace: say so when you pass it on." : "",
  );
  return { text, data: { business: h.business, as_of: h.asOf, ...(cut ? { last_day: h0.asOf } : {}), source: h.file, ...Object.fromEntries(parts.map(([w, s]) => [w, s.data])) } };
}
