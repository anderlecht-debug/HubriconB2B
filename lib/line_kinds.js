/**
 * What each name on a business's invoices is: something they sell, a fee, money off or a deposit (docs/build/ONTOLOGY.md, "What a
 * line is"). The owner's own answer decides, by name (setup.line_names, lib/line_names.js). Until there is one, this is a first
 * reading, and where the files can't prove it, it says so: whatever rests on it says so too, and the owner is asked once.
 *
 *   readNames(rows, { bills, sheet, listed, said }) -> { of(row), names }    listed: every name the shop's own sheets hold, as listedOn gives them
 *   listedOn(setup)    the names on the owner's own sheets, a price list or an order board among them (setup.entered)
 *     names: Map(id -> { id, key, what, code, as, sure, answered, asks, alone, bills, cents, below })
 *       as        "sold" | "fee" | "off" | "deposit"
 *       sure      the owner said it, they buy or count it, or nothing about it is in doubt
 *       asks      worth the owner's time: another reading would change a day somebody ordered, what came back or a total sold
 *       alone     bills with nothing on them that is surely goods; bills: how many it is on; cents: what it comes to; below: only ever under zero
 *   keyOf(what)        the name an answer is kept by: "Deposit on order 48113" and "Deposit on order 48250" are one, and
 *                      "Belt 3/4 x 20" and "Belt 1/2 x 20" are two. An item with a code is kept by its code
 *   isCharge(what)     whether a name by itself is a fee, a deposit or a discount, and not goods or work
 *
 * The first reading, in this order:
 *   they count it, a supplier bills them for it, or their own sheet names it (and its name is no fee's)     sold
 *   a deposit, tax, a finance charge, a late fee        what its name says
 *   only ever below zero                                money off: a return is only of something they sell, bill or count
 *   a fee, freight, a trip, a delivery                  a fee, but sold where it is a real share of what they sell, or stands alone on most
 *                                                       of the bills it is on
 *   billed once and taken off a later bill of goods     a deposit
 *   nothing its name says, small, always one, and unlike their goods (no supplier bills it, or it alone has no code)     a fee,
 *                                                       but sold where it was never on a bill with anything they surely sell
 *   the rest                                            sold
 * and it is sure where the name is bought by itself time after time, or is one of the lines the shop lives on. One that mostly
 * rides along with other lines is asked about wherever another reading would change a day somebody ordered, how many orders they
 * placed, what came back or the best sellers: several customers paying one steady price prove nothing, for a fee has both.
 * Pure.
 */
