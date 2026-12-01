/**
 * /start's reading: which file was dropped (a bank statement, a Shopify or an Amazon export),
 * which product leads, what a raise on the owner's typed prices would be worth, the first
 * calls Hubricon would make, and every figure the page shows, each saying where it came from.
 *
 * Pure: no DOM, no storage, no network. A bank statement is read by lib/bank.js; a store's
 * arithmetic is lib/call.js's (the reader /call uses, golden-tested against the engine); this
 * file only picks what leads and words it. assets/start.js draws the model;
 * scripts/start-page.test.mjs holds it to made-up fixtures. Nothing here has a number of its
 * own: every figure is the file's, the rate card's published card fee applied to the file's
 * prices, a share the visitor typed, or the raise this file states as its assumption (RAISE).
 */
import * as call from "./call.js";
import * as bank from "./bank.js";
import { b64, unb64 } from "./money.js";

// The sentence the pay button prints when card payment is off. lib/checkout.js
// NOT_SWITCHED_ON says the same; the test holds the two together.
export const NOT_SWITCHED_ON = "Card payment is not switched on yet. Nothing was charged.";
export const CONTACT = "hagen.simmons@hubricon.com";

/** Every headline the page can show: at most 8 words each (the test counts). */
export const HEADLINES = {
  arrive: "Costs that crept up. What a raise keeps.",
  bank: "Here's what your bank file shows.",
  invoices: "Here's what your invoices show.",
  prices: "Here's what a raise would keep.",
  numbers: "Here is what your products keep.",
  noCostShopify: "Your file carries no cost yet.",
  noCostAmazon: "Amazon's reports carry no product cost.",
  checking: "Checking your payment…",
  confirming: "Your payment is still confirming.",
  couldNotCheck: "We could not check your payment.",
  notFound: "We could not find that payment.",
  paidBank: "Card saved. Your first call is next.",
  paidCall: "Here's where we start.",
  paidShopify: "Card saved. Now send your two files.",
  paidAmazon: "Card saved. Your upload page is ready.",
  stillHere: "Your numbers are still here.",
  open: "No charge was made.",
  expired: "That card page timed out.",
  left: "You left the card page.",
};

/** The one line under State B's headline, by what was read. */
export const LINES = {
  bank: "Every figure below is from your file, read in this browser.",
  invoices: "Every figure below is from your file, read in this browser.",
  prices: "Every figure below is from the numbers you typed, read in this browser.",
  call: "Every figure below is from the numbers in the link you were texted, read in this browser.",
  store: "Every figure below is from your file, read in this browser.",
};

