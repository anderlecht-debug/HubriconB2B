/**
 * Collected, graded on the owner's own records: for each item on a sealed list (money owed, or quotes
 * that didn't close), whether it was paid, from his bank statement (only once it ties to the balances
 * printed on it) and, when he sends one, his invoicing export.
 *
 * docs/offer/WORTH_1000.md, "How the Record grades the dollars", build job 2. Not wired into anything:
 * lib/mcp/moves.js still grades money owed against its stated counterfactual, which credits a text with
 * every dollar that comes in. A later job switches it to this, for new seals only.
 *
 * Two figures, kept apart on purpose:
 *   collected  money paid on a sealed item. It says what was paid, not what the text earned. It is
 *              never called "direct" (that is the terms' full-credit grade).
 *   caused     the lift over a held-back group drawn before any text went, and only where the owner
 *              agreed to the hold-back. At one shop's list sizes it is an estimate, and says so.
 *
 *   drawHoldBack(items, seed, { consent })  -> { ran, held, texted, pairs, why }: the same seed, the same draw
 *   grade({ sealed, statement, invoices, hashName }) -> { items, collected, caused, window, final }
 *   normName(name)                          -> the form a name is in before it is hashed
 *
 * A sealed item is { line, cents, nameHash }: a salted hash of the name, never the name (the owner's
 * browser keeps the names). `hashName(normName(text))` is the caller's: the same salt and hash the seal
 * used, and it is required: it links an invoice row, or the payer named on a bank line, to an item. A
 * deposit of the right amount from any other name is never that item's.
 *
 * The deposit rule (set before data, [inference]): a card or wallet batch, or a bare deposit with no
 * payer on it, is never matched to an item. A deposit matches only when it names a payer, is the
 * item's exact amount, that amount is the only sealed amount of that size, and it is the only such
 * deposit in the window, and the payer on it hashes to the name sealed. A batch net of fees, a part
 * payment, a near amount, two items or two deposits of one size, a later debit of the same amount and
 * a statement that stops short of the window all leave the item unclear: it waits for the invoice
 * marked paid.
 *
 * Seals today (lib/mcp/moves.js) hold invoice line numbers, not name hashes: the salted name hash is
 * built at the seal before this grader is wired in.
 *
 * Pure: no DOM, no storage, no network, no clock. Amounts are whole cents.
 */
import { dayOf } from "./bank.js";

/** Days after the text in which a payment counts [inference: windows set before data]. */
export const WINDOW_DAYS = { owed: 30, quote: 60 };
/** A quote counts as collected at this share of the quoted amount, paid on one invoice [inference]. */
export const QUOTE_SHARE = 0.8;
/** ...and up to this share: a larger invoice to the same name may be another job [inference]. */
export const QUOTE_CAP = 1.5;
/** A batch or bare deposit at least this share of an item could hold it (net of card fees) [inference]. */
export const COULD_HOLD = 0.9;
/** A named deposit this close to an item's amount, and not equal to it, is a near amount [inference]. */
export const NEAR = [0.25, 1.2];
/** Days past the window a statement must run, so a check that bounces after it shows [inference]. */
export const RETURN_DAYS = 10;
/** Items each half of a hold-back needs before a point figure for the lift is given [inference]. */
export const MIN_ARM = 3;

const STATUSES = ["collected", "not yet", "unclear"];
const PAID = /^(?:paid|paid in full)$/i; // "closed" can be a write-off; only "paid" says money came
const BATCH = /CASH ?OUT|\bBATCH\b|\bITEMS?\b|\bMERCH|BANKCARD|SETTLE|\bPAYOUT|\bDEPOSITS\b/i;
const REVERSAL = /\bRETURN(?:ED)?\b|REVERS|RECALL|CHARGE ?BACK|CHGBK|\bNSF\b|INSUFFICIENT|\bBOUNCE/i;
/** Words a bank puts around a payer's name; what is left, if anything, is the payer. */
const RAIL = new Set(["ZELLE", "VENMO", "CASH", "APP", "CASHAPP", "SQC", "PAYPAL", "ACH", "CREDIT", "CR", "DEPOSIT", "DEP",
  "TRANSFER", "XFER", "TRANS", "FROM", "PAYMENT", "PMT", "PAY", "INSTANT", "INST", "ONLINE", "MOBILE", "CHECK", "CHK",
  "REMOTE", "CAPTURE", "RDC", "EDEPOSIT", "BRANCH", "ATM", "COUNTER", "TELLER", "IN", "WIRE", "INCOMING", "BOOK", "ORIG",
  "CO", "NAME", "ID", "IND", "RECEIVED", "RECV", "P2P", "REAL", "TIME", "RTP", "MEMO", "REF", "THE", "OF", "BY"]);

