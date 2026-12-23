/**
 * The next file an invented owner would send, made from what they have sent before (docs/build/TOGETHER.md): the last week's
 * invoices exported again with this week's on the end, the way a real export overlaps. In it, planted on purpose: a
 * customer they never had, one they have written another way, a product they never sold, a price corrected on an invoice
 * already here, a line with no date, and most of the lines a second time. Every name in it is invented.
 *
 *   nextInvoices(rows)  nextBills(bills)      -> the file's text
 *   PLANTED                                   what a reading of it must say
 */
const DAY = 86400000, plus = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const cell = (v) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const usd = (c) => (c == null ? "" : (c / 100).toFixed(2));
const csv = (head, rows) => [head, ...rows].map((r) => r.map(cell).join(",")).join("\n") + "\n";

export const PLANTED = { customer: "Made-Up Orchard Supply", item: "Made-up test gasket", code: "MU-900" };

export function nextInvoices(rows, { days = 7 } = {}) {
  const last = rows.reduce((m, r) => (r.when > m ? r.when : m), ""), old = rows.filter((r) => r.when > plus(last, -days)).map((r) => ({ ...r }));
  const again = rows.filter((r) => r.when > plus(last, -days * 2) && r.when <= plus(last, -days)).map((r, i) => ({ ...r, when: plus(r.when, days * 2), invoice: r.invoice ? `N${r.invoice}` : `N${i}`, due: r.due ? plus(r.due, days * 2) : "", paid: "" }));
  const priced = old.find((r) => r.invoice && r.qty > 0 && r.unitCents > 0);
  if (priced) { priced.unitCents += 25; priced.cents = Math.round(priced.unitCents * priced.qty); }
  // the biggest of the week's customers, as someone else in the office types it
  const by = new Map();
  for (const r of again) by.set(r.who, (by.get(r.who) ?? 0) + 1);
  const typed = [...by].sort((a, b) => b[1] - a[1])[0]?.[0];
  for (const r of again) if (r.who === typed) { r.who = `${typed.toUpperCase()}.`; delete r.whoNo; }
  const day = again.at(-1)?.when ?? plus(last, 1), made = { who: PLANTED.customer, invoice: "N90001", when: day, what: PLANTED.item, code: PLANTED.code, qty: 12, unitCents: 450, cents: 5400, due: plus(day, 30) };
  const line = (r) => [r.who, r.invoice, r.when, r.due, r.paid, r.code, r.what, r.qty, usd(r.unitCents), usd(r.cents)];
  return csv(["Customer", "Invoice No", "Invoice Date", "Due Date", "Paid Date", "Product Code", "Product", "Qty", "Unit Price", "Amount"],
    [...old.map(line), ...again.map(line), line(made), [made.who, "N90002", "", "", "", PLANTED.code, PLANTED.item, 1, "4.50", "4.50"]]);
}

export function nextBills(bills, { days = 14 } = {}) {
  const last = bills.reduce((m, r) => (r.when > m ? r.when : m), ""), again = bills.filter((b) => b.when > plus(last, -days) && !b.credit).map((b, i) => ({ ...b, when: plus(b.when, days), bill: b.bill ? `N${b.bill}` : `N${i}`, unitCents: Math.round((b.unitCents ?? 0) * 1.06), cents: Math.round(b.cents * 1.06) }));
  return csv(["Vendor", "Bill No", "Bill Date", "Item Code", "Description", "Qty", "Unit Cost", "Amount"], [...again.map((b) => [b.supplier, b.bill, b.when, b.code, b.what, b.qty, usd(b.unitCents), usd(b.cents)]), ["", "", "", "", "Total", "", "", usd(again.reduce((t, b) => t + b.cents, 0))]]);
}
