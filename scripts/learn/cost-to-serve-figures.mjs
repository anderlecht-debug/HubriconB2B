/**
 * Cost to Serve's figures (/learn/cost-to-serve and its one page), printed from data/learn-cost-to-serve.json,
 * which scripts/learn/cost_to_serve.mjs works out with Hubris's own code on Henderson Supply's invented invoice
 * lines, supplier bills and setup. Nothing here does arithmetic beyond formatting, a figure less another and a
 * product of two.
 *
 *   costToServeFigures(d) -> { fill, blocks }
 */
import { serveBookSVG } from "../../assets/charts.mjs";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const day = (iso) => `${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8)}`;
const dayYear = (iso) => `${day(iso)}, ${iso.slice(0, 4)}`;
const monthYear = (iso) => `${MONTHS[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;
const dollars = (cents) => `$${Math.floor(cents / 100).toLocaleString("en-US")}`; // rounded down, as Hubris prints them
const money = (cents) => `${cents < 0 ? "−" : ""}$${(Math.round(Math.abs(cents)) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (v) => `${Math.round(v * 100)}%`;
const pct1 = (v) => `${(Math.round(v * 1000) / 10).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
const num = (v) => v.toLocaleString("en-US");
const days = (v) => num(v); // a median of days can end in a half

export function costToServeFigures(d) {
  const { rules: R, file, totals, near, joe, under, call } = d;
  if (d.costly_calls !== 0) throw new Error("the lessons say Hubris makes no cost-to-serve call on the example");
  if (under.length !== 2 || under.some((u) => !u.small_drop)) throw new Error("the lessons teach two accounts under water, both small drops");
  if (call.kind !== "price" || !call.near_go) throw new Error("the lessons say a cost-to-serve call is a price move, free for an account outside the top ones");
  const [worst, next] = under;
  const nr = d.not_read[0];
  const fill = {
    learn_cts_lines: num(file.lines), learn_cts_accounts: num(file.accounts), learn_cts_with_drive: num(file.with_drive), learn_cts_six_lines: num(file.six_lines),
    learn_cts_first: monthYear(file.first), learn_cts_last: dayYear(file.last), learn_cts_from: dayYear(R.from), learn_cts_last_short: day(file.last),
    // the rule
    learn_cts_says: R.says, learn_cts_rate: pct(R.money_rate), learn_cts_per_minute: money(R.per_minute_usd * 100), learn_cts_legs: num(R.legs),
    learn_cts_min_deliveries: num(R.min_deliveries), learn_cts_window: num(R.window_days),
    learn_cts_worth_low: pct(R.worth[0]), learn_cts_worth_high: pct(R.worth[1]), learn_cts_assumption: R.assumption,
    learn_cts_measure_days: num(R.measure_days), learn_cts_stop_hours: num(R.stop_hours), learn_cts_heads_up: num(R.heads_up), learn_cts_heads_up_says: R.heads_up_says,
    learn_cts_sd_of: num(R.small_drop_of), learn_cts_sd_under: num(R.small_drop_under),
    // Joe's Diner, through lessons 1 to 3
    learn_cts_joe_minutes: num(joe.drive_minutes), learn_cts_joe_drive: money(joe.delivery_cents), learn_cts_joe_deliveries: num(joe.deliveries),
    learn_cts_joe_sales: money(joe.sales_cents), learn_cts_joe_margin: money(joe.margin_cents), learn_cts_joe_share: pct1(joe.margin_share),
    learn_cts_joe_drives: money(joe.drives_cents), learn_cts_joe_wait_days: days(joe.wait_days), learn_cts_joe_wait: money(joe.wait_cents), learn_cts_joe_net: money(joe.net_cents),
    learn_cts_joe_paid: num(joe.paid), learn_cts_joe_last_date: day(joe.last.when), learn_cts_joe_last_sales: money(joe.last.sales_cents), learn_cts_joe_last_margin: money(joe.last.margin_cents),
    learn_cts_joe_after: money(joe.last.margin_cents - joe.delivery_cents),
    // the waiting
    learn_cts_slow_name: d.slowest[0].name, learn_cts_slow_days: days(d.slowest[0].wait_days), learn_cts_slow_wait: money(d.slowest[0].wait_cents), learn_cts_slow_sales: money(d.slowest[0].sales_cents),
    learn_cts_dear_name: d.dearest_wait.name, learn_cts_dear_days: days(d.dearest_wait.wait_days), learn_cts_dear_wait: money(d.dearest_wait.wait_cents), learn_cts_dear_sales: money(d.dearest_wait.sales_cents),
    // the book
    learn_cts_read: num(totals.read), learn_cts_deliveries: num(totals.deliveries), learn_cts_sales: money(totals.sales_cents), learn_cts_margin: money(totals.margin_cents),
    learn_cts_drives: money(totals.drives_cents), learn_cts_wait: money(totals.wait_cents), learn_cts_net: money(totals.net_cents),
    learn_cts_above: num(totals.read - under.length), learn_cts_under: num(under.length),
    learn_cts_nr_name: nr.name, learn_cts_nr_deliveries: num(nr.deliveries), learn_cts_nr_last: day(nr.last_order),
    // the two under water, and the small-drop finds Hubris keeps for them
    learn_cts_worst_name: worst.name, learn_cts_worst_net: money(worst.net_cents), learn_cts_worst_margin: money(worst.margin_cents), learn_cts_worst_drives: money(worst.drives_cents),
    learn_cts_worst_deliveries: num(worst.deliveries), learn_cts_worst_drive: money(worst.delivery_cents), learn_cts_worst_wait: money(worst.wait_cents),
    learn_cts_worst_as_low: dollars(worst.as_cost_to_serve.low_cents), learn_cts_worst_as_high: dollars(worst.as_cost_to_serve.high_cents), learn_cts_worst_year: money(-worst.net_cents * 2),
    learn_cts_worst_sd_low: dollars(worst.small_drop.low_cents), learn_cts_worst_sd_high: dollars(worst.small_drop.high_cents), learn_cts_worst_sd_detail: worst.small_drop.detail,
    learn_cts_worst_sd_move: worst.small_drop.move, learn_cts_worst_paid: num(worst.drives_paid),
    learn_cts_next_name: next.name, learn_cts_next_net: money(next.net_cents),
    // the account closest to the line
    learn_cts_near_name: near.name, learn_cts_near_deliveries: num(near.deliveries), learn_cts_near_sales: money(near.sales_cents), learn_cts_near_margin: money(near.margin_cents),
    learn_cts_near_share: pct1(near.margin_share), learn_cts_near_minutes: num(near.drive_minutes), learn_cts_near_drive: money(near.delivery_cents), learn_cts_near_drives: money(near.drives_cents),
    learn_cts_near_wait_days: days(near.wait_days), learn_cts_near_wait: money(near.wait_cents), learn_cts_near_net: money(near.net_cents),
    learn_cts_near_each: money(near.per_delivery_sales_cents), learn_cts_near_first: day(near.first_in),
    learn_cts_tip_deliveries: num(near.tip.deliveries), learn_cts_tip_more: num(near.tip.more), learn_cts_tip_each: money(near.tip.sales_each_cents),
    learn_cts_tip_minutes: num(near.tip.minutes), learn_cts_tip_share: pct1(near.tip.share), learn_cts_near_pays: money(near.pays_cents),
    // the note a buyer would get
    learn_cts_note: call.note,
  };

  // Joe's Diner's last delivery, line by line, each at that day's cost
  joe.last.lines.forEach((l, i) => {
    fill[`learn_cts_jl_${i}_what`] = l.what;
    fill[`learn_cts_jl_${i}_qty`] = num(l.qty);
    fill[`learn_cts_jl_${i}_price`] = money(l.price_cents);
    fill[`learn_cts_jl_${i}_cost`] = l.cost_cents == null ? "–" : money(l.cost_cents);
    fill[`learn_cts_jl_${i}_margin`] = money(l.margin_cents);
  });
  const jrows = joe.last.lines.map((l, i) => `<tr><th scope="row"><span data-fill="learn_cts_jl_${i}_what">${fill[`learn_cts_jl_${i}_what`]}</span></th>` +
    ["qty", "price", "cost", "margin"].map((k) => `<td class="num"><span data-fill="learn_cts_jl_${i}_${k}">${fill[`learn_cts_jl_${i}_${k}`]}</span></td>`).join("") + "</tr>").join("\n");
  const joeTable = `<div class="table-scroll" role="region" aria-label="Joe's Diner's delivery of ${day(joe.last.when)}, line by line, at that day's cost" tabindex="0"><table class="data">
<thead><tr><th scope="col">Product</th><th scope="col">Qty</th><th scope="col">Price</th><th scope="col">Cost that day</th><th scope="col">Margin</th></tr></thead>
<tbody>
${jrows}
</tbody>
<tfoot><tr><th scope="row">The delivery</th><td></td><td class="num"><span data-fill="learn_cts_joe_last_sales">${fill.learn_cts_joe_last_sales}</span></td><td></td><td class="num"><span data-fill="learn_cts_joe_last_margin">${fill.learn_cts_joe_last_margin}</span></td></tr></tfoot>
</table></div>`;

  // the slowest to pay, with what the waiting cost over the six months
  d.slowest.forEach((s, i) => {
    fill[`learn_cts_sw_${i}_name`] = s.name;
    fill[`learn_cts_sw_${i}_days`] = days(s.wait_days);
    fill[`learn_cts_sw_${i}_sales`] = money(s.sales_cents);
    fill[`learn_cts_sw_${i}_wait`] = money(s.wait_cents);
  });
  const wrows = d.slowest.map((s, i) => `<tr><th scope="row"><span data-fill="learn_cts_sw_${i}_name">${s.name}</span></th>` +
    ["days", "sales", "wait"].map((k) => `<td class="num"><span data-fill="learn_cts_sw_${i}_${k}">${fill[`learn_cts_sw_${i}_${k}`]}</span></td>`).join("") + "</tr>").join("\n");
  const waitTable = `<div class="table-scroll" role="region" aria-label="The accounts slowest to pay, and what waiting for their money cost over six months" tabindex="0"><table class="data">
<thead><tr><th scope="col">Account</th><th scope="col">Middle days to pay</th><th scope="col">Sales, six months</th><th scope="col">Waiting cost</th></tr></thead>
<tbody>
${wrows}
</tbody>
</table></div>`;

  // the bottom of the book: the accounts under water and the six closest above the line
  const read = d.book.filter((b) => b.state !== "not read");
  const bottom = read.slice(-(under.length + 6));
  const STATE = { pays: "Pays its way", "small drop": "A small drop", costly: "Costly to serve" };
  bottom.forEach((b, i) => {
    fill[`learn_cts_bt_${i}_name`] = b.name;
    fill[`learn_cts_bt_${i}_deliveries`] = num(b.deliveries);
    fill[`learn_cts_bt_${i}_margin`] = money(b.margin_cents);
    fill[`learn_cts_bt_${i}_drives`] = money(b.drives_cents);
    fill[`learn_cts_bt_${i}_wait`] = money(b.wait_cents);
    fill[`learn_cts_bt_${i}_net`] = money(b.net_cents);
    fill[`learn_cts_bt_${i}_state`] = STATE[b.state];
  });
  const brows = bottom.map((b, i) => `<tr><th scope="row"><span data-fill="learn_cts_bt_${i}_name">${b.name}</span></th>` +
    ["deliveries", "margin", "drives", "wait", "net"].map((k) => `<td class="num"><span data-fill="learn_cts_bt_${i}_${k}">${fill[`learn_cts_bt_${i}_${k}`]}</span></td>`).join("") +
    `<td><span data-fill="learn_cts_bt_${i}_state">${fill[`learn_cts_bt_${i}_state`]}</span></td></tr>`).join("\n");
  const bottomTable = `<div class="table-scroll" role="region" aria-label="The bottom of Henderson Supply's book over six months: margin, deliveries, waiting and what is left" tabindex="0"><table class="data">
<thead><tr><th scope="col">Account</th><th scope="col">Deliveries</th><th scope="col">Margin</th><th scope="col">Deliveries cost</th><th scope="col">Waiting cost</th><th scope="col">Left</th><th scope="col">Hubris reads it as</th></tr></thead>
<tbody>
${brows}
</tbody>
<tfoot><tr><th scope="row">Every account read</th><td class="num"><span data-fill="learn_cts_deliveries">${fill.learn_cts_deliveries}</span></td><td class="num"><span data-fill="learn_cts_margin">${fill.learn_cts_margin}</span></td><td class="num"><span data-fill="learn_cts_drives">${fill.learn_cts_drives}</span></td><td class="num"><span data-fill="learn_cts_wait">${fill.learn_cts_wait}</span></td><td class="num"><span data-fill="learn_cts_net">${fill.learn_cts_net}</span></td><td></td></tr></tfoot>
</table></div>`;

  const wide = { w: 680, h: 300, m: { t: 30, r: 16, b: 26, l: 52 }, font: 13 };
  const narrow = { w: 360, h: 280, m: { t: 30, r: 10, b: 24, l: 44 }, font: 12, narrow: true };
  const series = { accounts: read.map((b) => ({ name: b.name, net_cents: b.net_cents })), near: near.name };
  return {
    fill,
    blocks: {
      "cts-book-wide": serveBookSVG(series, { id: "cts-book-w", ...wide }),
      "cts-book-narrow": serveBookSVG(series, { id: "cts-book-n", ...narrow }),
      "cts-joe-table": joeTable,
      "cts-wait-table": waitTable,
      "cts-bottom-table": bottomTable,
    },
  };
}
