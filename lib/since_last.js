/**
 * "Since your last file": what the newest file of each kind (invoices, bills, bank statement) changed, for the top of
 * Today, from the moment it lands until the next of its kind takes its place. Nothing is stored for it: what a file did
 * is already marked on the lines it touched (lib/file_history.js, last), so the lines as they were are one takeOut away,
 * and a file taken back out takes its own card with it.
 *
 *   sinceLast({ inputs, setup, tree, ont, now }) -> { files: [{ kind, name, lines, when }], rows: [{ key, say, names, more }], from } or null
 *     rows: set, orders, back, first, quiet, paid, bank, costs, changed, gone, look. Each only where something was measured
 *     names: [{ name, says, page? }], page an address on their map
 *
 * The first file of a kind has nothing before it and says nothing here. "Went quiet" and "came back" are the same states
 * the customers table, their own page and Today show (lib/rhythm.js), read on the lines before the file and the lines after it. An older export
 * sent later moves no customer's state, so it speaks only of its lines. Pure: no storage, no network.
 */
import { takeOut } from "./file_history.js";
import { DATED_KINDS, lastFile } from "./last_file.js";
import { businessHref } from "./owner_business.js";
import { oddLeft, oddSaid } from "./odd.js";
import { joinedRows } from "./resolve.js";
import { treeFrom } from "./tree_data.js";
import { lastDay } from "./last_day.js";
import { inOnes } from "./came.js";
import { backIn, isBought, offSaid, papersOf } from "./orders.js";
import { centsEach, priceSaid, roundedAway } from "./unit_cost.js";