// ---------------------------------------------------------------- formatting --
const MINUS = "−";
/** "A", "A and B", "A, B and C". */
const andList = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
export const n = (v) => Number(v).toLocaleString("en-US");
/** Whole dollars, rounded toward zero, as /call prints a month. */
export const usd = (v) => `${v < 0 ? MINUS : ""}$${Math.floor(Math.abs(v)).toLocaleString("en-US")}`;
export const cents = (v) => `${v < 0 ? MINUS : ""}$${Math.abs(v).toFixed(2)}`;
const pct = (v) => `${(v * 100).toFixed(1)}%`;
/** A bank figure in whole cents: "$612" when whole, "$8,926.67" when not. */
export const money = (c) => `${c < 0 ? MINUS : ""}$${(Math.abs(c) / 100).toLocaleString("en-US",
  { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
/** 'YYYY-MM-DD' -> 'MM/DD/YYYY', as a US bank prints it. */
export const usDate = (iso) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;
const WORD = ["no", "one", "two", "three", "four", "five"];
const count = (k, one, many = `${one}s`) => `${n(k)} ${k === 1 ? one : many}`;
const countWords = (k, one, many = `${one}s`) => `${k < WORD.length ? WORD[k] : n(k)} ${k === 1 ? one : many}`;
/** The file's own line numbers, a handful then how many more. */
export const linesOf = (lines, max = 6) => {
  const s = [...lines].sort((a, b) => a - b);
  return s.length <= max ? s.join(", ") : `${s.slice(0, max).join(", ")} and ${n(s.length - max)} more`;
};

// ------------------------------------------------------------ which file is it --
const FEE_COLUMNS = ["estimatedreferralfeeperunit", "referralfeeperunit", "estimatedreferralfee", "expectedfulfillmentfeeperunit",
  "expecteddomesticfulfilmentfeeperunit", "expecteddomesticfulfillmentfeeperunit", "estimatedfulfillmentfeeperunit", "fbafee", "estimatedfeetotal"];
const HEALTH_COLUMNS = ["invage0to90days", "inventoryage0to90days", "unitsshippedt30", "unitsshippedlast30days", "estimatedais181210days"];

export const FILE_KINDS = {
  bank_statement: { platform: "bank", primary: true, name: "bank statement", parse: bank.readStatement },
  invoices: { platform: "bank", primary: true, name: "invoices", parse: bank.readInvoices },
  shopify_products: { platform: "shopify", primary: true, name: "Shopify Products export", parse: call.parseShopifyProducts },
  shopify_orders: { platform: "shopify", primary: false, name: "Shopify Orders export", parse: call.parseShopifyOrders },
  fee_preview: { platform: "amazon", primary: true, name: "Amazon Fee Preview report", parse: call.parseFeePreview },
  inventory_health: { platform: "amazon", primary: false, name: "Amazon Inventory Health report", parse: call.parseInventoryHealth },
};

export const UNRECOGNISED = "This page reads your bank's CSV, your invoices as CSV, a Shopify Products or Orders export, or an Amazon Fee Preview or Inventory Health report. This file is none of them.";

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
  if (kind === "bank_statement") return `${n(parsed.rows.length)} transactions read, ${usDate(parsed.first)} to ${usDate(parsed.last)}`;
  if (kind === "invoices") return `${count(parsed.rows.length, "invoice")} read, ${usDate(parsed.first)} to ${usDate(parsed.last)}`;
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
  if (/\.(pdf|qfx|ofx|qbo)$/i.test(name)) return { error: "This page reads your bank's CSV download. Choose CSV where your bank offers the download." };
  const { kind, error } = detectKind(text);
  if (!kind) {
    // not a store's export: invoices, when the header names invoices, customers or jobs
    if (bank.looksLikeInvoices(text)) {
      try {
        return { kind: "invoices", parsed: bank.readInvoices(text) };
      } catch (err) {
        return { error: "That looks like your invoices, but it could not be read.", detail: err.message };
      }
    }
    // else a bank statement, if it has dates and amounts
    try {
      return { kind: "bank_statement", parsed: bank.readStatement(text) };
    } catch (err) {
      return { error: UNRECOGNISED, detail: err.message ?? error ?? null };
    }
  }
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
      : { k: "Aged-inventory surcharge, a month", v: "needs a report", source: "add Manage Inventory Health to see it", money: false, empty: true },
    health
      ? { k: "Low-inventory-level fee, a month", v: usd(t.low), source: "estimate, from your files", money: t.low > 0 }
      : { k: "Low-inventory-level fee, a month", v: "needs a report", source: "add Manage Inventory Health to see it", money: false, empty: true },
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

// ============================================================== a bank statement --
const FROM_FILE = "From your file.";
const perCharge = (every) => (every === "every month" ? "a month" : every);

/**
 * State B for a bank statement: { platform, headline, line, from, read, notes, facts, folds,
 * analysis }. Every fact says "From your file."; every fold carries the file's line numbers.
 */
export function bankModel(file) {
  const read = file.parsed;
  const a = bank.analyseStatement(read);
  const t = a.totals;
  const facts = [];
  facts.push({
    k: "Recurring charges", v: `${count(a.recurring.length, "charge")}, ${usd(t.recurringPerMonthCents / 100)} a month`,
    sub: a.recurring.some((s) => s.payroll)
      ? `${usd((t.recurringPerMonthCents - t.recurringPayrollPerMonthCents) / 100)} of it besides payroll. ${FROM_FILE}` : FROM_FILE,
  });
  const big = a.rose[0];
  facts.push(big
    ? { k: "Went up", v: `${count(a.rose.length, "charge")} rose, ${usd(t.rosePerMonthCents / 100)} a month more than at the start of your file`,
        sub: `The biggest: ${big.payee}, ${money(big.fromCents)} to ${money(big.toCents)} ${perCharge(big.every)}, since ${usDate(big.since)}. ${FROM_FILE}` }
    : { k: "Went up", v: "No fixed charge stepped up and held", sub: `Bills that move with use, payroll and loans are not counted. ${FROM_FILE}` });
  const fees = a.cardFees;
  const paidTo = fees.processors.filter((p) => p.outCents);
  const paidBy = fees.processors.filter((p) => p.inCents);
  // what else a processor was paid, named: never counted as its fees
  const otherPaid = Object.entries(fees.others).filter(([k]) => k !== "other").map(([k]) => bank.PROCESSOR_LINES[k]);
  const named = otherPaid.length ? `${otherPaid.join(" and ")} paid to a processor ${otherPaid.length === 1 ? "is" : "are"} not counted as fees. ` : "";
  // a processor's plan is named as the plan it is; per-sale fees taken before a deposit are said to be
  // there and where to see them, never counted from this file (lib/bank.js PAYS_OUT_NET)
  const net = fees.paysOutNet.length
    ? (fees.paysOutNet.length === 1
      ? `${fees.paysOutNet[0]} pays out after taking its fee from each payment, so that fee is not a line here: its own statement shows it. `
      : `${andList(fees.paysOutNet)} pay out after taking their fee from each payment, so that fee is not a line here: their own statements show it. `)
    : "";
  const nameCap = named ? named.charAt(0).toUpperCase() + named.slice(1) : "";
  if (fees.saleCents) {
    facts.push({ k: "Card fees", v: `${usd(fees.salePerMonthCents / 100)} a month to ${paidTo.filter((p) => p.outCents > (p.planCents ?? 0)).map((p) => p.name).join(" and ")}`,
      sub: `${nameCap}${net}${FROM_FILE}` });
  } else if (fees.planCents || paidBy.length) {
    const planBy = paidTo.filter((p) => p.planCents).map((p) => p.name);
    // the plan as it is billed: its own series' last charge and interval, else what the file holds of it
    const planLines = new Set(fees.planLines);
    const series = a.recurring.filter((s) => s.lines.some((l) => planLines.has(l)));
    const planSays = series.length === 1 ? `${money(series[0].lastCents)} ${series[0].every}`
      : `${money(fees.planCents)} over your file`;
    facts.push({ k: "Card fees", v: paidBy.length
        ? `${andList(paidBy.map((p) => p.name))} deposited ${usd(fees.inCents / read.months / 100)} a month`
        : `${andList(planBy)}'s plan: ${planSays}`,
      sub: `${fees.planCents && paidBy.length ? `${andList(planBy)}'s plan, ${planSays}, is billed whatever you sell. ` : ""}${nameCap}${net || "Fees taken before a deposit are on your processor's statement. "}${FROM_FILE}` });
  }
  if (a.payees.length) {
    facts.push({ k: "Biggest payees", v: a.payees.slice(0, 3).map((p) => `${p.payee} ${usd(p.cents / 100)}`).join(" · "), sub: FROM_FILE });
  }

  const note = `From your file. Lines are the line numbers in ${file.name}.`;
  const folds = [
    {
      id: "fold-recurring", title: `Every recurring charge in your file (${n(a.recurring.length)})`,
      head: ["Payee", "Every", "Last charge", "A month", "Lines"],
      rows: a.recurring.map((s) => [s.payee + (s.payroll ? " (payroll)" : s.financing ? " (loan)" : ""), s.every, money(s.lastCents),
        s.cadence === "monthly" ? money(s.perMonthCents) : `${money(s.perMonthCents)} (${money(s.lastCents)} ${s.factor})`, linesOf(s.lines)]),
      note: `${note} A month is the last charge at its interval: weekly × 52 ÷ 12, every 2 weeks × 26 ÷ 12.`,
    },
    {
      id: "fold-rose", title: `The charges that rose (${n(a.rose.length)})`,
      head: ["Payee", "Was", "Now", "Since", "A month more", "Lines"],
      rows: a.rose.map((r) => [r.payee, money(r.fromCents), money(r.toCents), usDate(r.since), money(r.perMonthCents), linesOf(r.lines)]),
      note: `${note} ${bank.ROSE_RULE}`,
    },
    {
      id: "fold-processors", title: "Card processors",
      head: ["Processor", "Fees to it", "Other payments to it", "Deposits from it", "Lines"],
      rows: fees.processors.map((p) => [p.name, money(p.outCents),
        Object.entries(p.others).map(([k, o]) => `${money(o.cents)} ${bank.PROCESSOR_LINES[k]}`).join(" · ") || "none",
        money(p.inCents), linesOf([...p.outLines, ...Object.values(p.others).flatMap((o) => o.lines), ...p.inLines])]),
      note: `${note} A card fee is a processor's own fee line: its fees, discount, interchange or monthly plan. Payroll, loan and equipment payments to it are named apart and never counted as fees; fees taken before a deposit are on the processor's own statement.`,
    },
    {
      id: "fold-payees", title: "Largest payees",
      head: ["Payee", "Paid", "Share of money out", "Charges", "Lines"],
      rows: a.payees.map((p) => [p.payee, money(p.cents), pct(p.share), n(p.count), linesOf(p.lines)]),
      note: `${note} Transfers between your accounts and card bills (${money(a.transfers.cents)} over ${count(a.transfers.count, "row")}) are kept apart.`,
    },
    {
      id: "fold-months", title: "Money in and out, by month",
      head: ["Month", "In", "Out", "Net"],
      rows: a.byMonth.map((m) => [m.month, money(m.inCents), money(m.outCents), money(m.netCents)]),
      note,
    },
  ].filter((f) => f.rows.length);

  const c = read.columns;
  const readCols = [c.date, c.description, ...(c.amount ? [c.amount] : [c.debit, c.credit]), c.indicator].filter(Boolean);
  const account = read.skipped.some((s) => /account|acct|card ?no|card ?num|member/i.test(s));
  return {
    platform: "bank", headline: HEADLINES.bank, line: LINES.bank,
    from: `${n(read.rows.length)} transactions, ${usDate(read.first)} to ${usDate(read.last)}, from ${file.name}`,
    read: `Columns read: ${readCols.join(", ")}. Every other column is skipped${account ? ", the account number included" : ""}.`,
    notes: read.notes, facts, folds, analysis: a, lastDate: read.last,
  };
}

