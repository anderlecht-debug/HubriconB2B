/**
 * The Stale Price's figures (/learn/stale-price and its one page), printed from data/learn-stale-price.json,
 * which scripts/learn/stale_price.mjs works out with Hubris's own code on Henderson Supply's invented
 * invoices and supplier bills. Nothing here does arithmetic beyond formatting, a price less another, a
 * total over three months, and the share one figure is of another.
 *
 *   stalePriceFigures(d) -> { fill, blocks }
 */
import { priceGapSVG } from "../../assets/charts.mjs";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const day = (iso) => `${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8)}`;
const dayYear = (iso) => `${day(iso)}, ${iso.slice(0, 4)}`;
const monthYear = (iso) => `${MONTHS[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;
const dollars = (cents) => `$${Math.floor(cents / 100).toLocaleString("en-US")}`; // rounded down, as Hubris prints them
const money = (cents) => `$${(Math.round(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (v) => `${Math.round(v * 100)}%`;
const num = (v) => v.toLocaleString("en-US");

export function stalePriceFigures(d) {
  const { rules: R, file, rise, flour, oil, total, healthy } = d;
  const [cedar, pecan, trinity] = ["Cedar Creek Café", "Pecan Street Kitchen", "Trinity Taqueria"].map((n) => d.accounts.find((a) => a.name === n));
  if (!cedar || !pecan || !trinity || d.accounts.length !== 3) throw new Error("the example no longer has the three accounts the lessons teach on");
  const keepNow = oil.keep.at(-1).cents, keepMid = oil.keep[1].cents;
  const flourKeep = flour.price_cents + Math.round(flour.gap_cost_cents / flour.qty_90);
  const after = cedar.margin_90_cents + cedar.gain_90_cents;
  const fill = {
    learn_sp_lines: num(file.lines), learn_sp_bill_lines: num(file.bill_lines), learn_sp_accounts: num(file.accounts),
    learn_sp_first: monthYear(file.first), learn_sp_last: dayYear(file.last),
    learn_sp_months: num(R.months), learn_sp_others_rose: pct(R.others_rose), learn_sp_cost_rose: pct(R.cost_rose),
    learn_sp_window: num(R.window_days), learn_sp_min_month: dollars(R.min_month_cents),
    learn_sp_worth_lo: pct(R.worth[0]), learn_sp_worth_hi: pct(R.worth[1]),
    learn_sp_house_raise: `${R.house_raise_pct}%`, learn_sp_house_why: cedar.house.why,
    learn_sp_cost_day: day(rise.cost_day), learn_sp_others_day: day(rise.others_day), learn_sp_cost_pct: `${rise.cost_pct}%`,
    learn_sp_raise_pct: `${cedar.raise_pct}%`,
    // lesson 1 and 2: Pecan Street Kitchen's flour against the other accounts
    learn_sp_flour_price: money(flour.price_cents), learn_sp_flour_since: monthYear(flour.since), learn_sp_flour_days: num(flour.days_at_price),
    learn_sp_flour_others_now: money(flour.others_now_cents), learn_sp_flour_others_then: money(flour.others_then_cents),
    learn_sp_flour_bag_gap: money(flour.others_now_cents - flour.price_cents), learn_sp_flour_qty: num(flour.qty_90),
    learn_sp_flour_gap_others: money(flour.gap_others_cents),
    learn_sp_flour_cost_then: money(flour.cost_then_cents), learn_sp_flour_cost_now: money(flour.cost_now_cents),
    learn_sp_flour_cost_up: money(flour.cost_now_cents - flour.cost_then_cents),
    learn_sp_flour_dollars: money(flour.price_cents + flour.cost_now_cents - flour.cost_then_cents),
    learn_sp_flour_share: money(flourKeep), learn_sp_flour_share_up: money(flourKeep - flour.price_cents),
    learn_sp_flour_gap_cost: money(flour.gap_cost_cents),
    // lesson 3: Cedar Creek Café's fryer oil against its cost
    learn_sp_oil_price: money(oil.price_cents), learn_sp_oil_cost_then: money(oil.cost_then_cents), learn_sp_oil_cost_mid: money(oil.cost[1].cents),
    learn_sp_oil_cost_now: money(oil.cost_now_cents), learn_sp_oil_cost_day2: day(oil.cost.at(-1).from),
    learn_sp_oil_cost_pct: pct(oil.cost_now_cents / oil.cost_then_cents - 1),
    learn_sp_oil_keep_mid: money(keepMid), learn_sp_oil_keep_now: money(keepNow), learn_sp_oil_jug_gap: money(keepNow - oil.price_cents),
    learn_sp_oil_qty: num(oil.qty_90), learn_sp_oil_gap_cost: money(oil.gap_cost_cents),
    learn_sp_oil_others_now: money(oil.others_now_cents), learn_sp_oil_others_jug: money(oil.others_now_cents - oil.price_cents),
    learn_sp_oil_gap_others: money(oil.gap_others_cents),
    // the three accounts, as Hubris reads them
    learn_sp_cedar_rank: num(cedar.rank), learn_sp_cedar_year: dollars(cedar.year_cents), learn_sp_cedar_products: num(cedar.products.length),
    learn_sp_cedar_others: dollars(cedar.by_others.month_cents), learn_sp_cedar_cost: dollars(cedar.by_cost.month_cents),
    learn_sp_cedar_cost_cents: money(cedar.by_cost.month_cents),
    learn_sp_cedar_low: dollars(cedar.find.low_cents), learn_sp_cedar_high: dollars(cedar.find.high_cents),
    learn_sp_pecan_others: dollars(pecan.by_others.month_cents), learn_sp_pecan_cost: dollars(pecan.by_cost.month_cents),
    learn_sp_pecan_low: dollars(pecan.find.low_cents), learn_sp_pecan_high: dollars(pecan.find.high_cents),
    learn_sp_trinity_others: dollars(trinity.by_others.month_cents), learn_sp_trinity_cost: dollars(trinity.by_cost.month_cents),
    learn_sp_trinity_low: dollars(trinity.find.low_cents), learn_sp_trinity_high: dollars(trinity.find.high_cents),
    learn_sp_total_month: dollars(total.cost_month_cents), learn_sp_total_low: dollars(total.low_cents), learn_sp_total_high: dollars(total.high_cents),
    // lesson 6: what a rise risks at Cedar Creek, over the last 90 days
    learn_sp_cedar_sales90: dollars(cedar.sales_90_cents), learn_sp_cedar_margin90: dollars(cedar.margin_90_cents),
    learn_sp_cedar_margin_pct: pct(cedar.margin_90_cents / cedar.sales_90_cents), learn_sp_cedar_gain90: dollars(cedar.gain_90_cents),
    learn_sp_cedar_after90: dollars(after), learn_sp_cedar_can_lose: `${Math.floor((cedar.gain_90_cents / after) * 100)}%`,
    // the healthy account beside them
    learn_sp_joe_products: num(healthy.products.length), learn_sp_joe_salsa: money(healthy.products.find((p) => p.code === "SAL04").price_cents),
  };
  // Cedar Creek's six products, one row each: every figure a fill, so the page types none
  cedar.products.forEach((p, i) => {
    fill[`learn_sp_ct_${i}_what`] = p.what;
    fill[`learn_sp_ct_${i}_price`] = money(p.price_cents);
    fill[`learn_sp_ct_${i}_others`] = money(p.others_now_cents);
    fill[`learn_sp_ct_${i}_cost`] = `${money(p.cost_then_cents)} → ${money(p.cost_now_cents)}`;
    fill[`learn_sp_ct_${i}_qty`] = num(p.qty_90);
    fill[`learn_sp_ct_${i}_month`] = money(p.gap_cost_cents / 3);
  });
  const rows = cedar.products.map((_, i) => `<tr><th scope="row"><span data-fill="learn_sp_ct_${i}_what">${fill[`learn_sp_ct_${i}_what`]}</span></th>` +
    ["month", "price", "others", "cost", "qty"].map((k) => `<td class="num"><span data-fill="learn_sp_ct_${i}_${k}">${fill[`learn_sp_ct_${i}_${k}`]}</span></td>`).join("") + "</tr>").join("\n");
  const table = `<div class="table-scroll" role="region" aria-label="Cedar Creek Café's six products, a month behind your cost" tabindex="0"><table class="data">
<thead><tr><th scope="col">Product</th><th scope="col">A month behind cost</th><th scope="col">Its price</th><th scope="col">Others pay</th><th scope="col">Your cost, then → now</th><th scope="col">Bought, last 90 days</th></tr></thead>
<tbody>
${rows}
</tbody>
<tfoot><tr><th scope="row">All six</th><td class="num"><span data-fill="learn_sp_cedar_cost_cents">${fill.learn_sp_cedar_cost_cents}</span></td><td></td><td></td><td></td><td></td></tr></tfoot>
</table></div>`;
  // the rows add up to Hubris's own month for the account, or the table is not the account
  const sum = cedar.products.reduce((s, p) => s + Math.round(p.gap_cost_cents / 3), 0);
  if (Math.abs(sum - cedar.by_cost.month_cents) > cedar.products.length) throw new Error(`Cedar Creek's rows add to ${sum}, Hubris says ${cedar.by_cost.month_cents}`);

  const chart = (key, p) => ({
    [`sp-${key}-wide`]: priceGapSVG(p, { id: `sp-${key}-w`, w: 680, h: 260, m: { t: 14, r: 14, b: 34, l: 52 }, font: 13 }),
    [`sp-${key}-narrow`]: priceGapSVG(p, { id: `sp-${key}-n`, w: 360, h: 240, m: { t: 14, r: 10, b: 30, l: 46 }, font: 12, narrow: true }),
  });
  const base = { start: file.first, end: file.last };
  return {
    fill,
    blocks: {
      ...chart("flour", { ...base, mine: [{ from: file.first, cents: flour.price_cents }], ref: flour.others, who: flour.account, refLabel: "Your other accounts", unit: "a bag", product: flour.what }),
      ...chart("oil", { ...base, mine: [{ from: file.first, cents: oil.price_cents }], ref: oil.keep, who: oil.account, refLabel: "The price that keeps its markup", unit: "a jug", product: oil.what }),
      "sp-cedar-table": table,
    },
  };
}
