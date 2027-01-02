/**
 * "Since your last file": what the newest file of each kind (invoices, bills, bank statement) and of each list of their own changed, for the top of
 * Today, from the moment it lands until the next of its kind takes its place. Nothing is stored for it: what a file did
 * is already marked on the lines it touched (lib/file_history.js, last), so the lines as they were are one takeOut away,
 * and a file taken back out takes its own card with it.
 *
 *   sinceLast({ inputs, setup, ont, now }) -> { files: [{ kind, name, lines, when }], rows: [{ key, say, names, more }], from } or null
 *     rows: set, orders, first, paid, bills, bank, changed, gone, list_<kind>. Each only where something was measured
 *     a list of their own is said by its name, with how many lines its last file added and changed (setup.own_sheets): never what it says of them. Its files: { list, name, lines, when }
 *     names: [{ name, says, page? }], page an address on their map
 *
 * The first file of a kind has nothing before it and says nothing here, but a list that is new since another of these files came in is said to be. It says what came in, and judges no customer and no price by it. Pure: no storage, no network.
 */
import { takeOut } from "./file_history.js";
import { DATED_KINDS, lastFile } from "./last_file.js";
import { sentOf } from "./files_sent.js";
import { fold } from "./ontology.js";
import { businessHref } from "./owner_business.js";
import { joinedRows } from "./resolve.js";
import { lastDay } from "./last_day.js";
import { backIn, isBought, offSaid, papersOf } from "./orders.js";
import { centsEach } from "./unit_cost.js";

/** Names shown on one row before "and 4 more". */
const SHOWN = 3;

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

export function sinceLast({ inputs: given, setup = {}, ont = null, now = new Date() }) {
  if (!given) return null;
  // the names joined as the map has them (lib/resolve.js)
  const inputs = joinedRows(given);
  const files = [], rows = [], year = (lastDay(inputs.rows ?? [], inputs.today) || now.toISOString()).slice(0, 4);
  const page = (kind, name) => { const t = ont?.get(kind, name); return t ? businessHref({ thing: kind, key: t._key }) : null; };
  const named = (kind, name, says, title = name) => { const at = page(kind, name); return { name: title, says, ...(at ? { page: at } : {}) }; };
  const row = (key, say, names = []) => rows.push({ key, say, names: names.slice(0, SHOWN), more: Math.max(0, names.length - SHOWN), ...(names.length > SHOWN ? { rest: names.slice(SHOWN, SHOWN + 60) } : {}) });
  const linesOf = { invoices: inputs.rows, bills: inputs.bills, statement: inputs.statement };
  for (const kind of DATED_KINDS) {
    const x = lastFile(inputs, setup, kind);
    if (!x || x.first) continue;
    files.push({ kind, name: x.name, lines: x.lines, when: x.at });
    ({ invoices, bills, statement })[kind]((linesOf[kind] ?? []).filter((r) => !r.paper));
  }
  lists();
  if (!files.length) return null;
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
    if (fresh.length && !older) {
      const was = new Set(before.map((r) => r.who)), first = [...new Set(fresh.filter((r) => isBought(r) && r.when > end && r.when <= upTo).map((r) => r.who))].filter((who) => !was.has(who));
      if (first.length) row("first", `${s(first.length, "customer")} ordered for the first time in your files`, first.map((who) => named("customer", who, dollars(sum(fresh.filter((r) => r.who === who))))));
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

  function lists() {
    const all = Object.entries(setup.own_sheets ?? {}).filter(([id, x]) => x?.at && setup.kinds?.[id] && !ont?.hides?.(id)).map(([id, x]) => {
      const own = setup.kinds[id], added = (x.added ?? []).map(([key]) => key), fresh = new Set(added), changed = [...new Set((x.changed ?? []).map((c) => c.key))], gone = (x.out ?? []).length;
      // made by this very file: nothing of it came off an earlier one
      const first = Boolean(setup.pile?.[id]) && !changed.length && added.length > 0 && !(setup.entered?.[id] ?? []).some((r) => r.by === "sheet" && !fresh.has(fold(r[own.key])));
      const of = sentOf(setup).filter((f) => f.at === x.at).flatMap((f) => (f.rows ?? []).filter((r) => r.kind === id)), lines = of.reduce((t, r) => t + (r.lines ?? 0), 0);
      return { id, name: own.plural, file: { list: own.plural, name: x.name, lines: lines || null, when: x.at, fixed: true }, added, changed, gone, first };
    }).sort((a, b) => Date.parse(b.file.when) - Date.parse(a.file.when));
    const before = [...files.map((f) => f.when), ...all.filter((l) => !l.first).map((l) => l.file.when)].map((at) => Date.parse(at)), since = Math.min(...before);
    const told = all.filter((l) => (l.first ? before.length && Date.parse(l.file.when) > since : l.added.length || l.changed.length || l.gone));
    for (const l of told) {
      const more = l.added.length, had = l.changed.length, line = (key, says) => { const t = ont?.get(l.id, key); return t ? [named(l.id, key, says, t._title)] : []; };
      row(`list_${l.id}`, `${l.name}: ${l.first ? `${s(more, "line")}, new on your map` : [more ? s(more, "new line") : "", had ? `${n(had)} changed ${more ? (had === 1 ? "one" : "ones") : had === 1 ? "line" : "lines"}` : "", l.gone ? `${s(l.gone, "line")} no longer in it` : ""].filter(Boolean).join(", ").replace(/, (?=[^,]*$)/, " and ")}`,
        l.first ? [] : [...l.changed.flatMap((key) => line(key, "changed")), ...l.added.flatMap((key) => line(key, "new"))]);
    }
    // those that changed nothing are named only where nothing did
    files.push(...(told.length ? told : rows.length ? [] : all.filter((l) => !l.first)).map((l) => l.file));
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

  function bills(all) {
    const fresh = all.filter((r) => isNew(r) && !r.credit && centsEach(r) > 0 && itemOf(r));
    if (fresh.length) row("bills", `${s(new Set(fresh.map((r) => `${r.supplier}|${r.bill ?? r.when}`)).size, "new supplier bill")}, ${dollars(sum(all.filter(isNew)))}, ${span(least(fresh, (r) => r.when), most(fresh, (r) => r.when), year)}`);
    changed(all, "costs", (r) => r.supplier, "supplier");
  }

  function statement(all) {
    const ins = all.filter((r) => isNew(r) && r.cents > 0 && !r.transfer), outs = all.filter((r) => isNew(r) && r.cents < 0 && !r.transfer);
    if (!ins.length && !outs.length) return;
    const both = [...ins, ...outs], parts = [ins.length ? `${dollars(sum(ins))} came in` : "", outs.length ? `${dollars(sum(outs))} went out` : ""].filter(Boolean).join(" and ");
    row("bank", `At the bank, ${parts}, ${span(least(both, (r) => r.date), most(both, (r) => r.date), year)}`);
  }
}
