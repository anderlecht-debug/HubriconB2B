/**
 * The owner's papers beside their exports' own rows (docs/build/PAPER.md), so every list and tool that reads a bill, an
 * order or an invoice reads these too, and nothing is counted twice.
 *
 *   withPapers(inputs, papers)   the inputs with the lines of every paper in use added, in the rows lib/model.js reads,
 *                                and `placed`: { [paper's n]: { at: "there", day } the export carries it already
 *                                                            | { at: "waits", day } a sale newer than the last export } }
 *   hasRows(paper)               whether a paper's lines can join the rows at all
 *
 * A bill's export has no bill number in it, so a bill is known there by its supplier, its day and its money. Each line of
 * the export stands for one paper at most: two bills for the same money are two bills. An owner who says a paper is not
 * the one in the export (paper.apart) has it counted too.
 *
 * A sale newer than the last invoice exported waits for the next export: taken now, it would move the files' last day,
 * and every customer whose newer invoices are not here yet would look like one who stopped buying.
 *
 * Pure: no clock, no storage, no network.
 */
import { businessKey } from "./importer.js";
import { idKey, isSame, KIND_SAID, numberOf, perOf, usable } from "./paper.js";
import { itemIn, level, orderOf, totals } from "./paper_match.js";
import { lastDay } from "./last_day.js";

/** A paper's lines live at this many lines a paper, far above any export's own line numbers, so each line stays one key. */
const LINE_BASE = 9_000_000;
/** An export dates a bill the day it was entered, which can be some days after the day printed on it. */
const ENTERED_WITHIN = 6;
const BOUGHT = ["supplier_bill", "supplier_credit"], SOLD = ["sales_invoice", "sales_credit"];

export const hasRows = (p) => usable(p) && Boolean(p.date) && [...BOUGHT, ...SOLD, "purchase_order"].includes(p.kind);

const upper = (s) => String(s ?? "").replace(/\s+/g, " ").trim().toUpperCase();
const sumOf = (rows) => rows.reduce((s, r) => s + (r.cents ?? 0), 0);
const priced = (p) => p.lines.filter((l) => l.cents != null);
/** What one costs as the line has it, in cents and fractions of one. */
const eachCents = (l) => { if (l.cents != null && l.qty) return Math.abs(l.cents / l.qty); const n = numberOf(l.price); return n == null ? null : Math.abs(n * 100) / perOf(l); };
const plusDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

/** Which rows of one day are this paper: a row for each line, one row for the whole, or the day's rows together. */
const AS = [
  (p, rows) => { const left = [...rows], got = []; for (const l of priced(p)) { if (!l.cents) continue; const i = left.findIndex((r) => r.cents === l.cents); if (i < 0) return null; got.push(...left.splice(i, 1)); } return got.length ? got : null; },
  (p, rows) => { const r = rows.find((x) => x.cents === p.total || x.cents === sumOf(priced(p))); return r ? [r] : null; },
  (p, rows) => (rows.length && [p.total, sumOf(priced(p))].includes(sumOf(rows)) ? rows : null),
];
/** Map paper -> the export's day it is on. The surest matches first, each export row used once. */
function inExport(papers, rows, who, name) {
  const days = new Map(), found = new Map();
  for (const r of rows) { const k = `${businessKey(r[name])}|${r.when}`; (days.get(k) ?? days.set(k, new Set()).get(k)).add(r); }
  const take = (p, day, how) => {
    const left = days.get(`${businessKey(p[who])}|${day}`), got = left?.size ? how(p, [...left]) : null;
    if (got) { for (const r of got) left.delete(r); found.set(p, day); }
  };
  for (const how of AS) for (const p of papers) if (!found.has(p)) take(p, p.date, how);
  for (let d = 1; d <= ENTERED_WITHIN; d++) for (const how of AS) for (const p of papers) if (!found.has(p)) take(p, plusDays(p.date, d), how);
  return found;
}

