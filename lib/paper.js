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
 *   matchPapers(papers)        the papers against each other, by purchase order: billed beside ordered and received, a
 *                              price above the order's, an item nobody ordered. Facts read off two papers, never a claim
 *   provenBy(paper, papers)    a paper with no prices proven by a checked one for the same order, line for line, or null
 *   samePaper(papers, paper)   the one already kept that this is another copy of, or null
 *   fixPaper(paper, fix, ctx)  the owner's corrections put in, and the paper checked again
 *   withPapers(inputs, papers) the kept papers' lines beside the exports' own, in the rows lib/model.js reads. A paper
 *                              the export already carries is left out, so nothing is counted twice
 *
 * A paper is used (in withPapers and matchPapers) only when it tied or the owner said yes to it. Papers live in the
 * owner's setup (setup.papers), as what they enter by hand does. Pure: no clock, no storage, no network.
 */
import { parseCents, parseDate } from "./bank.js";
import { businessKey } from "./importer.js";
import { wordsOf } from "./resolve.js";

export const MAX_PAPERS = 400;
export const MAX_LINES = 200;
/** What a page can be, as the copy names it. The way it goes is worked out here, from who sold and who bought. */
export const COPIED_KINDS = ["bill", "credit_memo", "purchase_order", "packing_slip", "other"];
export const KIND_SAID = {
  supplier_bill: "Supplier bill", supplier_credit: "Supplier credit", purchase_order: "Purchase order", packing_slip: "Packing slip",
  sales_invoice: "Your invoice", sales_credit: "Your credit memo", customer_order: "Customer's order", delivery: "Your packing slip",
};
/** A line's cents live at this many lines a paper, far above any export's own line numbers, so each line stays one key. */
const LINE_BASE = 9_000_000;
const NO_TOTAL = "It carries no prices, so there is no total to check it against. Look over the quantities.";
const NO_AMOUNTS = "It has no amounts and no total, so nothing on it proves I read it right. Look over the quantities and prices.";
/** What a copied page is to the owner, by which way it goes. */
const KIND = {
  bill: { bought: "supplier_bill", sold: "sales_invoice" }, credit_memo: { bought: "supplier_credit", sold: "sales_credit" },
  purchase_order: { bought: "purchase_order", sold: "customer_order" }, packing_slip: { bought: "packing_slip", sold: "delivery" },
};

const tidy = (s, max = 120) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const fold = (s) => tidy(s).toLowerCase();
const idKey = (s) => { const k = String(s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^(PO|INV|NO)(?=\d)/, ""); return k.replace(/^0+(?=.)/, ""); };
export const usd = (c) => `${c < 0 ? "-" : ""}$${(Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const slash = (d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}/${d.slice(0, 4)}`;
export const isSame = (a, b) => { const x = businessKey(a), y = businessKey(b); return Boolean(x && y && x === y); };

/** A printed number: "1,200", "12.5", "$0.0425", "3.10 / C". null when it is not one. */
export function numberOf(v) {
  const s = String(v ?? "").replace(/[$,\s]/g, "").replace(/−/g, "-").replace(/^\((.*)\)$/, "-$1").replace(/\/.*$/, "").replace(/[a-z]+\.?$/i, "");
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : null;
}
const decimalsOf = (v) => (String(v ?? "").match(/\.(\d+)/)?.[1] ?? "").length;

/** Fasteners, wire and cartons are priced by the hundred or the thousand: the unit says so, or the price does ("12.40/C"). */
function perOf(line) {
  const u = `${line.unit ?? ""} ${String(line.price ?? "").split("/")[1] ?? ""}`.trim().toLowerCase().split(/\s+/);
  if (u.some((x) => /^(m|per1000|\/m|thousand)$/.test(x))) return 1000;
  if (u.some((x) => /^(c|per100|\/c|hundred|cwt)$/.test(x))) return 100;
  return 1;
}

