/**
 * The Small Drop's figures (/learn/small-drop and its one page), printed from data/learn-small-drop.json,
 * which scripts/learn/small_drop.mjs works out with Hubris's own code on Henderson Supply's invented
 * invoices, supplier bills and setup. Nothing here does arithmetic beyond formatting, a figure less another,
 * a figure times a count, and the share one figure is of another.
 *
 *   smallDropFigures(d) -> { fill, blocks }
 */
import { dropsSVG, bookSVG } from "../../assets/charts.mjs";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const day = (iso) => `${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8)}`;
const dayYear = (iso) => `${day(iso)}, ${iso.slice(0, 4)}`;
const monthYear = (iso) => `${MONTHS[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;
const dollars = (cents) => `$${Math.floor(cents / 100).toLocaleString("en-US")}`; // rounded down, as Hubris prints them
const money = (cents) => `$${(Math.round(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (v) => `${Math.round(v * 100)}%`;
const num = (v) => v.toLocaleString("en-US");

export function smallDropFigures(d) {
  const { rules: R, file, contrast: joe, total, pays, fee, fortnight, measured, book } = d;
  const [lake, rowlett] = ["Lakeview Snack Bar", "Rowlett Bait & Grill"].map((n) => d.accounts.find((a) => a.name === n));
  if (!lake || !rowlett || d.accounts.length !== 2) throw new Error("the example no longer has the two accounts the lessons teach on");
  const flour = lake.last6.at(-1).lines[0];
  const over = book.filter((b) => b.after_cents >= 0);
  const next = over.at(-1);
  // the lessons say every other account's last six drops each earned more than its drive
  if (over.some((b) => b.short !== 0) || over.length !== book.length - d.accounts.length) throw new Error("an account other than the two small drops fell short of its drive");
  const net = (a) => a.year.margin_cents - a.year.drive_cents;
  if (net(lake) >= 0 || net(rowlett) >= 0) throw new Error("the lessons say a year of these drops costs more than it earns");
  const fill = {
    learn_sd_lines: num(file.lines), learn_sd_bill_lines: num(file.bill_lines), learn_sd_accounts: num(file.accounts),
    learn_sd_first: monthYear(file.first), learn_sd_last: dayYear(file.last),
    learn_sd_of: num(R.of), learn_sd_under: num(R.under), learn_sd_per_minute: money(R.per_minute_usd * 100),
    learn_sd_worth_lo: pct(R.worth[0]), learn_sd_worth_hi: pct(R.worth[1]),
    learn_sd_measure_days: num(R.measure_days), learn_sd_stop_hours: num(R.stop_hours), learn_sd_house_top: num(R.house_top),
    // Lakeview Snack Bar: the drive, the drop, the rule's reading
    learn_sd_lake_drive: num(lake.drive_minutes), learn_sd_lake_minutes: num(lake.drive_minutes * 2), learn_sd_lake_delivery: money(lake.delivery_cents),
    learn_sd_lake_orders: num(lake.orders), learn_sd_lake_since: monthYear(lake.first_order), learn_sd_lake_gap: num(lake.gap_days),
    learn_sd_lake_per_year: (Math.round(lake.per_year * 100) / 100).toFixed(2),
    learn_sd_flour: flour.what, learn_sd_flour_qty: num(flour.qty), learn_sd_flour_price: money(flour.price_cents), learn_sd_flour_cost: money(flour.cost_cents),
    learn_sd_flour_unit: money(flour.price_cents - flour.cost_cents),
    learn_sd_lake_sales: money(lake.last6.at(-1).sales_cents), learn_sd_lake_margin: money(lake.median_margin_cents),
    learn_sd_lake_short: num(lake.short), learn_sd_lake_shortfall: money(lake.shortfall_cents),
    learn_sd_lake_share: pct(lake.margin_share),
    learn_sd_lake_low: dollars(lake.find.low_cents), learn_sd_lake_high: dollars(lake.find.high_cents),
    learn_sd_lake_detail: lake.find.detail, learn_sd_lake_move: lake.find.move, learn_sd_assumption: lake.find.assumption,
    learn_sd_lake_rank: num(lake.rank),
    learn_sd_lake_year_drops: num(lake.year.deliveries), learn_sd_lake_year_margin: dollars(lake.year.margin_cents),
    learn_sd_lake_year_drive: dollars(lake.year.drive_cents), learn_sd_lake_year_net: dollars(-net(lake)),
    learn_sd_lake_year_sales: dollars(lake.year.sales_cents),
    // Rowlett Bait & Grill beside it
    learn_sd_row_drive: num(rowlett.drive_minutes), learn_sd_row_delivery: money(rowlett.delivery_cents), learn_sd_row_margin: money(rowlett.median_margin_cents),
    learn_sd_row_low: dollars(rowlett.find.low_cents), learn_sd_row_high: dollars(rowlett.find.high_cents), learn_sd_row_rank: num(rowlett.rank),
    learn_sd_row_year_net: dollars(-net(rowlett)),
    learn_sd_total_low: dollars(total.low_cents), learn_sd_total_high: dollars(total.high_cents),
    // Joe's Diner, the drop that pays
    learn_sd_joe_drive: num(joe.drive_minutes), learn_sd_joe_delivery: money(joe.delivery_cents), learn_sd_joe_min: money(joe.min_margin_cents),
    learn_sd_joe_margin: money(joe.median_margin_cents), learn_sd_joe_short: num(joe.short),
    // the whole book
    learn_sd_book: num(book.length), learn_sd_under_count: num(book.length - over.length),
    learn_sd_next_name: next.name, learn_sd_next_after: money(next.after_cents),
    // the fixes, worked on Lakeview
    learn_sd_pays_units: num(pays.units), learn_sd_pays_dollars: money(pays.dollars_cents), learn_sd_pays_order: money(pays.order_cents), learn_sd_pays_margin: money(pays.units * pays.unit_margin_cents),
    learn_sd_pays_less: num(pays.units - 1), learn_sd_pays_less_margin: money((pays.units - 1) * pays.unit_margin_cents),
    learn_sd_fee: money(fee.lakeview_cents), learn_sd_row_fee: money(fee.rowlett_cents),
    learn_sd_fortnight_qty: num(flour.qty * 2), learn_sd_fortnight_margin: money(fortnight.margin_cents), learn_sd_fortnight_short: money(-fortnight.after_cents),
    // how a call is judged: Hubris's own measure on the file's last thirty days
    learn_sd_asif: day(measured.as_if), learn_sd_asif_drops: num(measured.deliveries), learn_sd_measured_says: measured.says,
    learn_sd_measured_credit: dollars(measured.credited_cents),
    learn_sd_band_low: dollars(measured.band_cents[0]), learn_sd_band_high: dollars(measured.band_cents[1]),
  };
  // Lakeview's last six deliveries, one row each: every figure a fill, so the page types none
  lake.last6.forEach((x, i) => {
    fill[`learn_sd_lt_${i}_when`] = day(x.when);
    fill[`learn_sd_lt_${i}_bought`] = `${x.lines.map((l) => `${l.qty} × ${l.what}`).join(", ")}`;
    fill[`learn_sd_lt_${i}_sales`] = money(x.sales_cents);
    fill[`learn_sd_lt_${i}_margin`] = money(x.margin_cents);
    fill[`learn_sd_lt_${i}_short`] = money(lake.delivery_cents - x.margin_cents);
  });
  const rows = lake.last6.map((_, i) => `<tr><th scope="row"><span data-fill="learn_sd_lt_${i}_when">${fill[`learn_sd_lt_${i}_when`]}</span></th>` +
    ["short", "margin", "sales", "bought"].map((k) => `<td class="num"><span data-fill="learn_sd_lt_${i}_${k}">${fill[`learn_sd_lt_${i}_${k}`]}</span></td>`).join("") + "</tr>").join("\n");
  const table = `<div class="table-scroll" role="region" aria-label="Lakeview Snack Bar's last six deliveries, against the drive" tabindex="0"><table class="data">
<thead><tr><th scope="col">Delivered</th><th scope="col">Short of the drive</th><th scope="col">Margin</th><th scope="col">Sales</th><th scope="col">What it bought</th></tr></thead>
<tbody>
${rows}
</tbody>
<tfoot><tr><th scope="row">The drive, each time</th><td class="num"><span data-fill="learn_sd_lake_delivery">${fill.learn_sd_lake_delivery}</span></td><td></td><td></td><td></td></tr></tfoot>
</table></div>`;
  // the rows are the account's reading by the rule: every one short, by the shortfall Hubris averages
  const avg = lake.last6.reduce((s, x) => s + (lake.delivery_cents - x.margin_cents), 0) / lake.last6.length;
  if (Math.abs(avg - lake.shortfall_cents) > 0.5) throw new Error(`Lakeview's rows average ${avg}, Hubris says ${lake.shortfall_cents}`);

  const wide = { w: 680, h: 260, m: { t: 14, r: 14, b: 34, l: 52 }, font: 13 };
  const narrow = { w: 360, h: 240, m: { t: 14, r: 10, b: 30, l: 46 }, font: 12, narrow: true };
  const drops = { who: lake.name, delivery_cents: lake.delivery_cents, drops: lake.last6.map((x) => ({ when: x.when, margin_cents: x.margin_cents })) };
  const ranked = { accounts: book.map((b) => ({ name: b.name, after_cents: b.after_cents })) };
  return {
    fill,
    blocks: {
      "sd-drops-wide": dropsSVG(drops, { id: "sd-drops-w", ...wide }),
      "sd-drops-narrow": dropsSVG(drops, { id: "sd-drops-n", ...narrow, h: 250, m: { t: 14, r: 10, b: 44, l: 46 } }),
      "sd-book-wide": bookSVG(ranked, { id: "sd-book-w", ...wide, h: 280 }),
      "sd-book-narrow": bookSVG(ranked, { id: "sd-book-n", ...narrow, h: 260 }),
      "sd-lake-table": table,
    },
  };
}