// ======================================================== what goes out on repeat --
/** How far one charge's cadence steps a date forward: whole calendar months, or days. */
const STEP = { weekly: { days: 7 }, biweekly: { days: 14 }, monthly: { months: 1 }, quarterly: { months: 3 }, yearly: { months: 12 } };
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
/** `iso` plus k whole months, on the same day or the month's last day: never drifts (Jan 31 → Nov 30). */
function addMonths(iso, k) {
  const d = new Date(`${iso}T00:00:00Z`);
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + k, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return isoDay(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(d.getUTCDate(), last)));
}
/** The k-th charge after `iso` at this cadence, counted from `iso` itself. */
function nthAfter(iso, cadence, k) {
  const s = STEP[cadence];
  return s.days ? isoDay(new Date(`${iso}T00:00:00Z`).getTime() + k * s.days * 86400000) : addMonths(iso, k * s.months);
}
/** A cadence's length in days, to tell a series that stopped from one still running. */
const CYCLE_DAYS = { weekly: 7, biweekly: 14, monthly: 30.44, quarterly: 91.31, yearly: 365.25 };

/** How far ahead the "next autopays" list looks. */
export const UPCOMING_DAYS = 30;
/** Payees that are not a charge a call can act on: taxes, and a card's own bill (it pays for the
 *  purchases on that card, which are not in this file). The transfer filter in lib/bank.js catches
 *  most card bills; these are the ones it lets through. */
