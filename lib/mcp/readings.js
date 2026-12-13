/**
 * The connector's `readings`: the shared readings every business gets, picked with a `which` list (docs/build/FDE.md,
 * "The connector's building blocks (2026-12-12)"):
 *
 *   slipping      accounts late on their own usual gap between orders, or their last orders smaller than before
 *   lapsed        accounts quiet far longer than they have ever been
 *   stale_prices  accounts whose prices have not moved while the owner's cost of the same items rose
 *   slow_payers   accounts paying slower than their own usual
 *   stock         what each item sells and to whom, what's running low, supplier lead times, a draft order per supplier
 *   account       one account in full: its rhythm, its last orders, the orders its rhythm expected, its calls
 *
 * Every figure is worked out by the code the owner app and Hubris already run (lib/agent.js findAll, lib/stock.js,
 * lib/tree_data.js, lib/owner_account.js) on the owner's own files (lib/mcp/data.js hubrisOf). "From your invoices" is
 * read from the file; "Estimate" is a range with the assumption it rests on. Nothing here writes, sends, seals or
 * charges: a draft order is text for the owner to send himself.
 */
import { findAll } from "../agent.js";
import { treeFrom } from "../tree_data.js";
import { accountView } from "../owner_account.js";
import { draftText, leadSaid, stock, trendSaid } from "../stock.js";
import { ToolError } from "./protocol.js";
import { hubrisOf } from "./data.js";
import { day, dollars, join, lines, table, usd } from "./report.js";

export const WHICH = ["slipping", "lapsed", "stale_prices", "slow_payers", "stock", "account"];
const FROM_FINDS = new Set(["slipping", "lapsed", "stale_prices", "slow_payers"]);

const money = (cents) => usd(dollars(cents));
const range = (w) => `${money(w.low)} to ${money(w.high)} a year`;
const SAID = { coming_up: "coming up", needs_yes: "waiting for the owner's yes", called: "called", out: "out", due: "due to be graded", landed: "graded: landed", missed: "graded: missed", stopped: "stopped" };

/** The file's own line numbers, and an order's lines by number: where the owner finds each row. */
function where(list = []) {
  const nums = list.filter((l) => typeof l === "number");
  const words = list.filter((l) => typeof l !== "number");
  return [lines(nums), ...words.slice(0, 3)].filter(Boolean).join("; ");
}

const callOn = (calls, who) => calls.filter((c) => (c.evidence?.account ?? c.find?.who) === who).sort((a, b) => (a.issued_at < b.issued_at ? -1 : 1)).at(-1) ?? null;

/** One find as the assistant reads it: what Hubris sees, its worth as an estimate, the move, any call out on it, its lines. */
function itemOf(f, calls, extra = {}) {
  const c = callOn(calls, f.who);
  return { account: f.who, ...extra, what_hubris_sees: f.detail, rule: f.rule,
    worth_a_year: { low_usd: dollars(f.worth.low), high_usd: dollars(f.worth.high), label: "Estimate", assumption: f.assumption },
    move: f.move, call: c ? { id: c.id, state: c.state, said: SAID[c.state] ?? c.state, move: c.action_text } : null,
    evidence: { file: f.evidence.file, lines: f.evidence.lines } };
}

/** A section of finds: a table, the lines each rests on, and what the estimate holds. */
function findsSection(title, items, finds, empty) {
  return join(
    `### ${title}`,
    items.length
      ? table(["Account", "What Hubris sees", "Worth a year (Estimate)", "Call"], items.map((i, n) => [i.account, i.what_hubris_sees, range(finds[n].worth), i.call ? `${i.call.said}: ${i.call.move}` : "none yet"]))
      : empty,
    items.length ? items.map((i) => `- ${i.account}: ${where(i.evidence.lines)} of ${i.evidence.file}. The estimate holds ${i.worth_a_year.assumption}.`).join("\n") : "",
  );
}

