/**
 * /start's reading: which export was dropped, which product leads, and every figure the
 * page shows, each saying which of the visitor's files it came from.
 *
 * Pure: no DOM, no storage, no network. The arithmetic is lib/call.js's (the reader /call
 * uses, golden-tested against the engine); this file only picks what leads and words it.
 * assets/start.js draws the model; scripts/start-page.test.mjs holds it to made-up
 * fixtures. Nothing here has a number of its own: every figure is the file's, the rate
 * card's published card fee applied to the file's prices, or the share the visitor typed.
 */
import * as call from "./call.js";

// The sentence the pay button prints when card payment is off. lib/checkout.js
// NOT_SWITCHED_ON says the same; the test holds the two together.
export const NOT_SWITCHED_ON = "Card payment is not switched on yet. Nothing was charged.";
export const CONTACT = "hagen.simmons@hubricon.com";

/** Every headline the page can show: at most 8 words each (the test counts). */
export const HEADLINES = {
  arrive: "See what each product keeps.",
  numbers: "Here is what your products keep.",
  noCostShopify: "Your file carries no cost yet.",
  noCostAmazon: "Amazon's reports carry no product cost.",
  checking: "Checking your payment…",
  confirming: "Your payment is still confirming.",
  couldNotCheck: "We could not check your payment.",
  notFound: "We could not find that payment.",
  paidShopify: "Paid. Now send your two files.",
  paidAmazon: "Paid. Your upload page is ready.",
  open: "No charge was made.",
  expired: "That card page timed out.",
  left: "You left the card page.",
};

// ---------------------------------------------------------------- formatting --
const MINUS = "−";
export const n = (v) => Number(v).toLocaleString("en-US");
/** Whole dollars, rounded toward zero, as /call prints a month. */
export const usd = (v) => `${v < 0 ? MINUS : ""}$${Math.floor(Math.abs(v)).toLocaleString("en-US")}`;
export const cents = (v) => `${v < 0 ? MINUS : ""}$${Math.abs(v).toFixed(2)}`;
const pct = (v) => `${(v * 100).toFixed(1)}%`;

// ------------------------------------------------------------ which file is it --
const FEE_COLUMNS = ["estimatedreferralfeeperunit", "referralfeeperunit", "estimatedreferralfee", "expectedfulfillmentfeeperunit",
  "expecteddomesticfulfilmentfeeperunit", "expecteddomesticfulfillmentfeeperunit", "estimatedfulfillmentfeeperunit", "fbafee", "estimatedfeetotal"];
const HEALTH_COLUMNS = ["invage0to90days", "inventoryage0to90days", "unitsshippedt30", "unitsshippedlast30days", "estimatedais181210days"];

export const FILE_KINDS = {
  shopify_products: { platform: "shopify", primary: true, name: "Shopify Products export", parse: call.parseShopifyProducts },
  shopify_orders: { platform: "shopify", primary: false, name: "Shopify Orders export", parse: call.parseShopifyOrders },
  fee_preview: { platform: "amazon", primary: true, name: "Amazon Fee Preview report", parse: call.parseFeePreview },
  inventory_health: { platform: "amazon", primary: false, name: "Amazon Inventory Health report", parse: call.parseInventoryHealth },
};

export const UNRECOGNISED = "This page reads a Shopify Products or Orders export, or an Amazon Fee Preview or Inventory Health report, as .csv or .txt. This file is none of them.";

/**
 * One drop zone takes four kinds of file, so the header row decides which (the design
 * spec's fixed order: Orders before Products, because an Orders export also has a
 * price-like column; Fee Preview and Inventory Health by a column only each carries,
 * because neither parser can refuse the other's file).
 */
export function detectKind(text) {
  let headers;
  try {
    ({ headers } = call.readTable(text));
  } catch (err) {
    return { kind: null, error: err.message };
  }
  const h = new Set(headers.map(call.normalize));
  const any = (...names) => names.some((x) => h.has(x));
  if (any("lineitemquantity") && any("lineitemprice") && any("createdat", "created")) return { kind: "shopify_orders" };
  if (any("handle") && any("variantprice", "price")) return { kind: "shopify_products" };
  if (any("sku", "sellersku", "msku") && any(...FEE_COLUMNS)) return { kind: "fee_preview" };
  if (any(...HEALTH_COLUMNS)) return { kind: "inventory_health" };
  return { kind: null };
}

