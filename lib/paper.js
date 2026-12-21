/**
 * Paper, PDFs and email as rows (docs/build/PAPER.md): a supplier's bill, a purchase order, a packing slip or an
 * invoice that arrives as a page and not as an export. Someone or something copies the page out (lib/paper_read.js asks
 * the AI to); nothing here trusts the copy. Every figure is kept as printed and worked out again by this file:
 *
 *   readPaper(copied, ctx)     one copied page as a paper: its lines, charges and total in cents, its supplier, and which
 *                              way it goes (the owner bought or sold), told from the owner's own business name
 *   checkPaper(paper, ctx)     { state, problems, ties }: "tied" when each line is its quantity times its price and the
 *                              lines and charges come to the printed total, to the cent; "asks" when anything does not,
 *                              or when nothing printed can prove the copy (a packing slip carries no money)
 *   samePaper(papers, paper)   the one already kept that this is another copy of, or null
 *   fixPaper(paper, fix, ctx)  the owner's corrections put in, and the paper checked again
 *
 * A paper is used only when it tied or the owner said yes to it: set beside the other papers of its order
 * (lib/paper_match.js), and its lines put with the exports' own rows (lib/paper_rows.js). Papers live in the
 * owner's setup (setup.papers), as what they enter by hand does. Pure: no clock, no storage, no network.
 */
import { parseCents, parseDate } from "./bank.js";
import { businessKey } from "./importer.js";

export const MAX_PAPERS = 400;
export const MAX_LINES = 200;
/** What a page can be, as the copy names it. The way it goes is worked out here, from who sold and who bought. */
export const COPIED_KINDS = ["bill", "credit_memo", "purchase_order", "packing_slip", "other"];
export const KIND_SAID = {
  supplier_bill: "Supplier bill", supplier_credit: "Supplier credit", purchase_order: "Purchase order", packing_slip: "Packing slip",
  sales_invoice: "Your invoice", sales_credit: "Your credit memo", customer_order: "Customer's order", delivery: "Your packing slip",
};
export const NO_TOTAL = "It carries no prices, so there is no total to check it against. Look over the quantities.";
export const NO_AMOUNTS = "No line on it has an amount, so nothing on it proves I read it right. Look over the quantities and prices.";
/** What is said of a paper the owner took back out of use to correct (lib/owner_papers.js). */
export const TAKEN_BACK = "You took this back to change it.";
/** What a copied page is to the owner, by which way it goes. */
const KIND = {
  bill: { bought: "supplier_bill", sold: "sales_invoice" }, credit_memo: { bought: "supplier_credit", sold: "sales_credit" },
  purchase_order: { bought: "purchase_order", sold: "customer_order" }, packing_slip: { bought: "packing_slip", sold: "delivery" },
};

const tidy = (s, max = 120) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
/** A number as printed, for telling two apart: "PO-4471", "PO #4471" and "04471" are one; "1001-1" is not "10011". */
export const idKey = (s) => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]+/g, (_, i, t) => (/\d/.test(t[i - 1] ?? "") && /\d/.test(t[i + _.length] ?? "") ? "-" : ""))
  .replace(/^(PO|INV|NO)(?=\d)/, "").replace(/^0+(?=.)/, "");
export const usd = (c) => `${c < 0 ? "-" : ""}$${(Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const slash = (d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}/${d.slice(0, 4)}`;
export const isSame = (a, b) => { const x = businessKey(a), y = businessKey(b); return Boolean(x && y && x === y); };

/** A printed number: "1,200", "12.5", "1-1/2", "$0.0425", "3.10 / C", "12.40 per 100". null when it is not one. */
export function numberOf(v) {
  const t = String(v ?? "").replace(/[$,]/g, "").replace(/−/g, "-").trim(), part = t.match(/^(?:(\d+)[\s-]+)?(\d+)\/(2|3|4|8|16|32|64)(?!\d)\s*[a-z.]*$/i);
  if (part && Number(part[2]) < Number(part[3])) return Number(part[1] ?? 0) + Number(part[2]) / Number(part[3]);
  const s = t.replace(/\s/g, "").replace(/^\((.*)\)$/, "-$1").replace(/(\/|per).*$/i, "").replace(/[a-z]+\.?$/i, "");
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : null;
}
const decimalsOf = (v) => (String(v ?? "").match(/\.(\d+)/)?.[1] ?? "").length;
/** "N/C", "no charge": given, at nothing. */
const FREE = /^(n\/?c|no charge|free|included|incl\.?)$/i;