export function withPapers(inputs, papers = []) {
  const used = (Array.isArray(papers) ? papers : []).filter((p) => p && hasRows(p) && Number.isInteger(p.n));
  if (!used.length) return inputs;
  const rows = [...(inputs.rows ?? [])], bills = [...(inputs.bills ?? [])], pos = [...(inputs.pos ?? [])];
  const n = { rows: rows.length, bills: bills.length, pos: pos.length }, placed = {};
  const suppliers = new Map([...bills, ...pos].map((b) => [businessKey(b.supplier), b.supplier])), customers = new Map(rows.map((r) => [businessKey(r.who), r.who]));
  const line = (p, l) => ({ line: LINE_BASE + p.n * 1000 + l.at, paper: `${KIND_SAID[p.kind]}${p.number ? ` ${p.number}` : ""}`, at: l.at });
  const there = (p, day) => { placed[p.n] = { at: "there", day: day ?? null }; };
  const of = (kinds) => used.filter((p) => kinds.includes(p.kind)), asked = (ps) => ps.filter((p) => !p.apart);

  const bought = of(BOUGHT), onExport = inExport(asked(bought), bills, "seller", "supplier");
  for (const p of bought) {
    if (onExport.has(p)) { there(p, onExport.get(p)); continue; }
    const supplier = suppliers.get(businessKey(p.seller)) ?? upper(p.seller);
    for (const l of priced(p)) { const each = eachCents(l); bills.push({ ...line(p, l), supplier, when: p.date, code: l.code, what: l.what, qty: l.qty, unitCents: each == null ? null : Math.round(each), cents: l.cents, credit: l.cents < 0, ...(l.unit ? { unit: l.unit } : {}) }); }
  }

  const sold = of(SOLD), last = lastDay(rows, inputs.today), numbered = rows.some((r) => r.invoice != null);
  // an invoice and the credit against it can share a number: each is looked for among its own
  const byNumber = (p) => rows.slice(0, n.rows).find((r) => r.invoice != null && idKey(r.invoice) === idKey(p.number) && (p.kind === "sales_credit" ? r.cents < 0 : r.cents >= 0));
  const unnumbered = inExport(asked(sold).filter((p) => !p.number || !numbered), rows, "buyer", "who");
  for (const p of sold) {
    const hit = p.apart ? null : p.number && numbered ? byNumber(p) : unnumbered.has(p) ? { when: unnumbered.get(p) } : null;
    if (hit) { there(p, hit.when); continue; }
    if (last && p.date > last) { placed[p.n] = { at: "waits", day: last }; continue; }
    const who = customers.get(businessKey(p.buyer)) ?? p.buyer;
    for (const l of priced(p)) { const each = eachCents(l); rows.push({ ...line(p, l), who, when: p.date, what: l.what, cents: l.cents, ...(p.number ? { invoice: p.number } : {}), ...(l.code ? { code: l.code } : {}), ...(l.qty != null ? { qty: l.qty } : {}), ...(l.unit ? { unit: l.unit } : {}), ...(each != null ? { unitCents: Math.round(each) } : {}), ...(p.due ? { due: p.due } : {}) }); }
  }

  for (const p of of(["purchase_order"])) {
    const no = orderOf(p), key = no && `${businessKey(p.seller)}|${idKey(no)}`, was = key && !p.apart && pos.slice(0, n.pos).find((r) => r.po && `${businessKey(r.supplier)}|${idKey(r.po)}` === key);
    if (was) { there(p, was.ordered); continue; }
    const slips = no ? papers.filter((s) => s && usable(s) && s.kind === "packing_slip" && s.date && isSame(s.seller, p.seller) && idKey(orderOf(s) ?? "") === idKey(no)) : [];
    const got = totals(slips), end = slips.reduce((m, s) => (s.date > m ? s.date : m), ""), supplier = suppliers.get(businessKey(p.seller)) ?? upper(p.seller);
    const taken = new Map();
    for (const l of p.lines) {
      // arrived on the day of the last slip, once the slips cover this line and the lines of the same item above it
      const [mine] = totals([{ ...p, lines: [l] }]), hit = mine && itemIn(l, got).hit, same = hit && level(mine, hit), before = taken.get(hit) ?? 0;
      if (same) taken.set(hit, before + same[0]);
      pos.push({ ...line(p, l), po: no, supplier, code: l.code, what: l.what, qty: l.qty, ordered: p.date, received: same && same[1] >= before + same[0] && end >= p.date ? end : null,
        // the slips so far cover part of it
        ...(same && l.qty > 0 && same[1] > before && same[1] < before + same[0] && end >= p.date ? { got: Math.round((l.qty * (same[1] - before) / same[0]) * 1e3) / 1e3, got_on: end } : {}), ...(l.unit ? { unit: l.unit } : {}) });
    }
  }
  const by = (k) => (a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0);
  return { ...inputs, ...(rows.length > n.rows ? { rows: rows.sort(by("when")) } : {}), ...(bills.length > n.bills ? { bills: bills.sort(by("when")) } : {}), ...(pos.length > n.pos ? { pos: pos.sort(by("ordered")) } : {}), ...(Object.keys(placed).length ? { placed } : {}) };
}