/** What the zone says once a file is read: the reader's own words, as /call prints them. */
export function doneLine(kind, parsed) {
  if (kind === "shopify_orders") {
    return `${n(parsed.orders)} paid orders over ${n(parsed.days)} day${parsed.days === 1 ? "" : "s"} read`
      + (parsed.days < call.MIN_ORDER_DAYS ? ", under a week: too short to read a month from" : "");
  }
  if (kind === "shopify_products") return `${n(parsed.length)} variants read`;
  return `${n(parsed.length)} SKUs read`;
}

/**
 * A dropped file, read: { kind, parsed } or { error, detail }. Excel and .zip are
 * refused by name before anything is read, with the reader's own sentences.
 */
export function readExport(name, text) {
  if (/\.xlsx?$/i.test(name)) return { error: "That is an Excel file. Download or save it as .txt or .csv instead." };
  if (/\.zip$/i.test(name)) return { error: "Send the .csv itself. If a .zip arrives, unzip it first." };
  const { kind, error } = detectKind(text);
  if (!kind) return { error: UNRECOGNISED, detail: error ?? null };
  try {
    return { kind, parsed: FILE_KINDS[kind].parse(text) };
  } catch (err) {
    return { error: `That looks like your ${FILE_KINDS[kind].name}, but it could not be read.`, detail: err.message };
  }
}

// ------------------------------------------------------------ which product leads --
/** A product's key across reloads: the same file gives the same keys. */
export const keyOf = (m) => `${m.sku}␟${m.name ?? ""}`;
const labelOf = (m) => (m.name && m.sku !== m.name ? `${m.name} · ${m.sku}` : m.name || m.sku);

/**
 * With no sales to say which product matters, lead with the thinnest real one: among the
 * products priced at or above the middle price, the one that keeps least; ties go to the
 * higher price, then to the earlier row in the file. It skips gift wrap and samples, and
 * with one flat typed share it lands on the middle-priced product.
 */
export function defaultPick(margins, order = new Map()) {
  if (!margins.length) return null;
  const prices = margins.map((m) => m.price).sort((a, b) => a - b);
  const mid = prices[Math.floor((prices.length - 1) / 2)];
  const rank = (m) => order.get(keyOf(m)) ?? Infinity;
  let best = null;
  for (const m of margins) {
    if (m.price < mid) continue;
    if (!best || m.contribution < best.contribution
      || (m.contribution === best.contribution && (m.price > best.price || (m.price === best.price && rank(m) < rank(best))))) best = m;
  }
  return keyOf(best);
}

const fileOrder = (rows) => {
  const order = new Map();
  rows.forEach((r, i) => { const k = keyOf({ sku: r.sku, name: r.name ?? r.product_name }); if (!order.has(k)) order.set(k, i); });
  return order;
};

// ------------------------------------------------------------------ the model --
/**
 * Everything State B shows, from whatever was dropped: { platform, needsCost, headline,
 * from, lead, pickWhy, options, pick, receipt, tiles, table, note } or null when no
 * Products export or Fee Preview has been read. Every figure carries `source`, the words
 * that say which of the visitor's files it came from.
 */
export function readingModel(rc, files, { costShare = null, pick = null, today = new Date() } = {}) {
  if (files.shopify_products) return shopifyModel(rc, files, costShare, pick);
  if (files.fee_preview) return amazonModel(rc, files, costShare, pick, today);
  return null;
}

function choose(margins, pick, order, best) {
  const keys = margins.map(keyOf);
  if (pick && keys.includes(pick)) return { key: pick, chosen: true };
  if (best) return { key: keyOf(best), chosen: false, best: true };
  return { key: defaultPick(margins, order), chosen: false };
}

const typedSource = (costShare) => `est. from the ${Math.round(costShare * 1000) / 10}% you typed`;