const NOT_A_CHARGE = /\b(IRS|US TREAS|U\.?S\.? TREASURY|EFTPS|TAX(ES)?|COMPTROLLER|FRANCHISE TAX)\b|\b(CAPITAL ONE|AMEX|AMERICAN EXPRESS|DISCOVER|CITI ?CARD|CHASE CARD|CARD ?SERVICES|CREDIT CARD|ONLINE PMT|EPAY)\b/i;

/**
 * The figure the reading and the card-saved screen lead with: every fixed charge that repeats,
 * at its last amount and interval, plus the card processors' own fee lines, times 12. Left out:
 * payroll, loans, bills that move with use (power, water, fuel), taxes, a card's own bill, a
 * processor's own series (its fees are counted once, as card fees), and any series that stopped
 * before the file's end (no charge in the last 1.5 of its intervals). Money that goes out on
 * repeat, from the file, never a saving.
 *
 * Also the next autopays: each charge counted forward from its last date in whole intervals, the
 * ones expected in the 30 days from `today` (the visitor's own date). "Expected", never a bill.
 */
export function repeatModel(analysis, { today = new Date(), fileEnd = null } = {}) {
  const end = fileEnd ?? analysis.recurring.reduce((m, s) => (s.lastDate > m ? s.lastDate : m), "");
  const running = (s) => !end || !CYCLE_DAYS[s.cadence]
    || bank.dayOf(end) - bank.dayOf(s.lastDate) <= 1.5 * CYCLE_DAYS[s.cadence];
  const charges = analysis.recurring.filter((s) => !s.payroll && !s.financing && !s.usage && !s.processor
    && !NOT_A_CHARGE.test(`${s.payee} ${s.key ?? ""}`) && running(s));
  const feesCents = analysis.cardFees.perMonthCents || 0;
  const monthCents = charges.reduce((a, s) => a + s.perMonthCents, 0) + feesCents;
  const from = isoDay(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  const until = isoDay(new Date(`${from}T00:00:00Z`).getTime() + UPCOMING_DAYS * 86400000);
  const upcoming = [];
  for (const s of charges) {
    if (!STEP[s.cadence]) continue;
    let k = 1, next = nthAfter(s.lastDate, s.cadence, 1);
    while (next < from && k < 2000) next = nthAfter(s.lastDate, s.cadence, ++k);
    // every time it comes in the window: a weekly charge comes four or five times in 30 days, not once
    while (next <= until && k < 2000) {
      upcoming.push({ payee: s.payee, date: next, cents: s.lastCents, every: s.every, rose: !!s.rose });
      next = nthAfter(s.lastDate, s.cadence, ++k);
    }
  }
  upcoming.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : b.cents - a.cents));
  return {
    yearCents: monthCents * 12, monthCents, feesCents,
    charges: charges.map((s) => ({ payee: s.payee, every: s.every, lastCents: s.lastCents, perMonthCents: s.perMonthCents,
      yearCents: s.perMonthCents * 12, rose: s.rose, lines: s.lines })),
    upcoming, from, until,
    rule: "Every fixed charge in your file that still repeats, at its last amount and interval, plus your card processors' own fee lines, × 12. " +
          "Payroll, loans, bills that move with use, taxes and card bills are left out.",
  };
}

// ================================================================ the invoices --
/** A raise is sized on a job only when the invoices name it often enough, over long enough, to read a month from. */
export const SIZE_FROM = { minCount: 3, minDays: 28 };
const CUSTOMER_COLUMN = /customer|client|^name$|bill ?to|billing name|display name/i;

/**
 * State B for an invoicing export: { platform, headline, line, from, read, notes, facts, folds,
 * analysis, sized }. What the invoices show, each figure "From your file.", and, when the file names
 * its jobs, a 5% to 10% raise on the ones it names at least SIZE_FROM.minCount times, sized at the
 * middle price paid and the count on the invoices, exactly as typed numbers are (pricesModel).
 */
