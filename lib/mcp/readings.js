/**
 * The connector's `readings`: the shared readings every business gets, picked with a `which` list (docs/build/FDE.md,
 * "The connector's building blocks (2026-12-12)"):
 *
 *   slipping      accounts late on their own usual gap between orders, or their last orders smaller than before
 *   lapsed        accounts quiet far longer than they have ever been
 *   stale_prices  accounts whose prices have not moved while the owner's cost of the same items rose
 *   slow_payers   accounts paying slower than their own usual
 *   stock         what each item sells and to whom, what's running low, supplier lead times, a draft order per supplier where amounts are given (lib/order_amounts.js)
 *   account       one account in full: its rhythm, its last orders, the orders its rhythm expected
 *   hindsight     the file cut back to as_of (90 days before its last day unless asked): who the rules named that day,
 *                 and what each did after it, beside the steady accounts (lib/hindsight.js)
 *
 * as_of reads every reading as the files stood at the end of a day (lib/model.js cutAt): "YYYY-MM-DD" or "N days ago",
 * from the invoices' last day. No row or paid date after it is read, except by hindsight, which says what came
 * after.
 *
 * Every figure is worked out by the code the owner app and Hubris already run (lib/agent.js findAll, lib/stock.js,
 * lib/tree_data.js, lib/owner_account.js) on the owner's own files (lib/mcp/data.js hubrisOf). "From your invoices" is
 * read from the file; "Estimate" is a running-low day at the recent pace. Nothing here writes, sends, seals or
 * charges: a draft order is text for the owner to send himself.
 */
import { findAll } from "../agent.js";
import { treeFrom } from "../tree_data.js";
import { accountView } from "../owner_account.js";
import { boxesSaid } from "../units.js";
import { AMOUNTS } from "../order_amounts.js";
import { draftText, leadSaid, OLD_DAYS, stockOf, trendSaid } from "../stock.js";
import { ToolError } from "./protocol.js";
import { hubrisOf } from "./data.js";
import { day, dollars, join, table, usd } from "./report.js";
import { cited, whereSaid } from "../cite.js";
import { asOfFrom, cutAt } from "../model.js";
import { DEFAULT_BACK, MIN_AFTER, afterSaid, hindsight, itemsSaid, kindsSaid, summaryOf } from "../hindsight.js";

export const WHICH = ["slipping", "lapsed", "stale_prices", "slow_payers", "stock", "account", "hindsight"];
const DAY_ASKED = /^(?:\d{4}-\d{2}-\d{2}|\d{1,4} days? ago)$/i;
/** The most rows each reading shows (accounts, products, an account's orders) unless `limit` asks for more, up to MAX_LIMIT;
 *  the text says how many more there are. An assistant reads every row it is sent, on the owner's own plan (2026-12-12). */
export const DEFAULT_LIMIT = 10;
export const MAX_LIMIT = 200;
const FROM_FINDS = new Set(["slipping", "lapsed", "stale_prices", "slow_payers"]);
const moreSaid = (n, what) => (n > 0 ? `${n} more ${what}: raise limit (up to ${MAX_LIMIT}) to see them.` : "");


/** What a find rests on: its lines, in the file or table each is in, and any other file it rests on (lib/cite.js). */
const citedOf = (ev, inputs) => ({ ...cited(ev, inputs), ...(ev?.also?.length ? { also: ev.also.map((a) => cited(a, inputs)) } : {}) });
/** Where the owner finds a row: "lines 4, 9 and 3 more of henderson-invoices.csv", and any other file it rests on. */
const whereIs = (c) => [c, ...(c.also ?? [])].map((x) => whereSaid(x)).filter(Boolean).join("; ");

/** One find as the assistant reads it: what Hubris sees, the move, its lines. No dollar estimate is put on it (2026-12-21). */
function itemOf(f, inputs, extra = {}) {
  return { account: f.who, ...extra, what_hubris_sees: f.detail, rule: f.rule,
    move: f.move,
    evidence: citedOf(f.evidence, inputs) };
}


/** A section of finds, at most `limit` of them: a table with the lines each rests on. Returns { text, accounts, more }. */
function findsSection(title, finds, h, limit, empty, extra = () => ({})) {
  const shown = finds.slice(0, limit);
  const items = shown.map((f) => itemOf(f, h.inputs, extra(f)));
  const more = finds.length - shown.length;
  const text = join(
    `### ${title}`,
    items.length
      ? table(["Account", "What Hubris sees", "What the owner could do", "Where"], items.map((i) => [i.account, i.what_hubris_sees, i.move, whereIs(i.evidence)]))
      : empty,
    moreSaid(more, "accounts"),
  );
  return { text, accounts: items, more };
}

