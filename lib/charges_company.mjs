/**
 * Seven invented shops whose invoices carry more than goods, for lib/agree.test.mjs and scripts/trial/agree.mjs:
 *   goods     a cabinet hardware supplier: freight, fees, finance charges, named discounts, credits of every kind, some on
 *             the order's own number, and bills that hold a charge and nothing else
 *   freight   a carrier: freight and detention are what it sells, with a fuel surcharge on most bills
 *   service   a machine repair shop: service calls and labor by the visit, parts now and then, and a trip charge
 *   labor     a fitting shop: labor on every bill, parts now and then, and a trip charge, billed alone twice
 *   delivery  a courier: deliveries are what it sells, with a few boxes and a fuel surcharge, billed alone once
 *   terms     a janitorial supplier that adds delivery: discounts by the unit, money down and used, credits bigger than what
 *             is owed, credits that cover part of it, and a customer who only ever buys the delivery
 *   riders    a coffee roaster: a deposit and two small charges, each at one price on ordinary bills of six customers, and each once
 *             all that somebody was billed for, months after they last bought anything
 * Every line is marked with what it is as it is made, so the truth is counted from the marks and never from anything the
 * product reads. No real company.
 *   chargesCompany({ shop, codes, numbers, bills }) -> { csv, billsCsv, raw, asOf, day }
 *   raw: { who, when, paper, line, what, code, qty, cents, due, paid, is }     is: "bought" | "back" | "off" | "charge" | "deposit" | "none"
 *   answersOf(raw, names) -> { [name]: "sold" | "fee" | "off" | "deposit" }     what their owner would say of these names (lib/line_names.js)
 *   truthOf(raw, who, asOf) -> { last, orders, owes, late, spend, returned, credited, back }    dollars and days, from the marks alone; late: what is past due once their unused credits are off it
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
  } else if (shop === "labor") {
    const LABOR = ["LAB", "Labor", 9500], TRIP = ["TRP", "Trip charge", 5500], PARTS = [["CB", "Compressor belt", 1800], ["TH", "Thermostat", 4400], ["FM", "Fan motor", 13000]];
    for (const [i, who] of ["Abbot Laundry", "Birkdale Bakery", "Colne Hotel", "Dorset Clinic", "Eades Diner", "Frostick Storage"].entries())
      for (let a = 322 - i * 4; a >= (i === 2 ? 104 : 2 + i); a -= 15 + i * 2) {
        const how = { paid: a < 55 && i === 3 ? false : 25 }, p = buy(who, a, LABOR, 1 + Math.floor(u() * 4), how);
        if (u() < 0.4) put(who, p, a, TRIP, 1, "charge", how);
        if (u() < 0.5 && i !== 1) put(who, p, a, PARTS[Math.floor(u() * 3)], 1 + Math.floor(u() * 2), "bought", how);
      }
    // nobody was in: the trip is billed, and no work was bought
    for (const [who, a] of [["Colne Hotel", 12], ["Dorset Clinic", 1]]) put(who, sale(), a, TRIP, 1, "charge", { paid: false });
  } else if (shop === "delivery") {
    const RUN = ["DLV", "Delivery", 3500], FUEL = ["FSC", "Fuel surcharge", 450], BOX = ["BX", "Packing boxes, bundle of 25", 2600];
    for (const [i, who] of ["Aldous Florist", "Bexley Pharmacy", "Cobham Print", "Denby Foods", "Elston Optics", "Farnham Dental"].entries())
      for (let a = 320 - i * 3; a >= (i === 4 ? 97 : 1 + i); a -= 8 + i * 3) {
        const how = { paid: a < 50 && i === 0 ? false : 27 }, p = buy(who, a, RUN, 1 + Math.floor(u() * 3), how);
        if (u() < 0.6) put(who, p, a, FUEL, 1, "charge", how);
        if (u() < 0.15) put(who, p, a, BOX, 2, "bought", how);
      }
    buy("Bexley Pharmacy", 0, RUN, 1, { paid: 0 });
    put("Elston Optics", sale(), 20, FUEL, 1, "charge", { paid: false });
  } else if (shop === "terms") {
    const GOODS = [["HS-1", "Hand soap, 1 gal", 1450], ["ST-36", "Shipping tape, case of 36", 4200], ["GL-100", "Nitrile gloves, box of 100", 900], ["TL-12", "Paper towels, 12 rolls", 2600], ["MH-12", "Mop heads, dozen", 5500], ["BL-4", "Bleach, case of 4", 1980], ["TB-200", "Trash bags, 200", 3150]];
    const [SOAP, TAPE,, , MOP] = GOODS, RUN = ["DLV", "Delivery", 2500];
    for (const [i, who] of ["Alwin Bakery", "Brook Dental", "Carrow Inn", "Deller Marina", "Esk Printing", "Farrow School", "Garth Gym"].entries())
      for (let a = 338 - i * 3; a >= 2 + i; a -= 15 + i * 2) {
        const p = buy(who, a, GOODS[i], 2 + Math.floor(u() * 9)); put(who, p, a, GOODS[(i + 2) % 7], 1 + Math.floor(u() * 5), "bought");
        if (u() < 0.4) put(who, p, a, RUN, 1, "charge");
      }
    const regular = (who, to, it = SOAP) => { for (let a = 326; a >= to; a -= 24) buy(who, a, it, 10); };
    // so much off each one, said as a count below zero
    for (const [who, a, what, qty, each] of [["Per Unit Pub", 3, ["DLR", "Dealer discount"], -10, 200], ["Preferred Pub", 5, ["PCS", "Preferred customer savings"], -10, 150], ["Case Price Cafe", 8, ["CSP", "Case price adjustment"], -6, 125]]) { regular(who, 26); const p = buy(who, a, SOAP, 10); put(who, p, a, [...what, each], qty, "off"); }
    // money down on something ordered later, and used when it came; one still held
    regular("Money Down Deli", 60); put("Money Down Deli", sale(), 46, ["DEP", "Deposit on workbench", 20000], 1, "deposit"); { const p = buy("Money Down Deli", 16, ["WB-1", "Work table, steel", 65000], 1); put("Money Down Deli", p, 16, ["DEP", "Deposit on workbench", 20000], -1, "deposit"); }
    regular("Money Held Diner", 52); put("Money Held Diner", sale(), 9, ["DEP", "Deposit on workbench", 15000], 1, "deposit");
    // more in credits than in bills; as much; and enough to cover some of it, the oldest first
    regular("Over Credit Farm", 110); put("Over Credit Farm", sale(), 45, ["FIN", "Finance charge", 650], 1, "charge", { paid: false }); put("Over Credit Farm", credit(), 20, SOAP, -4, "back", { paid: false });
    regular("Even Credit Farm", 104); buy("Even Credit Farm", 48, MOP, 2, { paid: false }); put("Even Credit Farm", credit(), 22, MOP, -2, "back", { paid: false });
    regular("Part Credit Farm", 60); buy("Part Credit Farm", 44, MOP, 4, { paid: false }); put("Part Credit Farm", sale(), 43, RUN, 1, "charge", { paid: false }); put("Part Credit Farm", credit(), 20, MOP, -1, "back", { paid: false }); buy("Part Credit Farm", 5, TAPE, 2, { paid: false });
    // goods last bought long ago, and a delivery alone since; and one who only ever has things delivered
    regular("Delivered Once Inn", 98); put("Delivered Once Inn", sale(), 7, RUN, 1, "charge", { paid: false });
    // names no first reading can be sure of: a fee that says nothing of being one, billed alone; and goods back that the files never sold
    regular("Wired Late Motel", 92); put("Wired Late Motel", sale(), 11, ["WIR", "Bank wire", 3000], 1, "charge", { paid: false });
    regular("Old Stock Salon", 30); put("Old Stock Salon", credit(), 14, ["SD-9", "Wall dispenser, chrome", 7800], -1, "back", { paid: false });
    for (let a = 322; a >= 6; a -= 14) buy("Only Delivered Deli", a, RUN, 1);
  } else if (shop === "riders") {
    const GOODS = [["HB-5", "House blend, 5 lb bag", 5200], ["DC-5", "Decaf, 5 lb bag", 5600], ["ES-2", "Espresso, 2 lb bag", 2700], ["PF-500", "Paper filters, box of 500", 1900], ["VS-7", "Vanilla syrup, 750 ml", 1150], ["CB-1", "Cold brew, 5 gal keg", 8800]];
    const RIDES = [["APO", "Airpots out", 4500, "deposit", 1, 2], ["GRD", "Ground for them", 225, "charge", 7, 9], ["BXT", "Box and tape", 400, "charge", 0, 2]];
    for (const [i, who] of ["Birch Cafe", "Corner Bakery", "Dune Diner", "Early Bird", "Fern Deli", "Grove Books", "Harbor Inn", "Ivy Bistro"].entries()) {
      let k = 0;
      for (let a = 336 - i * 3; a >= 2 + i; a -= 12 + i * 2) {
        const p = buy(who, a, GOODS[(i + k) % 6], 1 + Math.floor(u() * 6)); k += 1;
        if (k % 3) put(who, p, a, GOODS[(i + k + 2) % 6], 1 + Math.floor(u() * 4), "bought");
        for (const [j, [code, what, each, is, by]] of RIDES.entries()) if (i < 6 && (j === 2 ? k % 2 : k % 9 === j + 2)) put(who, p, a, [code, what, each], 1 + (by && k % (by + 1)), is);
      }
    }
    for (const [i, who] of ["Airpot Annex", "Grind Annex", "Tape Annex"].entries()) { const [code, what, each, is, , lone] = RIDES[i]; for (let a = 340; a >= 96 + i; a -= 24) buy(who, a, GOODS[i], 4); put(who, sale(), 5 + i, [code, what, each], lone, is, { paid: false }); }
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
  // what is past due, less every credit they have not used
  const past = open.filter((p) => p.cents > 0 && p.due < asOf).reduce((t, p) => t + p.cents, 0), unused = -open.reduce((t, p) => t + Math.min(0, p.cents), 0);
  const lone = new Set(papers.filter((p) => !p.some((r) => r.is === "bought")).flat());
  return { last: bought.reduce((d, r) => (r.when > d ? r.when : d), "") || null, orders: new Set(bought.map((r) => r.paper)).size, owes: $(sum(mine.filter((r) => !r.paid))), late: $(Math.max(0, past - unused)),
    spend: $(sum(mine)), returned: $(-sum(mine.filter((r) => r.is === "back"))), back: $(-sum(mine.filter((r) => r.is === "back"))), credited: $(-sum(mine.filter((r) => r.is === "off" && lone.has(r)))) };
}
const SAID = { bought: "sold", back: "sold", charge: "fee", off: "off", deposit: "deposit" };
/** The owner's own answers for these names ({ key, what }, lib/line_names.js), from the marks alone: added to somebody's goods it is a fee, whoever else buys it. */
export function answersOf(raw, names) {
  return Object.fromEntries(names.map(({ key, what }) => { const is = new Set(raw.filter((r) => r.what === what).map((r) => r.is)); return [key, SAID[["charge", "deposit", "bought", "back", "off"].find((k) => is.has(k))] ?? "sold"]; }));
}
