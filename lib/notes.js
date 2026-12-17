/**
 * The note a buyer gets, in the owner's own voice (docs/history/SPEC.md section 8): short, specific, one ask. Pure, so
 * the demo at hubricon.com/demo shows the very words Hubris writes, and lib/outreach.js sends them.
 *
 *   messageFor(find, { business, owner })    -> the words, or null for a kind of find that never reaches a buyer
 *   productSaid(product)                     -> a product as a sentence says it: its name before the first comma,
 *                                               in lower case but for its acronyms ("Fryer oil, 35 lb" -> "fryer oil",
 *                                               "GFCI outlets, 20 A" -> "GFCI outlets", "PEX pipe" -> "PEX pipe")
 *   nameSaid(name)                           -> a name the bills print in capitals, as a sentence says it
 *                                               ("LONE STAR FINDINGS" -> "Lone Star Findings"); a name already in
 *                                               mixed case is kept as typed
 */
const first = (name) => String(name ?? "").trim().split(/\s+/)[0] || "";

/** A product's name as a sentence says it. A word written all in capitals keeps them when it has two capitals or a
 *  digit (GFCI, PEX, NM-B, A19); a lone capital ("A") is just the first letter of the name. */
const keepsCase = (w) => /[A-Z]/.test(w) && !/[a-z]/.test(w) && (/[A-Z].*[A-Z]/.test(w) || /\d/.test(w));
export const productSaid = (product) => String(product ?? "").replace(/,.*$/, "").trim().split(/\s+/)
  .map((w) => (keepsCase(w) ? w : w.toLowerCase())).join(" ");

/** A supplier's name as a sentence says it: bills and statements print names in capitals, and "Ask LONE STAR FINDINGS
 *  to hold the old price" reads as shouting. A word with a digit, an & or no vowel (LLC, MFG, A&B) keeps its capitals, and so
 *  do the few acronyms with one (USA, HVAC). */
const KEEP = new Set(["USA", "HVAC", "LLC", "LLP", "LP", "II", "III", "IV", "DFW", "AC", "PVC", "LED"]);
export const nameSaid = (name) => {
  const s = String(name ?? "").trim();
  return /[a-z]/.test(s) ? s : s.split(/\s+/).map((w) => (KEEP.has(w) || /[\d&]/.test(w) || !/[AEIOUY]/.test(w) ? w : w[0] + w.slice(1).toLowerCase())).join(" ");
};

/** An email's subject, by what its note is about: the business, then what it concerns ("Trinity Produce Co.: your next order"). */
const SUBJECT = { slipping: "your next order", lapsed: "your next order", cross_sell: "your next order", item_stopped: "your next order",
  stale_price: "your prices", small_drop: "your deliveries", cost_to_serve: "your deliveries", slow_payer: "your account" };
export const subjectFor = (find, business) => `${business}: ${SUBJECT[find.kind] ?? "your account"}`;

/** Each kind of find that reaches a buyer has its own note; any other kind has none (null), so a call
 *  never goes out with another find's words. The small-drop note asks, and names no fee: the owner sets
 *  any minimum or fee, never the message. */
export function messageFor(find, { business, owner } = {}) {
  // the sentence after the name brings its own full stop: "Trinity Produce Co." never signs off with two
  const sign = [first(owner), business].filter(Boolean).join(", ").replace(/\.+$/, "");
  switch (find.kind) {
    case "slipping": return `Hi, it's ${sign}. Your usual order hasn't come in yet this week. Want me to send the same as last time?`;
    case "cross_sell": return `Hi, it's ${sign}. A lot of places like yours also order ${productSaid(find.product)} from us. Want me to add some to your next order?`;
    case "item_stopped": return `Hi, it's ${sign}. I noticed ${productSaid(find.product)} hasn't been on your last few orders. Is everything all right with it? Want me to add your usual to the next one?`;
    case "lapsed": return `Hi, it's ${sign}. It's been a while since your last order, and we'd like to have you back. Want me to set up your usual?`;
    case "stale_price": return `Hi, it's ${sign}. Our costs went up this year and your prices are still last year's. From your next order they'll match what our other customers pay. Any questions, just reply.`;
    case "small_drop":
    case "cost_to_serve": return `Hi, it's ${sign}. Delivering small orders out to you costs us more than they bring in. Could we put your orders together into fewer, bigger deliveries? Happy to find a day that suits you.`;
    case "slow_payer": return `Hi, it's ${sign}. A quick note on your account: a few invoices are past their terms. Could you take a look this week? Happy to resend any of them.`;
    default: return null;
  }
}