/** One line's own arithmetic: null when it holds or cannot be tested, or what is wrong. */
function lineProblem(l) {
  if (l.cents == null || l.qty == null || l.price == null || l.price === "") return null;
  const price = numberOf(l.price);
  if (price == null) return `Line ${l.at}: the price "${l.price}" is not a number.`;
  // a price printed to the cent has been rounded by up to half of its last decimal, times the quantity
  const slack = 1 + (decimalsOf(l.price) > 2 ? Math.abs(l.qty) * 0.5 * 10 ** (2 - decimalsOf(l.price)) : 0);
  const want = Math.abs(l.qty * price * 100), got = Math.abs(l.cents);
  if ([1, perOf(l)].some((per) => Math.abs(want / per - got) <= slack / per + 0.5)) return null;
  return `Line ${l.at}: ${l.qty.toLocaleString("en-US")} at ${l.price} is ${usd(Math.round(want / perOf(l)))}, and the line reads ${usd(l.cents)}.`;
}

/**
 * One page as copied (every value a string, "" where nothing is printed) into a paper. ctx: { names (every name the
 * owner's business goes by), suppliers, customers (the names their files already use) }.
 * A figure that cannot be read stays null and is said in `unread`, never guessed at.
 */
export function readPaper(c, { names: own = [], suppliers = [], customers = [] } = {}) {
  const unread = [];
  const money = (v, what) => { const s = tidy(v, 40); if (!s) return null; const n = parseCents(s); if (n == null) unread.push(`${what} "${s}" is not an amount.`); return n; };
  const day = (v, what) => { const s = tidy(v, 40); if (!s) return null; const d = parseDate(s); if (!d) unread.push(`${what} "${s}" is not a date I can read.`); return d; };
  const copiedKind = COPIED_KINDS.includes(c?.kind) ? c.kind : "other";
  const seller = tidy(c?.seller), buyer = tidy(c?.buyer);
  const any = (list, name) => list.some((x) => isSame(x, name));
  // the owner's own name settles it; else a supplier or a customer their files already know
  const way = any(own, buyer) ? "bought" : any(own, seller) ? "sold" : any(suppliers, seller) ? "bought" : any(customers, buyer) ? "sold"
    // an order somebody else wrote, with no vendor named on it, was sent to the owner
    : copiedKind === "purchase_order" && buyer && !seller ? "sold" : null;
  // neither name is the owner's as they gave it: read as something bought, the commonest, and asked about
  const kind = KIND[copiedKind]?.[way ?? "bought"] ?? "other";
  const credit = copiedKind === "credit_memo";
  const sign = (n) => (n == null ? null : credit ? -Math.abs(n) : n);
  const lines = (Array.isArray(c?.lines) ? c.lines : []).slice(0, MAX_LINES).map((l, i) => {
    const at = i + 1, qtyText = tidy(l?.qty, 30), qty = numberOf(qtyText), ordered = numberOf(l?.qty_ordered);
    if (qtyText && qty == null) unread.push(`Line ${at}: the quantity "${qtyText}" is not a number.`);
    return { at, code: tidy(l?.code, 60) || null, what: tidy(l?.description, 200) || tidy(l?.code, 60), qty, ...(ordered != null ? { ordered } : {}),
      unit: tidy(l?.unit, 12) || null, price: tidy(l?.unit_price, 20) || null, cents: sign(money(l?.amount, `Line ${at}: the amount`)) };
  }).filter((l) => l.what || l.cents != null);
  const charges = (Array.isArray(c?.charges) ? c.charges : []).slice(0, 20)
    .map((x) => { const what = tidy(x?.what, 60) || "Charge", n = money(x?.amount, `${what}:`);
      // a discount is printed either way round; it always takes away
      return { what, cents: n == null ? null : credit ? -Math.abs(n) : /discount|allowance|credit/i.test(what) ? -Math.abs(n) : n }; })
    .filter((x) => x.cents != null && x.cents !== 0);
  return {
    kind, way, seller, buyer, number: tidy(c?.number, 60) || null, po: tidy(c?.po_number, 60) || null,
    date: day(c?.date, "The date"), due: day(c?.due_date, "The due date"), lines, charges,
    subtotal: sign(money(c?.subtotal, "The subtotal")), total: sign(money(c?.total, "The total")),
    ...((c?.lines?.length ?? 0) > MAX_LINES ? { cut: c.lines.length } : {}), unread,
  };
}

