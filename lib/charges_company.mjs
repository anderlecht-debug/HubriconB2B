/**
 * Three invented shops whose invoices carry more than goods, for lib/agree.test.mjs and scripts/trial/agree.mjs:
 *   goods     a cabinet hardware supplier: freight, fees, finance charges, named discounts, credits of every kind, some on
 *             the order's own number, and bills that hold a charge and nothing else
 *   freight   a carrier: freight and detention are what it sells, with a fuel surcharge on most bills
 *   service   a machine repair shop: service calls and labor by the visit, parts now and then, and a trip charge
 * Every line is marked with what it is as it is made, so the truth is counted from the marks and never from anything the
 * product reads. No real company.
 *   chargesCompany({ shop, codes, numbers, bills }) -> { csv, billsCsv, raw, asOf, day }
 *   raw: { who, when, paper, line, what, code, qty, cents, due, paid, is }     is: "bought" | "back" | "off" | "charge" | "none"
 *   truthOf(raw, who, asOf) -> { last, orders, owes, late, spend, returned, credited }    dollars and days, from the marks alone
 */
const END = "2026-10-30", DAY = 864e5;
const HARDWARE = [["HG-110", "Soft close hinge, 110 degree", 385], ["HG-170", "Wide angle hinge, 170 degree", 690], ["SL-18", "Drawer slide pair, 18 in", 1840], ["SL-22", "Drawer slide pair, 22 in", 2115], ["PL-96", "Bar pull, 96 mm", 425], ["KN-32", "Round knob, brass", 310], ["SH-5", "Shelf pins, bag of 100", 960], ["LZ-9", "Lazy susan, 9 in", 3275], ["CT-1", "Cam locks, box of 50", 1450]];
const usd = (c) => (c / 100).toFixed(2), cell = (v) => (/[",]/.test(String(v)) ? `"${v}"` : String(v ?? ""));

export function chargesCompany({ shop = "goods", codes = true, numbers = true, bills = true } = {}) {
  let s = 77001 + shop.length; const u = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
  const day = (ago) => new Date(Date.parse(END) - ago * DAY).toISOString().slice(0, 10), raw = [];
  let no = 5100, cm = 41;
  /** One line. how: paid (days after, or false for not paid), when it was written if not with its paper. */
  const put = (who, paper, ago, [code, what, each], qty, is, { cents = Math.round(each * (qty ?? 1)), paid = 24, unit = each, at = ago } = {}) =>
    raw.push({ who, paper, ago: at, when: day(at), code, what, qty, unit, cents, is, due: day(ago - 30), paid: paid === false || ago - paid < 0 ? null : day(ago - paid) });
  const sale = () => `${no++}`, credit = () => `CR-${cm++}`;
  const buy = (who, ago, it, qty, how) => { const p = sale(); put(who, p, ago, it, qty, "bought", how); return p; };

  if (shop === "goods") {
    const [H, W, S18, S22, PULL, KNOB, PINS] = HARDWARE, FREIGHT = ["FRT", "Freight", 4200];
    const regular = (who, to = 6, from = 330, it = H) => { let p; for (let a = from; a >= to; a -= 21 + Math.floor(u() * 5)) p = buy(who, a, it, 20); return p; };
    // ordinary customers, enough of them that what is on every invoice and never bought stands out
    for (const [i, who] of ["Harrow Millwork", "Bellamy Kitchens", "Tidewater Joinery", "Oakhurst Cabinets", "Prentice Interiors", "Marbury Built-Ins", "Fenwick Closets", "Stowe Furniture"].entries())
      for (let a = 340 - i * 3; a >= 4 + i; a -= 17 + i * 2) {
        const p = buy(who, a, HARDWARE[i], 4 + Math.floor(u() * 20)); put(who, p, a, HARDWARE[(i + 3) % 9], 2 + Math.floor(u() * 8), "bought");
        if (u() < 0.6) put(who, p, a, FREIGHT, 1, "charge", { cents: 1800 + Math.floor(u() * 30) * 100, unit: null });
        if (u() < 0.25) put(who, p, a, ["PKG", "Pallet fee", 1500], 1, "charge");
        if (u() < 0.2) put(who, p, a, ["", "Early pay discount 2%", 0], null, "off", { cents: -310, unit: null });
      }
    // goods last bought long ago, and a bill for freight alone since: late, and owing
    regular("Fuel Bill Kitchens", 112); put("Fuel Bill Kitchens", sale(), 9, FREIGHT, 1, "charge", { paid: false });
    // paying late for being late: two finance charges past due, and nothing else open
    regular("Grace Period Cabinets"); for (const a of [82, 51]) put("Grace Period Cabinets", sale(), a, ["FC", "Finance charge 1.5%", 2675], 1, "charge", { paid: false });
    regular("Two Bills Closets", 95); buy("Two Bills Closets", 66, S18, 5, { paid: false }); put("Two Bills Closets", sale(), 61, ["LT", "Late payment fee", 3500], 1, "charge", { paid: false });
    // money off, named as people name it
    for (const [i, what] of ["Builder's discount", "PROMO spring15", "Matched competitor price", "Loyalty thank you", "Scratched door allowance", "Pallets returned"].entries()) {
      const who = `Money Off ${["Alder", "Birch", "Cedar", "Doug Fir", "Elm", "Fir"][i]} Shop`;
      buy(who, 71, W, 6); const p = buy(who, 27, W, 6, { paid: false }); put(who, p, 27, [`MO${i}`, what, -1850], 1, "off", { paid: false });
    }
    // bought and sent back on one invoice; and some of it more than was bought
    regular("Same Paper Interiors", 60); { const p = buy("Same Paper Interiors", 14, S22, 6, { paid: false }); put("Same Paper Interiors", p, 14, S22, -2, "back", { paid: false }); }
    regular("Net Nothing Homes", 58); { const p = buy("Net Nothing Homes", 33, PULL, 12); put("Net Nothing Homes", p, 33, PULL, -12, "back"); }
    // sent back a month later, written on the order's own number
    { const who = "Own Number Fitout"; regular(who, 90); const p = buy(who, 58, S18, 8); put(who, p, 58, S18, -3, "back", { at: 12, paid: false }); }
    // a credit note not used yet, beside an invoice that is open; a credit alone; a credit of money for an item they do sell
    regular("Spare Credit Homes", 70); buy("Spare Credit Homes", 40, KNOB, 40, { paid: false }); put("Spare Credit Homes", credit(), 20, KNOB, -10, "back", { paid: false });
    put("Only Credit Studio", credit(), 44, PINS, -3, "back", { paid: false });
    regular("Wrong Price Joinery", 20); put("Wrong Price Joinery", credit(), 11, H, 1, "off", { cents: -2200, unit: -2200, paid: false });
    // a fee to take goods back: on the credit, on a bill of its own, and more than the goods came to
    regular("Handling Builders", 48); { const c = credit(); put("Handling Builders", c, 37, H, -10, "back"); put("Handling Builders", c, 37, ["RS", "Restocking fee", 900], 1, "charge"); }
    regular("Handling Later Woodshop", 125); put("Handling Later Woodshop", credit(), 21, H, -4, "back"); put("Handling Later Woodshop", sale(), 19, ["RS", "Restocking fee", 1800], 1, "charge", { paid: false });
    regular("Costly Return Carpentry", 45); { const c = credit(); put("Costly Return Carpentry", c, 34, PULL, -2, "back", { paid: false }); put("Costly Return Carpentry", c, 34, ["RS", "Restocking fee", 2500], 1, "charge", { paid: false }); }
    // an amount with no count or price; a count of nothing; a free one
    regular("Blank Count Doors", 80); put("Blank Count Doors", sale(), 7, S22, 0, "bought", { cents: 6345, unit: 0 });
    regular("Voided Vanities", 75); put("Voided Vanities", sale(), 8, S22, 0, "none", { cents: 0 });
    regular("Free Sample Lofts", 78); put("Free Sample Lofts", sale(), 8, KNOB, 1, "none", { cents: 0, unit: 0 });
    // billed, taken back whole and billed again
    { const who = "Billed Again Trim"; for (const a of [160, 130, 99]) buy(who, a, H, 30); put(who, credit(), 97, H, -30, "back"); buy(who, 97, H, 28); }
    buy("One Order Cottage", 63, W, 3); put("One Order Cottage", credit(), 55, W, -3, "back");
    regular("Paid Up Panels", 24); buy("Paid Up Panels", 0, H, 20, { paid: 0 });
  } else if (shop === "freight") {
    const LANE = ["FRT", "Freight", 61000], FUEL = ["FSC", "Fuel surcharge", 7200], WAIT = ["DET", "Detention", 9000];
    for (const [i, who] of ["Kestrel Foods", "Marlin Steel", "Tamarack Paper", "Juniper Tile", "Redwing Feed", "Sable Glass", "Curlew Brick"].entries())
      for (let a = 300 - i * 2; a >= (i === 5 ? 88 : i); a -= 9 + i * 3) {
        const p = buy(who, a, LANE, 1, { cents: 48000 + Math.floor(u() * 400) * 100, unit: null, paid: a < 50 && i % 2 ? false : 28 });
        if (u() < 0.8) put(who, p, a, FUEL, 1, "charge", { paid: a < 50 && i % 2 ? false : 28 });
        if (u() < 0.15) put(who, p, a, WAIT, 1 + Math.floor(u() * 3), "bought", { paid: a < 50 && i % 2 ? false : 28 });
      }
    put("Sable Glass", sale(), 40, ["FC", "Finance charge", 4100], 1, "charge", { paid: false });
    put("Marlin Steel", credit(), 13, ["", "Lost pallet allowance", -15000], 1, "off", { paid: false });
  } else {
    const CALL = ["SC", "Service call", 14500], LABOR = ["LAB", "Labor, per hour", 11000], TRIP = ["TRP", "Trip charge", 6500], PARTS = [["BRG", "Spindle bearing set", 28900], ["BLT", "Drive belt", 4650], ["SEN", "Limit switch", 7200]];
    for (const [i, who] of ["Alcott Machine", "Drummond Gear", "Vesper Tool", "Lyle Plastics", "Orrin Castings", "Tansy Bottling"].entries())
      for (let a = 320 - i * 5; a >= (i === 4 ? 101 : 2 * i); a -= 24 + i * 4) {
        const how = { paid: a < 60 && i === 1 ? false : 26 }, p = buy(who, a, CALL, 1, how); put(who, p, a, LABOR, 1 + Math.floor(u() * 5), "bought", how);
        if (u() < 0.5) put(who, p, a, TRIP, 1, "charge", how);
        if (u() < 0.4) put(who, p, a, PARTS[Math.floor(u() * 3)], 1, "bought", how);
      }
    // a visit that was only the call; and the trip billed alone, for a visit nobody let them do
    buy("Vesper Tool", 1, CALL, 1, { paid: false }); put("Orrin Castings", sale(), 16, TRIP, 1, "charge", { paid: false });
  }

  raw.sort((a, b) => b.ago - a.ago);
  raw.forEach((r, i) => { r.line = i + 2; if (!numbers) r.paper = r.is === "back" ? `${r.when}, back` : r.when; if (!codes) r.code = ""; });
  const head = [...(numbers ? ["Invoice No"] : []), "Invoice Date", "Customer", ...(codes ? ["Product Code"] : []), "Product", "Qty", "Unit Price", "Line Amount", "Due Date", "Paid Date"];
  const csv = `${[head, ...raw.map((r) => [...(numbers ? [r.paper] : []), r.when, r.who, ...(codes ? [r.code] : []), r.what, r.qty ?? "", r.unit == null ? "" : usd(r.unit), usd(r.cents), r.due, r.paid ?? ""])].map((r) => r.map(cell).join(",")).join("\n")}\n`;
  // what they buy to sell, and the freight in that comes with it: a carrier buys none of what it sells
  const cost = (c) => usd(Math.round(c * 0.62)), list = shop === "goods" ? HARDWARE : [];
  const billsCsv = bills && list.length ? `${[["Bill No", "Bill Date", "Supplier", "Product Code", "Product", "Qty", "Unit Cost", "Amount"], ...[300, 200, 100, 30].flatMap((a, k) => [...list.map(([code, what, each]) => [`B${k + 1}`, day(a), "Corvane Hardware Mfg", code, what, 400, cost(each), usd(Math.round(each * 0.62) * 400)]), [`B${k + 1}`, day(a), "Corvane Hardware Mfg", "", "Freight in", 1, "185.00", "185.00"]])].map((r) => r.map(cell).join(",")).join("\n")}\n` : null;
  return { csv, billsCsv, raw, asOf: END, day };
}

const $ = (c) => Math.round(c) / 100;
/** What is true of one customer on the last day, from the marks alone. */
export function truthOf(raw, who, asOf) {
  const mine = raw.filter((r) => r.who === who), sum = (xs) => xs.reduce((t, r) => t + r.cents, 0), bought = mine.filter((r) => r.is === "bought");
  // an invoice's lines are all paid or all open, but for what was written on its number on a later day: a paper of its own
  const papers = [...Map.groupBy(mine, (r) => `${r.paper}|${r.when}`).values()], open = papers.filter((p) => sum(p.filter((r) => !r.paid))).map((p) => ({ cents: sum(p.filter((r) => !r.paid)), due: p[0].due, buys: p.some((r) => r.is === "bought") }));
  const lone = new Set(papers.filter((p) => !p.some((r) => r.is === "bought")).flat());
  return { last: bought.reduce((d, r) => (r.when > d ? r.when : d), "") || null, orders: new Set(bought.map((r) => r.paper)).size, owes: $(sum(mine.filter((r) => !r.paid))), late: $(open.filter((p) => p.cents > 0 && p.due < asOf).reduce((t, p) => t + p.cents, 0)),
    spend: $(sum(mine)), returned: $(-sum(mine.filter((r) => r.is === "back"))), credited: $(-sum(mine.filter((r) => r.is === "off" && lone.has(r)))) };
}