function shopifyModel(rc, files, costShare, pick) {
  const products = files.shopify_products.parsed;
  const orders = files.shopify_orders?.parsed ?? null;
  const s = call.analyseShopify(rc, products, { costShare, orders });
  const paced = Boolean(s.orders);
  const from = paced ? "your files" : "your file";
  const margins = s.margins;
  const needsCost = margins.length === 0;
  const top = paced && margins[0] && margins[0].sales_month > 0 ? margins[0] : null;
  const picked = needsCost ? null : choose(margins, pick, fileOrder(products), top);
  const m = picked ? margins.find((x) => keyOf(x) === picked.key) : null;
  const pay = s.payments;
  const costWords = { cost_per_item: "Cost per item in your file", yours: "your cost file", assumed: costShare != null ? typedSource(costShare) : "" };

  let lead = null, receipt = [];
  if (m) {
    const monthly = paced && m.units_month > 0;
    lead = monthly
      ? { label: "Kept a month", value: usd(m.kept_month), money: m.kept_month > 0, source: "estimate, from your files",
          why: "Your sales of it in your Orders file, less the card fee and your cost. Before postage and ads." }
      : { label: "Kept a unit", value: cents(m.contribution), money: m.contribution > 0, source: "estimate, from your file",
          why: "The price in your file, less Shopify Payments' card fee and your cost. Before postage and ads." };
    lead.product = labelOf(m);
    receipt = [
      { k: "Price", v: cents(m.price), source: "from your file" },
      { k: "Shopify Payments card fee", v: cents(m.fee), source: "estimate, on your file's price" },
      { k: "Cost", v: cents(m.cost), source: costWords[m.cost_basis] },
    ];
    if (monthly) {
      receipt.push({ k: "Kept a unit", v: cents(m.contribution), source: "estimate, from your file" });
      receipt.push({ k: "Units a month", v: m.units_month.toFixed(1), source: "from your Orders file" });
    }
  }
  const pickWhy = !m ? "" : picked.best ? "Your best seller by sales in your Orders file. Pick any other."
    : picked.chosen ? "The product you picked." : "Shown first: your thinnest product at or above your middle price. Pick your best seller.";

  const tiles = [
    m
      ? { k: m.roas != null ? "Break-even ROAS, this product" : "Break-even ROAS: it keeps nothing", v: m.roas != null ? m.roas.toFixed(2) : "none", source: "estimate, from your file", money: false }
      : { k: "Break-even ROAS", v: "needs a cost", source: "type your cost share above, or fill Cost per item in your file", money: false, empty: true },
    { k: "Listed below their own compare-at", v: `${n(s.below)} of ${n(s.priced)}`, source: "live variants in your file", money: false },
    { k: "Parcels just past a pound line", v: n(s.parcels.length), source: "by the weights in your file", money: false },
    s.totals && margins.length
      ? { k: "Kept a month, every product with a cost", v: usd(s.totals.kept_month), source: "estimate, from your files", money: s.totals.kept_month > 0 }
      : { k: "Kept a month", v: "needs Orders", source: "add your Orders export to see it", money: false, empty: true },
  ];

  const head = ["Product", "Price", "Card fee", "Cost", "Kept a unit", "Break-even ROAS", ...(paced ? ["Units a month", "Kept a month"] : [])];
  const rows = margins.slice(0, 25).map((x) => [
    labelOf(x), cents(x.price), cents(x.fee), cents(x.cost), cents(x.contribution), x.roas != null ? x.roas.toFixed(2) : "none",
    ...(paced ? [x.units_month.toFixed(1), usd(x.kept_month)] : []),
  ]);
  const b = s.cost_bases;
  const bases = [b.cost_per_item ? `${n(b.cost_per_item)} at the Cost per item in your file (the unit cost alone: freight and packaging are not in it)` : null,
    b.assumed ? `${n(b.assumed)} at the ${Math.round(costShare * 1000) / 10}% of price you typed` : null].filter(Boolean);
  const note = [
    `Kept a unit is the price in your file, less Shopify Payments' card fee and your cost, before postage and ads. The fee is the Basic plan's published rate, ${(pay.rate * 100).toFixed(1)}% + ${Math.round(pay.fixed * 100)}¢, applied to your prices: other plans pay less, and another processor charges its own. Every figure here is an estimate.`,
    bases.length ? `Costs: ${bases.join("; ")}.` : "",
    s.no_cost ? `${n(s.no_cost)} variant${s.no_cost === 1 ? " has" : "s have"} no cost yet, so ${s.no_cost === 1 ? "it is" : "they are"} left out.` : "",
    "Break-even ROAS is the return an ad must bring before the sale keeps nothing: the price over what it keeps.",
    paced ? `${n(s.orders.orders)} paid orders over ${n(s.orders.days)} days in your Orders file set the pace. A month is your net sales in that file, less the same fee and your cost on every unit.` : "A Products export carries no sales, so these are per unit. Your Orders export turns them into a month.",
    margins.length > 25 ? `The first 25 of ${n(margins.length)} are shown.` : "",
  ].filter(Boolean).join(" ");

  return {
    platform: "shopify", needsCost, paced,
    headline: needsCost ? HEADLINES.noCostShopify : HEADLINES.numbers,
    from: `${n(s.priced)} live variants with a price, from ${files.shopify_products.name}${orders ? ` and ${files.shopify_orders.name}` : ""}`,
    costAsk: "What your goods cost you, as a share of the price. A rough number is fine.",
    costAlt: "Or fill in Cost per item in Shopify and export again.",
    lead, pickWhy,
    options: margins.map((x) => ({ key: keyOf(x), label: labelOf(x) })),
    pick: picked?.key ?? null,
    receipt, tiles, table: { head, rows }, note, source: from,
  };
}

