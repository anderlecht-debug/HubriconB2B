/**
 * What a property is called when we tell the owner of it (docs/build/BUILDER.md, section 9): never by its id, which is their Claude's word and not theirs.
 *
 *   plainName(kind, p)   the heading it was written to, its id where that is a plain word, and else what it means, in short: "Order", "Ship date"
 *   saysOnlyItself(p, means)   its own id again, which is no name
 *   meansName(kind, p)  only that last one: "Last day" of "its last day, from the paper". null where it asks ("how many") and names nothing
 *   mid(words)           the same inside a sentence: "Ship Date" is ship date, and "PO #" stays as it is
 * Pure.
 */
import { wordsOf } from "../own_sheet.js";
import { inWords } from "./manifest.js";

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1), one = (c) => String(c ?? "").replace(/\s+/g, " ").trim();
const PLAIN = new Set("address amount arrived batch bin boxes brand category city color cost count customer date day days delivered delivery department description done driver due email employee end finish finished height hours invoice item items job kind length location lot machine material materials model name names note notes number operator order ordered paid part parts phone pieces price product quantity reason rush service shift ship shipped shop size start started state status step stop street style supplier tax team time title total town truck type unit units vehicle vendor weight width work worker year zip".split(" "));
/** Short for something, and so no word to call it by. One with no vowel in it is taken for one too. */
const CUT = new Set("qty cust amt desc addr dept wt ord loc emp mach inv deliv del acct cat est exp mfg min max num ref req sku std sup supp temp tot usr val veh wo po so ar ap id idx ts dt no nbr uom um".split(" "));
/** Words that say no more than the id they stand beside, where that is no word of anybody's: "ord" for ord. A station is a station. */
export const saysOnlyItself = (p, means) => { const flat = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(), id = flat(p); return flat(means) === id && id.split(" ").some((w) => !PLAIN.has(w) && (CUT.has(w) || !/[aeiouy]/.test(w))); };
export const mid = (h) => one(h).split(" ").map((w) => (/^[A-Z][a-z'.]*$/.test(w) && (w.length > 1 || w === "A") ? w.toLowerCase() : w)).join(" ");
const short = (means) => { const m = one(means).replace(/^(?:the|an?|its|their) /i, "").split(/[,.;:(]/)[0].trim(); return m.length > 1 ? cap(m.length > 48 ? m.slice(0, 48).replace(/\s\S*$/, "") : m) : null; };
export const meansName = (kind, p) => { const s = short(kind.properties[p].means); return s && !/^(?:who|whom|whose|what|when|where|which|why|how|if|whether)\b/i.test(s) ? s : null; };
export function plainName(kind, p) {
  const h = kind.sheet?.[p], id = inWords(p), says = wordsOf(`${kind.properties[p].means} ${kind.name} ${kind.means ?? ""}`); if (h) return one(h);
  if (id.split(" ").every((w) => PLAIN.has(w.toLowerCase()) || (w.length > 3 && says.includes(w.toLowerCase())))) return cap(id);
  return short(kind.properties[p].means) ?? cap(id);
}