const iso = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
const plus = (day, n) => iso(dayOf(day) + n);
const share = (a, b) => (b ? a / b : 0);

/** A name as it is hashed: lower case, letters and digits, single spaces. */
export const normName = (name) => String(name ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** The payer a bank line names, once the rail's words are gone; null when none is named. */
export function payerOf(description) {
  const words = String(description ?? "").toUpperCase().replace(/[^A-Z ]+/g, " ").split(/\s+/).filter((w) => w.length > 1 && !RAIL.has(w));
  return words.length ? words.join(" ") : null;
}

/** A deposit's kind: a batch (a processor's payout, a wallet cash-out, several items), bare, or named. */
export function depositKind(row) {
  if (row.processor || BATCH.test(row.description)) return "batch";
  return payerOf(row.description) ? "named" : "bare";
}

// ------------------------------------------------------------------------ the draw --
/** A 32-bit seed from any string (FNV-1a), then mulberry32: the same seed always gives the same draw. */
function rng(seed) {
  let h = 0x811c9dc5;
  for (const ch of String(seed)) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  let a = h || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The hold-back, drawn and sealed with the list before any text goes. Items are paired with their
 * neighbour by amount, largest first, and a coin decides which of each pair is held, so one large
 * item cannot sit alone in one arm; an odd one out (the smallest) gets its own coin. The held half is
 * texted after the window: a delay, not a denial. It runs only when the owner agreed (`consent: true`).
 * The seed should come from the seal (its hash), so the draw cannot be re-rolled once payments are seen.
 */
export function drawHoldBack(items, seed, { consent = false } = {}) {
  const lines = items.map((i) => i.line);
  if (consent !== true) return { ran: false, seed: null, held: [], texted: lines, pairs: [], why: "The owner did not agree to a hold-back, so every item is texted and nothing can be said about what the texts caused." };
  if (typeof seed !== "string" || !seed) throw new Error("A hold-back needs a seed, a string taken from the seal.");
  if (new Set(lines).size !== lines.length) throw new Error("Each item needs its own line number.");
  const next = rng(seed);
  const order = [...items].sort((a, b) => b.cents - a.cents || a.line - b.line);
  const held = [], texted = [], pairs = [];
  for (let i = 0; i < order.length; i += 2) {
    const pair = order.slice(i, i + 2).map((x) => x.line);
    pairs.push(pair);
    const coin = next() < 0.5;
    if (pair.length === 1) (coin ? held : texted).push(pair[0]);
    else { held.push(pair[coin ? 0 : 1]); texted.push(pair[coin ? 1 : 0]); }
  }
  const byLine = (a, b) => a - b;
  return { ran: true, consent: true, seed, held: held.sort(byLine), texted: texted.sort(byLine), pairs, why: null };
}

// ----------------------------------------------------------------------- the grade --
const SEALED_KEYS = new Set(["line", "cents", "nameHash"]);
function checkSealed(sealed) {
  if (!sealed || !WINDOW_DAYS[sealed.kind]) throw new Error('A sealed list is of kind "owed" or "quote".');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sealed.sealedOn ?? "")) throw new Error("A sealed list carries the day it was sealed and texted (sealedOn, YYYY-MM-DD).");
  const items = sealed.items ?? [];
  if (!items.length) throw new Error("The sealed list has no items.");
  for (const it of items) {
    if (!Number.isInteger(it.cents) || it.cents <= 0) throw new Error(`Line ${it.line}: a sealed amount is whole cents above zero.`);
    if (Object.keys(it).some((k) => !SEALED_KEYS.has(k))) throw new Error("A sealed item holds its line, its amount and a hash of the name, never the name or anything else.");
    if (!/^[0-9a-f]{16,}$/i.test(it.nameHash ?? "")) throw new Error(`Line ${it.line}: nameHash is a salted hash (hex), never the name.`);
  }
  if (new Set(items.map((i) => i.line)).size !== items.length) throw new Error("Each sealed item needs its own line number.");
}

