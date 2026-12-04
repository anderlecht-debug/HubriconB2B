/**
 * The Forgotten Rebate's figures (/learn/forgotten-rebate and its one page), printed from
 * data/learn-forgotten-rebate.json, which scripts/learn/forgotten_rebate.mjs works out with Hubris's own code on
 * Henderson Supply's invented supplier bills, setup and bank statement. Nothing here does arithmetic beyond
 * formatting, a figure less another and a sum of two.
 *
 *   forgottenRebateFigures(d) -> { fill, blocks }
 */
import { rebateQuartersSVG } from "../../assets/charts.mjs";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const day = (iso) => `${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8)}`;
const dayYear = (iso) => `${day(iso)}, ${iso.slice(0, 4)}`;
const monthYear = (iso) => `${MONTHS[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;
const dollars = (cents) => `$${Math.floor(cents / 100).toLocaleString("en-US")}`; // rounded down, as Hubris prints them
const money = (cents) => `$${(Math.round(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (v) => `${Math.round(v * 100)}%`;
const num = (v) => v.toLocaleString("en-US");
// a supplier as the bills name it, in capitals, read in the lessons' own type: "GULF COAST POULTRY" -> "Gulf Coast Poultry"
const named = (s) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
// "2026 Q3" -> "the third quarter of 2026"
const ORD = ["first", "second", "third", "fourth"];
const quarterWords = (q) => `the ${ORD[+q.slice(-1) - 1]} quarter of ${q.slice(0, 4)}`;

export function forgottenRebateFigures(d) {
  const { rules: R, file, tier, quarters, open, measured, call, suppliers, paid_since: since } = d;
  const q3 = quarters.find((q) => q.name === d.forgotten), q2 = quarters.find((q) => q.name === d.claimed);
  if (!q3?.find || q3.state !== "unclaimed") throw new Error("the example no longer has the forgotten quarter the lessons teach");
  if (!q2?.credit || q2.state !== "credited") throw new Error("the example no longer has the credited quarter the lessons teach");
  if (call.kind !== "internal" || !call.house.go) throw new Error("the lessons say a rebate is an internal move, inside the house rules");
  const before = quarters.filter((q) => q.state === "before the tier").at(-1);
  const sup = named(tier.supplier);
  const fill = {
    learn_fr_bill_lines: num(file.bill_lines), learn_fr_bills: num(file.bill_count), learn_fr_suppliers: num(file.suppliers),
    learn_fr_first: monthYear(file.first), learn_fr_last: dayYear(file.last),
    learn_fr_days: num(R.days), learn_fr_assumption: R.assumption, learn_fr_measure_days: num(R.measure_days),
    learn_fr_stop_hours: num(R.stop_hours), learn_fr_floor: dollars(R.floor_cents),
    // the tier the owner told Hubris about
    learn_fr_supplier: sup, learn_fr_supplier_bills: tier.supplier, learn_fr_tier: dollars(tier.threshold_cents), learn_fr_rate: pct(tier.rate),
    learn_fr_since: dayYear(tier.since), learn_fr_at_tier: dollars(open.at_tier_cents),
    learn_fr_before_name: quarterWords(before.name), learn_fr_before_spent: money(before.spent_cents),
    // the quarter credited
    learn_fr_q2_words: quarterWords(q2.name), learn_fr_q2_name: q2.name, learn_fr_q2_spent: money(q2.spent_cents), learn_fr_q2_past: money(q2.past_tier_cents),
    learn_fr_q2_owed: money(q2.owed_cents), learn_fr_q2_bills: num(q2.bills), learn_fr_q2_end: day(q2.end),
    learn_fr_q2_credit_date: day(q2.credit.when), learn_fr_q2_credit_days: num(q2.credit_days), learn_fr_q2_credit_bill: q2.credit.bill,
    learn_fr_q2_credit_what: q2.credit.what, learn_fr_q2_credit: money(q2.credit.cents),
    // the quarter forgotten: Hubris's own find
    learn_fr_q3_words: quarterWords(q3.name), learn_fr_q3_name: q3.name, learn_fr_q3_spent: money(q3.spent_cents), learn_fr_q3_past: money(q3.past_tier_cents),
    learn_fr_q3_owed: money(q3.owed_cents), learn_fr_q3_worth: dollars(q3.find.low_cents), learn_fr_q3_bills: num(q3.bills), learn_fr_q3_end: day(q3.end),
    learn_fr_q3_first_bill: q3.first_bill, learn_fr_q3_last_bill: q3.last_bill, learn_fr_q3_since_end: num((Date.parse(file.last) - Date.parse(q3.end)) / 86400000),
    learn_fr_q3_detail: q3.find.detail, learn_fr_q3_move: q3.find.move, learn_fr_says: q3.find.says,
    learn_fr_two: money(q2.owed_cents + q3.owed_cents),
    // the quarter still open
    learn_fr_open_words: quarterWords(open.name), learn_fr_open_spent: money(open.spent_cents), learn_fr_open_short: money(open.short_cents),
    learn_fr_open_weeks: num(open.weeks), learn_fr_open_week: money(open.per_week_cents), learn_fr_open_left: num(open.days_left), learn_fr_open_end: day(open.end),
    // the memo and the bank
    learn_fr_since_bills: num(since.bills), learn_fr_since_first: since.first.no, learn_fr_since_first_date: day(since.first.date), learn_fr_since_first_paid: money(since.first.paid),
    // the call, and how it is judged
    learn_fr_feed_out: call.feed_out,
    learn_fr_asif: day(measured.as_if), learn_fr_measured_says: measured.says, learn_fr_measured_credit: dollars(measured.credited_cents),
    learn_fr_q2_from: day(measured.q2_from), learn_fr_q2_says: measured.q2_says,
  };

  // every supplier's last full quarter, from the bills: the table the reader makes of their own in lesson 1
  const total = suppliers.reduce((s, x) => s + x.spent_cents, 0);
  fill.learn_fr_q3_all = money(total);
  suppliers.forEach((x, i) => {
    fill[`learn_fr_s_${i}_name`] = named(x.name);
    fill[`learn_fr_s_${i}_spent`] = money(x.spent_cents);
    fill[`learn_fr_s_${i}_bills`] = num(x.bills);
  });
  const srows = suppliers.map((x, i) => `<tr><th scope="row"><span data-fill="learn_fr_s_${i}_name">${fill[`learn_fr_s_${i}_name`]}</span></th>` +
    `<td class="num"><span data-fill="learn_fr_s_${i}_bills">${fill[`learn_fr_s_${i}_bills`]}</span></td><td class="num"><span data-fill="learn_fr_s_${i}_spent">${fill[`learn_fr_s_${i}_spent`]}</span></td>` +
    `<td>${x.tier ? "Told to Hubris" : ""}</td></tr>`).join("\n");
  const suppliersTable = `<div class="table-scroll" role="region" aria-label="What Henderson Supply bought from each supplier in ${quarterWords(q3.name)}" tabindex="0"><table class="data">
<thead><tr><th scope="col">Supplier</th><th scope="col">Bills</th><th scope="col">Bought</th><th scope="col">A rebate tier</th></tr></thead>
<tbody>
${srows}
</tbody>
<tfoot><tr><th scope="row">Every supplier</th><td></td><td class="num"><span data-fill="learn_fr_q3_all">${fill.learn_fr_q3_all}</span></td><td></td></tr></tfoot>
</table></div>`;

  // the tier's supplier, quarter by quarter since its first bill
  const STATE = { "before the tier": "Before the tier", "under the tier": "Under the tier", credited: "Credited", unclaimed: "No credit", "still open": "Still open", "not read yet": "Not read yet" };
  quarters.forEach((q, i) => {
    fill[`learn_fr_qt_${i}_name`] = q.name;
    fill[`learn_fr_qt_${i}_spent`] = money(q.spent_cents);
    fill[`learn_fr_qt_${i}_bills`] = num(q.bills);
    fill[`learn_fr_qt_${i}_owed`] = q.owed_cents ? money(q.owed_cents) : "–";
    fill[`learn_fr_qt_${i}_state`] = STATE[q.state];
  });
  const qrows = quarters.map((q, i) => `<tr><th scope="row"><span data-fill="learn_fr_qt_${i}_name">${q.name}</span></th>` +
    ["bills", "spent", "owed", "state"].map((k) => `<td${k === "state" ? "" : ` class="num"`}><span data-fill="learn_fr_qt_${i}_${k}">${fill[`learn_fr_qt_${i}_${k}`]}</span></td>`).join("") + "</tr>").join("\n");
  const quartersTable = `<div class="table-scroll" role="region" aria-label="${sup}'s bills, quarter by quarter, against the rebate tier" tabindex="0"><table class="data">
<thead><tr><th scope="col">Quarter</th><th scope="col">Bills</th><th scope="col">Bought</th><th scope="col">The tier owes</th><th scope="col">State</th></tr></thead>
<tbody>
${qrows}
</tbody>
</table></div>`;

  const wide = { w: 680, h: 290, m: { t: 34, r: 78, b: 50, l: 52 }, font: 13 };
  const narrow = { w: 360, h: 270, m: { t: 34, r: 40, b: 50, l: 40 }, font: 12, narrow: true };
  const series = { supplier: sup, tier: tier.threshold_cents / 100, quarters: quarters.map((q) => ({ name: q.name, spent: q.spent_cents / 100, state: q.state })) };
  return {
    fill,
    blocks: {
      "fr-quarters-wide": rebateQuartersSVG(series, { id: "fr-quarters-w", ...wide }),
      "fr-quarters-narrow": rebateQuartersSVG(series, { id: "fr-quarters-n", ...narrow }),
      "fr-suppliers-table": suppliersTable,
      "fr-quarters-table": quartersTable,
    },
  };
}
