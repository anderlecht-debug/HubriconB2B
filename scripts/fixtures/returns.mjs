/**
 * Goods sent back, added to an invented company's invoice lines: from one invoice in seventeen, half of its first line
 * comes back four days later, on a credit of its own number. The public demo's files have none (scripts/fixtures/
 * trades.mjs), so whatever checks the product against those companies adds them here.
 *
 *   withReturns(rows, { every }) -> the lines, oldest first, with a credit for one invoice in `every`
 *
 * Pure: the same lines every time.
 */
const DAY = 86400000;
export function withReturns(rows, { every = 17 } = {}) {
  const end = rows.reduce((m, r) => (r.when > m ? r.when : m), ""), firsts = [...new Map(rows.filter((r) => r.cents > 0 && r.qty > 0 && r.invoice).map((r) => [r.invoice, r]).reverse()).values()].reverse();
  let line = rows.reduce((m, r) => Math.max(m, r.line), 0), no = 700;
  const back = firsts.filter((_, i) => i % every === every - 1).map((r) => ({ ...r, when: new Date(Date.parse(`${r.when}T00:00:00Z`) + 4 * DAY).toISOString().slice(0, 10), qty: -Math.max(1, Math.round(r.qty / 2)) }))
    .filter((r) => r.when <= end).map(({ due, paid, ...r }) => ({ ...r, line: ++line, invoice: `CM${no++}`, cents: Math.round(r.qty * (r.unitExact ?? r.unitCents)) }));
  return [...rows, ...back].sort((a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : 0));
}