const words = (...xs) => new Set(xs.join(" ").split(" "));
/** The words that name a charge or a discount, where a whole name is made of them: "Freight", "Less: 10% trade discount". */
const CHARGE = /\b(?:discount|disc|freight|shipping|delivery|postage|handling|restocking|re-stocking|surcharge|fees?|rebate|allowance|adjustment|coupon|promo|promotion|refund|tax|charges?|interest|credit|deposit)\b/i;
const ONLY = /^(?:(?:less|early|prompt|cash|trade|volume|quantity|customer|sales|loyalty|promo|promotion|promotional|price|pricing|invoice|order|payment|pay|discount|disc|freight|shipping|delivery|postage|handling|restocking|re-stocking|restock|fuel|surcharge|fees?|charges?|allowance|rebate|refund|adjustment|coupon|credit|deposit|tax|finance|service|interest|late|outbound|inbound|on|for|and|the|off|of|net|\d+(?:\.\d+)?)|[\s:;,.\-–—()%&/#$+])+$/i;
/** A name that ends in what it is: "Pallet fee", "Small order charge", "Core deposit". */
const ENDS = /\b(?:fees?|charges?|surcharges?|deposits?|freight|postage)[\s.)\d%$#-]*$/i;
/** Never what a shop sells, however often it stands alone: what is added for paying late, for sending goods back, and tax. */
const NEVER = /\b(?:finance charges?|late (?:fee|charge|payment)s?|interest(?: charges?)?|re-?stocking(?: (?:fee|charge)s?)?|surcharges?|(?:sales |use |state |local |county )*tax(?:es)?|vat|gst|hst|nsf|(?:returned|bounced) che(?:ck|que)s?)\b/i;
/** What the thing itself is called, at the end of its name: "Air freight", "Drop ship", "Setup". */
const FEE = words("fee charge surcharge freight shipping shipment delivery handling postage liftgate tailgate detention demurrage layover lumper hazmat environmental mileage travel toll dropship setup rush expedite expediting minimum storage admin administration processing convenience insurance customs duty tariff brokerage disposal recycling gratuity rounding miscellaneous misc overtime trip callout cod palletizing crating redelivery haul haulage pickup cartage drayage courier levy");
const FEE_TWO = new Set(["drop ship", "lift gate", "tail gate", "set up", "call out", "pick up", "after hours", "small order", "minimum order", "fuel", "core", "same day", "next day", "will call", "wait time", "waiting time", "inside drop"]);
const OFF = words("discount rebate allowance coupon promo promotion credit adjustment correction saving markdown writeoff refund reward concession goodwill reduction");
const OFF_TWO = new Set(["price match", "write off", "mark down", "thank you"]);
const DEPOSIT = words("deposit downpayment prepayment prepay retainer advance"), DEPOSIT_TWO = new Set(["down payment", "pre payment", "advance payment", "progress payment", "in advance", "on account"]);
/** Work: what a shop that does it sells, and what one that sells goods may only add on. */
const WORK = words("labor labour service install installation repair visit call maintenance diagnostic diagnosis consulting training inspection hour hourly");
/** Work billed by the hour, whatever the work is called: "Shop labor hr", "Weld & fab hrs". Nobody bills the shop for its own hours, and that makes them no fee. */
const BY_HOUR = /\b(?:hr|hrs|hour|hours)[\s.)#-]*$/i;

/** A name that says how it comes, or its size, is of goods. */
const GOODS = /\d|,|\b(?:pack|box|case|set|pair|roll|bag|dozen|gal|oz|lb|inch|ft)\b/i;
/** What money off may open with: "Coupon SAVE10". */
const OPENS = /^(?:less |minus )?(?:promo|coupon|credit|rebate|refund|allowance|adjustment)\b/i;

const low = (s) => String(s ?? "").trim().toLowerCase();
const tidyKey = (s, what) => s.replace(/[\s,.:;#()–—-]+$/g, "").replace(/\s+/g, " ").trim() || low(what);
const loose = (what) => tidyKey(low(what).replace(/#?\b[a-z]{0,3}-?\d{3,}\b/g, " ").replace(/\b\d{1,4}[/-]\d{1,2}(?:[/-]\d{1,4})?\b/g, " ").replace(/\d+(?:\.\d+)?\s?%/g, " "), what);
/** The paper or the day a name was written for: "on order 48113", "inv #2041", "03/14/2026". */
const REF = /\b((?:order|invoice|inv|job|ticket|ref|po|p\.o\.|so|check|quote|contract)\b\.?)(?:\s*(?:no\.?|number|#))?\s*#?\s*[a-z]{0,4}-?\d[\w-]*|#\s*\d+\b|\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b/g;
/** A fee's name is the same whatever number, day or share stands in it; a thing they sell is told from the next by just those ("3/4 x 20", "CVB-20-15"). */
export const keyOf = (what) => { const is = nameSays(what); return is.deposit || is.never || is.off || is.fee ? loose(what) : tidyKey(low(what).replace(REF, "$1 "), what); };
/** What the name is of, its details left off: "Freight to Denver" is freight, "Shipping tape, case of 36" is tape. */
function headOf(what) {
  const core = low(what).replace(/^(?:less|plus|add|minus)\b[:\s]*/, "").split(/[,:;(]| [-–—] |\s(?:to|for|from|on|of|at|per|by|in|via|with|after|inv|invoice|order|job|ref)\b/)[0].replace(/-/g, " ").replace(/[^a-z% ]+/g, " ");
  const ws = core.split(" ").filter(Boolean).map((w) => (/ss$|ous$|gas$/.test(w) ? w : w.replace(/s$/, "")));
  while (ws.length > 1 && /^(?:applied|returned|received|paid|due|used|back|only|misc|zone|flat|rate|amount|total)$/.test(ws.at(-1))) ws.pop();
  return { one: ws.at(-1) ?? "", two: ws.slice(-2).join(" "), whole: ws.join(" ") };
}
const has = (h, one, two = null) => one.has(h.one) || Boolean(two && (two.has(h.two) || two.has(h.whole)));

const made = new Map();
/** What a name says by itself: { deposit, never, off, fee, work, charge }. */
function nameSays(what) {
  const had = made.get(what);
  if (had) return had;
  const text = typeof what === "string" && what.length <= 80 ? what : "", h = headOf(text);
  const is = { deposit: has(h, DEPOSIT, DEPOSIT_TWO), never: NEVER.test(text) && (ENDS.test(text) || has(h, FEE) || /\b(?:tax|taxes|interest|nsf|vat|gst|hst|restocking|re-stocking|payment|che(?:ck|que)s?)[\s.)\d%$#(]*$/i.test(text)), off: has(h, OFF, OFF_TWO), fee: false, work: has(h, WORK) || BY_HOUR.test(text), charge: ENDS.test(text) || (CHARGE.test(text) && text.trim().split(/\s+/).every((w) => ONLY.test(w))) };
  is.fee = !is.deposit && !is.off && (is.charge || has(h, FEE, FEE_TWO));
  if (made.size >= 20_000) made.clear();
  made.set(what, is);
  return is;
}
/** Whether a line's name is a discount, freight or a fee, and not goods or work. */
export const isCharge = (what) => nameSays(what).charge;

/** How likely it is to see this few where so many are usual (Poisson). */
const atMost = (n, usual) => { let t = 1, sum = 1; for (let i = 1; i <= n; i++) { t *= usual / i; sum += t; } return Math.min(1, sum * Math.exp(-usual)); };
const idOf = (r) => low(r.code ?? r.what), paperOf = (r) => `${r.who}|${r.invoice ?? r.when}`;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
/** share: of all they sell. most: of the bills it is on, alone. bills: of all their bills. */
const SOLD = { share: 0.2, most: 0.4, bills: 0.1, every: 0.7, some: 0.1 }, PROVEN = { share: 0.3, bills: 0.2 }, MATTERS = 0.1;
/** Plainly goods, once nothing rests on it: how many customers, how many bills once some of them hold nothing else, how near one price most of them are, and how much of it may come back. */
const PLAIN = { who: 3, bills: 8, price: 0.2, most: 0.7, back: 0.3, few: 0.1 };
/** Bought by itself time after time: how many bills hold nothing else, for how many customers, out of all it is on. */
const ITSELF = { bills: 5, who: 2, of: 0.3 };
/** One of the lines a shop lives on: on this many bills, for this many customers, of all its bills, for this much of what an even share of its sales would be, and alone no less than its other goods are. */
const STAPLE = { bills: 50, who: 5, of: 0.05, share: 0.25, chance: 0.01 };
/** Bought by the number, and a good seller: on this many bills, this few of its lines for one of it, and at least an even share of their sales. A fee is one, or small. */
const BY_COUNT = { bills: 10, ones: 0.1 };
/** A fee goes by the one, or at one price. What goes in numbers on this share of its lines, over this many lines, at prices that move, is something made or measured out. */
const MEASURED = { lines: 10, share: 0.2 };
/** How it comes, in its name. "Per 15 min" and "third floor" are how something is charged. */
const COMES = /(?:\d|,.*\b(?:pack|box|case|set|pair|roll|bag|bundle|dozen|gal|gallon|quart|pint|qt|oz|ounce|lb|pound|yard|inch|foot|ft|barrel|pail|drum)s?\b|\b(?:pack|box|case|set|roll|bag|bundle) of\b)/i, RATE = /\bper\b|\/ ?(?:hr|hour|min|mile|mi|day|each|ea)\b/i;
const UNLIKE = { of: 5, known: 0.8, chance: 0.2, cheap: 0.5, cheaper: 0.3, rare: 3, often: 20, many: 10, beside: 10 };

export function listedOn(setup) {
  const out = new Set();
  for (const rows of Object.values(setup?.entered ?? {})) if (Array.isArray(rows)) for (const r of rows) for (const v of Object.values(r ?? {})) if (typeof v === "string" && v.length <= 80) out.add(low(v));
  return out;
}
export function readNames(rows, { bills = null, sheet = null, listed = null, said = null } = {}) {
  const names = new Map(), papers = new Map(), counted = new Set(), billed = new Set();
  for (const s of sheet ?? []) for (const v of [s.code, s.what]) if (v) counted.add(low(v));
  for (const b of bills ?? []) if (!(b.cents < 0)) for (const v of [b.code, b.what]) if (v) billed.add(low(v));
  // a number alone may be an order's, or a day's: only a name with a letter in it is told from the rest of a sheet
  const on = (name) => Boolean(listed?.has(name)) && /\p{L}/u.test(name);
  let sales = 0;
  for (const r of rows) {
    const id = idOf(r);
    let x = names.get(id);
    if (!x) names.set(id, (x = { id, key: null, what: r.what ?? r.code, code: r.code ?? null, cents: 0, up: 0, ones: 0, last: "", papers: new Set(), who: new Set(), each: [], price: [], less: 0, down: 0, sent: 0, under: new Set() }));
    x.cents += r.cents ?? 0; if (r.when > x.last) x.last = r.when;
    if (r.cents < 0 || r.qty < 0) { x.down += 1; if (r.qty < 0) x.sent += 1; x.under.add(paperOf(r)); x.less -= Math.abs(r.cents ?? 0); }
    if (!(r.cents > 0) || r.qty < 0) continue;
    const k = paperOf(r), one = r.qty == null || r.qty === 1, p = papers.get(k) ?? papers.set(k, { cents: 0, names: new Set() }).get(k);
    x.up += r.cents; x.each.push(r.cents); x.price.push(r.qty ? r.cents / r.qty : r.cents); x.papers.add(k); x.who.add(r.who); p.cents += r.cents; p.names.add(x);
    sales += r.cents;
    if (one) x.ones += 1;
  }
  const usual = median([...papers.values()].map((p) => p.cents)), all = papers.size || 1;
  for (const x of names.values()) {
    x.is = nameSays(x.what);
    x.counted = counted.has(x.id) || counted.has(low(x.what));
    x.known = x.counted || (!x.is.fee && !x.is.deposit && !x.is.never && !(x.is.off && !x.up) && (billed.has(x.id) || billed.has(low(x.what)) || on(x.id) || on(low(x.what))));
    // one with a code is that code, whatever words a file has beside it; a fee is its words, whatever code each one carries
    const is = x.is, words = keyOf(x.what);
    x.key = x.code && !(is.deposit || is.never || is.off || is.fee) ? low(x.code) : words;
    x.keys = [x.key, words, low(x.code ?? x.what)];
  }
  // an answer holds when a newer file gives the item its code, or its words; and one kept before names were told apart by their
  // size counts for each of them, where no other name has it for its own
  const own = new Set([...names.values()].flatMap((x) => x.keys)), saidAs = (k) => { const a = said && Object.hasOwn(said, k) ? said[k]?.as : null; return ["sold", "fee", "off", "deposit"].includes(a) ? a : null; };
  for (const x of names.values()) { const was = said ? loose(x.what) : null; x.answered = x.keys.map(saidAs).find(Boolean) ?? (was && !own.has(was) ? saidAs(was) : null); }
  const goods = [...names.values()].filter((x) => x.up && !x.is.fee && !x.is.deposit && !x.is.never && !x.is.off && !x.is.work);
  const known = goods.filter((x) => x.known).length, coded = goods.filter((x) => x.code).length, most = (n, x, mine) => goods.length > UNLIKE.of && n - Number(mine) >= (goods.length - (goods.includes(x) ? 1 : 0)) * UNLIKE.known;
  const rides = (y) => y.is.fee || y.is.deposit || y.is.never, firm = (y) => y.sure && y.as === "sold", alone = (x, other) => [...x.papers].filter((k) => [...papers.get(k).names].every((y) => y === x || other(y))).length;
  // money down reads by how it is used: billed once, and taken off a later bill for the goods it was for
  for (const r of rows) if (r.cents < 0) { const x = names.get(idOf(r)), p = papers.get(paperOf(r)); if (x.up && x.cents <= 0 && p && !p.names.has(x) && [...p.names].some((y) => goods.includes(y))) x.used = true; }
  // how many of the rest come one at a time: of their goods, for a fee is always one
  const plain = goods.reduce((t, x) => ({ lines: t.lines + x.each.length, ones: t.ones + x.ones }), { lines: 0, ones: 0 }), single = [...papers.values()].filter((p) => [...p.names].filter((y) => !rides(y)).length < 2).length > papers.size / 2;
  // how often each is all a bill holds, and how often their goods are: a fee several customers pay at one price looks like goods in every other way
  const lone = new Map(goods.map((x) => { const on = [...x.papers].filter((k) => [...papers.get(k).names].every((y) => y === x || rides(y))); return [x, { n: on.length, who: new Set(on.map((k) => k.slice(0, k.lastIndexOf("|")))).size }]; }));
  const mid = median(goods.filter((x) => x.papers.size >= PLAIN.bills).map((x) => lone.get(x).n / x.papers.size));
  const comes = (x) => COMES.test(x.what) && !RATE.test(x.what);
  const itself = (x) => { const at = lone.get(x); return Boolean(at) && at.n >= ITSELF.bills && at.who >= ITSELF.who && at.n >= x.papers.size * ITSELF.of; };
  const staple = (x) => { const at = lone.get(x), b = x.papers.size; return Boolean(at) && comes(x) && x.up * goods.length >= sales * STAPLE.share && b >= STAPLE.bills && x.who.size >= STAPLE.who && b >= all * STAPLE.of && atMost(at.n, b * mid) >= STAPLE.chance; };
  const counts = (x) => comes(x) && x.papers.size >= BY_COUNT.bills && x.ones <= x.each.length * BY_COUNT.ones && x.up * goods.length >= sales;
  /** Another reading would change something: a day ordered or a count of orders, what came back, or the best sellers where nothing says it is goods. */
  const matters = (x) => Boolean(lone.get(x)?.n || (x.sent > 0 && !(comes(x) && x.less < x.up * PLAIN.few)) || (!comes(x) && median(x.each) < usual * UNLIKE.cheap));
  /** Plainly goods: counted or billed by a supplier, bought by itself time after time, or nothing would change if it were not and several customers buy it at one price. */
  const plainly = (x) => {
    const who = x.who.size, bills = x.papers.size, by = alone(x, rides), price = median(x.price), steady = x.price.filter((c) => Math.abs(c - price) <= price * PLAIN.price).length >= x.price.length * PLAIN.most;
    if (x.known) return true;
    if (!steady || x.less > x.up * PLAIN.back || (by > bills / 2 && !single)) return false;
    // several customers and one price prove nothing of what rides along with other lines: a fee has both
    if (lone.has(x) && matters(x) && !itself(x) && !staple(x) && !counts(x)) return false;
    return (who >= PLAIN.who && (!by || bills >= PLAIN.bills)) || (who >= 2 && bills >= 2 * PLAIN.bills) || bills >= 3 * PLAIN.bills;
  };
  const measured = (x) => { const price = median(x.price), n = x.each.length; return n >= MEASURED.lines && x.ones <= n * (1 - MEASURED.share) && x.price.filter((c) => Math.abs(c - price) <= price * PLAIN.price).length < n * PLAIN.most; };
  // unlike their goods: small beside a usual bill and always one of it, and no supplier bills it, or it alone has no code, or everything else goes in numbers
  for (const x of goods) {
    if (x.known) continue;
    const each = median(x.each), size = GOODS.test(x.what), one = x.ones === x.each.length, apart = most(known, x, x.known) || (!x.code && most(coded, x, false)), rare = x.papers.size <= UNLIKE.rare, cheap = each < usual * UNLIKE.cheap;
    // billed and later taken off again, all of it: held against something, whatever number of it
    if (x.used || (x.up && x.less >= x.up && !plainly(x))) x.odd = "deposit";
    else if (!plainly(x)) { x.odd = cheap && apart && !size && !measured(x) ? "fee" : "sold"; x.weak = !(apart && (cheap || rare)); }
    else if (one && !(size && x.papers.size > UNLIKE.often) && ((cheap && apart) || (each < usual * UNLIKE.cheaper && plain.lines - x.each.length >= UNLIKE.beside && ((plain.ones - x.ones) / Math.max(1, plain.lines - x.each.length)) ** x.each.length <= UNLIKE.chance))) x.odd = cheap && apart && !size ? "fee" : "sold";
  }
  // what was never on a bill with anything they surely sell was added to nothing: it is what the bill was for
  const odds = (y) => y.odd === "fee" || rides(y);
  for (const x of goods.filter((y) => y.odd === "fee" && alone(y, odds) === y.papers.size)) x.never_added = true;
  for (const x of goods) if (x.never_added) x.odd = "sold";
  // where a good part of what they sell is bought once by one customer, that is their goods; but a small line with nothing in
  // its name to say how it comes, that was once all a bill held, can still move a day somebody ordered, however many there are
  const moves = (x) => x.down || (lone.get(x).n > 0 && !comes(x) && median(x.each) < usual * UNLIKE.cheap);
  const odd = goods.filter((x) => x.odd), weak = odd.filter((x) => x.weak && !moves(x)), many = Math.max(UNLIKE.many, goods.length * 0.15);
  if (weak.length > many) for (const x of weak) x.odd = null;
  if (odd.length - weak.length > many) for (const x of odd) if (!moves(x)) x.odd = null;
  for (const x of names.values()) {
    x.bills = x.papers.size; x.on = new Set([...x.papers, ...x.under]).size; x.below = !x.up && x.down > 0;
    const share = sales ? x.up / sales : 0, on = x.bills / all, solo = x.up ? alone(x, rides) : 0, by = solo / all, first = read(x, share, on, solo, by);
    x.as = x.answered ?? first[0];
    x.sure = Boolean(x.answered) || first[1];
    x.share = share;
  }
  for (const x of names.values()) {
    // on a bill with nothing that is surely sold: only what this name is says whether somebody ordered
    x.alone = x.up && !x.sure ? alone(x, (y) => !firm(y)) : 0;
    // or seen so little that being on the best sellers at all rests on it
    x.asks = !x.sure && (x.sent > 0 || x.alone > 0 || x.share >= MATTERS || (Boolean(x.odd) && (x.papers.size <= UNLIKE.rare || matters(x))));
  }
  function read(x, share, on, solo, by) {
    const { is } = x;
    if (x.known) return ["sold", true];
    if (is.deposit) return ["deposit", true];
    if (is.never) return [x.below ? "off" : "fee", true];
    if (x.below) return ["off", is.off || is.charge || OPENS.test(x.what)];
    if (is.off) return ["off", x.up <= x.less];
    if (is.fee) return share >= SOLD.share || (solo >= x.bills * SOLD.most && by >= SOLD.bills) || (on >= SOLD.every && share >= SOLD.some) ? ["sold", share >= PROVEN.share && by >= PROVEN.bills] : ["fee", is.charge && share < SOLD.some];
    if (is.work) return ["sold", on >= PROVEN.share || plainly(x)];
    if (x.odd) return [x.odd, false];
    return ["sold", true];
  }
  return { names, of: (r) => names.get(idOf(r)) };
}