/** What the statement says of one item. */
function fromStatement(item, deposits, rows, sizes, claimed, payerIs) {
  const exact = deposits.filter((d) => d.kind === "named" && d.cents === item.cents);
  const holds = deposits.filter((d) => d.kind !== "named" && d.cents >= COULD_HOLD * item.cents);
  // a near amount, unless that deposit is already another item's exact, only match
  const near = deposits.filter((d) => d.kind === "named" && d.cents !== item.cents && !claimed.has(d.line) && d.cents >= NEAR[0] * item.cents && d.cents <= NEAR[1] * item.cents);
  const reasons = [];
  if (exact.length === 1 && sizes.get(item.cents) === 1) {
    const d = exact[0];
    // any later debit of the same amount may be the deposit coming back (a bounce, a recall, an "adjustment")
    const back = rows.find((r) => r.cents === -d.cents && r.date >= d.date);
    if (back) return { status: "unclear", lines: [d.line, back.line], why: `The deposit on line ${d.line} is the amount, but the same amount went back out on line ${back.line}${REVERSAL.test(back.description) ? ", a return" : ""}: it may have bounced.` };
    if (!payerIs(d, item)) {
      return { status: "unclear", lines: [d.line], why: `The deposit on line ${d.line} is the amount, but the payer on it is not the name sealed (it may be a spouse or a business): it waits for the invoice marked paid.` };
    }
    return { status: "collected", paidCents: item.cents, how: "deposit", lines: [d.line], date: d.date,
      why: `Deposit on line ${d.line}: the exact amount, from the name sealed, the only one of its size in the window.` };
  }
  if (exact.length > 1) reasons.push(`${exact.length} named deposits of this amount (lines ${exact.map((d) => d.line).join(", ")})`);
  if (exact.length && sizes.get(item.cents) > 1) reasons.push(`${sizes.get(item.cents)} sealed items of this amount`);
  if (holds.length) reasons.push(`${holds.length} card, wallet or bare deposit${holds.length === 1 ? "" : "s"} that could hold it (line${holds.length === 1 ? "" : "s"} ${holds.map((d) => d.line).join(", ")})`);
  if (near.length) reasons.push(`a named deposit near the amount, not equal to it (line${near.length === 1 ? "" : "s"} ${near.map((d) => d.line).join(", ")}): a fee taken out, or a part payment`);
  const lines = [...exact, ...holds, ...near].map((d) => d.line);
  return reasons.length
    ? { status: "unclear", lines, why: `The bank can't say: ${reasons.join("; ")}. It waits for the invoice marked paid.` }
    : { status: "not yet", lines: [], why: "No deposit in the window could be it." };
}

/** What the invoicing export says of one item: collected, not yet, or unclear; null when it says nothing. */
function fromInvoices(item, kind, window, invoices, hashName) {
  const all = invoices.read.rows.filter((r) => hashName(normName(r.customer)) === item.nameHash);
  const mine = all.filter((r) => !r.credit);
  if (!mine.length) return null;
  const asOf = invoices.asOf;
  // a credit memo or refund to the name after the seal clears a balance with no money: never collected
  const credit = all.find((r) => r.credit && r.date > window.sealedOn);
  const timing = asOf < window.from ? `The export was taken ${asOf}, before the text went: paid then is not paid on the text.`
    : asOf > window.to ? `The export was taken ${asOf}, after the window closed (${window.to}): it can't say paid in time.` : null;
  const credited = credit ? `Marked paid, but a credit to this name on ${credit.date} may have cleared it with no money.` : null;
  if (kind === "owed") {
    const before = mine.filter((r) => r.date <= window.sealedOn);
    if (!before.length) return null;
    const allPaid = before.every((r) => PAID.test(r.status ?? "") && r.owedCents <= 0);
    if (allPaid) {
      if (credited || timing) return { status: "unclear", why: credited ?? timing };
      return { status: "collected", paidCents: item.cents, how: "invoice marked paid", why: `Marked paid in the export of ${asOf}, inside the window.` };
    }
    const owed = before.reduce((s, r) => s + Math.max(0, r.owedCents), 0);
    if (owed <= 0) return { status: "unclear", why: "Nothing shows owed, but the invoices are not marked paid: a credit or a write-off clears a balance too." };
    return { status: "not yet", why: `${(owed / 100).toFixed(2)} still owed in the export of ${asOf}.` };
  }
  const after = mine.filter((r) => r.date > window.sealedOn && r.date <= window.to);
  const paid = after.filter((r) => PAID.test(r.status ?? "") && r.owedCents <= 0);
  const inBand = paid.filter((r) => r.cents >= QUOTE_SHARE * item.cents && r.cents <= QUOTE_CAP * item.cents);
  if (inBand.length === 1 && paid.length === 1 && (credited || timing)) return { status: "unclear", why: credited ?? timing };
  if (inBand.length === 1 && paid.length === 1) return { status: "collected", paidCents: inBand[0].cents, how: "invoice marked paid", why: `An invoice of ${(inBand[0].cents / 100).toFixed(2)} after the quote, marked paid in the window.` };
  if (paid.length) return { status: "unclear", why: "Paid invoices to this name after the quote, but not one alone within 80% to 150% of it: another job, or a part." };
  return after.length ? { status: "not yet", why: "Invoiced after the quote, not yet marked paid." } : null;
}

