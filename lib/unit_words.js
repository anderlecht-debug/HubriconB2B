/**
 * The words a file uses for a unit, read (docs/build/DOCUMENTS.md, "Boxes and eaches"): what an importer needs of a unit
 * column, apart from lib/units.js so the first screen of /start loads only this. Pure.
 *
 *   unitOf(text)       "BX/100" -> { word: "bx", per: 100 }; "EA" -> { word: "ea", per: 1 }; null where it says nothing
 *   packIn(text)       how many a name says are in one: "box of 100", "100/BX", "CS 24"; null where it doesn't
 *   qtyOf(text)        "2 BX" -> { qty: 2, unit: "BX" }, for a file that writes the unit beside the number
 *   unitColumn(header, rows, taken)   which column holds the unit, by its heading and its words; -1 where none does
 */
const WORDS = { ea: "ea each pc pcs pce piece pieces unit units un u single singles no nos item items", bx: "bx box boxes bxs", cs: "cs cse case cases ca", ct: "ctn ctns carton cartons crt", pk: "pk pkg pkgs pack packs package packet pks pkt", bg: "bg bag bags sack sacks",
  rl: "rl roll rolls rol", dz: "dz doz dozen dozens dzn", pr: "pr pair pairs prs", gr: "gro gross grs", c: "c hundred cwt cpc", m: "m thousand mpc", plt: "plt pallet pallets skid", dr: "dr drum drums", lb: "lb lbs pound pounds #", kg: "kg kgs kilo", oz: "oz ounce ounces", gal: "gal gallon gallons gl",
  ft: "ft foot feet lf", in: "inch inches", yd: "yd yard yards", mt: "mtr meter meters metre metres", bdl: "bdl bundle bundles", set: "set sets kit kits", tray: "tray trays tr flat flats", jar: "jar jars", btl: "btl bottle bottles", can: "can cans", tub: "tub tubs", sh: "sht sheet sheets", keg: "keg kegs", reel: "reel reels spool spools", tube: "tube tubes tb", l: "ltr litre liter litres liters" };
const KNOWN = new Map(Object.entries(WORDS).flatMap(([k, ws]) => ws.split(" ").map((w) => [w, k])));
const HOLDS = { ea: 1, dz: 12, pr: 2, gr: 144, c: 100, m: 1000 };
/** Words for something more than one of a thing comes in. */
const PACKS = "bx|box(?:es)?|cs|case|cases|ctn|carton|cartons|pk|pkg|pack|packs|bg|bag|bags|bdl|bundle|tray|sleeve";
const SAID = { bx: "box", cs: "case", ct: "carton", pk: "pack", bg: "bag", rl: "roll", dz: "dozen", pr: "pair", gr: "gross", c: "hundred", m: "thousand", plt: "pallet", dr: "drum", bdl: "bundle", tray: "tray", keg: "keg", reel: "reel", set: "set" };
/** A unit as a sentence says it. */
export const unitSaid = (word) => SAID[word] ?? null;

const kept = new Map();
export function unitOf(text) {
  const s = String(text ?? "").trim().toLowerCase();
  if (!s || s.length > 30) return null;
  if (kept.has(s)) return kept.get(s);
  // a word, a number, or both, whichever comes first: "BX/100", "100/bx", "case of 24", "PK-10", "bx100"
  const m = s.match(/^([a-z#]+)\.?\s*(?:of|\/|-|:|\(|x|@)?\s*(\d{1,6})?\s*(?:ea|each|pcs?|ct|count)?\.?\)?$/) ?? (() => { const r = s.match(/^(\d{1,6})\s*(?:\/|per|-|x|ct\.?\s*\/?|ea\s*\/|pcs?\s*\/)?\s*([a-z#]+)\.?$/); return r && [r[0], r[2], r[1]]; })();
  const word = m ? KNOWN.get(m[1]) : null, n = m?.[2] ? Number(m[2]) : null, per = n > 0 ? n * (word === "ea" ? 1 : HOLDS[word] ?? 1) : HOLDS[word] ?? null;
  const out = word ? { word: word === "ea" && per > 1 ? "pk" : word, per } : null;
  if (kept.size > 2000) kept.clear();
  kept.set(s, out);
  return out;
}
const IN_NAME = [new RegExp(`\\b(?:${PACKS})\\.?\\s*(?:of|\\/|-|\\()?\\s*(\\d{1,5})(?![\\d/."'x-])`, "i"), new RegExp(`(?<![\\d/.-])(\\d{1,5})\\s*(?:ea|each|pcs?|ct|count)?\\s*(?:\\/|per|\\s)\\s*(?:${PACKS})\\b`, "i"), /(?<![\d/.-])(\d{1,5})\s*(?:-\s*)?(?:pk|pack|ct|count)\b/i];
export function packIn(text) {
  const s = String(text ?? "");
  if (!/\d/.test(s)) return null;
  for (const rx of IN_NAME) { const n = Number(s.match(rx)?.[1]); if (n > 1) return n; }
  return null;
}
export function qtyOf(text) {
  const s = String(text ?? "").replace(/,/g, "").trim(), m = s.match(/^(-?\d+(?:\.\d+)?|-?\.\d+)\s*([a-z][a-z/0-9. ]{0,12})?$/i);
  if (!m) return { qty: null, unit: null };
  return { qty: Number(m[1]), unit: m[2] && unitOf(m[2]) ? m[2].trim() : null };
}
const NAMES = ["um", "uom", "unitofmeasure", "unitofmeas", "unitmeasure", "qtyunit", "qtyuom", "orderunit", "orderuom", "purchaseunit", "purchaseuom", "buyunit", "salesunit", "salesuom", "sellunit", "sellinguom", "stockunit", "stockuom", "unit", "units", "per", "measure", "packing"];
export function unitColumn(header, rows, taken = []) {
  const h = header.map((x) => String(x ?? "").toLowerCase().replace(/[^a-z0-9]/g, ""));
  for (const name of NAMES) {
    const i = h.findIndex((x, j) => x === name && !taken.includes(j));
    if (i < 0) continue;
    // "Unit" can hold a price and "Units" a quantity: a column of units holds words
    const said = rows.slice(0, 200).map((r) => String(r[i] ?? "").trim()).filter(Boolean);
    if (said.length && said.filter((x) => unitOf(x)).length * 2 > said.length) return i;
  }
  return -1;
}
/** How many are in one, in a column of its own beside the unit. */
export const PACK_COLUMN = ["unitsperbox", "unitspercase", "unitsperpack", "qtyperbox", "qtypercase", "qtyperpack", "qtyperunit", "perbox", "percase", "perpack", "piecesperbox", "piecespercase", "eachesperbox", "eachespercase", "eachespercarton", "conversion", "conversionfactor", "unitsperuom", "innerqty"];
