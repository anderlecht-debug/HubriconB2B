/**
 * /start's reading: an invoice export, read in the visitor's browser (lib/importer.js), and the words the page
 * says around it. /start reads only the invoice export since 2026-12-19; the bank statement, invoice list and
 * Shopify and Amazon readers it once carried left with the earlier offers (docs/history/DECISIONS.md).
 * Pure. assets/start.js draws it, scripts/start-page.test.mjs holds it to made-up fixtures.
 */
import { importInvoices, invoicesCsv, NEEDED } from "./importer.js";
import { HEADLINE as FOUND_HEADLINE } from "./found.js";

// The sentence the pay button prints when card payment is off. lib/checkout.js
// NOT_SWITCHED_ON says the same; the test holds the two together.
export const NOT_SWITCHED_ON = "Card payment is not switched on yet. Nothing was charged.";
export const CONTACT = "hagen.simmons@hubricon.com";

/** Every headline the page can show: at most 8 words each (the test counts). */
export const HEADLINES = {
  arrive: "See the money in your invoices.",
  found: FOUND_HEADLINE,
  checking: "Checking your payment…",
  confirming: "Your payment is still confirming.",
  couldNotCheck: "We could not check your payment.",
  notFound: "We could not find that payment.",
  paidTree: "You're in. Let's set up Hubris.",
  stillHere: "Your numbers are still here.",
  open: "No charge was made.",
  expired: "That card page timed out.",
  left: "You left the card page.",
};

// ---------------------------------------------------------------- formatting --
const MINUS = "−";
/** "A", "A and B", "A, B and C". */
const andList = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
export const n = (v) => Number(v).toLocaleString("en-US");
/** Whole dollars, rounded toward zero, as /call prints a month. */
export const usd = (v) => `${v < 0 ? MINUS : ""}$${Math.floor(Math.abs(v)).toLocaleString("en-US")}`;
export const cents = (v) => `${v < 0 ? MINUS : ""}$${Math.abs(v).toFixed(2)}`;
/** A bank figure in whole cents: "$612" when whole, "$8,926.67" when not. */
export const money = (c) => `${c < 0 ? MINUS : ""}$${(Math.abs(c) / 100).toLocaleString("en-US",
  { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
/** The file's own line numbers, a handful then how many more. */
export const linesOf = (lines, max = 6) => {
  const s = [...lines].sort((a, b) => a - b);
  return s.length <= max ? s.join(", ") : `${s.slice(0, max).join(", ")} and ${n(s.length - max)} more`;
};

// ------------------------------------------------------------------ the file --
export const FILE_KINDS = {
  // a distributor's invoice export (lib/importer.js)
  invoice_lines: { name: "invoice export", parse: (text) => { const r = importInvoices(text); if (r.ask) throw new Error(r.ask); return r; } },
};

/** What /start says of a file that is not an invoice export, and the four columns it reads (section 14.2). */
export const INVOICES_ONLY = "This page reads an invoice export, one line per product sold.";
export const COLUMNS_LINE = `Hubris reads four: ${andList(Object.values(NEEDED))}.`;

/** What the zone says once a file is read. */
export const doneLine = (kind, parsed) => `Reading your invoices: ${n(parsed.rows.length)} lines.`;

/**
 * A dropped file, read: { kind, parsed } or { error, ask }. Excel, .zip and bank downloads are refused by name
 * before anything is read; anything else that is not an invoice export is asked for by its four columns.
 */
export function readExport(name, text) {
  if (/\.xlsx?$/i.test(name)) return { error: "That is an Excel file. Download or save it as .txt or .csv instead." };
  if (/\.zip$/i.test(name)) return { error: "Send the .csv itself. If a .zip arrives, unzip it first." };
  if (/\.(pdf|qfx|ofx|qbo)$/i.test(name)) return { error: INVOICES_ONLY, ask: INVOICES_ONLY };
  const lines = importInvoices(text);
  if (!lines.ask && lines.rows.length) return { kind: "invoice_lines", parsed: lines };
  if (lines.values) return { error: lines.ask, ask: lines.ask }; // dates or amounts it can't read
  return { error: INVOICES_ONLY, ask: lines.ask ?? INVOICES_ONLY };
}

/** A product's key across reloads: the same file gives the same keys. */
export const keyOf = (m) => `${m.sku}␟${m.name ?? ""}`;

/** The invoice export as setup's 01 Your sales takes it (lib/carry.js): lib/importer.js invoicesCsv. */
export const invoiceLinesCsv = (parsed) => invoicesCsv(parsed?.rows);

// ======================================================= the moment the card is saved --
/** The card plan's fee: data/offer.json and lib/checkout.js say the same, and
 *  scripts/start-page.test.mjs holds them together. */
export const FEE_MONTHLY_USD = 1000;
/** The paid screen's line (lib/checkout.js: month one charged at signing; a month after only once it is proven). */
export const PAID_LINE = `$${FEE_MONTHLY_USD.toLocaleString("en-US")} paid today. It starts everything. After that, you only pay in a month we've brought you ` +
  `$${FEE_MONTHLY_USD.toLocaleString("en-US")} in sales or savings, on your own numbers.`;