/** Sold by the hundred, the thousand or the dozen: how many one of the unit is, or 1. */
export const packOf = (unit) => { const u = String(unit ?? "").trim().toLowerCase().replace(/\.$/, ""); return /^(m|1000|thousand|mpc)$/.test(u) ? 1000 : /^(c|100|hundred|cwt|cpc)$/.test(u) ? 100 : /^(dz|doz|dozen|12)$/.test(u) ? 12 : 1; };
/** Fasteners, wire and cartons are priced by the hundred or the thousand: the price says so ("12.40/C", "12.40 per 100"), or the unit does. */
export const perOf = (line) => { const said = packOf(String(line.price ?? "").match(/(?:\/|per)\s*(\w+)\.?\s*$/i)?.[1]); return said > 1 ? said : packOf(line.unit); };
/** What the line comes to at its price, sold `per` that many, and how far a rounded price can put that out. In cents. */
const comesTo = (l, price, per) => ({ cents: Math.abs(l.qty * price * 100) / per, slack: 0.5 + (1 + (decimalsOf(l.price) > 2 ? Math.abs(l.qty) * 0.5 * 10 ** (2 - decimalsOf(l.price)) : 0)) / per });
/** Whether a line's amount is its quantity times its price, the price being for `per` of them. */
export const holds = (l, per) => { const price = numberOf(l.price); if (price == null || l.qty == null || l.cents == null) return false; const c = comesTo(l, price, per); return Math.abs(c.cents - Math.abs(l.cents)) <= c.slack; };

/** One line's own arithmetic: null when it holds or cannot be tested, or what is wrong. */
function lineProblem(l) {
  if (l.free || l.cents == null || l.qty == null || !l.price) return null;
  const price = numberOf(l.price);
  if (price == null) return `Line ${l.at}: the price "${l.price}" is not a number.`;
  if ([1, perOf(l)].some((per) => holds(l, per))) return null;
  return `Line ${l.at}: ${l.qty.toLocaleString("en-US")} at ${l.price} is ${usd(Math.round(comesTo(l, price, perOf(l)).cents))}, and the line reads ${usd(l.cents)}.`;
}

/** Which way a paper goes. The owner's own name settles it; else a supplier or a customer their files already know. */
export function wayOf(kind, seller, buyer, { names = [], suppliers = [], customers = [] } = {}) {
  const any = (list, name) => list.some((x) => isSame(x, name));
  return any(names, buyer) ? "bought" : any(names, seller) ? "sold" : any(suppliers, seller) ? "bought" : any(customers, buyer) ? "sold"
    // an order somebody else wrote, with no vendor named on it, was sent to the owner
    : kind === "purchase_order" && buyer && !seller ? "sold" : null;
}

const PRICED = new Set(["supplier_bill", "supplier_credit", "sales_invoice", "sales_credit"]);
const isCredit = (kind) => /credit/.test(kind);
const linesSum = (p) => p.lines.reduce((s, l) => s + (l.cents ?? 0), 0), extrasSum = (p) => p.charges.reduce((s, x) => s + (x.cents ?? 0), 0);
/** Which way a charge goes, by its words: a discount or a trade-in is printed either way round and always takes away. */
const chargeSign = (what, n, credit) => (n == null ? null : credit || /discount|allowance|rebate|trade.?in|deposit|credit(?! card)/i.test(what) ? -Math.abs(n) : n);
/** Words can mislead ("Restocking fee" on a credit): where one charge turned round makes the paper tie, that is how it goes. */
function turned(p) {
  const gap = p.total == null ? 0 : p.total - linesSum(p) - extrasSum(p);
  const i = gap ? p.charges.findIndex((x) => x.cents != null && -2 * x.cents === gap) : -1;
  return i < 0 ? p : { ...p, charges: p.charges.map((x, k) => (k === i ? { ...x, cents: -x.cents } : x)) };
}
/** What the copy could not read, kept with the box it belongs to so that correcting that box, and only that, answers it. */
const NOT_READ = {
  date: (u) => `The date "${u.text}" is not a date I can read.`, total: (u) => `The total "${u.text}" is not an amount.`, charge: (u, p) => `${p.charges[u.at - 1]?.what ?? "A charge"}: "${u.text}" is not an amount.`,
  qty: (u) => `Line ${u.at}: the quantity "${u.text}" is not a number.`, amount: (u) => `Line ${u.at}: the amount "${u.text}" is not an amount.`,
};

/**
 * One page as copied (every value a string, "" where nothing is printed) into a paper. ctx: { names (every name the
 * owner's business goes by), suppliers, customers (the names their files already use) }.
 * A figure that cannot be read stays null and is said in `unread`, never guessed at.
 */