const PRICED = new Set(["supplier_bill", "supplier_credit", "sales_invoice", "sales_credit"]);
const nameless = (p) => !(p.way === "sold" ? p.buyer : p.seller);
/** Letters and digits a page confuses: a code read "HC5-3816" beside the owner's own "HCS-3816". */
const looks = (s) => String(s ?? "").toUpperCase().replace(/[OQ]/g, "0").replace(/[IL]/g, "1").replace(/S/g, "5").replace(/B/g, "8").replace(/Z/g, "2");

/** ctx: { today (YYYY-MM-DD), codes (the item codes the owner's files already use) } */
export function checkPaper(p, { today = null, codes = [] } = {}) {
  const problems = [...(p.unread ?? [])];
  if (p.kind === "other") problems.push("I can't tell what this paper is. I read bills, credit memos, purchase orders and packing slips.");
  if (!p.lines.length) problems.push("I found no lines on it.");
  if (p.cut) problems.push(`It has ${p.cut} lines and I keep the first ${MAX_LINES}.`);
  if (nameless(p)) problems.push(`I can't see who it is ${p.way === "sold" ? "for" : "from"}.`);
  if (!p.way) problems.push(`Neither name on it is yours: it reads from ${p.seller || "nobody"} to ${p.buyer || "nobody"}. I took it as something you bought.`);
  if (!p.date && !(p.unread ?? []).some((u) => u.startsWith("The date"))) problems.push("I can't see its date.");
  if (p.date && today && p.date > today && Date.parse(p.date) - Date.parse(today) > 7 * 864e5) problems.push(`Its date, ${slash(p.date)}, has not come yet.`);
  if (p.date && today && Date.parse(today) - Date.parse(p.date) > 5 * 366 * 864e5) problems.push(`Its date, ${slash(p.date)}, is more than five years ago.`);
  if (p.date && p.due && p.due < p.date) problems.push(`It is due ${slash(p.due)}, before its own date, ${slash(p.date)}. One of the two is misread.`);
  const off = p.lines.map(lineProblem).filter(Boolean);
  problems.push(...off);
  const known = new Set(codes.map((c) => String(c).toUpperCase())), byLook = new Map(codes.map((c) => [looks(c), c]));
  for (const l of p.lines) if (l.code && !known.has(l.code.toUpperCase()) && byLook.has(looks(l.code))) problems.push(`Line ${l.at}: the code reads ${l.code}, and your files have ${byLook.get(looks(l.code))}.`);
  const money = p.lines.some((l) => l.cents != null) || p.total != null;
  let ties = false;
  if (money && p.lines.length) {
    const blank = p.lines.filter((l) => l.cents == null);
    const sum = p.lines.reduce((s, l) => s + (l.cents ?? 0), 0), extra = p.charges.reduce((s, x) => s + x.cents, 0);
    if (blank.length && PRICED.has(p.kind)) problems.push(`${plural(blank.length, "line")} (${blank.map((l) => l.at).slice(0, 6).join(", ")}) ${blank.length === 1 ? "has" : "have"} no amount.`);
    if (p.subtotal != null && p.subtotal !== sum) problems.push(`The lines come to ${usd(sum)} and the subtotal printed is ${usd(p.subtotal)}: ${usd(Math.abs(sum - p.subtotal))} apart.`);
    if (p.total == null) problems.push("It prices its lines and I can't see its total, so nothing on it proves I read them right.");
    else if (sum + extra !== p.total) { if (p.subtotal == null || p.subtotal === sum) problems.push(`The lines${extra ? " and charges" : ""} come to ${usd(sum + extra)} and the total printed is ${usd(p.total)}: ${usd(Math.abs(sum + extra - p.total))} apart.`); }
    // each line, the subtotal and the total: every figure printed has to agree
    else ties = !off.length && !blank.length && (p.subtotal == null || p.subtotal === sum);
  } else if (PRICED.has(p.kind)) problems.push("I can't see any amount on it.");
  else if (p.lines.length) {
    const bare = p.lines.filter((l) => l.qty == null);
    if (bare.length) problems.push(`${plural(bare.length, "line")} ${bare.length === 1 ? "has" : "have"} no quantity.`);
    problems.push(p.lines.some((l) => l.price) ? NO_AMOUNTS : NO_TOTAL);
  }
  return { state: problems.length ? "asks" : "tied", problems, ties };
}