function amazonModel(rc, files, costShare, pick, today) {
  const fees = files.fee_preview.parsed;
  const health = files.inventory_health?.parsed ?? null;
  const out = call.analyse(rc, { inventory: health || [], feePreview: fees, costShare, today });
  const margins = out.margins;
  const needsCost = margins.length === 0;
  const picked = needsCost ? null : choose(margins, pick, fileOrder(fees), null);
  const m = picked ? margins.find((x) => keyOf(x) === picked.key) : null;
  const t = out.totals;

  let lead = null, receipt = [];
  if (m) {
    lead = { label: "Kept a unit", value: cents(m.contribution), money: m.contribution > 0, source: "estimate, from your file",
      why: "The price in your file, less Amazon's fees in your file and your cost. Before ads.", product: labelOf(m) };
    receipt = [
      { k: "Price", v: cents(m.price), source: "from your file" },
      { k: "Amazon's fees a unit", v: cents(m.amazon_fees), source: "referral and fulfilment, from your file" },
      { k: "Cost", v: cents(m.cost), source: m.cost_basis === "yours" ? "your cost file" : typedSource(costShare) },
    ];
  }
  const pickWhy = !m ? "" : picked.chosen ? "The product you picked." : "Shown first: your thinnest product at or above your middle price. Pick your best seller.";
  const tiles = [
    m
      ? { k: "Break-even ACoS, this product", v: pct(m.acos), source: "estimate, from your file", money: false }
      : { k: "Break-even ACoS", v: "needs a cost", source: "type your cost share above", money: false, empty: true },
    health
      ? { k: "Units past a fee edge, a month", v: usd(t.edges), source: "estimate, from your files", money: t.edges > 0 }
      : { k: "SKUs just past a fee edge", v: n(out.edges.length), source: "Amazon's own measurement, in your file", money: false },
    health
      ? { k: "Aged-inventory surcharge, a month", v: usd(t.aged), source: "estimate, from your Inventory Health file", money: t.aged > 0 }
      : { k: "Aged-inventory surcharge, a month", v: "needs Inventory Health", source: "add Manage Inventory Health to see it", money: false, empty: true },
    health
      ? { k: "Low-inventory-level fee, a month", v: usd(t.low), source: "estimate, from your files", money: t.low > 0 }
      : { k: "Low-inventory-level fee, a month", v: "needs Inventory Health", source: "add Manage Inventory Health to see it", money: false, empty: true },
  ];
  const head = ["Product", "Price", "Amazon's fees", "Cost", "Kept a unit", "Break-even ACoS"];
  const rows = margins.slice(0, 25).map((x) => [labelOf(x), cents(x.price), cents(x.amazon_fees), cents(x.cost), cents(x.contribution), pct(x.acos)]);
  const note = [
    "Kept a unit is the price in your Fee Preview, less Amazon's own referral and fulfilment fee estimates in the same file and your cost, before ads. Amazon's reports carry no cost, so the cost is the share you typed. Every figure here is an estimate.",
    "Break-even ACoS is what an ad sale can cost before the sale keeps nothing: what it keeps over its price.",
    health ? "A month is at the last 30 days' shipping pace in your Inventory Health file." : "Add Manage Inventory Health and the fee figures become a month.",
    margins.length > 25 ? `The first 25 of ${n(margins.length)} are shown.` : "",
  ].filter(Boolean).join(" ");

  return {
    platform: "amazon", needsCost, paced: Boolean(health),
    headline: needsCost ? HEADLINES.noCostAmazon : HEADLINES.numbers,
    from: `${n(fees.length)} SKUs, from ${files.fee_preview.name}${health ? ` and ${files.inventory_health.name}` : ""}`,
    costAsk: "What your goods cost you, landed, as a share of the price. A rough number is fine.",
    costAlt: "Amazon's reports never carry it, so this one number is yours.",
    lead, pickWhy,
    options: margins.map((x) => ({ key: keyOf(x), label: labelOf(x) })),
    pick: picked?.key ?? null,
    receipt, tiles, table: { head, rows }, note, source: health ? "your files" : "your file",
  };
}