export function readPaper(c, { names: own = [], suppliers = [], customers = [] } = {}) {
  const unread = [];
  const read = (v, how, on, at = 0) => { const s = tidy(v, 40); if (!s) return null; const n = how(s); if (n == null) unread.push({ on, at, text: s }); return n; };
  const copiedKind = COPIED_KINDS.includes(c?.kind) ? c.kind : "other";
  const seller = tidy(c?.seller), buyer = tidy(c?.buyer), way = wayOf(copiedKind, seller, buyer, { names: own, suppliers, customers });
  // neither name is the owner's as they gave it: read as something bought, the commonest, and asked about
  const kind = KIND[copiedKind]?.[way ?? "bought"] ?? "other", credit = copiedKind === "credit_memo";
  const sign = (n) => (n == null ? null : credit ? -Math.abs(n) : n);
  const lines = (Array.isArray(c?.lines) ? c.lines : []).filter((l) => tidy(l?.description) || tidy(l?.code) || tidy(l?.amount)).slice(0, MAX_LINES).map((l, i) => {
    const at = i + 1, ordered = numberOf(l?.qty_ordered), free = FREE.test(tidy(l?.amount)) || (FREE.test(tidy(l?.unit_price)) && !parseCents(l?.amount));
    return { at, code: tidy(l?.code, 60) || null, what: tidy(l?.description, 200) || tidy(l?.code, 60), qty: read(l?.qty, numberOf, "qty", at), ...(ordered != null ? { ordered } : {}),
      unit: tidy(l?.unit, 12) || null, price: free ? null : tidy(l?.unit_price, 20) || null, cents: free ? 0 : sign(read(l?.amount, parseCents, "amount", at)), ...(free ? { free: true } : {}) };
  });
  const charges = (Array.isArray(c?.charges) ? c.charges : []).filter((x) => tidy(x?.amount) && !FREE.test(tidy(x.amount)) && parseCents(x.amount) !== 0).slice(0, 20)
    .map((x, i) => { const what = tidy(x?.what, 60) || "Charge"; return { what, cents: chargeSign(what, read(x.amount, parseCents, "charge", i + 1), credit) }; });
  // a slip's "total" is often its count of cartons, and an order can print 0.00: with no amount on any line it is not money
  const money = PRICED.has(kind) || lines.some((l) => l.cents != null);
  return turned({
    kind, way, seller, buyer, number: tidy(c?.number, 60) || null, po: tidy(c?.po_number, 60) || null,
    date: read(c?.date, parseDate, "date"), due: parseDate(tidy(c?.due_date, 40)) || null, lines, charges,
    // the subtotal only looks at the same lines a second time, so one that cannot be read is left out and not asked about
    subtotal: money ? sign(parseCents(tidy(c?.subtotal, 40))) : null, total: money ? sign(read(c?.total, parseCents, "total")) : null,
    ...((c?.lines?.length ?? 0) > MAX_LINES ? { cut: c.lines.length } : {}), unread,
  });
}

const nameless = (p) => !(p.way === "sold" ? p.buyer : p.seller);
/** Letters and digits a page confuses: a code read "HC5-3816" beside the owner's own "HCS-3816". */
const looks = (s) => String(s ?? "").toUpperCase().replace(/[OQ]/g, "0").replace(/[IL]/g, "1").replace(/S/g, "5").replace(/B/g, "8").replace(/Z/g, "2");

