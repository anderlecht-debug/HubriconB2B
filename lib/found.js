/**
 * See my numbers, a distributor's invoice export (docs/history/SPEC.md section 14.2, task 10b): what /start
 * shows the moment the file is read, in place, worked out in the visitor's browser by first-run mode
 * (lib/firstrun.js). Pure: rows from lib/importer.js in, the words and figures out; assets/start.js draws them.
 *
 *   foundModel(rows, { file }) -> { clears, headline, total, under, waiting, top, rest, count, note, caption, kept }
 *   dropNotice(model, { phone, okToText, meet }) -> what the page tells Hagen when a file is dropped: the
 *                                    figures only, a number only with the box ticked beside it, and the
 *                                    Meet's token when the page was opened from a Meet's own file link
 *   linesOf(rows, lines)           -> the file's own rows behind a find, for "Show the lines"
 *
 * Every figure is the file's: estimates are ranges, rounded down, and say they are estimates.
 */
import { firstRun } from "./firstrun.js";
import { KINDS, keptOf } from "./book.js";

export const HEADLINE = "Here's what your invoices show.";
export const UNDER = "to win back, found in the file you just dropped. An estimate, from the lines listed below.";
export const CAPTION = "Read in your browser. Our team sees the total and how many accounts it counted, never the file.";
export const TREE_TAG = "YOUR TREE, FROM THIS FILE";
export const WAYS = { card: "Pay $1,000 and start", walk: "Walk me through it" };
const TOP = 3;

const usd = (cents) => `$${Math.floor(cents / 100).toLocaleString("en-US")}`;
const range = (low, high) => `${usd(low)} to ${usd(high)}`;
// a find's range as a page shows it beside a rounded total: each end rounded down to the hundred
const usd100 = (cents) => `$${(Math.floor(cents / 10000) * 100).toLocaleString("en-US")}`;
const shape = (f) => ({ kind: f.kind, tag: KINDS[f.kind] ?? f.kind.toUpperCase(), who: f.who, why: f.detail, range: range(f.worth.low, f.worth.high), near: `${usd100(f.worth.low)} to ${usd100(f.worth.high)}`, lines: f.evidence.lines });

export function foundModel(rows, { file = "your invoices" } = {}) {
  const r = firstRun(rows, { file });
  const finds = r.finds.map(shape);
  return {
    clears: r.offerDemo,
    headline: HEADLINE,
    total: `${range(r.total.low, r.total.high)} a year`,
    under: UNDER,
    waiting: r.waiting?.says ?? null,
    top: finds.slice(0, TOP),
    rest: finds.slice(TOP),
    count: finds.length,
    accounts: r.accounts,
    // under the bar: the honest note, and nothing after it
    note: r.offerDemo ? null : r.note,
    caption: CAPTION,
    kept: keptOf(r, rows),
  };
}

/** The file's own rows behind a find, by their line numbers: date, account, product, amount. */
export function linesOf(rows, lines) {
  const want = new Set(lines);
  return rows.filter((x) => want.has(x.line)).map((x) => ({ line: x.line, when: x.when, who: x.who, what: x.what, amount: usd(x.cents).replace(/^\$-/, "−$") }));
}

/**
 * What reaches Hagen when a file is dropped (section 14.2: "When anyone drops a file or books, Hagen gets a
 * push notification at once"): the range, the accounts counted and the number of finds. A phone number goes
 * with it only when the visitor ticked the box beside it, which is the consent section 8 asks for. When the
 * page was opened from a Meet's own file link (/start?meet=<token>, lib/meet_token.js), the token goes back as it
 * came, with the figures the page showed (keptOf: the totals and the finds, never a row), so the server can put
 * them on that Meet's demo; without one, the notice is as before.
 */
export const MEET_TOKEN = /^[A-Za-z0-9_-]{64}$/;
export function dropNotice(m, { phone = "", okToText = false, meet = null } = {}) {
  const digits = String(phone ?? "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return { drop: { low: m.kept.low, high: m.kept.high, accounts: m.kept.accounts, finds: m.count, clears: m.clears,
    ...(okToText && digits.length === 10 ? { phone: digits, okToText: true } : {}),
    ...(typeof meet === "string" && MEET_TOKEN.test(meet) ? { meet, figures: m.kept } : {}) } };
}