export const usable = (p) => p?.state === "tied" || p?.state === "kept";
/** A paper whose lines join the owner's own rows (withPapers): a bill, an order placed or an invoice of theirs, in use. */
export const hasRows = (p) => usable(p) && Boolean(p.date) && ["supplier_bill", "supplier_credit", "purchase_order", "sales_invoice", "sales_credit"].includes(p.kind);

export function samePaper(papers = [], p) {
  const who = (x) => businessKey(x.way === "sold" ? x.buyer : x.seller);
  return papers.find((x) => x.kind === p.kind && who(x) === who(p) && (p.number && x.number ? idKey(x.number) === idKey(p.number)
    : !p.number && !x.number && x.date === p.date && x.total === p.total && x.lines.length === p.lines.length && x.lines.every((l, i) => l.what === p.lines[i].what && l.qty === p.lines[i].qty))) ?? null;
}

/**
 * The owner's corrections: { way ("bought" or "sold"), date, number, total, lines: [{ at, code, qty, price, amount }],
 * charges: [{ at, amount }], add: [a line the copy missed: { code, what, qty, price, amount }] }, each a string as typed.
 * Only what is given changes; a line's `out: true` takes it off. What comes back is checked again as a fresh copy is.
 */
export function fixPaper(p, fix = {}, ctx = {}) {
  const by = new Map((Array.isArray(fix.lines) ? fix.lines : []).slice(0, MAX_LINES).map((l) => [Number(l?.at), l]));
  const bad = [];
  const set = (now, v, read, what) => { if (v === undefined) return now; const s = tidy(v, 60); if (!s) return null; const n = read(s); if (n == null) { bad.push(`${what} "${s}" can't be read.`); return now; } return n; };
  const lines = p.lines.filter((l) => by.get(l.at)?.out !== true).map((l) => {
    const f = by.get(l.at);
    if (!f) return l;
    return { ...l, code: f.code === undefined ? l.code : tidy(f.code, 60) || null, qty: set(l.qty, f.qty, numberOf, `Line ${l.at}: the quantity`),
      price: set(l.price, f.price, (s) => (numberOf(s) == null ? null : s), `Line ${l.at}: the price`), cents: set(l.cents, f.amount, parseCents, `Line ${l.at}: the amount`) };
  });
  for (const f of (Array.isArray(fix.add) ? fix.add : []).slice(0, MAX_LINES)) {
    const code = tidy(f?.code, 60) || null, what = tidy(f?.what, 200) || code, say = `The line you added: the`;
    if (![code, what, f?.qty, f?.price, f?.amount].some((v) => tidy(v))) continue;
    if (!what) bad.push(`${say} item has no name.`);
    lines.push({ code, what: what ?? "", unit: null, qty: set(null, f.qty, numberOf, `${say} quantity`), price: set(null, f.price, (s) => (numberOf(s) == null ? null : s), `${say} price`), cents: set(null, f.amount, parseCents, `${say} amount`) });
  }
  const billed = lines.slice(0, MAX_LINES).map((l, i) => ({ ...l, at: i + 1 }));
  const off = new Map((Array.isArray(fix.charges) ? fix.charges : []).slice(0, 20).map((x) => [Number(x?.at), x]));
  const charges = p.charges.map((x, i) => (off.has(i + 1) ? { ...x, cents: set(x.cents, off.get(i + 1).amount, parseCents, `${x.what}:`) ?? 0 } : x));
  const way = ["bought", "sold"].includes(fix.way) ? fix.way : p.way;
  const base = Object.values(KIND).find((k) => k.bought === p.kind || k.sold === p.kind);
  const next = { ...p, way, kind: base && way ? base[way] : p.kind, lines: billed, charges, number: fix.number === undefined ? p.number : tidy(fix.number, 60) || null,
    date: set(p.date, fix.date, parseDate, "The date"), total: set(p.total, fix.total, parseCents, "The total") };
  // a figure a person has put right is no longer one the copy could not read; what is still missing is asked for again
  if (by.size || fix.add?.length || off.size || ["date", "number", "total"].some((k) => fix[k] !== undefined)) { next.unread = []; delete next.twice; }
  // the subtotal is only a second look at the same lines: once a person has corrected them, the total is the proof
  if (by.size || fix.add?.length) next.subtotal = null;
  const c = checkPaper(next, ctx);
  return { paper: { ...next, state: bad.length ? "asks" : c.state, problems: [...bad, ...c.problems], ties: c.ties }, bad };
}