export function invoicesModel(file) {
  const read = file.parsed;
  const a = bank.analyseInvoices(read);
  const facts = [
    { k: "Invoices", v: `${count(a.count, "invoice")}, ${usd(a.totalCents / 100)}`, sub: `${usDate(read.first)} to ${usDate(read.last)}. ${FROM_FILE}` },
    { k: "A month", v: `${a.perMonthCount.toFixed(1)} invoices, ${usd(a.perMonthCents / 100)}`, sub: `Over the ${n(read.days)} days your file covers. ${FROM_FILE}` },
  ];
  if (a.jobs.length) {
    facts.push({ k: "Most common jobs", v: a.jobs.slice(0, 3).map((j) => `${j.name} ${n(j.count)} × ${money(j.medianCents)}`).join(" · "),
      sub: `Each at its middle price: half paid more, half less. ${FROM_FILE}` });
  } else {
    facts.push({ k: "Average invoice", v: money(Math.round(a.totalCents / a.count)),
      sub: `Your file names a customer on each invoice; a job or service column gives each job's price. ${FROM_FILE}` });
  }
  const sizable = read.days >= SIZE_FROM.minDays ? a.jobs.filter((j) => j.count >= SIZE_FROM.minCount).slice(0, MAX_JOBS) : [];
  const sized = sizable.length
    ? pricesModel({ jobs: sizable.map((j) => ({ name: j.name, price: (j.medianCents / 100).toFixed(2), perMonth: String(j.perMonth) })) })
    : null;
  if (sized) {
    for (const j of sized.jobs) j.lines = sizable.find((s) => s.name === j.name)?.lines ?? [];
    const lead = sized.jobs.reduce((x, y) => (y.revenue > x.revenue ? y : x));
    facts.push({ k: `A ${whole(RAISE.low)} to ${whole(RAISE.high)} raise on ${lead.name}`, v: `${usd(lead.low)} to ${usd(lead.high)} a month`,
      sub: `Estimate, at its middle price and the count on your invoices, if you do as many. ${FROM_FILE}` });
  }
  const note = `From your file. Lines are the line numbers in ${file.name}.`;
  const folds = [
    {
      id: "fold-jobs", title: `Every job in your invoices (${n(a.jobs.length)})`,
      head: ["Job", "Invoices", "Middle price", "A month", "Lines"],
      rows: a.jobs.map((j) => [j.name, n(j.count), money(j.medianCents), `${(j.perMonth).toFixed(1)} jobs`, linesOf(j.lines)]),
      note: `${note} The middle price is what half the invoices for that job came to or more, half less. A month is the invoices over the ${n(read.days)} days your file covers.`,
    },
    {
      id: "fold-invoice-months", title: "Invoices, by month",
      head: ["Month", "Invoices", "Came to", "Lines"],
      rows: a.byMonth.map((m) => [m.month, n(m.count), money(m.cents), linesOf(m.lines)]),
      note: a.credits.count ? `${note} Credits (${money(a.credits.cents)} over ${count(a.credits.count, "line")}) are kept apart.` : note,
    },
  ].filter((f) => f.rows.length);
  const c = read.columns;
  const customer = read.skipped.some((s) => CUSTOMER_COLUMN.test(s));
  return {
    platform: "bank", headline: HEADLINES.invoices, line: LINES.invoices,
    from: `${count(read.rows.length, "invoice")}, ${usDate(read.first)} to ${usDate(read.last)}, from ${file.name}`,
    read: `Columns read: ${[c.date, c.description, c.amount, c.status, c.type].filter(Boolean).join(", ")}. Every other column is skipped${customer ? ", the customer's name included" : ""}.`,
    notes: read.notes, facts, folds, analysis: a, sized,
  };
}

/** The invoices as they may be uploaded after payment: lib/bank.js's rewrite, never the original. */
export const invoicesUpload = (parsed) => bank.rewrite(parsed);

// ======================================================= what a raise is worth --
/** The raise sized on the typed prices: an assumption this page states, never a claim about customers. */
export const RAISE = { low: 0.05, high: 0.10 };
export const MAX_JOBS = 5;
const typed = (v) => { const x = parseFloat(String(v ?? "").replace(/[$,%\s]/g, "")); return Number.isFinite(x) ? x : null; };
const whole = (r) => `${Math.round(r * 100)}%`;

/** The typed numbers, cleaned: { jobs: [{ name, price, perMonth }], costShare }; a row without a price and a count is left out. */
export function readPrices(input = {}) {
  const jobs = [];
  (input.jobs || []).slice(0, MAX_JOBS).forEach((j, i) => {
    const raw = typed(j?.price), count = typed(j?.perMonth);
    const price = raw == null ? null : Math.round(raw * 100) / 100;
    const perMonth = count == null ? null : Math.round(count * 10) / 10;
    if (!(price > 0 && price <= 1e6 && perMonth > 0 && perMonth <= 1e5)) return;
    const name = String(j?.name ?? "").trim().replace(/\s+/g, " ").slice(0, 60) || `Job ${i + 1}`;
    jobs.push({ name, price, perMonth });
  });
  const s = typed(input.share);
  return { jobs, costShare: s != null && s >= 0 && s < 100 ? s / 100 : null };
}

/**
 * What a raise on each typed job is worth a month at the counts typed, as a range (RAISE.low to
 * RAISE.high) with the arithmetic, and how many of those jobs could be lost before the raise keeps
 * less: raise ÷ (1 − parts and labor + raise), or raise ÷ (1 + raise) on what comes in when no
 * share is typed. Said in jobs, because jobs are what invoices count (the price paid and the jobs
 * done, before and after); a customer who said no leaves no invoice. No claim about how many jobs
 * a raise will cost. null until one job has a price and a count.
 */