const SECTIONS = {
  slipping(h, all) {
    const finds = all.finds.filter((f) => f.kind === "slipping");
    const items = finds.map((f) => itemOf(f, h.calls, { state: "slipping" }));
    const back = Object.entries(all.states).filter(([, s]) => s === "won back").map(([who]) => who).sort();
    return {
      text: join(findsSection("Slipping accounts", items, finds, `Every account with three or more orders is on its usual rhythm as of ${day(h.asOf)}.`),
        back.length ? `Came back after a quiet spell: ${back.join(", ")}.` : "",
        "Slipping means late on its own usual gap, or its last orders smaller than before."),
      data: { accounts: items, won_back: back },
    };
  },
  lapsed(h, all) {
    const finds = all.finds.filter((f) => f.kind === "lapsed");
    const items = finds.map((f) => itemOf(f, h.calls, { state: "lost" }));
    return { text: join(findsSection("Lapsed accounts", items, finds, "No account has been quiet for longer than it has ever been."), "Lapsed means quiet for far longer than the account has ever been."), data: { accounts: items } };
  },
  stale_prices(h, all) {
    if (!h.inputs.bills) {
      return { text: join("### Prices left behind", "A price is left behind when what an account pays has not moved while your cost of the same item rose. Hubris reads it from the supplier bills' unit costs against the invoices' unit prices: the owner sends the bills from Settings, and this reading fills in."),
        data: { needs: "supplier bills with a product code and a unit cost", accounts: [] } };
    }
    const finds = all.finds.filter((f) => f.kind === "stale_price");
    const items = finds.map((f) => itemOf(f, h.calls, { cost_rose_pct: f.raisePct ?? null }));
    return { text: join(findsSection("Prices left behind", items, finds, "Every account's prices have kept up with your costs, as far as the bills and invoices show."), `Costs from ${h.inputs.files.bills ?? "your supplier bills"}.`),
      data: { costs: h.inputs.files.bills ?? null, accounts: items } };
  },
  slow_payers(h, all) {
    if (!(h.inputs.rows ?? []).some((r) => r.paid)) {
      return { text: join("### Slow payers", "A slow payer is read from the day each invoice was paid. The owner's invoice export carries no paid date yet: one with a paid-date column fills this in."), data: { needs: "an invoice export with paid dates", accounts: [] } };
    }
    const finds = all.finds.filter((f) => f.kind === "slow_payer");
    const items = finds.map((f) => itemOf(f, h.calls));
    return { text: findsSection("Slow payers", items, finds, "Every account pays about as fast as it usually does."), data: { accounts: items } };
  },
  stock(h) {
    const f = h.inputs.files;
    const s = stock({ rows: h.inputs.rows, bills: h.inputs.bills, sheet: h.inputs.sheet, pos: h.inputs.pos, asOf: h.asOf,
      file: h.file, sheetFile: f.sheet ?? "your stock count", posFile: f.pos ?? "your purchase orders" });
    const units = (p) => (p.unit === "units" ? Math.round(p.perWeek).toLocaleString("en-US") : usd(Math.round(p.perWeek)));
    const products = s.products.map((p) => ({ product: p.what, code: p.code, a_week: Math.round(p.perWeek * 10) / 10, unit: p.unit, trend: p.trend, trend_said: trendSaid(p),
      accounts: p.accounts, top_buyers: p.top.map((t) => ({ account: t.who, share_pct: Math.round(t.share * 100) })), supplier: p.supplier,
      on_hand: p.onHand, counted_on: p.countDay, days_left: p.coverDays == null ? null : Math.round(p.coverDays), running_low: Boolean(p.low) }));
    const low = s.low.map((l) => ({ product: l.who, supplier: l.supplier, on_hand: l.onHand, on_order: l.onOrder, days_left: Math.round(l.coverDays), runs_out: l.runsOut,
      order_arrives: l.arrives, lead_days_measured: l.measured, what_hubris_sees: l.detail, move: l.move, label: "Estimate", rule: l.rule, evidence: l.evidence }));
    const drafts = s.drafts.map((d) => ({ supplier: d.supplier, arrives_about: d.arrives, at_last_cost_usd: dollars(d.cents),
      lines: d.lines.map((l) => ({ product: l.what, code: l.code, qty: l.qty, needed: l.need, case_pack: l.casePack, min_order: l.minOrder })), text: draftText(d, { business: h.business }) }));
    const leads = s.suppliers.map((t) => ({ supplier: t.supplier, days: t.days == null ? null : Math.round(t.days * 10) / 10, slow_week_days: t.p90 == null ? null : Math.round(t.p90), orders: t.n, measured: t.measured, quoted_days: t.quoted, said: leadSaid(t) }));
    const text = join(
      "### Stock",
      h.inputs.sheet ? `On hand starts from ${f.sheet ?? "your stock count"}, plus the supplier bills since, less the invoices since: only as good as that count.` : "",
      low.length ? "#### Running low" : "",
      low.length ? table(["Product", "On hand", "Days left", "What Hubris sees", "Move"], low.map((l) => [l.product, String(l.on_hand), String(l.days_left), l.what_hubris_sees, l.move])) : (h.inputs.sheet ? "Nothing is running low: every counted product lasts until a new order would arrive." : ""),
      drafts.length ? "#### Draft orders, for the owner to send" : "",
      drafts.map((d) => "```\n" + d.text + "\n```").join("\n\n"),
      "#### What each product sells",
      table(["Product", "A week", "Accounts", "Biggest buyer", "Trend"], products.slice(0, 25).map((p) => [p.product, units(s.products.find((x) => x.code === p.code)), String(p.accounts), p.top_buyers[0] ? `${p.top_buyers[0].account}, ${p.top_buyers[0].share_pct}%` : "", p.trend_said ?? "steady"])),
      leads.length ? "#### Supplier lead times" : "",
      leads.map((t) => `- ${t.said}`).join("\n"),
      s.needs.length ? `To read more, Hubris needs ${s.needs.join("; ")}. The owner sends them from Settings, like the invoices.` : "",
      "A running-low line is an estimate of when a product runs out at its recent pace. A stockout avoided can't be seen, so it is never billed.",
    );
    return { text, data: { counted_from: f.sheet ?? null, running_low: low, drafts, products, lead_times: leads, needs: s.needs } };
  },
  account(h, _all, { account, now }) {
    const tree = treeFrom({ rows: h.inputs.rows, bills: h.inputs.bills, statement: h.inputs.statement, setup: h.setup, calls: h.calls, asOf: h.asOf, files: h.inputs.files });
    const want = String(account ?? "").trim().toLowerCase();
    const acc = tree.accounts.find((a) => a.name.toLowerCase() === want)
      ?? (want.length >= 3 ? tree.accounts.filter((a) => a.name.toLowerCase().includes(want)) : []).find((_, i, xs) => xs.length === 1);
    if (!acc) {
      const near = want.length >= 3 ? tree.accounts.filter((a) => a.name.toLowerCase().includes(want.slice(0, 4))).map((a) => a.name).slice(0, 8) : [];
      throw new ToolError(`No account named "${String(account ?? "").slice(0, 80)}" in ${h.file}.${near.length ? ` Close: ${near.join(", ")}.` : " query on accounts lists them by name."}`);
    }
    const v = accountView({ name: acc.name, inputs: h.inputs, calls: h.calls, tree, owner: { setup: h.setup }, now });
    const orders = v.branch.orders.slice(-12).reverse();
    const calls = h.calls.filter((c) => (c.evidence?.account ?? c.find?.who) === acc.name).map((c) => ({ id: c.id, issued: c.issued_at?.slice(0, 10), move: c.action_text, state: c.state, said: SAID[c.state] ?? c.state }));
    const text = join(
      `### ${acc.name}`,
      v.see,
      table(["Fact", "Figure"], v.facts.map((f) => [f.label[0] + f.label.slice(1).toLowerCase(), f.figure])),
      v.facts.some((f) => f.key === "margin") ? "The margin reads your supplier bills' costs against the invoice prices." : "",
      `#### Its last ${orders.length} order${orders.length === 1 ? "" : "s"}`,
      table(["Date", "Order", "Items"], orders.map((o) => [day(o.when), o.money, o.items.map((i) => `${i.qty ?? ""}${i.qty ? " × " : ""}${i.what}`).join("; ")]), 12),
      v.branch.expected.length ? `Orders its rhythm expected and that did not come: ${v.branch.expected.map((e) => day(e.when)).join(", ")}.` : "",
      calls.length ? `#### Calls on ${acc.name}\n${calls.map((c) => `- ${day(c.issued)}: ${c.move} (${c.said})`).join("\n")}` : "",
    );
    return { text, data: { account: acc.name, state: v.state, sees: v.see, facts: v.facts.map(({ key, label, figure }) => ({ key, label, figure })),
      orders: v.branch.orders, expected_and_missed: v.branch.expected.map((e) => e.when), calls } };
  },
};

export async function readings(ctx, { which = [], account = null } = {}) {
  const want = WHICH.filter((w) => which.includes(w));
  if (!want.length) throw new ToolError(`which is a list of one or more of ${WHICH.join(", ")}.`);
  if (want.includes("account") && !String(account ?? "").trim()) throw new ToolError("The account reading reads one account: name it in account, as the invoices write it.");
  const h = await hubrisOf(ctx);
  const all = want.some((w) => FROM_FINDS.has(w)) ? findAll(h.inputs, h.asOf) : { finds: [], states: {} };
  const parts = want.map((w) => [w, SECTIONS[w](h, all, { account, now: ctx.now() })]);
  const text = join(
    `## Readings at ${h.business}`,
    `As of ${day(h.asOf)}, the last day in ${h.file}. From your invoices${h.inputs.bills ? " and supplier bills" : ""}.`,
    parts.map(([, s]) => s.text),
    want.some((w) => w !== "account") ? "Every worth and every running-low day is an estimate, with the assumption it rests on: say so when you pass it on. A reading only shows: nothing is sent." : "",
  );
  return { text, data: { business: h.business, as_of: h.asOf, source: h.file, ...Object.fromEntries(parts.map(([w, s]) => [w, s.data])) } };
}
