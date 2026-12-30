/**
 * How a sentence says a product or a name the owner's files print. Pure, so every list, page and answer says them alike.
 *
 *   productSaid(product)                     -> a product as a sentence says it: its name before the first comma,
 *                                               in lower case but for its acronyms ("Fryer oil, 35 lb" -> "fryer oil",
 *                                               "GFCI outlets, 20 A" -> "GFCI outlets", "PEX pipe" -> "PEX pipe")
 *   nameSaid(name)                           -> a name the bills print in capitals, as a sentence says it
 *                                               ("LONE STAR FINDINGS" -> "Lone Star Findings"); a name already in
 *                                               mixed case is kept as typed
 */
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
  return /[a-z]/.test(s) ? s : s.split(/\s+/).map((w) => (KEEP.has(w) || /[\d&]/.test(w) || !/[AEIOUY]/.test(w) ? w : w.toLowerCase().replace(/(^|-)\p{L}/gu, (c) => c.toUpperCase()))).join(" ");
};