// ------------------------------------------------------------------------------- the papers against each other --
const overlap = (a, b) => { let n = 0; for (const w of a) if (b.has(w)) n++; return n / (a.size + b.size - n || 1); };
/** The line of `pool` that is this item: by its code, or by its words where one of the two carries no code. */
function sameItem(l, pool) {
  if (l.code) { const hit = pool.find((x) => x.code && idKey(x.code) === idKey(l.code)); if (hit) return hit; }
  const w = wordsOf(l.what);
  const near = pool.filter((x) => !(l.code && x.code)).map((x) => ({ x, s: overlap(w, wordsOf(x.what)) })).sort((a, b) => b.s - a.s);
  return near[0]?.s >= 0.75 && !(near[1]?.s > near[0].s - 0.15) ? near[0].x : null;
}
/**
 * A paper with no prices, proven by one that has already been checked: every line the same item and the same quantity as
 * on the purchase order, the bill or the slip that names the same order. The number of the paper that proves it, or null.
 */
export function provenBy(p, papers = []) {
  if (p.problems?.length !== 1 || p.problems[0] !== NO_TOTAL) return null;
  const no = p.kind === "purchase_order" ? p.number ?? p.po : p.po;
  if (!no || !idKey(no)) return null;
  return papers.find((x) => usable(x) && x.kind !== p.kind && ["purchase_order", "supplier_bill", "packing_slip"].includes(x.kind) && isSame(x.seller, p.seller)
    && idKey((x.kind === "purchase_order" ? x.number ?? x.po : x.po) ?? "") === idKey(no)
    && x.lines.length === p.lines.length && p.lines.every((l) => sameItem(l, x.lines)?.qty === l.qty)) ?? null;
}
/** Every line of several papers added up an item at a time. */
function totals(papers) {
  const out = [];
  for (const p of papers) for (const l of p.lines) {
    if (l.qty == null) continue;
    const x = sameItem(l, out);
    if (x) { x.qty += l.qty; x.from.push(p); if (eachCents(l) > (x.each ?? -1)) { x.each = eachCents(l); x.at = priceSaid(l); } }
    else out.push({ code: l.code, what: l.what, qty: l.qty, each: eachCents(l), at: priceSaid(l), from: [p] });
  }
  return out;
}
/** What one costs, in cents and fractions of one: the amount over the quantity, or the price as printed. */
function eachCents(l) {
  if (l.cents != null && l.qty) return Math.abs(l.cents / l.qty);
  const n = numberOf(l.price);
  return n == null ? null : Math.abs(n * 100) / perOf(l);
}
const priceSaid = (l) => (l.price ? `${/^\$/.test(l.price) ? "" : "$"}${l.price}` : usd(Math.round(eachCents(l) ?? 0)));
const label = (p) => `${(KIND_SAID[p.kind] ?? "Paper").toLowerCase()}${p.number ? ` ${p.number}` : ""}`;
const names = (ps) => [...new Set(ps.map(label))].join(" and ");
const q = (n) => n.toLocaleString("en-US");