export function pricesModel(input, { raise = RAISE } = {}) {
  const { jobs, costShare } = readPrices(input);
  if (!jobs.length) return null;
  const rows = jobs.map((j) => ({
    ...j,
    revenue: j.price * j.perMonth,
    low: j.price * raise.low * j.perMonth,
    high: j.price * raise.high * j.perMonth,
    arithmetic: `${cents(j.price)} × ${whole(raise.low)} × ${j.perMonth} = ${usd(j.price * raise.low * j.perMonth)}; `
      + `${cents(j.price)} × ${whole(raise.high)} × ${j.perMonth} = ${usd(j.price * raise.high * j.perMonth)}`,
  }));
  const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
  const lead = rows.reduce((a, b) => (b.revenue > a.revenue ? b : a));
  const r = raise.high;
  const share = costShare != null ? r / (1 - costShare + r) : r / (1 + r);
  const oneIn = Math.ceil(1 / share - 1e-9);
  const keep = costShare != null ? "keep more" : "take in more";
  const breakEven = costShare != null
    ? `${whole(r)} ÷ (1 − ${whole(costShare)} + ${whole(r)}) = ${pct(share)}, fewer than 1 in ${oneIn}`
    : `${whole(r)} ÷ (1 + ${whole(r)}) = ${pct(share)} of what comes in, fewer than 1 in ${oneIn}. Type parts and labor to count what you keep`;
  return {
    jobs: rows, costShare, lead: lead.name,
    revenue: sum("revenue"), low: sum("low"), high: sum("high"),
    breakEven: { raise: r, share, oneIn, arithmetic: breakEven },
    revenueLine: `Your ${countWords(rows.length, "job")} ${rows.length === 1 ? "brings" : "bring"} in ${usd(sum("revenue"))} a month. From your numbers.`,
    raiseLine: `Raise ${lead.name} by ${whole(r)}: you ${keep} as long as you lose fewer than 1 in ${oneIn} of those jobs. From your numbers.`,
    facts: [
      { k: "Your jobs bring in", v: `${usd(sum("revenue"))} a month`, sub: `${rows.map((x) => `${x.perMonth} × ${cents(x.price)}`).join(" + ")}. From your numbers.` },
      { k: `A ${whole(raise.low)} to ${whole(raise.high)} raise`, v: `${usd(sum("low"))} to ${usd(sum("high"))} a month`,
        sub: "Estimate, at the counts you typed, if you do as many jobs. From your numbers." },
      { k: "Jobs you can lose", v: `fewer than 1 in ${oneIn}`, sub: `At a ${whole(r)} raise: ${breakEven}. From your numbers.` },
    ],
    table: {
      head: ["Job", "Price", "Jobs a month", "A month now", `+${whole(raise.low)} raise`, `+${whole(raise.high)} raise`],
      rows: rows.map((x) => [x.name, cents(x.price), String(x.perMonth), usd(x.revenue), usd(x.low), usd(x.high)]),
    },
    note: `Each raise is the price × the raise × the jobs you typed (${rows.map((x) => `${x.name}: ${x.arithmetic}`).join(". ")}). `
      + "It assumes the same number of jobs a month at the new price. The Record grades it on your invoices: the price customers paid and the jobs done, before and after. Every figure here is an estimate.",
  };
}

// ================================================================ the first calls --
/** How many first calls /start shows: the page, the home page's example and the tests all read this. */
export const MAX_FIRST_CALLS = 3;
/** How each kind of first call is graded, in the words /start prints under it. */
export const GRADED = {
  direct: "Graded on your next statement.",
  // a card fee moves with how much is paid by card, so the grade is the rate, not the bill
  isolated: "Graded on your processor's next statement: the new rate, times your card sales.",
  // invoices count the price paid and the jobs done; a customer who said no leaves no invoice
  priceRealised: "Graded on invoices: price paid, jobs done, before and after.",
};

/**
 * Up to MAX_FIRST_CALLS calls Hubricon would make first, from what the page has read: a fixed
 * charge that rose, the card fees, a price (typed, or sized on the invoices), then the other
 * recurring charges. Each says what it is worth from the file or the typed numbers, and how it is
 * graded (GRADED).
 */
