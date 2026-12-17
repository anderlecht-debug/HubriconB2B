#!/usr/bin/env node
/**
 * node scripts/fixtures/henderson/make.mjs
 *
 * Henderson Supply of Dallas: an invented food distributor, the one made-up client every test, the
 * demo and the site's examples use (docs/history/SPEC.md section 6, "Henderson Supply, exactly").
 * Built on a fixed day, Monday 30 November 2026, and seeded, so the files change only when this
 * script does. Every name is invented; every figure is made up, and anywhere a person sees it is
 * labelled "An invented example".
 *
 * It plants one known answer for each module (the slipping, the lost, the won back, prices left
 * behind, a supplier's rise, a slow payer, small drops, a missed rebate, an ordering app, a payment
 * reminder service already taken over, order entry by hand, six sealed calls and three bookings) and writes those answers, worked out from
 * the files it wrote, to golden.json. No expected figure is typed into a test.
 *
 * The same story can be told in another trade (Hagen, 2026-12-07: Hubris "trained for them and built for them"):
 * a profile names the business, its products and suppliers, its customers and their kinds, and the one product
 * the healthy buyer never takes that its neighbours do. FOOD is Henderson's and the default; the others are in
 * scripts/fixtures/trades.mjs. Each is an invented example in the same way.
 *
 *   build(profile = FOOD)  -> { files: { name: text }, golden }   (pure: the same every time)
 *   run as a script, writes Henderson's files beside this one.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

export const FIXED_DAY = "2026-11-30"; // a Monday
export const PREFIX = "MADE-UP-henderson-";
const TAKEN_OVER = "2026-11-01"; // the day Hubris took over the payment reminders

// ------------------------------------------------------------------ helpers --
const dayNo = (iso) => Date.parse(`${iso}T00:00:00Z`) / 86400000;
const iso = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
const plus = (d, n) => iso(dayNo(d) + n);
const usd = (c) => (c / 100).toFixed(2);
const csvCell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const csv = (head, rows) => [head.join(","), ...rows.map((r) => r.map(csvCell).join(","))].join("\n") + "\n";
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const h = Math.floor(s.length / 2); return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ----------------------------------------------------------------- products --
// [code, name, cost per unit in cents in 2025, supplier]
const PRODUCTS = [
  ["CHK40", "Chicken thighs, 40 lb case", 8800, "GULF COAST POULTRY"],
  ["CHB40", "Chicken breast, 40 lb case", 11200, "GULF COAST POULTRY"],
  ["FRY35", "Fryer oil, 35 lb jug", 3100, "LONE STAR OILS"],
  ["FLR50", "Flour, 50 lb bag", 2200, "BRAZOS MILLING"],
  ["RCE50", "Rice, 50 lb bag", 3600, "BRAZOS MILLING"],
  ["TOR12", "Flour tortillas, 12 in, 120 ct", 2900, "BRAZOS MILLING"],
  ["TOM10", "Diced tomatoes, #10, 6 ct", 2700, "RIO GRANDE CANNING"],
  ["BEN10", "Black beans, #10 can, 6 ct", 2400, "RIO GRANDE CANNING"],
  ["SAL04", "Salsa, 1 gal, 4 ct", 3800, "RIO GRANDE CANNING"],
  ["CHE05", "Cheddar, 5 lb block, 4 ct", 5600, "HILL COUNTRY DAIRY"],
  ["BTR36", "Butter, 36 lb case", 9400, "HILL COUNTRY DAIRY"],
  ["EGG15", "Eggs, 15 dozen", 3300, "HILL COUNTRY DAIRY"],
  ["ONI50", "Yellow onions, 50 lb", 2100, "VALLEY PRODUCE"],
  ["POT50", "Russet potatoes, 50 lb", 2500, "VALLEY PRODUCE"],
  ["LET24", "Romaine, 24 ct", 3000, "VALLEY PRODUCE"],
  ["NAP06", "Napkins, 6,000 ct", 3400, "METRO PAPER"],
  ["TGC20", "To-go containers, 200 ct", 4100, "METRO PAPER"],
  ["GLV10", "Nitrile gloves, 1,000 ct", 3900, "METRO PAPER"],
];
const MARKUP = 1.3;
const COST_RISE_DAY = "2026-03-01"; // every supplier's costs rose 6%
const REPRICE_DAY = "2026-03-16"; // Henderson moved its accounts to the new prices, except three
const OIL_RISE_DAY = "2026-11-02"; // the fryer oil supplier: another 6%, the creep to find
const priceFrom = (cost) => Math.round((cost * MARKUP) / 5) * 5;

// ----------------------------------------------------------------- accounts --
// The planted accounts first, then the healthy ones. gap: days between orders; size: dollars an
// order; drive: minutes from the warehouse; pay: days from invoice to payment (median)
// The healthy buyer (steady: its days never wobble) is the one whose ordering page the demo shows; it never takes
// the cross-sell product (noCross) its neighbours buy.
const PLANTED = [
  { name: "Acme Foods", no: "C-1001", kind: "restaurant group", gap: 9, size: 2100, drive: 18, pay: 24, plant: "slipping" },
  { name: "Joe's Diner", no: "C-1002", kind: "diner", gap: 7, size: 640, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
  { name: "Blue Door Catering", no: "C-1003", kind: "caterer", gap: 14, size: 1450, drive: 25, pay: 26, plant: "lost" },
  { name: "Marigold Café", no: "C-1004", kind: "café", gap: 10, size: 720, drive: 15, pay: 19, plant: "won back" },
  { name: "Pecan Street Kitchen", no: "C-1005", kind: "restaurant", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
  { name: "Trinity Taqueria", no: "C-1006", kind: "taqueria", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
  { name: "Cedar Creek Café", no: "C-1007", kind: "café", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
  { name: "Northside Grill", no: "C-1008", kind: "grill", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
  { name: "Lakeview Snack Bar", no: "C-1009", kind: "snack bar", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
  { name: "Rowlett Bait & Grill", no: "C-1010", kind: "grill", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
];
const HEALTHY_NAMES = [
  "Elm Fork Barbecue", "Bishop Arts Bistro", "Greenville Avenue Tacos", "Lower Greenville Pizza", "White Rock Grill",
  "Oak Lawn Deli", "Cedar Springs Kitchen", "Lakewood Burger Bar", "Knox Street Café", "Trinity Groves Noodle House",
  "Design District Diner", "Uptown Breakfast Club", "Preston Hollow Catering", "Garland Road Tex-Mex", "Irving Family Restaurant",
  "Mesquite Smokehouse", "Richardson Pho", "Plano Station Grill", "Carrollton Kolache", "Addison Sandwich Co",
  "Farmers Branch Taqueria", "Las Colinas Lunch Box", "Duncanville Chicken Shack", "Cedar Hill Café", "Lancaster Soul Food",
  "Grand Prairie Grill", "Arlington Ballpark Eats", "Rockwall Harbor Kitchen", "Sachse Coffee House", "Wylie Main Street Diner",
];
const KINDS = ["restaurant", "café", "grill", "deli", "caterer", "diner", "taqueria", "school cafeteria"];

/** Henderson Supply: the food distributor, the default profile. */
export const FOOD = {
  trade: "food", business: "Henderson Supply", owner: "Dale", city: "Dallas", phone: "214-555-0100", prefix: PREFIX, seed: 20261130,
  address: "1200 Commerce St, Dallas, TX 75202",
  products: PRODUCTS,
  // the product the healthy buyer never takes and its neighbours do; its supplier is the one whose price creeps
  cross: "FRY35", crossWord: "fryer oil", crossKinds: ["restaurant", "diner", "grill", "taqueria", "restaurant group"],
  drop: "FLR50", // the one cheap thing a small drop buys
  rebateSupplier: "GULF COAST POULTRY",
  planted: PLANTED,
  healthy: HEALTHY_NAMES.map((name, i) => ({ name, kind: KINDS[i % KINDS.length] })),
  tool: { name: "Fresho", monthly_usd: 499, does: "buyer ordering", statement: "FRESHO PTY LTD SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Marigold Café", move: "A win-back note to Marigold Café", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Marigold Café", move: "A second note to Marigold Café, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Elm Fork Barbecue", move: "Offer Elm Fork Barbecue the fryer oil its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Blue Door Catering", move: "A win-back note to Blue Door Catering", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Acme Foods", move: "A reorder reminder to Acme Foods", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Knox Street Café", move: "Reprice Knox Street Café to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "06:30", type: "Delivery", account: "Joe's Diner" },
    { date: "2026-12-02", time: "07:00", type: "Delivery", account: "Acme Foods" },
    { date: "2026-12-03", time: "10:00", type: "Tasting", account: "Bishop Arts Bistro" },
  ],
  bookingNotes: { Tasting: "Bring the spring menu samples." },
};