/**
 * [{ po, supplier, papers: [n], notes: [{ kind, what, says }], agree: [what was compared and matched] }], one for each
 * purchase order two or more used papers name. Several slips or bills on one order are added up first, so an order that
 * came in two trucks is not called short.
 */
export function matchPapers(papers = []) {
  const groups = new Map();
  for (const p of papers.filter(usable)) {
    const who = businessKey(p.seller), no = p.kind === "purchase_order" ? p.number ?? p.po : p.po;
    if (!["supplier_bill", "purchase_order", "packing_slip"].includes(p.kind) || !no || !idKey(no) || !who) continue;
    const k = `${who}|${idKey(no)}`;
    (groups.get(k) ?? groups.set(k, { po: no, supplier: p.seller, all: [] }).get(k)).all.push(p);
  }
  const out = [];
  for (const g of groups.values()) {
    const of = (kind) => g.all.filter((p) => p.kind === kind);
    const po = of("purchase_order"), slips = of("packing_slip"), bills = of("supplier_bill");
    if ([po, slips, bills].filter((x) => x.length).length < 2) continue;
    const ordered = totals(po), received = totals(slips), billed = totals(bills), notes = [], agree = [];
    for (const b of billed) {
      if (slips.length) {
        const r = sameItem(b, received);
        if ((r?.qty ?? 0) < b.qty) notes.push({ kind: "billed_over_received", what: b.what, says: `${b.what}: billed ${q(b.qty)}, received ${q(r?.qty ?? 0)} (${names(b.from)} beside ${names(slips)}).` });
      }
      if (po.length) {
        const o = sameItem(b, ordered);
        if (!o) notes.push({ kind: "not_ordered", what: b.what, says: `${b.what}: on ${names(b.from)} and not on ${names(po)}.` });
        else {
          if (b.qty > o.qty) notes.push({ kind: "billed_over_ordered", what: b.what, says: `${b.what}: billed ${q(b.qty)}, ordered ${q(o.qty)}.` });
          // bolts by the hundred differ by a fraction of a cent each and by dollars a bill, so it is the money that counts
          const over = b.each != null && o.each != null ? Math.round((b.each - o.each) * b.qty) : 0;
          if (over >= 100) notes.push({ kind: "price_over_order", what: b.what, says: `${b.what}: billed at ${b.at}, ordered at ${o.at}. ${usd(over)} more on ${q(b.qty)}.` });
        }
      }
    }
    if (po.length && slips.length) for (const o of ordered) {
      const r = sameItem(o, received);
      if ((r?.qty ?? 0) < o.qty) notes.push({ kind: "short", what: o.what, says: `${o.what}: ordered ${q(o.qty)}, received ${q(r?.qty ?? 0)} so far.` });
    }
    if (bills.length && slips.length && !notes.some((n) => n.kind === "billed_over_received")) agree.push("Everything billed was received.");
    if (bills.length && po.length && !notes.some((n) => ["not_ordered", "billed_over_ordered", "price_over_order"].includes(n.kind))) agree.push("The bill matches the order's items, quantities and prices.");
    if (po.length && slips.length && !notes.some((n) => n.kind === "short")) agree.push("Everything ordered was received.");
    out.push({ po: g.po, supplier: g.supplier, papers: g.all.map((p) => p.n), notes, agree });
  }
  return out.sort((a, b) => b.notes.length - a.notes.length);
}

// ---------------------------------------------------------------------------------------- into the shared tables --
const upper = (s) => tidy(s).toUpperCase();
const sumOf = (rows) => rows.reduce((s, r) => s + (r.cents ?? 0), 0);