/** ctx: { today (YYYY-MM-DD), codes (the item codes the owner's files already use) } */
export function checkPaper(p, { today = null, codes = [] } = {}) {
  const missed = p.unread ?? [], unreadAt = (on) => new Set(missed.filter((u) => u.on === on).map((u) => u.at));
  const problems = missed.map((u) => NOT_READ[u.on](u, p));
  if (p.kind === "other") problems.push("I can't tell what this paper is. I read bills, credit memos, purchase orders and packing slips.");
  if (!p.lines.length) problems.push("I found no lines on it.");
  if (p.cut) problems.push(`It has ${p.cut} lines and I keep the first ${MAX_LINES}.`);
  if (nameless(p)) problems.push(`I can't see who it is ${p.way === "sold" ? "for" : "from"}.`);
  if (!p.way) problems.push(`Neither name on it is yours: it reads from ${p.seller || "nobody"} to ${p.buyer || "nobody"}. I took it as something you bought.`);
  if (!p.date && !unreadAt("date").size) problems.push("I can't see its date.");
  if (p.date && today && p.date > today && Date.parse(p.date) - Date.parse(today) > 7 * 864e5) problems.push(`Its date, ${slash(p.date)}, has not come yet.`);
  if (p.date && today && Date.parse(today) - Date.parse(p.date) > 5 * 366 * 864e5) problems.push(`Its date, ${slash(p.date)}, is more than five years ago.`);
  if (p.date && p.due && p.due < p.date) problems.push(`It is due ${slash(p.due)}, before its own date, ${slash(p.date)}. One of the two is misread.`);
  const off = p.lines.map(lineProblem).filter(Boolean);
  problems.push(...off);
  const known = new Set(codes.map((c) => String(c).toUpperCase())), byLook = new Map(codes.map((c) => [looks(c), c]));
  for (const l of p.lines) if (l.code && !known.has(l.code.toUpperCase()) && byLook.has(looks(l.code))) problems.push(`Line ${l.at}: the code reads ${l.code}, and your files have ${byLook.get(looks(l.code))}.`);
  const say = (ls, one, many) => `${plural(ls.length, "line")} (${ls.map((l) => l.at).slice(0, 6).join(", ")}) ${ls.length === 1 ? one : many}`;
  let ties = false;
  if (p.lines.length && p.lines.some((l) => l.cents != null)) {
    const blank = p.lines.filter((l) => l.cents == null), silent = blank.filter((l) => !unreadAt("amount").has(l.at)), sum = linesSum(p), extra = extrasSum(p);
    if (silent.length && PRICED.has(p.kind)) problems.push(`${say(silent, "has", "have")} no amount.`);
    // an amount with nothing beside it to multiply proves itself by the total, and leaves its quantity unproven
    if (PRICED.has(p.kind)) {
      const bare = p.lines.filter((l) => !l.free && l.cents && !l.price && l.qty != null && l.qty !== 1), none = p.lines.filter((l) => !l.free && l.cents && l.qty == null && l.price && Math.abs(numberOf(l.price) * 100) !== Math.abs(l.cents) && !unreadAt("qty").has(l.at));
      if (bare.length) problems.push(`${say(bare, "has", "have")} a quantity and no price, so nothing proves I read the quantity right.`);
      if (none.length) problems.push(`${say(none, "has", "have")} a price and no quantity.`);
    }
    // printed above the charges or below some of them
    let run = sum;
    const subtotal = p.subtotal == null || p.subtotal === sum || p.charges.some((x) => (run += x.cents ?? 0) === p.subtotal);
    if (!subtotal) problems.push(`The lines come to ${usd(sum)} and the subtotal printed is ${usd(p.subtotal)}: ${usd(Math.abs(sum - p.subtotal))} apart.`);
    if (p.total == null) { if (!unreadAt("total").size) problems.push("It prices its lines and I can't see its total, so nothing on it proves I read them right."); }
    else if (sum + extra !== p.total) { if (subtotal && !unreadAt("charge").size) problems.push(`The lines${extra ? " and charges" : ""} come to ${usd(sum + extra)} and the total printed is ${usd(p.total)}: ${usd(Math.abs(sum + extra - p.total))} apart.`); }
    // each line, the subtotal and the total: every figure printed has to agree
    else ties = !off.length && !blank.length && subtotal && !p.charges.some((x) => x.cents == null);
  } else if (PRICED.has(p.kind)) { if (!unreadAt("amount").size) problems.push("I can't see any amount on it."); }
  else if (p.lines.length) {
    const bare = p.lines.filter((l) => l.qty == null && !unreadAt("qty").has(l.at));
    if (bare.length) problems.push(`${plural(bare.length, "line")} ${bare.length === 1 ? "has" : "have"} no quantity.`);
    problems.push(p.lines.some((l) => l.price) ? NO_AMOUNTS : NO_TOTAL);
  }
  return { state: problems.length ? "asks" : "tied", problems, ties };
}

export const usable = (p) => p?.state === "tied" || p?.state === "kept";
/** A paper whose lines join the owner's own rows (withPapers): a bill, an order placed or an invoice of theirs, in use. */
export const hasRows = (p) => usable(p) && Boolean(p.date) && ["supplier_bill", "supplier_credit", "purchase_order", "sales_invoice", "sales_credit"].includes(p.kind);

/** The same paper: the same number from the same business, or, where one of the two shows no number, the same figures. */
export function samePaper(papers = [], p) {
  const who = (x) => businessKey(x.way === "sold" ? x.buyer : x.seller), what = (x) => JSON.stringify([x.date, x.total, x.lines.map((l) => [l.qty, l.cents])]);
  return papers.find((x) => x.kind === p.kind && who(x) === who(p) && (p.number && x.number ? idKey(x.number) === idKey(p.number) : what(x) === what(p))) ?? null;
}