/** Names shown on one row before "and 4 more". */
const SHOWN = 3;
/** A new cost is said from this rise on; under it a line's rounding speaks, not the supplier. */
const RISE = 0.01;
/** A file with orders from fewer customers than this may be one customer's export, which says nothing of who went quiet. */
const ENOUGH = 3;

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const n = (x) => x.toLocaleString("en-US");
const dollars = (c) => `$${Math.round(Math.abs(c) / 100).toLocaleString("en-US")}`;
const exact = (c) => `$${(Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const s = (x, one, many = `${one}s`) => `${n(x)} ${x === 1 ? one : many}`;
const sum = (xs, f = (r) => r.cents ?? 0) => xs.reduce((t, x) => t + f(x), 0);
const most = (xs, f) => xs.reduce((m, x) => (f(x) > m ? f(x) : m), "");
const least = (xs, f) => xs.reduce((m, x) => (!m || f(x) < m ? f(x) : m), "");
const isNew = (r) => r.last === "new";
const had = (r, k) => r.last && r.last !== "new" && k in r.last;
/** "Aug 22", with its year when that is not the year the files end in. */
const day = (iso, year) => `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}${iso.slice(0, 4) === year ? "" : `, ${iso.slice(0, 4)}`}`;
const span = (a, b, year) => (a === b ? `on ${day(a, year)}` : `from ${day(a, year)} to ${day(b, year)}`);
const itemOf = (r) => r.code ?? r.what;
const titled = (x) => (x === x.toUpperCase() ? x.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (m) => m.toUpperCase()) : x);

export function sinceLast({ inputs: given, setup = {}, tree = null, ont = null, now = new Date() }) {
  if (!given) return null;
  // the names joined as the map has them (lib/resolve.js)
  const inputs = joinedRows(given);
  const files = [], rows = [], year = (tree?.asOf || now.toISOString()).slice(0, 4);
  const page = (kind, name) => { const t = ont?.get(kind, name); return t ? businessHref({ thing: kind, key: t._key }) : null; };
  const named = (kind, name, says, title = name) => { const at = page(kind, name); return { name: title, says, ...(at ? { page: at } : {}) }; };
  const row = (key, say, names = []) => rows.push({ key, say, names: names.slice(0, SHOWN), more: Math.max(0, names.length - SHOWN) });
  const linesOf = { invoices: inputs.rows, bills: inputs.bills, statement: inputs.statement };
  for (const kind of DATED_KINDS) {
    const x = lastFile(inputs, setup, kind);
    if (!x || x.first) continue;
    files.push({ kind, name: x.name, lines: x.lines, when: x.at });
    ({ invoices, bills, statement })[kind]((linesOf[kind] ?? []).filter((r) => !r.paper));
  }
  if (!files.length) return null;
  if (ont && rows.length) look();
  return { files, rows, from: `Worked out from ${files.length === 1 ? "that file" : "those files"} beside what you had before.` };

  function invoices(all) {
    // a file with no invoice numbers took the place of them all (lib/whole_set.js): what is new in it is what is dated after what was held
    const { set } = lastFile(inputs, setup, "invoices"), before = takeOut(all), end = lastDay(before, inputs.today), upTo = lastDay(all, inputs.today);
    const fresh = all.filter((r) => isNew(r) && r.cents && (!set || r.when > end));
    if (set) row("set", `Every sale you sent before was replaced: ${n(set.out)} out, ${n(set.in)} in`);
    const many = (by) => [...by.values()].reduce((t, os) => t + os.length, 0);
    const older = fresh.length > 0 && lastDay(fresh, inputs.today) <= end;
    if (fresh.length) {
      const by = new Map();
      for (const r of fresh) by.set(r.who, (by.get(r.who) ?? 0) + r.cents);
      const read = papersOf(fresh), count = many(read.orders), credits = many(read.credits), total = sum(fresh), off = backIn([...read.orders.values(), ...read.credits.values()].flat()), dates = span(least(fresh, (r) => r.when), most(fresh, (r) => r.when), year);
      const what = s(count || credits || many(read.fees), `${older ? "older" : "new"} ${count ? "order" : credits ? "credit" : "charge"}`), less = count && offSaid(off.returned, off.credited);
      row("orders", `${what}, ${total < 0 ? "-" : ""}${dollars(total)}${less ? ` ${less}` : ""}, ${dates}`, [...by].sort((a, b) => b[1] - a[1]).filter(([, c]) => c > 0).map(([who, c]) => named("customer", who, dollars(c))));
    }
    if (fresh.length && !older && tree) {
      const was = new Map(treeFrom({ rows: before, setup, asOf: end || null }).accounts.map((a) => [a.name, a])), away = (a) => a?.state === "slipping" || a?.state === "lost";
      const came = [...new Set(fresh.filter((r) => isBought(r) && r.when > end && r.when <= upTo).map((r) => r.who))];
      const first = came.filter((who) => !was.has(who)), stands = new Map(tree.accounts.map((a) => [a.name, a.state])), back = came.filter((who) => stands.get(who) === "won_back" && was.get(who)?.state !== "won_back");
      if (back.length) row("back", `${s(back.length, "customer")} came back`, back.map((who) => named("customer", who, `had not ordered since ${day(was.get(who).last, year)}`)));
      if (first.length) row("first", `${s(first.length, "customer")} ordered for the first time in your files`, first.map((who) => named("customer", who, dollars(sum(fresh.filter((r) => r.who === who))))));
      const quiet = came.length < ENOUGH ? [] : tree.accounts.filter((a) => away(a) && was.has(a.name) && !away(was.get(a.name))).sort((a, b) => b.yearCents - a.yearCents);
      if (quiet.length) row("quiet", `${s(quiet.length, "customer")} went quiet`, quiet.map((a) => named("customer", a.name, `last ordered ${day(a.last, year)}, ${a.gap ? `usually every ${s(Math.round(a.gap), "day")}` : `the longest before was ${s(a.longest, "day")}`}`)));
    }
    const paid = all.filter((r) => had(r, "paid") && r.last.paid == null && r.paid);
    const read = papersOf(paid), settled = many(read.orders) + many(read.fees);
    if (settled) {
      const by = new Map();
      for (const r of paid) by.set(r.who, (by.get(r.who) ?? 0) + r.cents);
      row("paid", `${s(settled, "invoice")} paid, ${dollars(sum(paid))}`, [...by].sort((a, b) => b[1] - a[1]).map(([who, c]) => named("customer", who, dollars(c))));
    }
    const gone = lastFile(inputs, setup, "invoices").gone;
    if (gone?.length) row("gone", `${s(gone.length, "invoice")} you sent before ${gone.length === 1 ? "is" : "are"} not in this file, ${dollars(sum(gone))}. ${gone.length === 1 ? "It still counts" : "They still count"}.`, gone.map((g) => named("customer", g.who, `${g.no}, ${day(g.day, year)}, ${dollars(g.cents)}`)));
    changed(all, "sales", (r) => r.who, "customer");
  }

  /** Lines that were here and say another amount now: a corrected or voided invoice, or a bill put right. */
  function changed(all, what, who, thing) {
    const list = all.filter((r) => had(r, "cents")), by = new Map();
    if (!list.length) return;
    for (const r of list) by.set(who(r), (by.get(who(r)) ?? 0) + r.cents - (r.last.cents ?? 0));
    const c = sum(list, (r) => r.cents - (r.last.cents ?? 0)), way = (x) => (x > 0 ? "more" : "less");
    row(`changed_${what}`, `${s(list.length, "line")} you had ${list.length === 1 ? "was" : "were"} changed${c ? `, ${exact(c)} ${way(c)} in ${what}` : ""}`,
      [...by].filter(([, x]) => x).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).map(([name, x]) => named(thing, name, `${exact(x)} ${way(x)}`, titled(name))));
  }

  function bills(given) {
    // a cost is of one the way it is sold, so going from singles to boxes is no rise
    const ones = new Map(inOnes(inputs).bills.map((b, i) => [inputs.bills[i], b])), all = given.map((r) => ones.get(r) ?? r);
    const paidFor = all.filter((r) => !r.credit && centsEach(r) > 0 && itemOf(r)), fresh = paidFor.filter(isNew), old = new Map(), up = new Map();
    const key = (r) => `${r.supplier}|${itemOf(r)}`;
    for (const r of paidFor) if (!isNew(r)) (old.get(key(r)) ?? old.set(key(r), []).get(key(r))).push(r);
    if (fresh.length) row("bills", `${s(new Set(fresh.map((r) => `${r.supplier}|${r.bill ?? r.when}`)).size, "new supplier bill")}, ${dollars(sum(all.filter(isNew)))}, ${span(least(fresh, (r) => r.when), most(fresh, (r) => r.when), year)}`);
    for (const r of fresh) if (!(up.get(key(r))?.when > r.when)) up.set(key(r), r);
    const rises = [...up].flatMap(([k, r]) => {
      const last = (old.get(k) ?? []).filter((x) => x.when <= r.when).reduce((m, x) => (!m || x.when >= m.when ? x : m), null), by = last && centsEach(r) / centsEach(last) - 1;
      return last && by >= RISE && !roundedAway(r) && !roundedAway(last) ? [{ r, last, by }] : [];
    }).sort((a, b) => (centsEach(b.r) - centsEach(b.last)) * (b.r.qty ?? 1) - (centsEach(a.r) - centsEach(a.last)) * (a.r.qty ?? 1));
    if (rises.length) row("costs", `${s(rises.length, "cost")} went up`, rises.map(({ r, last, by }) => named("item", itemOf(r), `${priceSaid(centsEach(last) / 100)} to ${priceSaid(centsEach(r) / 100)}, up ${(by * 100).toFixed(1).replace(/\.0$/, "")}%, from ${titled(r.supplier)}`, r.what)));
    changed(all, "costs", (r) => r.supplier, "supplier");
  }

  function statement(all) {
    const ins = all.filter((r) => isNew(r) && r.cents > 0 && !r.transfer), outs = all.filter((r) => isNew(r) && r.cents < 0 && !r.transfer);
    if (!ins.length && !outs.length) return;
    const both = [...ins, ...outs], parts = [ins.length ? `${dollars(sum(ins))} came in` : "", outs.length ? `${dollars(sum(outs))} went out` : ""].filter(Boolean).join(" and ");
    row("bank", `At the bank, ${parts}, ${span(least(both, (r) => r.date), most(both, (r) => r.date), year)}`);
  }

  /** The one line of the new ones that is furthest from what came before it (lib/odd.js), unless they said it is right. */
  function look() {
    const at = (who, when, no) => `${ont.same("customer", who) ?? who}|${when}|${no ?? ""}`, buy = (who, when, no) => `${ont.same("supplier", who) ?? who}|${when}|${no ?? ""}`;
    const fresh = new Set([...(files.some((f) => f.kind === "invoices") ? inputs.rows.filter(isNew).map((r) => at(r.who, r.when, r.invoice)) : []), ...(files.some((f) => f.kind === "bills") ? inputs.bills.filter(isNew).map((r) => buy(r.supplier, r.when, r.bill)) : [])]);
    const found = oddLeft(ont, {}, setup.right).filter((r) => fresh.has((r.of === "supplier" ? buy : at)(r.who, r.date, r.no)));
    if (found.length) row("look", `${s(found.length, "new line")} worth a look`, found.map((r) => ({ name: r.name, says: oddSaid(r, now.toISOString().slice(0, 10))[0], page: businessHref({ thing: r.thing, key: r.key }) })));
  }
}
