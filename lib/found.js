/**
 * What /start shows the moment an invoice export is read, in the visitor's browser: what was read, and their accounts
 * drawn as a tree. Pure: rows from lib/importer.js in, the words and counts out; assets/start.js draws them. It puts no
 * dollar figure on the file (Hagen, 2026-12-21: "Your file shows X amount of money you're slipping. All that is the
 * old part of the business.").
 *
 *   foundModel(rows, { file }) -> { headline, file, accounts, lines, caption, kept }
 *   dropNotice(model, { phone, okToText, meet }) -> what the page tells Hagen when a file is dropped: counts only, a
 *                                    number only with the box ticked beside it, and the Meet's token when the page was
 *                                    opened from a Meet's own file link
 */
import { keptOf } from "./book.js";

export const HEADLINE = "Here's what your invoices hold.";
export const CAPTION = "Read in your browser. Our team sees how many accounts and lines it read, never the file.";
export const TREE_TAG = "YOUR TREE, FROM THIS FILE";
export const WAYS = { card: "Continue to checkout", walk: "Walk me through it" };

export function foundModel(rows, { file = "your invoices" } = {}) {
  const kept = keptOf(rows);
  return { headline: HEADLINE, file, accounts: kept.accounts, lines: rows.length, caption: CAPTION, kept };
}

/**
 * What reaches Hagen when a file is dropped: the accounts and lines it read. A phone number goes with it only when the
 * visitor ticked the box beside it. When the page was opened from a Meet's own file link (/start?meet=<token>,
 * lib/meet_token.js), the token goes back as it came, with the counts the page read (keptOf: never a row, a name or an
 * amount), so the server can put them on that Meet's demo; without one, the notice is the counts alone.
 */
export const MEET_TOKEN = /^[A-Za-z0-9_-]{64}$/;
export function dropNotice(m, { phone = "", okToText = false, meet = null } = {}) {
  const digits = String(phone ?? "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return { drop: { accounts: m.kept.accounts, lines: m.lines,
    ...(okToText && digits.length === 10 ? { phone: digits, okToText: true } : {}),
    ...(typeof meet === "string" && MEET_TOKEN.test(meet) ? { meet, figures: m.kept } : {}) } };
}