/**
 * The owner's corrections: { way ("bought" or "sold"), who (the other business's name), date, number, total,
 * lines: [{ at, code, qty, price, amount }], charges: [{ at, amount }], add: [a line the copy missed: { code, what, qty,
 * price, amount }] }, each a string as typed. Only what is given changes; a line's `out: true` takes it off. A credit's
 * amounts take away however they are typed. What comes back is checked again as a fresh copy is.
 */
export function fixPaper(p, fix = {}, ctx = {}) {
  const by = new Map((Array.isArray(fix.lines) ? fix.lines : []).slice(0, MAX_LINES).map((l) => [Number(l?.at), l]));
  const off = new Map((Array.isArray(fix.charges) ? fix.charges : []).slice(0, 20).map((x) => [Number(x?.at), x]));
  const bad = [], credit = isCredit(p.kind), sign = (n) => (n == null ? null : credit ? -Math.abs(n) : n);
  const set = (now, v, read, what) => { if (v === undefined) return now; const s = tidy(v, 60); if (!s) return null; const n = read(s); if (n == null) { bad.push(`${what} "${s}" can't be read.`); return now; } return n; };
  const price = (s) => (numberOf(s) == null ? null : s);
  const lines = p.lines.filter((l) => by.get(l.at)?.out !== true).map((l) => {
    const f = by.get(l.at);
    if (!f) return l;
    const { free, ...was } = l, given = free && f.amount === undefined && f.price === undefined;
    return { ...was, ...(given ? { free } : {}), code: f.code === undefined ? l.code : tidy(f.code, 60) || null, qty: set(l.qty, f.qty, numberOf, `Line ${l.at}: the quantity`),
      price: set(l.price, f.price, price, `Line ${l.at}: the price`), cents: sign(set(l.cents, f.amount, parseCents, `Line ${l.at}: the amount`)) };
  });
  for (const f of (Array.isArray(fix.add) ? fix.add : []).slice(0, MAX_LINES)) {
    const code = tidy(f?.code, 60) || null, what = tidy(f?.what, 200) || code, say = `The line you added: the`;
    if (![code, what, f?.qty, f?.price, f?.amount].some((v) => tidy(v))) continue;
    if (!what) bad.push(`${say} item has no name.`);
    lines.push({ code, what: what ?? "", unit: null, qty: set(null, f.qty, numberOf, `${say} quantity`), price: set(null, f.price, price, `${say} price`), cents: sign(set(null, f.amount, parseCents, `${say} amount`)) });
  }
  const charges = p.charges.map((x, i) => (off.has(i + 1) ? { ...x, cents: chargeSign(x.what, set(x.cents, off.get(i + 1).amount, parseCents, `${x.what}:`) ?? 0, credit) } : x));
  const way = ["bought", "sold"].includes(fix.way) ? fix.way : p.way, base = Object.values(KIND).find((k) => k.bought === p.kind || k.sold === p.kind);
  // a figure a person has put right is no longer one the copy could not read, and the lines after one taken off move up
  const now = new Map(lines.slice(0, MAX_LINES).map((l, i) => [l.at, i + 1])), moved = by.size > 0 || lines.length !== p.lines.length;
  const right = { date: () => fix.date !== undefined, total: () => fix.total !== undefined, charge: (u) => off.has(u.at), qty: (u) => by.get(u.at)?.qty !== undefined, amount: (u) => by.get(u.at)?.amount !== undefined };
  const onLine = (u) => u.on === "qty" || u.on === "amount";
  const unread = (p.unread ?? []).filter((u) => !right[u.on](u) && (!onLine(u) || now.has(u.at))).map((u) => (onLine(u) ? { ...u, at: now.get(u.at) } : u));
  const next = turned({ ...p, way, kind: base && way ? base[way] : p.kind, lines: lines.slice(0, MAX_LINES).map((l, i) => ({ ...l, at: i + 1 })), charges, unread,
    ...(fix.who === undefined ? {} : { [p.way === "sold" ? "buyer" : "seller"]: tidy(fix.who) }), number: fix.number === undefined ? p.number : tidy(fix.number, 60) || null,
    date: set(p.date, fix.date, parseDate, "The date"), total: sign(set(p.total, fix.total, parseCents, "The total")),
    // once a person has corrected the lines, the total is the proof
    ...(moved ? { subtotal: null } : {}) });
  if (moved || off.size || ["date", "number", "total"].some((k) => fix[k] !== undefined)) delete next.twice;
  const c = checkPaper(next, ctx);
  return { paper: { ...next, state: bad.length ? "asks" : c.state, problems: [...bad, ...c.problems], ties: c.ties }, bad };
}
