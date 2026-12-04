/**
 * The Slow Payer's figures (/learn/slow-payer and its one page), printed from data/learn-slow-payer.json,
 * which scripts/learn/slow_payer.mjs works out with Hubris's own code on Henderson Supply's invented invoices,
 * setup and bank statement. Nothing here does arithmetic beyond formatting, a figure less another and the
 * share one figure is of another.
 *
 *   slowPayerFigures(d) -> { fill, blocks }
 */
import { payDaysSVG, payBookSVG } from "../../assets/charts.mjs";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const day = (iso) => `${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8)}`;
const dayYear = (iso) => `${day(iso)}, ${iso.slice(0, 4)}`;
const monthYear = (iso) => `${MONTHS[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;
const dollars = (cents) => `$${Math.floor(cents / 100).toLocaleString("en-US")}`; // rounded down, as Hubris prints them
const money = (cents) => `$${(Math.round(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (v) => `${Math.round(v * 100)}%`;
const num = (v) => v.toLocaleString("en-US");

export function slowPayerFigures(d) {
  const { rules: R, file, account: n, contrast: joe, book, next_slow: next, discount, measured, deposits } = d;
  if (n.name !== "Northside Grill" || !n.find) throw new Error("the example no longer has the slow payer the lessons teach");
  const line = R.default_terms + R.days_past_terms;
  const over = book.filter((b) => b.past >= R.days_past_terms);
  // the lessons say Northside is the one account past the line, and every other pays inside its terms
  if (over.length !== 1 || over[0].name !== n.name || book.some((b) => b.name !== n.name && b.past > 0)) throw new Error("an account other than Northside Grill pays past its terms");
  if (n.past_due.length < 1) throw new Error("the lessons say some of Northside Grill's open invoices are already past due");
  const oldest = n.past_due.reduce((a, x) => (x.past_due > a.past_due ? x : a));
  const deposit = deposits.at(-1);
  const fill = {
    learn_spay_lines: num(file.lines), learn_spay_invoices: num(file.invoice_count), learn_spay_accounts: num(file.accounts),
    learn_spay_first: monthYear(file.first), learn_spay_last: dayYear(file.last),
    learn_spay_of: num(R.invoices), learn_spay_past_line: num(R.days_past_terms), learn_spay_terms: num(R.default_terms), learn_spay_line: num(line),
    learn_spay_worth_lo: pct(R.worth[0]), learn_spay_worth_hi: pct(R.worth[1]), learn_spay_assumption: R.assumption,
    learn_spay_measure_days: num(R.measure_days), learn_spay_stop_hours: num(R.stop_hours), learn_spay_house_top: num(R.house_top),
    learn_spay_house_week: num(R.house_messages_per_week), learn_spay_floor: dollars(R.floor_cents),
    // Northside Grill: how it pays, what that keeps waiting, the rule's reading
    learn_spay_n_rank: num(n.rank), learn_spay_n_invoices: num(n.invoices), learn_spay_n_since: monthYear(n.first_invoice),
    learn_spay_n_to_pay: num(n.to_pay), learn_spay_n_terms: num(n.terms), learn_spay_n_past: num(n.past),
    learn_spay_n_quickest: num(n.ever.quickest), learn_spay_n_slowest: num(n.ever.slowest), learn_spay_n_paid: num(n.paid_invoices),
    learn_spay_n_year: dollars(n.year.cents), learn_spay_n_year_invoices: num(n.year.invoices), learn_spay_n_per_day: money(n.year.per_day_cents),
    learn_spay_n_tied: dollars(n.tied_cents),
    learn_spay_n_low: dollars(n.find.low_cents), learn_spay_n_high: dollars(n.find.high_cents),
    learn_spay_n_detail: n.find.detail, learn_spay_n_move: n.find.move,
    learn_spay_n_open: num(n.open.length), learn_spay_n_open_cents: money(n.open_cents),
    learn_spay_n_past_due: num(n.past_due.length), learn_spay_n_past_due_cents: money(n.past_due_cents),
    learn_spay_n_oldest_days: num(oldest.past_due), learn_spay_n_oldest_no: oldest.number, learn_spay_n_oldest_due: day(oldest.due),
    // Joe's Diner beside it
    learn_spay_joe_to_pay: num(joe.to_pay), learn_spay_joe_terms: num(joe.terms), learn_spay_joe_inside: num(joe.terms - joe.to_pay), learn_spay_joe_rank: num(joe.rank),
    // the whole book
    learn_spay_book: num(book.length), learn_spay_fewer: d.fewer.join(", "), learn_spay_next_name: next.name, learn_spay_next_to_pay: num(next.to_pay),
    // a discount for paying early, worked on Northside as an illustration
    learn_spay_disc_pct: pct(discount.pct), learn_spay_disc_days: num(discount.days), learn_spay_disc_year: dollars(discount.year_cents),
    // the bank statement says the same as the invoice file
    learn_spay_dep_date: dayYear(deposit.date), learn_spay_dep_line: deposit.description, learn_spay_dep_amount: money(deposit.cents), learn_spay_dep_no: deposit.number,
    // the note Hubris writes, and how a call is judged: Hubris's own measure on the file's last thirty days
    learn_spay_note: d.note,
    learn_spay_asif: day(measured.as_if), learn_spay_asif_paid: num(measured.paid_since), learn_spay_measured_says: measured.says,
    learn_spay_measured_credit: dollars(measured.credited_cents),
    learn_spay_band_low: dollars(measured.band_cents[0]), learn_spay_band_high: dollars(measured.band_cents[1]),
  };
  // Northside's last six paid invoices, one row each: every figure a fill, so the page types none
  n.last6.forEach((x, i) => {
    fill[`learn_spay_lt_${i}_no`] = x.number;
    fill[`learn_spay_lt_${i}_when`] = day(x.when);
    fill[`learn_spay_lt_${i}_amount`] = money(x.cents);
    fill[`learn_spay_lt_${i}_due`] = day(x.due);
    fill[`learn_spay_lt_${i}_paid`] = day(x.paid);
    fill[`learn_spay_lt_${i}_days`] = num(x.days);
    fill[`learn_spay_lt_${i}_past`] = num(x.past);
  });
  const rows = n.last6.map((_, i) => `<tr><th scope="row"><span data-fill="learn_spay_lt_${i}_when">${fill[`learn_spay_lt_${i}_when`]}</span></th>` +
    ["past", "days", "paid", "due", "amount", "no"].map((k) => `<td class="num"><span data-fill="learn_spay_lt_${i}_${k}">${fill[`learn_spay_lt_${i}_${k}`]}</span></td>`).join("") + "</tr>").join("\n");
  const table = `<div class="table-scroll" role="region" aria-label="Northside Grill's last six paid invoices, against its terms" tabindex="0"><table class="data">
<thead><tr><th scope="col">Invoiced</th><th scope="col">Days past terms</th><th scope="col">Days to pay</th><th scope="col">Paid</th><th scope="col">Due</th><th scope="col">Amount</th><th scope="col">Invoice</th></tr></thead>
<tbody>
${rows}
</tbody>
<tfoot><tr><th scope="row">The middle</th><td class="num"><span data-fill="learn_spay_n_past">${fill.learn_spay_n_past}</span></td><td class="num"><span data-fill="learn_spay_n_to_pay">${fill.learn_spay_n_to_pay}</span></td><td></td><td></td><td></td><td></td></tr></tfoot>
</table></div>`;

  const wide = { w: 680, h: 270, m: { t: 14, r: 14, b: 50, l: 44 }, font: 13 };
  const narrow = { w: 360, h: 260, m: { t: 14, r: 10, b: 50, l: 36 }, font: 12, narrow: true };
  const pays = { who: n.name, terms: n.terms, invoices: n.last6.map((x) => ({ when: x.when, days: x.days })) };
  const ranked = { terms: R.default_terms, line, accounts: book.map((b) => ({ name: b.name, to_pay: b.to_pay })) };
  return {
    fill,
    blocks: {
      "spay-days-wide": payDaysSVG(pays, { id: "spay-days-w", ...wide, m: { ...wide.m, r: 78 } }),
      "spay-days-narrow": payDaysSVG(pays, { id: "spay-days-n", ...narrow, m: { ...narrow.m, r: 52 } }),
      "spay-book-wide": payBookSVG(ranked, { id: "spay-book-w", ...wide, h: 290, m: { t: 14, r: 14, b: 34, l: 44 } }),
      "spay-book-narrow": payBookSVG(ranked, { id: "spay-book-n", ...narrow, m: { t: 14, r: 10, b: 30, l: 36 } }),
      "spay-north-table": table,
    },
  };
}