/**
 * Grade a sealed list. `statement` is { read, tie }: lib/bank.js readStatement's result and
 * lib/photo_statement.js tieOut's, which must be ok. `invoices` is { read, asOf }: lib/money.js
 * readCustomers' result and the day the export was taken. Either may be left out, not both.
 */
export function grade({ sealed, statement = null, invoices = null, hashName = null } = {}) {
  checkSealed(sealed);
  if (!statement && !invoices) throw new Error("Grading needs a statement that ties, or an invoicing export.");
  if (statement && !statement.tie?.ok) throw new Error("The statement does not tie to its printed balances: it grades nothing until it does.");
  if (statement?.read.cardStatement) throw new Error("This reads as a card statement: customers’ payments land in a checking account, so it grades nothing.");
  if (typeof hashName !== "function") throw new Error("A deposit or an invoice is linked to an item only by the name's salted hash: pass hashName, with the seal's salt.");
  if (invoices && !/^\d{4}-\d{2}-\d{2}$/.test(invoices.asOf ?? "")) throw new Error("An invoicing export needs the day it was taken (asOf).");
  const { kind, sealedOn } = sealed;
  // the window opens the day after the seal: a payment the same day may have come before the text
  const window = { sealedOn, from: plus(sealedOn, 1), to: plus(sealedOn, WINDOW_DAYS[kind]) };

  const rows = statement?.read.rows ?? [];
  const period = statement?.tie.period ?? null;
  const covered = Boolean(period && period.from <= window.from && period.to >= plus(window.to, RETURN_DAYS));
  const deposits = rows.filter((r) => r.cents > 0 && !r.transfer && r.date >= window.from && r.date <= window.to)
    .map((r) => ({ ...r, kind: depositKind(r) }));
  const sizes = new Map();
  for (const it of sealed.items) sizes.set(it.cents, (sizes.get(it.cents) ?? 0) + 1);
  const payerIs = (d, it) => hashName(normName(payerOf(d.description))) === it.nameHash;
  const named = (cents) => deposits.filter((d) => d.kind === "named" && d.cents === cents);
  // a deposit that is plainly another item's (exact, the only one, from that name) is not a near amount for the rest
  const claimed = new Set(sealed.items.filter((it) => sizes.get(it.cents) === 1 && named(it.cents).length === 1 && payerIs(named(it.cents)[0], it))
    .map((it) => named(it.cents)[0].line));
  const draw = checkDraw(sealed);
  const armOf = (line) => (draw ? (draw.held.includes(line) ? "held" : "texted") : "texted");

  const items = sealed.items.map((it) => {
    const bank = statement ? fromStatement(it, deposits, rows, sizes, claimed, payerIs) : null;
    const books = invoices ? fromInvoices(it, kind, window, invoices, hashName) : null;
    let g;
    if (books?.status === "collected") g = books;
    else if (bank?.status === "collected" && books?.status === "not yet" && invoices.asOf >= bank.date) {
      g = { status: "unclear", lines: bank.lines, why: `The bank shows the amount (line ${bank.lines[0]}), but the invoices still show it owed: they disagree.` };
    } else if (bank?.status === "collected" && !covered) {
      g = { status: "unclear", lines: bank.lines, why: `${bank.why} The statement ends before ${plus(window.to, RETURN_DAYS)}, ${RETURN_DAYS} days past the window, so a bounce after it can't be ruled out yet.` };
    } else if (bank?.status === "collected") g = bank;
    else if (bank?.status === "unclear" || books?.status === "unclear") g = bank?.status === "unclear" ? bank : books;
    else g = { status: "not yet", why: [bank?.why, books?.why].filter(Boolean).join(" ") || "Nothing in the files says it was paid." };
    return { line: it.line, cents: it.cents, nameHash: it.nameHash, arm: armOf(it.line), status: g.status,
      paidCents: g.status === "collected" ? g.paidCents : 0, how: g.how ?? null, lines: g.lines ?? [], why: g.why };
  });

  const final = covered || Boolean(invoices && invoices.asOf >= window.to);
  const sum = (xs, f) => xs.reduce((s, x) => s + f(x), 0);
  const inArm = (a) => items.filter((i) => i.arm === a);
  const collected = {
    cents: sum(items, (i) => i.paidCents),
    textedCents: sum(inArm("texted"), (i) => i.paidCents),
    heldCents: sum(inArm("held"), (i) => i.paidCents),
    count: { collected: items.filter((i) => i.status === "collected").length, notYet: items.filter((i) => i.status === "not yet").length, unclear: items.filter((i) => i.status === "unclear").length },
    says: "Money paid on the list. Some of it might have come with no text: what the texts caused is the separate figure.",
  };
  return { kind, window, final, items, collected, caused: caused(items, draw, final) };
}