const SECTIONS = {
  slipping(h, all, { limit }) {
    const s = findsSection("Slipping accounts", all.finds.filter((f) => f.kind === "slipping"), h, limit, `Every account with three or more orders is on its usual rhythm as of ${day(h.asOf)}.`, () => ({ state: "slipping" }));
    const back = Object.entries(all.states).filter(([, st]) => st === "won back").map(([who]) => who).sort();
    return {
      text: join(s.text, back.length ? `Came back after a quiet spell: ${back.join(", ")}.` : "",
        "Slipping means late on its own usual gap, or its last orders smaller than before."),
      data: { accounts: s.accounts, more: s.more, won_back: back },
    };
  },
  lapsed(h, all, { limit }) {
    const s = findsSection("Lapsed accounts", all.finds.filter((f) => f.kind === "lapsed"), h, limit, "No account has been quiet for longer than it has ever been.", () => ({ state: "lost" }));
    return { text: join(s.text, "Lapsed means quiet for far longer than the account has ever been."), data: { accounts: s.accounts, more: s.more } };
  },
  stale_prices(h, all, { limit }) {
    if (!h.inputs.bills) {
      const needs = "supplier bills with a product code and a unit cost";
      return { text: join("### Prices left behind", `A price is left behind when what an account pays has not moved while your cost of the same item rose. Hubris reads it from the supplier bills' unit costs against the invoices' unit prices, so it needs ${needs}: the owner sends the bills from Settings, and this reading fills in.`),
        data: { needs, accounts: [] } };
    }
    const s = findsSection("Prices left behind", all.finds.filter((f) => f.kind === "stale_price"), h, limit,
      "Every account's prices have kept up with your costs, as far as the bills and invoices show.", (f) => ({ cost_rose_pct: f.raisePct ?? null }));
    return { text: join(s.text, `Costs from ${h.inputs.files.bills ?? "your supplier bills"}.`), data: { costs: h.inputs.files.bills ?? null, accounts: s.accounts, more: s.more } };
  },
  slow_payers(h, all, { limit }) {
    if (!(h.inputs.rows ?? []).some((r) => r.paid)) {
      const needs = "an invoice export with paid dates";
      return { text: join("### Slow payers", `A slow payer is read from the day each invoice was paid. The owner's invoice export carries no paid date yet, so it needs ${needs}: one with a paid-date column fills this in.`), data: { needs, accounts: [] } };
    }
    const s = findsSection("Slow payers", all.finds.filter((f) => f.kind === "slow_payer"), h, limit, "Every account pays about as fast as it usually does.");
    return { text: s.text, data: { accounts: s.accounts, more: s.more } };
  },
  stock(h, _all, { limit }) {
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
  account(h, _all, { account, now, limit }) {
    const tree = treeFrom({ rows: h.inputs.rows, bills: h.inputs.bills, statement: h.inputs.statement, setup: h.setup, asOf: h.asOf, files: h.inputs.files });
    const want = String(account ?? "").trim().toLowerCase();
    const acc = tree.accounts.find((a) => a.name.toLowerCase() === want)
      ?? (want.length >= 3 ? tree.accounts.filter((a) => a.name.toLowerCase().includes(want)) : []).find((_, i, xs) => xs.length === 1);
    if (!acc) {
      const near = want.length >= 3 ? tree.accounts.filter((a) => a.name.toLowerCase().includes(want.slice(0, 4))).map((a) => a.name).slice(0, 8) : [];
      throw new ToolError(`No account named "${String(account ?? "").slice(0, 80)}" in ${h.file}.${near.length ? ` Close: ${near.join(", ")}.` : " query on accounts lists them by name."}`);
    }
    const v = accountView({ name: acc.name, inputs: h.inputs, tree, owner: { setup: h.setup }, now });
    const orders = v.branch.orders.slice(-limit).reverse().map((o) => ({ when: o.when, money: o.money, items: o.items.map((i) => ({ what: i.what, qty: i.qty ?? null })) }));
    const text = join(
      `### ${acc.name}`,
      v.see,
      table(["Fact", "Figure"], v.facts.map((f) => [f.label[0] + f.label.slice(1).toLowerCase(), f.figure])),
      v.facts.some((f) => f.key === "margin") ? "The margin reads your supplier bills' costs against the invoice prices." : "",
      `#### Its last ${orders.length} order${orders.length === 1 ? "" : "s"}${v.branch.orders.length > orders.length ? ` of ${v.branch.orders.length}` : ""}`,
      table(["Date", "Order", "Items"], orders.map((o) => [day(o.when), o.money, o.items.map((i) => `${i.qty ?? ""}${i.qty ? " × " : ""}${i.what}`).join("; ")])),
      moreSaid(v.branch.orders.length - orders.length, "orders, older"),
      v.branch.expected.length ? `Orders its rhythm expected and that did not come: ${v.branch.expected.map((e) => day(e.when)).join(", ")}.` : "",
    );
    return { text, data: { account: acc.name, state: v.state, sees: v.see, facts: v.facts.map(({ label, figure }) => ({ label, figure })),
      orders, orders_in_all: v.branch.orders.length, expected_and_missed: v.branch.expected.map((e) => e.when) } };
  },
};

/**
 * Hindsight: the rules on the files as they stood on h.asOf, and what each account they named did after it, to the last
 * day in the full files. Counts, days and dates only: no worth, no dollar.
 */
SECTIONS.hindsight = (h, _all, { limit, full }) => {
  const found = hindsight(full.inputs, { asOf: h.asOf, limit });
  const x = { ...found, accounts: found.accounts.map((r) => ({ ...r, cites: cited(r.cites, full.inputs) })) };
  const ITEMS = 10;
  const itemsShown = { ...x, items: { ...x.items, accounts: x.items.accounts.slice(0, ITEMS) } };
  const steadyNames = x.steady_stopped.slice(0, limit);
  const text = join(
    `### ${x.label}: ${day(x.as_of)} to ${day(x.through)}`,
    `**${summaryOf(x)}**${kindsSaid(x) ? ` ${kindsSaid(x)}` : ""}`,
    `The rules read ${x.file} only up to ${day(x.as_of)}, ${x.days_after} days before its last day, and named these accounts; the days after show what each did.`,
    x.accounts.length
      ? table(["Account", `Named on ${day(x.as_of)}`, "Usual gap", "Quiet then", "After", "Where"],
        x.accounts.map((r) => [r.account, r.named_as, `${r.usual_gap_days} days`, `${r.quiet_days} days`, afterSaid(r, x.through), whereSaid(r.cites)]))
      : "",
    moreSaid(x.more, "named accounts"),
    steadyNames.length ? `Steady accounts that had not ordered again by ${day(x.through)}: ${steadyNames.join(", ")}${x.steady_stopped.length > steadyNames.length ? `, and ${x.steady_stopped.length - steadyNames.length} more` : ""}.` : "",
    itemsSaid(itemsShown) + (x.items.accounts.length > ITEMS ? ` And ${x.items.accounts.length - ITEMS} more.` : ""),
    x.says,
  );
  return { text, data: { ...x, summary: summaryOf(x), items: itemsShown.items, steady_stopped: steadyNames, more_steady_stopped: x.steady_stopped.length - steadyNames.length } };
};

/** The day the readings are read as of, from as_of (or hindsight's default), and the files cut back to it. */
function cutBack(h0, asked) {
  const r = asOfFrom(asked, h0.inputs);
  if (r.say) throw new ToolError(r.say);
  if (r.asOf >= h0.asOf) return { h: h0, cut: null };
  return { h: { ...h0, inputs: cutAt(h0.inputs, r.asOf), asOf: r.asOf }, cut: r.asOf };
}
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

export async function readings(ctx, { which = [], account = null, limit = DEFAULT_LIMIT, as_of = null } = {}) {
  const want = WHICH.filter((w) => which.includes(w));
  if (!want.length) throw new ToolError(`which is a list of one or more of ${WHICH.join(", ")}.`);
  if (want.includes("account") && !String(account ?? "").trim()) throw new ToolError("The account reading reads one account: name it in account, as the invoices write it.");
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) throw new ToolError(`limit is a whole number from 1 to ${MAX_LIMIT}.`);
  if (as_of != null && !DAY_ASKED.test(String(as_of).trim())) throw new ToolError(`as_of is a day: YYYY-MM-DD, or "N days ago" from the last day in the invoices (hindsight's default is "${DEFAULT_BACK} days ago").`);
  const h0 = await hubrisOf(ctx);
  const asked = as_of ?? (want.includes("hindsight") ? `${DEFAULT_BACK} days ago` : null);
  const { h, cut } = asked == null ? { h: h0, cut: null } : cutBack(h0, String(asked).trim());
  if (want.includes("hindsight") && daysBetween(h.asOf, h0.asOf) < MIN_AFTER) {
    throw new ToolError(`Hindsight needs at least ${MIN_AFTER} days after as_of to read what happened: a day on or before ${day(new Date(Date.parse(`${h0.asOf}T00:00:00Z`) - MIN_AFTER * 86400000).toISOString())}, or "${DEFAULT_BACK} days ago".`);
  }
  const all = want.some((w) => FROM_FINDS.has(w)) ? findAll(h.inputs, h.asOf) : { finds: [], states: {} };
  const now = cut ? new Date(`${cut}T18:00:00Z`) : ctx.now();
  const parts = want.map((w) => [w, SECTIONS[w](h, all, { account, now, limit, full: h0 })]);
  const text = join(
    `## Readings at ${h.business}`,
    cut
      ? `As of ${day(cut)}, ${daysBetween(cut, h0.asOf)} days before the last day in ${h.file} (${day(h0.asOf)}): only rows up to ${day(cut)} are read${want.includes("hindsight") ? ", and hindsight then reads the days after" : ""}.`
      : `As of ${day(h.asOf)}, the last day in ${h.file}. From your invoices${h.inputs.bills ? " and supplier bills" : ""}.`,
    parts.map(([, s]) => s.text),
    want.some((w) => w !== "account" && w !== "hindsight") ? "Every running-low day is an estimate, at the recent pace: say so when you pass it on. A reading only shows: nothing is sent." : "",
  );
  return { text, data: { business: h.business, as_of: h.asOf, ...(cut ? { last_day: h0.asOf } : {}), source: h.file, ...Object.fromEntries(parts.map(([w, s]) => [w, s.data])) } };
}