export function withPapers(inputs, papers = []) {
  const used = (Array.isArray(papers) ? papers : []).filter((p) => p && usable(p) && p.date && Number.isInteger(p.n));
  if (!used.length) return inputs;
  const line = (p, l) => ({ line: LINE_BASE + p.n * 1000 + l.at, paper: `${KIND_SAID[p.kind]}${p.number ? ` ${p.number}` : ""}`, at: l.at });
  const rows = [...(inputs.rows ?? [])], bills = [...(inputs.bills ?? [])], pos = [...(inputs.pos ?? [])];
  const known = new Map(bills.map((b) => [businessKey(b.supplier), b.supplier])), customers = new Map(rows.map((r) => [businessKey(r.who), r.who]));
  const n = { rows: rows.length, bills: bills.length, pos: pos.length };
  // what the exports carry, before any paper is added: the same supplier and day coming to the same money is the same bill
  const billed = new Map(), invoiced = new Set(rows.filter((r) => r.invoice != null).map((r) => idKey(r.invoice))), ordered = new Set(pos.filter((r) => r.po).map((r) => `${businessKey(r.supplier)}|${idKey(r.po)}`));
  for (const b of bills) { const k = `${businessKey(b.supplier)}|${b.when}`; (billed.get(k) ?? billed.set(k, []).get(k)).push(b); }
  for (const p of used) {
    const supplier = known.get(businessKey(p.seller)) ?? upper(p.seller);
    const priced = p.lines.filter((l) => l.cents != null);
    if (p.kind === "supplier_bill" || p.kind === "supplier_credit") {
      const there = billed.get(`${businessKey(p.seller)}|${p.date}`) ?? [];
      // every line of the paper is on that day's export, or the day comes to the paper's own money
      const left = there.map((b) => b.cents), all = priced.length && priced.every((l) => { const i = left.indexOf(l.cents); if (i < 0) return false; left.splice(i, 1); return true; });
      if (there.length && (all || sumOf(there) === p.total || sumOf(there) === sumOf(priced))) continue;
      for (const l of priced) { const each = eachCents(l); bills.push({ ...line(p, l), supplier, when: p.date, code: l.code, what: l.what, qty: l.qty, unitCents: each == null ? null : Math.round(each), cents: l.cents, credit: l.cents < 0 }); }
    } else if (p.kind === "sales_invoice" || p.kind === "sales_credit") {
      if (p.number && invoiced.has(idKey(p.number))) continue;
      const who = customers.get(businessKey(p.buyer)) ?? p.buyer;
      for (const l of priced) { const each = eachCents(l); rows.push({ ...line(p, l), who, when: p.date, what: l.what, cents: l.cents, ...(p.number ? { invoice: p.number } : {}), ...(l.code ? { code: l.code } : {}), ...(l.qty != null ? { qty: l.qty } : {}), ...(each != null ? { unitCents: Math.round(each) } : {}), ...(p.due ? { due: p.due } : {}) }); }
    } else if (p.kind === "purchase_order") {
      const no = p.number ?? p.po;
      if (no && ordered.has(`${businessKey(p.seller)}|${idKey(no)}`)) continue;
      const slips = no ? used.filter((s) => s.kind === "packing_slip" && s.po && idKey(s.po) === idKey(no) && isSame(s.seller, p.seller)) : [];
      const got = totals(slips), last = slips.reduce((m, s) => (s.date > m ? s.date : m), "");
      // arrived on the day of the last slip, once the slips cover the whole quantity
      for (const l of p.lines) pos.push({ ...line(p, l), po: no, supplier, code: l.code, what: l.what, qty: l.qty, ordered: p.date, received: l.qty != null && (sameItem(l, got)?.qty ?? 0) >= l.qty && last >= p.date ? last : null });
    }
  }
  const by = (k) => (a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0);
  return { ...inputs, ...(rows.length > n.rows ? { rows: rows.sort(by("when")) } : {}), ...(bills.length > n.bills ? { bills: bills.sort(by("when")) } : {}), ...(pos.length > n.pos ? { pos: pos.sort(by("ordered")) } : {}) };
}