/** A hold-back is trusted only when drawing it again, from its seed with consent, gives the same halves. */
function checkDraw(sealed) {
  const d = sealed.draw;
  if (!d || !d.ran) return null;
  const again = drawHoldBack(sealed.items, d.seed, { consent: d.consent });
  if (!again.ran || again.held.join() !== [...(d.held ?? [])].sort((a, b) => a - b).join()) {
    throw new Error("The hold-back sealed with the list is not the one its seed and the owner's consent draw: it is not used.");
  }
  return again;
}

/**
 * The lift: what the texted half collected over what the held half's rate says it would have,
 * dollar-weighted, with a range that counts every unclear item both ways. A point figure only when
 * nothing is unclear. Never floored at $0. An estimate at one shop's list sizes.
 */
function caused(items, draw, final) {
  const EST = "An estimate from one shop's list, not a measurement.";
  const none = (why) => ({ cents: null, unclearLowCents: null, unclearHighCents: null, rateTexted: null, rateHeld: null, estimate: true, why: `${why} ${EST}` });
  if (!draw) return none("No hold-back ran (the owner did not agree, or none was drawn), so collected is not split from caused.");
  if (!final) return none("The window has not closed on the files sent, so the lift is not read yet.");
  const t = items.filter((i) => i.arm === "texted"), h = items.filter((i) => i.arm === "held");
  const amt = (xs) => xs.reduce((s, i) => s + i.cents, 0);
  const got = (xs) => xs.reduce((s, i) => s + i.paidCents, 0);
  const unc = (xs) => xs.filter((i) => i.status === "unclear").reduce((s, i) => s + i.cents, 0);
  const At = amt(t), Ah = amt(h);
  if (!At || !Ah) return none("One half of the draw is empty.");
  const Ct = got(t), Ch = got(h), Ut = unc(t), Uh = unc(h);
  const unclearLowCents = Math.round(Ct - share(Ch + Uh, Ah) * At);
  const unclearHighCents = Math.round(Ct + Ut - share(Ch, Ah) * At);
  const rate = (xs) => `${xs.filter((i) => i.status === "collected").length} of ${xs.length}`;
  const few = t.length < MIN_ARM || h.length < MIN_ARM;
  const why = few ? `Fewer than ${MIN_ARM} items in a half, so no point figure is given.`
    : Ut || Uh ? "Some items are unclear: the two bounds count each unclear item as paid and as not, and leave out chance in the draw." : "The figure leaves out chance in the draw.";
  return {
    cents: few || Ut || Uh ? null : Math.round(Ct - share(Ch, Ah) * At), unclearLowCents, unclearHighCents,
    rateTexted: rate(t), rateHeld: rate(h), estimate: true, why: `${why} ${EST}`,
  };
}

export { STATUSES };