export function firstMoves({ bank: b = null, prices: p = null, invoices: inv = null } = {}) {
  const moves = [];
  const a = b?.analysis;
  // Each call also carries the pieces its card on the card-saved screen shows: what (the payee and
  // the change), worth (the dollars, as the text says them) and move (the call, in a few words).
  if (a?.rose.length) {
    const r = a.rose[0];
    moves.push({ kind: "direct", lines: r.lines, grade: GRADED.direct,
      what: `${r.payee} · ${money(r.fromCents)} → ${money(r.toCents)}`, worth: `${money(r.perMonthCents)} a month`,
      move: "Back to the old plan, or cancel.",
      text: `${r.payee} rose from ${money(r.fromCents)} to ${money(r.toCents)} ${perCharge(r.every)}. The call: back to the old plan or cancel, worth ${money(r.perMonthCents)} a month.` });
  }
  // a new rate is a call on per-sale fees the file shows, never on a processor's plan
  if (a?.cardFees.saleCents) {
    moves.push({ kind: "isolated", lines: a.cardFees.saleLines, grade: GRADED.isolated,
      what: "Card fees", worth: `${usd(a.cardFees.salePerMonthCents / 100)} a month in fees`, move: "A new rate, sized against your processor's own statement.",
      text: `Card fees of ${usd(a.cardFees.salePerMonthCents / 100)} a month. The call: a new rate, sized against your processor's own statement.` });
  }
  const sized = p ?? inv?.sized ?? null;
  if (sized) {
    for (const j of [...sized.jobs].sort((x, y) => y.revenue - x.revenue).slice(0, a ? 1 : 2)) {
      moves.push({ kind: "price realised", grade: GRADED.priceRealised, ...(p ? {} : { lines: j.lines }),
        what: `Your ${j.name} price`, worth: `${usd(j.low)} to ${usd(j.high)} a month`, move: "A raise, sized with a range. Estimate.",
        text: `Your ${j.name} price. The call: a raise sized with a range, ${usd(j.low)} to ${usd(j.high)} a month at the count ${p ? "you typed" : "invoiced"}.` });
    }
  } else if (a || inv) {
    moves.push({ kind: "price realised", grade: GRADED.priceRealised, what: "Your prices", worth: null, move: "A raise, sized with a range.",
      text: "Your prices. The call: a raise sized with a range. Type five numbers below to size it." });
  }
  // payroll, loans and bills that move with use are not charges to cut
  const others = a ? a.recurring.filter((s) => !s.payroll && !s.financing && !s.usage && !s.rose) : [];
  if (moves.length < MAX_FIRST_CALLS && others.length) {
    const otherCents = others.reduce((x, s) => x + s.perMonthCents, 0);
    moves.push({ kind: "direct", lines: others.flatMap((s) => s.lines), grade: GRADED.direct,
      what: count(others.length, "other recurring charge"), worth: `${usd(otherCents / 100)} a month in charges`, move: "Cut the ones you no longer use.",
      text: `${count(others.length, "other recurring charge")} besides payroll, loans and utilities, ${usd(otherCents / 100)} a month. The call: cut the ones you no longer use, each with its dollars.` });
  }
  return moves.slice(0, MAX_FIRST_CALLS);
}

// ======================================================= the moment the card is saved --
/** The card plan's fee and the days a first sealed call has: data/offer.json and lib/checkout.js
 *  say the same, and scripts/start-page.test.mjs holds them together. */
export const FEE_MONTHLY_USD = 1000;
export const FIRST_CALL_DAYS = 14;

/**
 * The yearly figure a page leads with, or null. It leads only when it is at least a year of the
 * fee: below that, a big number would be smaller than the bill beside it, and the first call leads.
 */
export function yearLead(repeat) {
  if (!repeat || repeat.yearCents < FEE_MONTHLY_USD * 12 * 100) return null;
  return {
    figure: money(Math.round(repeat.yearCents / 100) * 100),
    unit: "a year goes out on repeat",
    sub: `${count(repeat.charges.length, "recurring charge")}${repeat.feesCents ? " and your card fees" : ""}, at their last amount, × 12. From your file.`,
  };
}

/**
 * State C, card saved: what the buyer sees the second Stripe hands him back, built from the
 * reading this browser kept (the same file he read for free a minute before), never from anything
 * new. It leads with the yearly figure when that figure is at least a year of the fee, else with
 * his first call; it names the day the first sealed call is due (checkout + FIRST_CALL_DAYS), and
 * says $0 is charged today, which is true because checkout only saves the card.
 * null when nothing was kept (another device, or a reading older than a day).
 */
