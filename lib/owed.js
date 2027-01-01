/**
 * What still stands on one order: one definition, line by line (docs/build/ONTOLOGY.md, "What is owed").
 *
 *   A payment belongs to the line it stands on.
 *   It spreads to the other lines of that day only where they are plainly one invoice, by number: read under a clear
 *   heading, or under one the owner has said is the number. A heading that only suggests one never spreads it.
 *   A credit stands by itself: with no paid date of its own it still comes off what they owe, whatever its invoice did.
 *   A discount on an invoice is a part of it, and is settled with it.
 *   What a Balance column says is left on a line decides, over any paid date.
 *
 *   owedOf(lines, kindOf?) -> { paid, open, left, part }     lines: those of one order, as the files gave them
 *     kindOf: what each line is, as lib/orders.js decided it for the whole file, so a line is a credit here exactly where it is
 *           one there. Without it, by the line's own signs and the items on the invoice
 *     paid: the day it was paid, or null where something sold on it still stands
 *     open: true or false where the lines say so by themselves, else null: nothing on it is paid, and whether that means
 *           open rests on the other orders (lib/model.js)
 *     left: cents still to pay, or null for all of it. Below 0: they are owed it
 *     part: the day the rest of it was paid, where only some was
 *   plainNo(row) -> whether its number is plainly the invoice's
 *   balances(rows, said) -> [cents] | null            what a Balance column says is left on each line, said: { line: cents }; null
 *           where its figures can't be that, as a running balance can't
 * Pure.
 */
export const plainNo = (r) => r.invoice != null && (!r.marked || r.marked.sure === true);
const itemOf = (r) => String(r.code ?? r.what ?? "").toLowerCase();

export function owedOf(lines, kindOf = null) {
  const first = lines.find((r) => r.paid && !(r.cents < 0))?.paid ?? lines.find((r) => r.paid)?.paid ?? null, said = lines.find((r) => r.open != null)?.open ?? null;
  // what the receivables file says of the invoice is said of the whole of it
  if (said != null || lines.some((r) => r.left != null)) return { paid: first, open: said, left: lines.findLast((r) => r.left != null)?.left ?? null, part: null };
  const held = lines.some((r) => r.owing != null);
  if (!first && !held) return { paid: null, open: null, left: null, part: null };
  const sold = lines.filter((r) => r.cents > 0), goods = new Set(sold.map(itemOf));
  const credit = (r) => r.cents < 0 && ((kindOf ? kindOf(r) === "back" : r.qty < 0) || goods.has(itemOf(r)));
  const days = new Map();
  for (const r of sold) { const d = days.get(r.when) ?? days.set(r.when, { some: false, all: true }).get(r.when); d.some ||= Boolean(r.paid); d.all &&= Boolean(r.paid); }
  const settled = (r) => { const d = days.get(r.when); return Boolean(r.paid) || (d != null && !credit(r) && (plainNo(r) ? d.some : r.cents < 0 && d.all)); };
  const stands = lines.map((r) => ({ r, cents: r.owing ?? (settled(r) ? 0 : r.cents ?? 0) })).filter((x) => x.cents);
  const left = stands.reduce((t, x) => t + x.cents, 0);
  if (!stands.length || (left === 0 && first)) return { paid: first, open: first ? null : false, left: null, part: null };
  // only credits stand: what was sold on it is paid, and they are owed the rest
  const paid = stands.every((x) => x.cents < 0) ? first : null;
  return { paid, open: true, left, part: paid ? null : first };
}

export function balances(rows, said) {
  const at = rows.map((r) => said[r.line] ?? null), known = at.filter((b) => b != null).length;
  if (!known) return null;
  // one figure for the whole invoice, on each of its lines or on its first alone
  const by = new Map();
  rows.forEach((r, i) => { if (plainNo(r)) { const k = `${r.invoice}|${r.who}`; (by.get(k) ?? by.set(k, []).get(k)).push(i); } });
  const many = [...by.values()].filter((g) => g.length > 1), whole = (g) => { const b = [...new Set(g.map((i) => at[i]).filter((x) => x != null))], sum = g.reduce((t, i) => t + rows[i].cents, 0); return b.length === 1 && Math.abs(b[0]) <= Math.abs(sum) + 1 && b[0] * sum >= 0 ? b[0] : null; };
  const line = (i) => at[i] != null && Math.abs(at[i]) <= Math.abs(rows[i].cents) && at[i] * rows[i].cents >= 0;
  if (many.length && many.every((g) => whole(g) != null) && many.some((g) => whole(g) !== 0 && (new Set(g.map((i) => rows[i].cents)).size > 1 || g.some((i) => at[i] == null)))) {
    const out = rows.map((_, i) => at[i]);
    for (const g of many) { let left = whole(g); for (const i of g) { const take = rows[i].cents * left > 0 ? Math.sign(left) * Math.min(Math.abs(left), Math.abs(rows[i].cents)) : 0; out[i] = take; left -= take; } if (left) out[g[0]] += left; }
    return out.every((b, i) => b != null && (many.some((g) => g.includes(i)) || line(i))) ? out : null;
  }
  return rows.every((_, i) => line(i)) ? at : null;
}