export function build(P = FOOD) {
  const r = rng(P.seed);
  const pickN = (xs, n) => { const a = [...xs]; const out = []; while (out.length < n && a.length) out.push(a.splice(Math.floor(r() * a.length), 1)[0]); return out; };
  const PRODUCTS = P.products, CROSS = P.cross;
  const productOf = (code) => PRODUCTS.find((p) => p[0] === code);
  const costOn = (code, date) => {
    const base = productOf(code)[2];
    let c = date >= COST_RISE_DAY ? Math.round(base * 1.06) : base;
    if (code === CROSS && date >= OIL_RISE_DAY) c = Math.round(c * 1.06);
    return c;
  };
  const role = (plant) => P.planted.filter((a) => a.plant === plant).map((a) => a.name);
  const [SLIPPING] = role("slipping"), BUYER = P.planted.find((a) => a.noCross).name, [LOST] = role("lost"), [WON] = role("won back");
  const STALE = role("old prices"), [SLOW] = role("slow payer"), DROPS = role("small drop");

  const accounts = P.planted.map((a) => ({ ...a }));
  P.healthy.forEach(({ name, kind }, i) => {
    // first orders spread from June 2025 to October 2026, so the tree grows upward
    const first = plus("2025-06-02", Math.round((i / (P.healthy.length - 1)) * 480));
    accounts.push({ name, no: `C-${1011 + i}`, kind, gap: [5, 7, 7, 10, 14, 14, 21][i % 7], size: 380 + Math.round(r() * 1900),
      drive: 8 + Math.round(r() * 28), pay: 14 + Math.round(r() * 14), plant: "healthy", first });
  });

  // each account's basket: three to six products whose shares make its usual order
  for (const a of accounts) {
    // a profile with lines sells each kind of customer only its own line (a car wash never buys boiler treatment)
    const line = P.lines?.[a.kind];
    const pool = PRODUCTS.filter((p) => (!line || line.includes(p[0])) && !(a.noCross && p[0] === CROSS));
    // a small drop buys one cheap thing a week (Henderson's: flour, two or three bags)
    const items = a.plant === "small drop" ? [productOf(P.drop)] : pickN(pool, 3 + Math.floor(r() * 4));
    // the kinds that use it buy the cross-sell product, all but the healthy buyer: the bud the tree shows
    const uses = P.crossKinds.includes(a.kind) && !a.noCross && a.plant !== "small drop";
    if (uses && !items.some((p) => p[0] === CROSS)) items[items.length - 1] = productOf(CROSS);
    if (a.plant === "slipping" && !items.some((p) => p[0] === CROSS)) items[0] = productOf(CROSS);
    const weights = items.map(() => 0.5 + r());
    const total = weights.reduce((s, w) => s + w, 0);
    a.basket = items.map((p, k) => ({ code: p[0], share: weights[k] / total }));
    // a contact email for most accounts; some invoice exports carry none (section 6)
    a.email = r() < 0.75 ? `orders@${a.name.toLowerCase().replace(/[^a-z]+/g, "")}.example` : "";
    a.phone = `214-555-${String(1000 + Math.floor(r() * 8999))}`;
  }

  // --------------------------------------------------------------- the orders --
  const orderDates = (a) => {
    const end = FIXED_DAY;
    if (a.plant === "slipping") {
      // every 9 days for 14 months; the last of them 18 days before the fixed day
      const last = plus(end, -18);
      return Array.from({ length: 48 }, (_, k) => plus(last, -9 * (47 - k)));
    }
    if (a.plant === "lost") {
      const ds = []; for (let d = "2025-06-10"; d <= "2026-06-16"; d = plus(d, 14)) ds.push(d); return ds;
    }
    if (a.plant === "won back") {
      // every 10 days up to Aug 3, 2026, then ten weeks of nothing, then every 10 days from Oct 12
      const ds = [];
      for (let d = "2026-08-03"; d >= "2025-07-01"; d = plus(d, -10)) ds.unshift(d);
      for (let d = "2026-10-12"; d <= end; d = plus(d, 10)) ds.push(d);
      return ds;
    }
    const first = a.first ?? "2025-06-02";
    const ds = [];
    for (let d = first; d <= end; d = plus(d, a.gap)) ds.push(d);
    // healthy accounts wobble a day or two, never more
    return ds.map((d, k) => (k && a.plant === "healthy" && !a.steady ? plus(d, Math.round(r() * 2) - 1) : d)).filter((d) => d <= end);
  };

  const invoices = [];
  let invNo = 50000;
  for (const a of accounts) {
    const dates = orderDates(a);
    dates.forEach((date, k) => {
      let target = a.size * (0.92 + r() * 0.16);
      if (a.plant === "slipping" && k >= dates.length - 3) target = [1900, 1500, 1300][k - (dates.length - 3)];
      const stale = a.plant === "old prices";
      const lines = a.basket.map((b) => {
        const priceDay = stale || date < REPRICE_DAY ? "2025-12-31" : date;
        const unit = priceFrom(costOn(b.code, priceDay));
        const qty = Math.max(1, Math.round((target * 100 * b.share) / unit));
        return { code: b.code, qty, unit };
      });
      const due = plus(date, 30);
      const lag = a.plant === "slow payer" ? 58 + Math.round(r() * 8) - 4 : a.pay + Math.round(r() * 6) - 3;
      const paid = plus(date, lag);
      invoices.push({ no: String(++invNo), date, a, lines, due, paid: paid <= FIXED_DAY ? paid : "" });
    });
  }
  invoices.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.no.localeCompare(y.no)));
  // renumber in date order, as an accounting system would
  invoices.forEach((v, i) => { v.no = String(50001 + i); });
  const total = (v) => v.lines.reduce((s, l) => s + l.qty * l.unit, 0);

  // -------------------------------------------------- the invoice lines (the contract) --
  const productName = (code) => productOf(code)[1];
  const invoiceRows = invoices.flatMap((v) => v.lines.map((l) => [v.no, v.date, v.a.name, v.a.no, l.code, productName(l.code), l.qty, usd(l.unit), usd(l.qty * l.unit), "Net 30", v.due, v.paid]));
  const invoiceCsv = csv(["Invoice No", "Invoice Date", "Customer", "Customer No", "Product Code", "Product", "Qty", "Unit Price", "Line Amount", "Terms", "Due Date", "Paid Date"], invoiceRows);

  // ------------------------------------------------------------- the price list --
  const priceCsv = csv(["Product Code", "Product", "Supplier", "Cost", "List Price"],
    PRODUCTS.map(([code, name, , sup]) => [code, name, sup, usd(costOn(code, FIXED_DAY)), usd(priceFrom(costOn(code, FIXED_DAY)))]));

  // ---------------------------------------------------------- the supplier bills --
  // each Monday Henderson buys from each supplier what it sold the week before
  const bills = [];
  let billNo = 7000;
  const weekOf = (d) => plus(d, -((dayNo(d) - dayNo("2025-06-02")) % 7));
  const sold = new Map();
  for (const v of invoices) for (const l of v.lines) {
    const k = `${weekOf(v.date)}|${l.code}`;
    sold.set(k, (sold.get(k) ?? 0) + l.qty);
  }
  const weeks = [...new Set(invoices.map((v) => weekOf(v.date)))].sort();
  for (const w of weeks) {
    const billDay = plus(w, 7);
    if (billDay > FIXED_DAY) continue;
    const bySupplier = new Map();
    for (const [code, , , sup] of PRODUCTS) {
      const q = sold.get(`${w}|${code}`);
      if (!q) continue;
      if (!bySupplier.has(sup)) bySupplier.set(sup, []);
      bySupplier.get(sup).push({ code, qty: q, unit: costOn(code, billDay) });
    }
    for (const [sup, lines] of bySupplier) { billNo++; for (const l of lines) bills.push({ no: `B-${billNo}`, date: billDay, sup, ...l }); }
  }
  // the poultry supplier's volume rebate: 2% once a quarter's purchases pass the tier. The second
  // quarter's credit came; the third quarter's never did
  const quarterSpend = (q0, q1) => bills.filter((b) => b.sup === P.rebateSupplier && b.date >= q0 && b.date <= q1).reduce((s, b) => s + b.qty * b.unit, 0);
  const q2 = quarterSpend("2026-04-01", "2026-06-30"), q3 = quarterSpend("2026-07-01", "2026-09-30");
  const tier = Math.floor((Math.min(q2, q3) * 0.95) / 100000) * 100000;
  const rebateRate = 0.02;
  bills.push({ no: "B-CR-Q2", date: "2026-07-20", sup: P.rebateSupplier, code: "REBATE", qty: 1, unit: -Math.round(q2 * rebateRate), credit: true });
  bills.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.no.localeCompare(y.no)));
  const billCsv = csv(["Bill No", "Bill Date", "Supplier", "Product Code", "Product", "Qty", "Unit Cost", "Amount"],
    bills.map((b) => [b.no, b.date, b.sup, b.code, b.credit ? "Volume rebate, 2nd quarter 2026" : productName(b.code), b.qty, usd(b.unit), usd(b.qty * b.unit)]));

  // ------------------------------------------- the purchase orders and the stock count --
  // (docs/build/STOCK.md) Every bill is a purchase order received that day, ordered its supplier's lead time
  // before. The cross-sell product's supplier quotes 5 days and takes about 10. A stock count on COUNT_DAY,
  // sized so that on the fixed day every product has three to five weeks on hand, except the cross-sell
  // product: about four days, so it runs out before an order placed today can arrive. Drawn from a separate
  // seed, so every file above stays byte for byte what it was.
  const rs = rng(P.seed ^ 0x5707c);
  const COUNT_DAY = "2026-11-02";
  const crossSup = productOf(CROSS)[3];
  const suppliers = [...new Set(PRODUCTS.map((p) => p[3]))];
  const quotedLead = new Map(suppliers.map((s, i) => [s, s === crossSup ? 5 : [2, 3, 4, 5, 6, 7][i % 6]]));
  const leadOn = (sup) => (sup === crossSup ? 8 + Math.round(rs() * 4) : Math.max(1, quotedLead.get(sup) + Math.round(rs() * 2) - 1));
  const pos = [];
  const poLead = new Map();
  for (const b of bills) {
    if (b.credit) continue;
    if (!poLead.has(b.no)) poLead.set(b.no, leadOn(b.sup));
    pos.push({ no: b.no.replace("B-", "PO-"), ordered: plus(b.date, -poLead.get(b.no)), received: b.date, sup: b.sup, code: b.code, qty: b.qty });
  }
  pos.sort((x, y) => (x.ordered < y.ordered ? -1 : x.ordered > y.ordered ? 1 : x.no.localeCompare(y.no) || x.code.localeCompare(y.code)));
  const poCsv = csv(["PO No", "Order Date", "Received Date", "Supplier", "Product Code", "Product", "Qty"],
    pos.map((p) => [p.no, p.ordered, p.received, p.sup, p.code, productName(p.code), p.qty]));
  const soldBetween = (code, a, b) => invoices.filter((v) => v.date > a && v.date <= b).reduce((s, v) => s + v.lines.filter((l) => l.code === code).reduce((t, l) => t + l.qty, 0), 0);
  const inBetween = (code, a, b) => bills.filter((x) => !x.credit && x.code === code && x.date > a && x.date <= b).reduce((s, x) => s + x.qty, 0);
  const perDayOf = (code) => soldBetween(code, plus(FIXED_DAY, -112), FIXED_DAY) / 112;
  const casePack = (code) => (code === CROSS ? 2 : 1);
  const minOrder = (code) => (code === CROSS ? 20 : 0);
  const onHandTarget = new Map(PRODUCTS.map(([code]) => [code, code === CROSS ? Math.round(perDayOf(code) * 4) : Math.round(perDayOf(code) * (21 + Math.round(rs() * 14)))]));
  const counts = PRODUCTS.filter(([code]) => perDayOf(code) > 0).map(([code, , , sup]) => ({ code, sup,
    onHand: onHandTarget.get(code) - inBetween(code, COUNT_DAY, FIXED_DAY) + soldBetween(code, COUNT_DAY, FIXED_DAY) }));
  const countCsv = csv(["Product Code", "Product", "Supplier", "On Hand", "Count Date", "Case Pack", "Min Order", "Lead Days"],
    counts.map((c) => [c.code, productName(c.code), c.sup, c.onHand, COUNT_DAY, casePack(c.code), minOrder(c.code) || "", quotedLead.get(c.sup)]));
  const crossLeads = [...new Map(pos.filter((p) => p.sup === crossSup).map((p) => [p.no, dayNo(p.received) - dayNo(p.ordered)])).values()].slice(-12);

  // --------------------------------------------------------- the bank statement --
  const bank = [];
  for (const v of invoices) if (v.paid) bank.push({ date: v.paid, desc: `ACH CREDIT ${v.a.name.toUpperCase().replace(/[^A-Z0-9& ]/g, "")} INV ${v.no}`, cents: total(v) });
  const billTotals = new Map();
  for (const b of bills) billTotals.set(`${b.no}|${b.date}|${b.sup}`, (billTotals.get(`${b.no}|${b.date}|${b.sup}`) ?? 0) + b.qty * b.unit);
  for (const [k, cents] of billTotals) {
    const [no, date, sup] = k.split("|");
    const payDay = plus(date, 15);
    if (payDay <= FIXED_DAY && cents > 0) bank.push({ date: payDay, desc: `ACH DEBIT ${sup} BILL ${no}`, cents: -cents });
  }
  for (let d = "2025-06-05"; d <= FIXED_DAY; d = plus(d, 0)) {
    // the ordering app, the rent and the insurance, each month
    bank.push({ date: d, desc: P.tool.statement, cents: -P.tool.monthly_usd * 100 });
    // the payment reminders Hubris took over in November 2026: its last charge is October's
    if (d < TAKEN_OVER) bank.push({ date: plus(d, 2), desc: "DUNWELL REMINDERS", cents: -7900 });
    bank.push({ date: plus(d, -4), desc: "TRINITY INDUSTRIAL PARK RENT", cents: -320000 });
    bank.push({ date: plus(d, 5), desc: "TEXAS MUTUAL INS PREMIUM", cents: -61500 });
    const [y, m] = d.split("-").map(Number);
    d = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-05`;
  }
  for (let d = "2025-06-06"; d <= FIXED_DAY; d = plus(d, 14)) {
    bank.push({ date: d, desc: "GUSTO PAYROLL NET", cents: -460000 });
    bank.push({ date: d, desc: "GUSTO PAYROLL TAX", cents: -110000 });
  }
  for (let d = "2025-06-03"; d <= FIXED_DAY; d = plus(d, 7)) bank.push({ date: d, desc: "WEX FLEET FUEL", cents: -Math.round(30000 + r() * 10000) });
  bank.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.desc.localeCompare(y.desc)));
  // a distributor this size: about $21,000 a month of gross profit, and costs sized to it
  let balance = 8500000;
  const bankRows = bank.filter((b) => b.date >= "2025-06-01" && b.date <= FIXED_DAY).map((b) => { balance += b.cents; return [b.date, b.desc, usd(b.cents), usd(balance)]; });
  const bankCsv = csv(["Posting Date", "Description", "Amount", "Balance"], bankRows.reverse());

  // ------------------------------------------------------------ setup, calls, bookings --
  const setup = {
    business: P.business, city: P.city, time_zone: "America/Chicago", label: "An invented example", fixed_day: FIXED_DAY,
    tools: [{ name: P.tool.name, monthly_usd: P.tool.monthly_usd, does: P.tool.does }, { name: "Dunwell", monthly_usd: 79, does: "payment reminders", taken_over: TAKEN_OVER }],
    order_entry: { hours_a_day: 3, hourly_usd: 20, minutes_per_order: 5 },
    // what is plugged in besides the files: Hubricon's ordering page, and the owner's own AI (the tree's roots)
    connections: [{ kind: "ordering_page", since: "2026-11-02" }, { kind: "llm", since: "2026-11-16" }],
    // the ordering page as the owner set it up in The Wiring (task 11c): two delivery days, a 2 p.m. cut-off, the
    // phone buyers call, and the buyers whose links were shared
    phone: P.phone,
    ordering: { since: "2026-11-02", days: [1, 4], cutoff: "14:00", hidden: [], out: [],
      buyers: { [BUYER]: { v: 1, since: "2026-11-02T15:00:00.000Z" }, [WON]: { v: 1, since: "2026-11-03T15:00:00.000Z" } } },
    delivery: { cost_per_drive_minute_usd: 1.1, round_trip: true },
    rebates: [{ supplier: P.rebateSupplier, quarter_threshold_usd: tier / 100, rate: rebateRate, since: "2026-04-01" }],
    // the invented samples run with the held-back twin turned off by its house rule (lib/agent.js HOLD_BACK), so
    // every move a sample's screens and the demo show is one that goes out; a real client starts with it on
    house_rules: { max_raise_without_asking_pct: 5, top_accounts_heads_up: 5, win_back_discount_cap_pct: 10, max_messages_per_buyer_per_week: 1, hold_back: false },
    accounts: accounts.map((a) => ({ name: a.name, no: a.no, kind: a.kind, terms_days: 30, drive_minutes: a.drive, email: a.email, phone: a.phone })),
  };
  const calls = P.calls;
  const bookings = P.bookings;

  // ------------------------------------------------------------------ the golden answers --
  const of = (name) => invoices.filter((v) => v.a.name === name);
  const gapsOf = (vs) => vs.slice(1).map((v, i) => dayNo(v.date) - dayNo(vs[i].date));
  const acme = of(SLIPPING), acmeGap = median(gapsOf(acme));
  const acmeLast = acme[acme.length - 1].date;
  const lastThree = acme.slice(-3).map(total);
  // prices left behind: what the three accounts were billed over the last 90 days against what
  // the same lines would cost at the prices every other account pays, a month
  const last90 = (v) => dayNo(FIXED_DAY) - dayNo(v.date) < 90;
  const staleGap = STALE.map((n) => {
    const gap = of(n).filter(last90).reduce((s, v) => s + v.lines.reduce((t, l) => t + l.qty * (priceFrom(costOn(l.code, v.date)) - l.unit), 0), 0);
    return { account: n, usd_a_month: Math.round((gap / 3) / 100) };
  });
  const northside = of(SLOW).filter((v) => v.paid);
  const drops = DROPS.map((n) => {
    const a = accounts.find((x) => x.name === n);
    const vs = of(n).slice(-6);
    const deliveryCents = Math.round(a.drive * 2 * setup.delivery.cost_per_drive_minute_usd * 100);
    const margins = vs.map((v) => v.lines.reduce((t, l) => t + l.qty * (l.unit - costOn(l.code, v.date)), 0));
    return { account: n, usual_order_usd: Math.round(median(vs.map(total)) / 100), delivery_usd: deliveryCents / 100, under_cost_of_last_six: margins.filter((m) => m < deliveryCents).length };
  });
  const golden = {
    fixed_day: FIXED_DAY,
    label: "An invented example",
    counts: { accounts: accounts.length, invoices: invoices.length, invoice_lines: invoiceRows.length, supplier_bill_lines: bills.length, bank_lines: bankRows.length },
    slipping: { account: SLIPPING, median_gap_days: acmeGap, last_order: acmeLast, days_since_last: dayNo(FIXED_DAY) - dayNo(acmeLast), days_late: dayNo(FIXED_DAY) - dayNo(acmeLast) - acmeGap, last_three_usd: lastThree.map((c) => Math.round(c / 100)) },
    healthy: { account: BUYER, gap_days: median(gapsOf(of(BUYER))), [`buys_${P.crossWord.replace(/ /g, "_")}`]: of(BUYER).some((v) => v.lines.some((l) => l.code === CROSS)) },
    lost: { account: LOST, last_order: of(LOST).at(-1).date },
    won_back: { account: WON, stopped_after: "2026-08-03", ordered_again: "2026-10-12" },
    old_prices: { accounts: staleGap, usd_a_month: staleGap.reduce((s, x) => s + x.usd_a_month, 0), cost_rise_pct: 6, prices_last_changed: "2025" },
    price_creep: { supplier: productOf(CROSS)[3], product: CROSS, from: OIL_RISE_DAY, pct: 6 },
    slow_payer: { account: SLOW, terms_days: 30, median_days_to_pay: median(northside.map((v) => dayNo(v.paid) - dayNo(v.date))) },
    small_drops: drops,
    rebate: { supplier: P.rebateSupplier, quarter: "2026-Q3", purchases_usd: Math.round(q3 / 100), tier_usd: tier / 100, rate: rebateRate, credit_missing_usd: Math.round((q3 * rebateRate) / 100) },
    tool: { name: P.tool.statement, monthly_usd: P.tool.monthly_usd, months_on_statement: bankRows.filter((b) => b[1] === P.tool.statement).length },
    taken_over: { name: "Dunwell", monthly_usd: 79, on: TAKEN_OVER, last_charge: bankRows.find((b) => /DUNWELL/.test(b[1]))[0] },
    order_entry: setup.order_entry,
    calls: { sealed: calls.length, landed: calls.filter((c) => c.outcome === "landed").length, missed: calls.filter((c) => c.outcome === "missed").length },
    bookings: bookings.map((b) => b.date),
    stock: {
      count_day: COUNT_DAY,
      running_low: { product: CROSS, supplier: crossSup, on_hand: onHandTarget.get(CROSS), days_on_hand: 4, min_order: minOrder(CROSS), case_pack: casePack(CROSS) },
      lead_time: { supplier: crossSup, quoted_days: quotedLead.get(crossSup), measured_days: median(crossLeads), orders: crossLeads.length },
      purchase_order_lines: pos.length,
      counted_products: counts.length,
    },
  };

  const files = {
    [`${P.prefix}invoice-lines.csv`]: invoiceCsv,
    [`${P.prefix}price-list.csv`]: priceCsv,
    [`${P.prefix}supplier-bills.csv`]: billCsv,
    [`${P.prefix}bank-statement.csv`]: bankCsv,
    [`${P.prefix}purchase-orders.csv`]: poCsv,
    [`${P.prefix}stock-count.csv`]: countCsv,
    [`${P.prefix}setup.json`]: JSON.stringify(setup, null, 2) + "\n",
    [`${P.prefix}calls.json`]: JSON.stringify(calls, null, 2) + "\n",
    [`${P.prefix}bookings.json`]: JSON.stringify(bookings, null, 2) + "\n",
    "golden.json": JSON.stringify(golden, null, 2) + "\n",
  };
  return { files, golden };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  const { files } = build();
  for (const [name, text] of Object.entries(files)) writeFileSync(path.join(dir, name), text);
  console.log(`Wrote ${Object.keys(files).length} files to ${dir}`);
}