export function paidModel({ bank: b = null, prices: p = null, invoices: inv = null, dueAt = null, savedAt = Date.now(),
  today = new Date(), timeZone = undefined } = {}) {
  const calls = firstMoves({ bank: b, prices: p, invoices: inv });
  if (!calls.length) return null;
  const repeat = b ? repeatModel(b.analysis, { today, fileEnd: b.lastDate }) : null;
  // the server's own deadline (checkout-session first_call_by: the card saved + 14 days, as golive.py
  // keeps it), in the visitor's own time zone; this browser's first sight of "paid" only when it has none
  const parsed = Date.parse(dueAt ?? "");
  const due = new Date(Number.isFinite(parsed) ? parsed : savedAt + FIRST_CALL_DAYS * 86400000);
  const dueOn = due.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone });
  return {
    head: HEADLINES.paidCall,
    flag: "Card saved · $0 charged today",
    year: yearLead(repeat),
    first: calls[0], more: calls.slice(1),
    dueOn,
    rail: [
      { k: "Card saved", v: "$0 charged today.", done: true },
      { k: "Send your file", v: "One tap below. Only dates, descriptions and amounts go up." },
      { k: `First sealed call by ${dueOn}`, v: `In writing, in dollars, checked by the founder. $${n(FEE_MONTHLY_USD)} is charged the day it reaches you.` },
      { k: "Checked on your next numbers", v: "Hits and misses stay on your Record." },
    ],
    noCall: `No sealed call by ${dueOn}: nothing is charged, and the plan ends.`,
    upcoming: repeat && repeat.upcoming.length ? {
      head: "Expected in the next 30 days",
      note: "From your file's pattern: each charge's last amount, counted forward from its last date. Not a bill.",
      rows: repeat.upcoming.slice(0, 6).map((u) => ({
        when: new Date(`${u.date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
        payee: u.payee, amount: money(u.cents), rose: u.rose })),
    } : null,
  };
}

/** The bank statement as it may be uploaded after payment: lib/bank.js's rewrite, never the original. */
export const bankUpload = (parsed) => bank.rewrite(parsed);

/**
 * The price list's one form (report type `price_list`), word for word: this header, then one row
 * per typed job, 1 to MAX_JOBS of them. Job is the name typed (up to 60 characters, a run of 6 or
 * more digits masked to its last 4); Price is dollars and cents; Jobs a month has at most one
 * decimal; Parts and labor share is a percentage with one decimal, the same on every row, or
 * blank. The server refuses any other shape (lib/intake.js verifyPriceList).
 */
export const PRICE_LIST_HEADER = ["Job", "Price", "Jobs a month", "Parts and labor share"];

/** The typed numbers as a small CSV, for the upload after payment. */
export function pricesCsv(input) {
  const { jobs, costShare } = readPrices(input);
  const cell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  return `${[PRICE_LIST_HEADER.join(","),
    ...jobs.map((j) => [bank.maskDigits(j.name), j.price.toFixed(2), j.perMonth, costShare != null ? (costShare * 100).toFixed(1) : ""].map(cell).join(","))].join("\n")}\n`;
}

// ------------------------------------------------------------- the call link ---
/**
 * The numbers an owner says aloud on the call (his jobs, their prices, how many a month, his parts
 * and labor share), typed by Hagen into /start and sent to the owner's phone as one link that opens
 * /start already filled, so the owner types none of them on his phone while holding the call. They
 * ride in the link's fragment (after "#"), which a browser never sends to any server, as /money's list
 * does (lib/money.js shareHash). Like any text, a copy stays in Hagen's Messages and crosses the phone
 * carrier. Only the cleaned numbers travel (readPrices), never a file. A link too long for one text is
 * refused, never cut. It carries a check (FNV-1a over its numbers), so a link cut short or changed
 * on the way reads as broken, never as other numbers (red team, 30 Nov 2026: one changed character
 * turned $149 into $49 before the check). The check is against accidents, not a signature: anyone
 * on /start can make a link, so the page that opens one never says who made it.
 */
/** Characters of link one text may carry after "#n=": five jobs with 60-character plain names fit. */
export const CALL_MAX = 800;
export const CALL_EMPTY = "Type at least one job with its price and how many a month first.";
export const CALL_TOO_LONG = "That's too long for one text. Shorten the job names and send it again.";
const fnv = (s) => {
  let h = 0x811c9dc5;
  for (const ch of new TextEncoder().encode(s)) { h ^= ch; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
};
const callBody = (j, s) => JSON.stringify({ j, s });
export function callHash(input) {
  const { jobs, costShare } = readPrices(input);
  if (!jobs.length) throw new Error(CALL_EMPTY);
  const j = jobs.map((x) => [x.name, x.price, x.perMonth]);
  const s = costShare == null ? null : Math.round(costShare * 1000) / 10;
  const body = b64(JSON.stringify({ j, s, c: fnv(callBody(j, s)) }));
  if (body.length > CALL_MAX) throw new Error(CALL_TOO_LONG);
  return `#n=${body}`;
}
/**
 * The numbers back from a link's fragment: { input } shaped for the form; { broken: true } when it
 * starts like one of ours but won't read whole or fails its check (cut short or changed on the way);
 * null when not ours.
 */
export function readCallHash(hash) {
  const h = String(hash ?? "");
  if (!h.startsWith("#n=")) return null;
  const m = h.match(/^#n=([A-Za-z0-9_-]+)$/);
  try {
    const o = m ? JSON.parse(unb64(m[1])) : null;
    const ok = Array.isArray(o?.j) && o.j.length >= 1 && o.j.length <= MAX_JOBS
      && o.j.every((r) => Array.isArray(r) && r.length === 3 && typeof r[0] === "string" && Number.isFinite(r[1]) && Number.isFinite(r[2]))
      && (o.s === null || Number.isFinite(o.s))
      && typeof o.c === "string" && o.c === fnv(callBody(o.j, o.s));
    if (!ok) return { broken: true };
    const input = {
      jobs: o.j.map(([name, price, perMonth]) => ({ name, price: String(price), perMonth: String(perMonth) })),
      share: o.s == null ? "" : String(o.s),
    };
    return readPrices(input).jobs.length === o.j.length ? { input } : { broken: true };
  } catch {
    return { broken: true };
  }
}
/** The text that carries the link, sent from the sender's own phone, who signs it by being the sender: it names nobody. */
export const callText = (url) => `Here are the numbers from our call, and what a raise would keep. Check each one: ${url}`;
/**
 * The lines above the pay button on a phone opened from the link: each job's arithmetic, so every
 * number can be checked there, then the raise as a range. Built from the model's own figures.
 */
export function callSum(p) {
  if (!p) return "";
  const each = p.jobs.map((x) => `${x.name}: ${x.perMonth} × ${cents(x.price)}`).join(". ");
  return `${each}. ${p.revenueLine.replace(/ From your numbers\.$/, "")} `
    + `A ${whole(RAISE.low)} to ${whole(RAISE.high)} raise: ${usd(p.low)} to ${usd(p.high)} a month more coming in, if you keep as many jobs. Estimate.`;
}
/** A reading whose numbers came by the call link says so: "the counts you typed" becomes "the counts in your link". */
export const saidOnCall = (m) => (m == null ? m : JSON.parse(JSON.stringify(m).replace(/the (counts?|jobs|numbers) you typed/g, "the $1 in your link")));
