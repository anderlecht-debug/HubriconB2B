/**
 * The lists only this business keeps, read off a pile of its spreadsheets (lib/pile.js): which tables are one list, what each is called, which column names
 * a line of it, what every column holds, and which of them name a customer, an item or a thing on another of its lists.
 *
 *   readLists(tables, { ont, answers, had })   -> { kinds, asks }; a table left out by an answer says so on itself
 *
 * What it holds to: every line under the headings that is no total, heading or note is kept. A list whose lines name nothing twice is found by that column;
 * a log is found by what each line is about and its day. A box that doesn't read as the rest of its column is left empty and said. A day that could be two
 * days stays empty until the owner says, once for its file. Two files with one list and different figures in it: the boxes that differ stay empty until then.
 * Pure: no clock, no storage, no network.
 */
import { dayFirst, dayIn, eitherWay, fold, kindId, ownId, INTERFACES, MAX_OWN_LINKS, MAX_OWN_PROPERTIES, SL, THINGS } from "./ontology.js";
import { kindOfValues, single } from "./own_kind.js";
import { NOTHING, readCell, sealOf, wordsOf } from "./own_sheet.js";
import { OVER, UPPER } from "./built/sheet_lines.js";
import { INVOICED, LEAST, colorSaysOver, lends, tabSays, ticksIn } from "./line_over.js";
import { ACROSS, CELL } from "./built/sheet_ways.js";
import { topOf } from "./built/sheet_heads.js";
import { withYears, yearless } from "./job_board.js";
import { nounOf, partsOf, timeOrder } from "./pile_names.js";
import { finderOf } from "./short_names.js";
import { stampOf } from "./day_time.js";
import { calledOf, count, dayLong, layoutOf, oneLine } from "./pile.js";

const n = (x) => Number(x).toLocaleString("en-US"), cap = (s) => s.charAt(0).toUpperCase() + s.slice(1), said = (p) => p.replace(/_/g, " ");
const andList = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`), some = (xs, k = 3) => `${xs.slice(0, k).map((x) => `"${x.slice(0, 40)}"`).join(", ")}${xs.length > k ? ` and ${n(xs.length - k)} more` : ""}`;
const STUB = { kinds: {}, links: {}, get: () => null, itemByName: () => null };
const COLORED = "Colored in the sheet", STRUCK = "Crossed out in the sheet";
/** A tab named for how far its lines have come, and not for another sort of thing. */
const STATE = /^(?:open|closed|done|active|inactive|archived?|current|shipped|completed?|pending|finished|past|sold|retired|in|out|on hold|live|expired|cancell?ed|paid|unpaid)(?: \w+)?$/i;
/** What ends a heading over the number or the name of a thing: digits under it are what it is called by and count nothing. */
const CALLS = new Set("number id code tag serial po so wo job lot batch heat ticket alloy grade gauge bin bay route unit truck press machine phone zip ext sku part drawing rev mold die tool asset plate permit certificate cert item order invoice crate drum pallet rack aisle locker badge vin model customer account station line cell oven kiln tank well slot shelf style color size mesh class dept department employee version op operation trailer van location".split(" "));
const COUNTS = /\b(?:qty|quantity|per|count|how many|of|hours|hrs|cost|price|total|amount|weight|max|min|avg|each|made|used|left)\b/;
const NOTE = /\b(?:notes?|comments?|remarks?|reason|details?|work done|what was done|what happened|problem|issue|action|instructions?|description of|fix|cause|resolution|address|email|phone|cell|fax|website|contact)\b/;
const WHO = /\b(?:operator|driver|tech|technician|by|who|inspector|welder|foreman|supervisor|assigned|salesperson|sales ?rep|rep|salesman|helper|signed|checked|initials|person|estimator)\b/;
const NAMING = /\b(?:name|number|id|code|tag|sku|title)\b/, SECOND = /\b(?:serial|vin|year|make|model|size|location|status|type|category|color|material|zip|city|state)\b/;
const PEOPLE = /\b(?:employees?|staff|people|drivers?|operators?|crews?|team|welders?|reps?|personnel|roster|contacts?)\b/;
/** What a heading over a customer, a supplier or an item says. */
const NAMES = { customer: /^for$|\b(?:customer|client|cust|sold to|bill to|account|buyer|for whom)\b/, supplier: /\b(?:supplier|vendor|mill|made by|bought from)\b/, item: /\b(?:item|product|sku|part|material|stock|ingredient)\b/ };

const words = (h) => fold(oneLine(h)).replace(/#/g, " number ").replace(/\bno\b\.?|\bnum\b\.?|\bnbr\b\.?/g, "number").replace(/\([^)]*\)/g, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const stem = (w) => wordsOf(w)[0] ?? "", stems = (s) => new Set(wordsOf(s).filter((w) => w.length > 1));
const blank = (v) => !v || NOTHING.test(v);
/** What stands where a figure or a day is still to come. */
const PENDING = /^(?:\?+|tb[adc]|call\b.{0,12}|ask\b.{0,12}|hold|on hold|pending|asap|later|soon|unknown|waiting|open|not yet|never|overdue|past due|expired|lapsed|month to month|see .{1,20})$/i;
/** What a number may be counted in, written beside it. "16M" and "5pm" are no such number. */
const UNITS = /^(?:%|\$|lpi|dpi|gsm|gpm|cfm|mils?|cps?|hrs?|hours?|mins?|minutes?|sec|seconds?|days?|weeks?|wks?|months?|mos?|years?|yrs?|miles?|mi|tons?|lbs?|pounds?|kgs?|g|grams?|oz|ounces?|ft|feet|foot|in|inch|inches|yds?|yards?|mm|cm|gal|gals|gallons?|qts?|l|ml|liters?|amps?|volts?|v|hp|kw|psi|rpm|ea|each|pcs?|pieces?|units?|cs|cases?|boxes|box|bags?|rolls?|sheets?|pallets?|plts?|cartons?|ctns?|dz|dozen|sf|sq ft|cu ft|bf|f|c|deg|degrees|bu|bushels?|acres?|reels?|spools?|coils?|cans?|bottles?|kegs?|barrels?|bbls?|drums?|totes?|skids?|crates?|trays?|racks?|loads?|stops?|m|km|mph|w|kwh|btu|cfm|gpm|ppm|ph|bar|ncm|nm)$/i;
/** The same name but for its points, its case and what a company is: "Acme Tool, Inc." and "ACME TOOL". */
const loose = (v) => fold(v).replace(/&/g, " and ").replace(/\bthe\b/g, " ").replace(/\b(?:inc|llc|ltd|co|corp|corporation|company|incorporated)\b\.?/g, " ").replace(/[^\p{L}\p{N}]+/gu, "");

// ── which tables are one list ──
/** What the shop writes over everything it keeps (its own name) names no list. */
function shopWords(tables) {
  const seen = new Map(), parts = (s) => String(s ?? "").split(/\s*[|:\u2013\u2014]\s*|\s+-\s+/).map((x) => x.trim()).filter(Boolean);
  for (const t of tables) for (const p of new Set([...t.table.above.flatMap((r) => r.cells), t.title].flatMap(parts).map(fold))) seen.set(p, (seen.get(p) ?? new Set()).add(t.file));
  const own = (s) => parts(s).filter((p) => !/=/.test(p) && (seen.get(fold(p))?.size ?? 0) < 2).join(" ");
  own.said = new Set([...seen].filter(([, f]) => f.size > 1).map(([p]) => p)); return own;
}
/** What a line over a list says of it, and doesn't call it: who sent it, until when it holds, how it is worked out. */
const ASIDE = /\b(?:from|through|thru|until|as of|updated|revised|printed|prepared|by|insured|week of|effective|prices? good|see|call|ask|per|plus|minus|incl\w*)\b|[+=*:]/i;
/** A tab named only for where the sheet hangs, or for what it does: "Shelf", "Bench", "Count". The file, or what its rows are, says more. */
const HANGS = /^(?:shelf|shelves|bench|floor|yard|shop|office|wall|whiteboard|dock|counts?|counted|inventory|stock|queue|entries|entry|lines?|rows|items?)$/i;
function namesOf(t, own) {
  const tab = partsOf(t.tab), file = partsOf(t.file), says = t.table.above.filter((r) => r.cells.filter(Boolean).length === 1 && r.cells.findIndex(Boolean) < 2 && oneLine(r.cells.find(Boolean)) !== t.over).map((r) => own(oneLine(r.cells.find(Boolean)))), title = partsOf([own(t.title), ...says].find((x) => x && !ASIDE.test(x)) ?? null), short = (p) => p.base && p.base.split(" ").length <= 5, first = /\.0$/.test(t.id) || t.alone;
  // a tab called "Trucks" over columns "Truck 1", "Truck 2" says what the columns are, and not what stands on a line
  const spans = t.table.heads.filter((h) => /\p{L} ?\d+$/u.test(words(h)) && stem(words(h).replace(/ ?\d+$/, "")) === stem(tab.base)).length > 1;
  const state = STATE.test(t.tab ?? "") || Boolean(tabSays(t.tab)), hangs = HANGS.test(tab.base) && file.base && fold(file.base) !== fold(tab.base) && !t.table.heads.some((h) => stem(words(h).replace(/\b(?:name|number|id|code|tag)\b/g, "")) === stem(tab.base)), pick = [first && !state && !hangs && !spans && short(tab) ? tab.base : null, short(title) ? title.base : null, first && short(file) ? file.base : null, first ? file.base : null].find(Boolean) ?? null;
  return { pick, over: spans, noun: pick ? nounOf(pick) : null, time: tab.time ? t.tab : file.time ? t.file : null, state: state ? t.tab : null, tabBase: tab.base, copy: file.copy || tab.copy };
}
function groupsOf(tables, own) {
  const out = [], named = new Map(tables.map((t) => [t, namesOf(t, own)])), heads = (t) => new Set(t.table.heads.filter(Boolean).map((h) => fold(oneLine(h))));
  for (const t of tables) {
    const x = named.get(t), hs = heads(t), file = t.id.split(".")[0], digits = (s) => fold(s ?? "").replace(/\d+/g, "").trim();
    const g = out.find((o) => {
      const f = o.tables[0], y = named.get(f), same = layoutOf(f.table) === layoutOf(t.table), both = [...hs].filter((h) => o.heads.has(h)).length; if (!same && both < Math.max(3, 0.7 * Math.max(hs.size, o.heads.size))) return false; if ((f.table.way ?? "") !== (t.table.way ?? "")) return false;
      const alike = x.noun && y.noun && fold(x.noun.one) === fold(y.noun.one); if (alike) return true;
      if (f.id.split(".")[0] !== file || f.id.split(".")[1] === t.id.split(".")[1]) return false;
      const parted = (z, u) => z.time || z.state || !z.tabBase || digits(u.tab) === ""; if (parted(x, t) && parted(y, f)) return true;
      return digits(t.tab) === digits(f.tab) || (same && hs.size >= 5);
    });
    if (g) { g.tables.push(t); for (const h of hs) g.heads.add(h); } else out.push({ tables: [t], heads: hs, names: x });
  }
  for (const g of out) { g.named = g.tables.map((t) => named.get(t)); const best = g.named.find((x) => !x.copy && !x.state && x.noun) ?? g.named.find((x) => x.noun) ?? g.names; g.names = best;
    // a tab a machine or a crew: the file says what they all are
    const bases = new Set(g.named.map((x) => fold(x.tabBase).replace(/\d+/g, "").trim()).filter(Boolean)), base = partsOf(g.tables[0].file).base, noun = base && nounOf(base);
    if (g.tables.length > 1 && bases.size > 1 && noun && new Set(g.tables.map((t) => t.id.split(".")[0])).size === 1 && !g.named.some((x, i) => x.state || (x.time && x.time === g.tables[i].tab)) && base.split(" ").length <= 5 && !g.named.every((x) => x.noun && fold(x.noun.one) === fold(best.noun?.one))) g.names = { ...best, pick: base, noun }; }
  // "Shipped Dec" beside the board of the same work: the file's name is the board's, and these are what left it
  const plainly = (g) => new Set([...g.heads].map((h) => words(h).replace(/ ?number$/, "")));
  for (const g of out) { const [t] = g.tables; if (g.tables.length > 1 || tabSays(t.tab) !== "over" || !g.names.tabBase) continue; const its = plainly(g);
    if (out.some((o) => o !== g && !o.tables.some((x) => tabSays(x.tab) === "over") && o.tables.some((x) => x.file === t.file) && [...plainly(o)].filter((h) => its.has(h)).length >= 3)) g.names = { ...g.names, pick: g.names.tabBase, noun: nounOf(g.names.tabBase) ?? g.names.noun }; }
  return out;
}

/** "Work orders", "Pianos": a shop that has a word of its own for its jobs keeps it. A word for where they hang ("Board", "Floor", "Now") is none. */
const DULL = /^(?:to \p{L}+|(?:on|in|at) .*|.*\b(?:jobs?|boards?|floors?|bench(?:es)?|shops?|works?|productions?|nows?|wip|progress|process|queues?|backlogs?|stuff|everything|misc\p{L}*|master|week\p{L}*|currents?|orders?|opens?|sheets?|(?:fall|spring|summer|winter|autumn)s?|.* to do)\b.*)$/iu;
const WORKS = /\b(build|rebuild|repair|commission|restoration)s?\b(?! (?:shop|room))/i;
const ownWord = (x, tables) => [x.noun, nounOf(partsOf(tables[0].file).base || "List")].find((w) => w && !w.log && (/^work orders$/i.test(w.many) || !DULL.test(w.many))) ?? null;

/** "Build queue", "Repair board": they are builds, and repairs. */
const worksOf = (tables) => { const m = WORKS.exec(partsOf(tables[0].file).base); return m ? nounOf(cap(`${m[1].toLowerCase()}s`)) : null; };

// ── its columns ──
function headingFor(t, i) {
  const h = t.table.heads[i] ?? "";
  if (h === OVER) return "Section"; if (h === UPPER) return "Larger section";
  if (t.table.way !== "boxes") return h;
  if (h === ACROSS) { const top = t.table.body[0]?.cells[i], is = topOf(top)?.is; return t.table.aka?.[i] || (is === "month" ? "Month" : is === "weekday" ? "Weekday" : is === "figure" ? "Quantity" : "Column"); }
  if (h === CELL) { const vs = t.table.body.map((r) => r.cells[i]).filter(Boolean), money = (t.marks.money_cells?.length ?? 0) > 0 || vs.some((v) => /\p{Sc}/u.test(v)) || /\bpric/i.test(`${t.file} ${t.tab} ${t.title}`); return vs.filter((v) => /\d/.test(v)).length * 2 < vs.length ? "What it says" : money ? "Price" : "Amount"; }
  return h || (i === 0 ? "Name" : h);
}
function linesOf(g) {
  const heads = [], at = new Map(), rows = [], put = (h, more = {}) => { const k = fold(h); if (!at.has(k)) { at.set(k, heads.length); heads.push({ h, ...more }); } return at.get(k); };
  const tabs = new Set(g.tables.map((t) => t.tab)).size > 1, notes = [];
  for (const t of g.tables) {
    const { body, from } = t.table, width = Math.max(t.table.heads.length, ...body.map((r) => r.cells.length)), place = [], twice = new Map();
    for (let i = 0; i < width; i += 1) {
      const vs = body.map((r) => oneLine(r.cells[i])).filter(Boolean); if (!vs.length) { place[i] = t.table.heads[i] ? put(oneLine(t.table.heads[i])) : null; continue; }
      let h = oneLine(headingFor(t, i));
      if (/^(?:#|no\.?|nr\.?|line|ln|row)$/i.test(h) && vs.length === body.length && vs.length > 1 && vs.every((v, k) => Number(v) === k + Number(vs[0])) && Number(vs[0]) < 2 && i === 0) { place[i] = null; continue; }
      if (!h) h = vs.every((v) => /\d/.test(v) && !/\p{L}{3}/u.test(v)) ? `Column ${i + 1}` : i === 0 && vs.length > body.length * 0.7 ? "Name" : "Side note";
      const c = (twice.get(fold(h)) ?? 0) + 1; twice.set(fold(h), c); place[i] = put(c > 1 ? `${h} ${c}` : h, { made: !t.table.heads[i] || [OVER, UPPER, ACROSS, CELL].includes(t.table.heads[i]) });
    }
    const has = (k) => new Set(t.marks[k] ?? []), colored = has("colored"), struck = has("struck"), money = new Set((t.marks.money_cells ?? []).map(([l, c]) => `${l}.${c}`));
    for (const r of body) {
      const f = from?.get(r.line), v = [], cash = new Set(); r.cells.forEach((c, i) => { if (place[i] == null || !c) return; v[place[i]] = c; if (money.has(`${r.line}.${i}`)) cash.add(place[i]); });
      if (v.some((c) => c && !blank(oneLine(c)))) rows.push({ v, cash, t, line: f?.line ?? r.line, tab: f?.tab ?? t.tab, colored: colored.has(r.line), struck: struck.has(r.line) });
    }
  }
  // days with no year among days that all say one
  heads.forEach((c, i) => { const got = withYears(rows.map((r) => r.v[i])); if (got) rows.forEach((r, k) => { if (r.v[i]) r.v[i] = got[k]; }); });
  // the tab says something its lines don't: whose they are, how far along, or a month where no column holds a day
  for (const [k, h] of [["colored", COLORED], ["struck", STRUCK]]) { const c = rows.filter((r) => r[k]).length; if (c && c < rows.length * 0.9) { const i = put(h, { made: true, yes: true }); for (const r of rows) r.v[i] = r[k] ? "yes" : "no"; } }
  return { heads, rows, notes, put, ...(tabs ? { tabs } : {}) };
}
/** "60 cs", every one of them: how many, whatever the heading ends in. A size stays as it is written. */
const measured = (h, vs) => !/\bsize\b/.test(words(h)) && vs.every((v) => { const m = /^[\d,.]+ (\p{L}{2,}\.?)$/u.exec(v); return m && UNITS.test(m[1].replace(/\.$/, "")); });
/** "Sticks on rack", "Rolls in bin": how many of a thing are in a place, though the heading ends in the place. */
const HELD = /^(?!.*\b(?:number|id|code|tag)\b)(?:(?:qty|quantity) )?\p{L}+s (?:on|in|at) (?:the )?\p{L}+$/u;
const idLike = (h, vs) => { if (measured(h, vs) || (HELD.test(words(h)) && vs.every((v) => /^[\d,]+(?:\.\d+)?$/.test(v)))) return false; const w = words(h); return vs.some((v) => /\d/.test(v)) && !COUNTS.test(w) && CALLS.has(w.split(" ").at(-1)) && vs.every((v) => !/^\d+\.\d+$/.test(v) && !/^-|\p{Sc}/u.test(v)); };
const PLACE = /\b(?:bin|bay|truck|van|trailer|rack|shelf|aisle|locker|location|slot|pallet|drum|crate|cell|station)$/;
/** What a column holds, from the values under it. */
function typeOf(c, rows, i) {
  const vs = rows.map((r) => oneLine(r.v[i])).filter((v) => !blank(v)); c.vs = vs;
  if (c.yes) return { type: "yes/no" }; if (!vs.length) return { type: "text" };
  if (idLike(c.h, vs) && !vs.every((v) => dayIn(v, null) && !/^\d+$/.test(v))) return { type: "text", id: true };
  // "Order at" over bare figures is how few to order at, and no order's number
  if (LEAST.test(words(c.h)) && vs.every((v) => /^\d[\d,]*(?:\.\d+)?$/.test(v))) return { type: "number" };
  // a day or a figure still to come ("TBD", "?") says nothing of what its column holds
  const told = vs.filter((v) => !PENDING.test(v)), k = kindOfValues(c.h, told.length ? told : vs, STUB), cash = rows.filter((r) => r.cash.has(i)).length;
  // a few notes said over and over are still notes: the next one may say anything
  if (k.type === "choices" && /\b(?:notes?|comments?|remarks?)\b/.test(words(c.h))) return { type: "text" };
  if (k.type === "number" && k.unit && !UNITS.test(k.unit) && !/\(/.test(c.h)) return { type: "text" };
  // a tick among the days a thing went out says it went, so the column is kept as it is written
  if (k.type === "date" && ticksIn(c.h, vs)) return { type: "text" };
  // a welder's "3G" is a position, and no three grams
  if (k.type === "number" && k.unit?.length === 1 && vs.some((v) => /^\d+[A-Z]$/.test(v))) return { type: "text" };
  if (k.type === "number" && vs.some((v) => /\d\s*[ap]\.?m\.?$/i.test(v))) return { type: "text" };
  // "waiting" among the few things a column says is one of them, though it told nothing of what the column holds
  if (k.type === "choices" && told.length < vs.length) { const all = [...k.choices]; for (const v of vs) if (PENDING.test(v) && !all.some((x) => fold(x) === fold(v))) all.push(v); return all.length > 20 ? { type: "text" } : { ...k, choices: all }; }
  return k.type === "number" && !k.unit && cash * 2 >= vs.length ? { ...k, unit: "$" } : k;
}
/**
 * The same, of a column a list on the map had already: what it held then it holds now. "x", "yes" and "no" in a newer copy are the words they were where "half" stood among them once,
 * and a word under a column of days is no day, whatever these lines alone would pass for. types: each property's own, by its name (lib/pile_keep.js hadOf).
 */
function asBefore(had, c, t) {
  const f = had?.types?.[had.cols.find((x) => x.heading === fold(c.h))?.p]; if (!f || (t.type === "choices" ? "text" : t.type) === f.type) return t;
  return { type: f.choices ? "choices" : f.type, choices: f.choices ?? null, unit: f.unit ?? null, ...(t.id && f.type === "text" ? { id: true } : {}), kept: true };
}
/** The list on the map these lines are of, by what it is called and its headings. */
const hadFor = (g, had) => Object.values(had).find((h) => h.noun === fold(g.names.noun?.one ?? "") && g.heads.length && h.heads.filter((x) => g.heads.some((c) => fold(c.h) === x)).length >= h.heads.length * 0.6) ?? null;
/** "100-499 ft", "Ea", "Per lb", "Case": what stands under it may be a price for that many, so it is a bare number, kept from whoever sees no prices (lib/access.js needsOf). */
const PER = /\d ?(?:-|to|–) ?\d|\d ?(?:\+|(?:\p{L}{1,3} )?(?:and )?up\b|plus\b|or more)|^(?:under|over|up to|first|next)\b|\bper\b|^\/|^(?:ea|each|pcs?|pieces?|cs|cases?|box|boxes|bags?|rolls?|sheets?|pallets?|cartons?|ctns?|dz|dozen|lb|kg|ft|foot|yd|gal|gallon|ton|m|bu)\.?$/iu;
const BARE = /^(?:(?:no|number|num|#) ?(?:of )?)?(?:pcs?|pieces?|counts?|counted|units?)$/, WHOLE = /^\s*\d{1,3}(?:,?\d{3})*\s*$/;
const DAY = { x: (type, unit) => ({ kinds: { x: { name: "x", keyProp: "", fields: { v: { type, unit: unit || null, means: "" } }, longest: 4000 } }, links: {} }) };

/** Which way round a list in a file writes its days (two tabs of one workbook may not agree), where a column of it says; and by their order, where the lines run on from day to day one way and jump about the other. */
function dayWays(groups) {
  const files = new Map();
  for (const g of groups) g.heads.forEach((c, i) => { if (c.type !== "date") return; for (const t of g.tables) { const vs = g.rows.filter((r) => r.t === t).map((r) => oneLine(r.v[i])).filter((v) => SL.test(v)); if (!vs.length) continue; const k = `${g.at}|${t.file}`, f = files.get(k) ?? { file: calledOf(g.tables.filter((x) => x.file === t.file).length > 1 ? { file: t.file } : t), cols: [], tables: new Set() }; f.cols.push({ vs }); f.tables.add(t); files.set(k, f); } });
  for (const f of files.values()) Object.assign(f, wayOf(f.cols.map((c) => c.vs)));
  return files;
}
/** Which way round these columns of days are written: { way: "d" | "m" | "both" | null, open: one that could be either }. */
export function wayOf(cols) {
  const f = { cols: cols.map((vs) => ({ vs, way: dayFirst(vs) })) };
  {
    const sure = new Set(f.cols.map((c) => c.way).filter(Boolean)); if (sure.size > 1 || sure.has("both")) return { way: "both", open: null }; f.sure = [...sure][0] ?? null;
    f.open = f.cols.map((c) => (c.way ? null : eitherWay(c.vs))).find(Boolean) ?? null; if (f.sure || !f.open) return { way: f.sure, open: null };
    const runs = (vs, way) => { const ds = vs.map((v) => dayIn(v, way)).filter(Boolean), up = ds.filter((d, i) => i && d >= ds[i - 1]).length, down = ds.filter((d, i) => i && d <= ds[i - 1]).length; return Math.max(up, down) / Math.max(1, ds.length - 1); };
    const told = new Set(f.cols.filter((c) => new Set(c.vs).size > 7).map((c) => { const m = runs(c.vs, null), d = runs(c.vs, "d"); return m === 1 && d < 0.8 ? "m" : d === 1 && m < 0.8 ? "d" : null; }).filter(Boolean));
    return told.size === 1 ? { way: [...told][0], open: null } : { way: null, open: f.open };
  }
}

// ── what names a line of it ──
function namedBy(g) {
  const noun = g.names.noun, last = noun && !noun.log ? stem(noun.one.split(" ").at(-1)) : null, all = noun ? stems(noun.one) : new Set(), rows = g.rows, firstDay = g.heads[0]?.type === "date", log = noun?.log || firstDay || g.tables[0].table.way === "boxes", people = PEOPLE.test(fold(g.names.pick ?? ""));
  const cands = g.heads.flatMap((c, i) => {
    if (c.yes || c.type !== "text" || (c.made && c.h !== "Name")) return [];
    const w = words(c.h), vs = c.vs, distinct = new Set(vs.map(fold)).size;
    if (rows.length - vs.length > Math.max(rows.length > 3 ? 1 : 0, rows.length * 0.05) || distinct < vs.length * 0.9 || vs.reduce((s, v) => s + v.length, 0) / vs.length > 60) return [];
    if (NOTE.test(w) && !/\bcontact name\b/.test(w)) return [];
    // two people may want the same thing made: only a number finds a job, and the rest go by what it is and who it is for
    if (g.board && !(c.id || vs.every((v) => /\d/.test(v) && !/\s/.test(v)))) return [];
    const its = [...stems(w)].some((x) => all.has(x)), names = NAMING.test(w), number = /\b(?:number|id|code|tag|ticket)\b/.test(w) || c.id;
    // in a log a name may stand once by chance: only a number of its own finds a line
    if (log && !(number && distinct === vs.length && (its || /\b(?:number|ticket|claim|quote|job|order|log|permit|batch|sample|work|wo|case|heat|lot|rma|load|run|slip)\b/.test(w)) && i < 3)) return [];
    const score = (last && stems(w).has(last) ? 5 : its ? 3 : 0) + (names ? 3 : 0) + (i === g.heads.findIndex((x) => !x.yes) ? 3 : 0) - (SECOND.test(w) ? 5 : 0) - (WHO.test(w) && !people ? 5 : 0) - (distinct < vs.length ? 2 : 0) - (Object.entries(NAMES).some(([k, rx]) => rx.test(w) && !rx.test(fold(g.names.pick ?? ""))) && !its ? 2 : 0);
    return score > 0 ? [{ i, score }] : [];
  }).sort((a, b) => b.score - a.score || a.i - b.i);
  return cands;
}

export function readLists(given, { ont = null, answers = {}, had = {} } = {}) {
  const asks = [], tables = given.filter((t) => { const out = answers[`out:${t.seal}`]; if (out) { t.is = "nothing"; t.say = "You left it out."; } return !out; });
  if (!tables.length) return { kinds: [], asks };
  const own = shopWords(tables), shop = own.said, groups = groupsOf(tables, own).map((g, at) => { const board = g.tables.every((t) => t.board); return { ...g, ...linesOf(g), at, shop, board, ...(board ? { names: { ...g.names, noun: ownWord(g.names, g.tables) ?? worksOf(g.tables) ?? { one: "Job", many: "Jobs", log: false } } } : {}) }; });
  const ask = (q, ts) => { if (answers[q.id] === "out") { for (const t of ts) { t.is = "nothing"; t.say = "You left it out."; } return "out"; } if (answers[q.id] && q.options.some((o) => o.v === answers[q.id])) return answers[q.id]; if (!asks.some((a) => a.id === q.id)) asks.push({ ...q, ids: ts.map((t) => t.id), lines: ts.reduce((s, t) => s + t.lines, 0), name: calledOf(ts[0]) }); return null; };
  let left = false; const drop = (g) => { left = true; g.out = true; };

  for (const g of groups) {
    const was = hadFor(g, had); g.heads.forEach((c, i) => Object.assign(c, asBefore(was, c, typeOf(c, g.rows, i))));
    // "Truck 1", "Truck 2", "Service van", "Shop shelf": a column a place, and how many are in each. Beside such a pair, a place over bare figures counts too
    const across = Map.groupBy(g.heads.filter((c) => c.type === "number" && /\p{L} ?\d+$/u.test(words(c.h))), (c) => words(c.h).replace(/ ?\d+$/, ""));
    if ([...across.values()].some((xs) => xs.length > 1)) for (const c of g.heads) if (c.id && !c.kept && PLACE.test(words(c.h)) && ((vs) => vs.length > 1 && vs.every((v) => /^\d{1,5}$/.test(v)) && new Set(vs).size < vs.length)(c.vs.filter((v) => !PENDING.test(v)))) Object.assign(c, { type: "number", id: false });
    // the first name of several lines, and nothing under it until the next: the same, or not filled in
    const i = g.heads.findIndex((c) => !c.yes), c = g.heads[i], empty = g.rows.filter((r) => blank(oneLine(r.v[i]))), full = g.rows.filter((r) => !blank(oneLine(r.v[i])));
    if (c && c.type === "text" && g.tables[0].table.way !== "boxes" && full.length > 1 && empty.length >= full.length && !blank(oneLine(g.rows[0].v[i])) && full.every((r, k) => !k || fold(r.v[i]) !== fold(full[k - 1].v[i]))) {
      const t = g.tables[0], yes = ask({ id: `fill:${t.seal}`, sort: "fill", q: `${calledOf(t)}: where ${c.h} is empty, is it the same as the line above?`, options: [{ v: "yes", label: `Yes, the same ${c.h.toLowerCase()}` }, { v: "no", label: "No, it was left empty" }] }, g.tables);
      if (yes === "out") drop(g); else if (yes === "yes") { let v = ""; for (const r of g.rows) { if (blank(oneLine(r.v[i]))) r.v[i] = v; else v = r.v[i]; } Object.assign(c, asBefore(was, c, typeOf(c, g.rows, i))); } else if (!yes) g.notes.push(`${count(empty.length, "line")} with nothing under ${c.h} ${empty.length === 1 ? "is" : "are"} kept without one until you say.`);
    }
  }
  // ── days ──
  const files = dayWays(groups);
  for (const f of files.values()) {
    if (f.way || !f.open) continue;
    const m = dayIn(f.open, null), d = dayIn(f.open, "d"), ts = [...f.tables], got = ask({ id: `day:${sealOf([f.file, f.open])}`, sort: "day", q: `In ${f.file}, is ${f.open} ${dayLong(m)} or ${dayLong(d)}?`, options: [{ v: "m", label: dayLong(m) }, { v: "d", label: dayLong(d) }] }, ts);
    if (got === "out") { left = true; } else f.way = got ?? "?";
  }
  if (left) return again(given, { ont, answers, had });

  // ── what names each line, a list by a column and a log by what it is about and when ──
  for (const g of groups) {
    const tabsTime = g.named.every((x) => x.time), day = g.heads.findIndex((c) => c.type === "date");
    if (g.tabs && !(tabsTime && day >= 0)) { const h = tabsTime ? (g.tables.every((t) => /\b(?:19|20)\d\d\b/.test(t.tab ?? t.file) && !/[a-z]{3}/i.test(t.tab ?? "")) ? "Year" : "Period") : "Tab", i = g.put(h, { made: true }); g.tabAt = i; for (const r of g.rows) r.v[i] ??= r.tab ?? partsOf(r.t.file).time ?? ""; g.heads[i].type ??= "text"; g.heads[i].vs = g.rows.map((r) => r.v[i]).filter(Boolean); }
    // one tab alone, named for how far its lines have come, says it of each of them
    else if (!g.tabs && g.tables.some((t) => tabSays(t.tab)) && !g.heads.some((c) => fold(c.h) === "tab")) { const i = g.put("Tab", { made: true }); for (const r of g.rows) r.v[i] = r.tab ?? ""; g.heads[i].type = "text"; g.heads[i].vs = g.rows.map((r) => r.v[i]).filter(Boolean); }
    const before = hadFor(g, had); g.had = before; g.cands = namedBy(g);
    if (before) { const i = before.by ? g.heads.findIndex((c) => fold(c.h) === before.by) : -1; g.cands = i >= 0 ? [{ i, score: 99 }] : before.by ? g.cands : []; }
    // one name on the lists of two months, or of two files that aren't copies: the line of each is its own
    const per = (i) => { const by = new Map(); for (const r of g.rows) { const k = fold(oneLine(r.v[i])); if (k) by.set(k, (by.get(k) ?? new Set()).add(r.t)); } return [...by.values()].filter((s) => s.size > 1).length; };
    if (g.tables.length > 1 && g.cands[0]) { g.shared = per(g.cands[0].i); if (g.shared && (g.named.some((x) => x.time) || g.named.some((x) => x.state) || (g.tabs && g.tables.every((t) => t.file === g.tables[0].file)))) { g.cands = []; g.shared = 0; } }
    if (g.cands.length > 1 && g.cands[0].score === g.cands[1].score) {
      const [a, b] = g.cands.map((c) => g.heads[c.i]), got = ask({ id: `key:${g.tables[0].seal}`, sort: "key", q: `${calledOf(g.tables[0])}: what do you call each one by?`, options: [a, b].map((c) => ({ v: fold(c.h), label: `${c.h}, like ${c.vs[0].slice(0, 30)}` })) }, g.tables);
      if (got === "out") return again(given, { ont, answers, had }); if (got && fold(b.h) === got) g.cands.reverse();
    }
    g.key = g.cands[0]?.i ?? null;
  }
  versions(groups, ask); if (groups.some((g) => g.tables.some((t) => t.is === "nothing"))) return again(given, { ont, answers, had });
  for (const g of groups) if (g.key != null) for (const c of [g.heads[g.key]]) { c.type = "text"; c.choices = null; }

  const kinds = finish(groups, { ont, files, had });
  return { kinds, asks };
}
const again = (given, how) => readLists(given.filter((t) => t.is === "own"), how);

/** The same list in two files: what both say is one, and where they differ the owner says which file is right. */
function versions(groups, ask) {
  for (const g of groups) {
    if (g.key == null || g.tables.length < 2 || !g.shared) continue;
    const by = new Map(), out = [], differ = []; for (const r of g.rows) { const k = fold(oneLine(r.v[g.key])); if (!k) { out.push(r); continue; } if (!by.has(k)) { by.set(k, [r]); out.push(r); } else if (by.get(k).some((x) => x.t === r.t)) out.push(r); else by.get(k).push(r); }
    for (const rs of by.values()) if (rs.length > 1) g.heads.forEach((c, i) => { const vs = new Map(rs.map((r) => [fold(oneLine(r.v[i])), r]).filter(([v]) => !blank(v))); if (vs.size > 1 && !c.made) differ.push({ rs, i }); });
    const ts = [...new Set(differ.flatMap((d) => d.rs.map((r) => r.t)))];
    let right = null;
    if (differ.length) {
      const names = [...new Set(differ.map((d) => oneLine(d.rs[0].v[g.key])))], x = differ[0], c = g.heads[x.i].h, id = `which:${sealOf(ts.map((t) => t.seal))}`;
      right = ask({ id, sort: "which", q: `${andList(ts.slice(0, 3).map(calledOf))} don't agree on ${names.length === 1 ? names[0] : `${n(names.length)} lines, such as the ${c.toLowerCase()} of ${names[0]}`}. Which is right?`, options: ts.slice(0, 3).map((t) => { const r = x.rs.find((y) => y.t === t); return { v: t.seal, label: `${calledOf(t)}${r ? ` (${oneLine(r.v[x.i]) || "empty"})` : ""}` }; }) }, ts);
      if (right === "out") return;
      if (!right) g.notes.push(`${count(differ.length, "box", "boxes")} where your files differ ${differ.length === 1 ? "is" : "are"} empty until you say which is right.`);
    }
    for (const rs of by.values()) { if (rs.length < 2) continue; const best = rs.find((r) => r.t.seal === right), first = rs[0]; g.heads.forEach((_, i) => { const vs = rs.filter((r) => !blank(oneLine(r.v[i]))), one = new Set(vs.map((r) => fold(oneLine(r.v[i])))).size < 2; const pick = one ? vs[0] : best && !blank(oneLine(best.v[i])) ? best : null; if (!pick && vs.length) (first.unsure ??= new Set()).add(i); first.v[i] = pick ? pick.v[i] : ""; if (pick?.cash.has(i)) first.cash.add(i); }); }
    g.rows = out;
  }
}

// ── as kinds ──
/** Whether two names differ by a letter or two and nothing else: "Cedar Fals Nursing Home" and "Cedar Falls Nursing Home". */
function slip(a, b) {
  const most = Math.min(a.length, b.length) >= 14 ? 2 : 1; if (Math.abs(a.length - b.length) > most || Math.min(a.length, b.length) < 8 || a.replace(/\D/g, "") !== b.replace(/\D/g, "")) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) { const next = [i]; for (let j = 1; j <= b.length; j += 1) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (Math.min(...next) > most) return false; row = next; }
  return row[b.length] <= most;
}
/** A list to find a name in: by its words, then by them without points and company letters, then but for a slip of the hand; a first name only among people. short: under a heading that says so, a name written short counts as found too, and stays as they wrote it: which one it is, or whether to ask, is worked out from the files as they stand (lib/short_names.js). */
function finder(names, { lead = null, people = false, short = false } = {}) {
  const like = short ? finderOf(names) : null, by = new Map(names.map((v) => [fold(v), v])), near = new Map(), first = new Map(), known = new Map();
  const only = (m, k, v) => { if (k) m.set(k, m.has(k) && m.get(k) !== v ? null : v); };
  for (const v of names) { only(near, loose(v), v); if (people) only(first, fold(v).split(" ")[0], v); }
  const look = (v, called) => {
    const f = fold(v), l = loose(v); if (by.has(f)) return { v: by.get(f), as: "same" }; if (l.length > 2 && near.get(l)) return { v: near.get(l), as: "same" };
    if (called && lead && /^#?\d+$/.test(v)) { const x = by.get(`${lead} ${v.replace("#", "")}`); if (x) return { v: x, as: "same" }; }
    if (called && people && first.get(f)) return { v: first.get(f), as: "near" };
    const xs = l.length > 7 ? [...near].filter(([k, x]) => x && slip(l, k)) : []; return xs.length === 1 ? { v: xs[0][1], as: "near" } : called && like?.(v) ? { v, as: "short" } : null;
  };
  return (v, called) => { const k = `${called ? 1 : 0}${v}`; if (!known.has(k)) known.set(k, look(v, called)); return known.get(k); };
}
/** The kinds others on the map may be named by: the customers, items and suppliers of their files, their lists already here, and those of this pile. */
function targetsOf(groups, ont) {
  const out = [];
  for (const k of ["customer", "supplier", "item"]) if (ont?.kinds[k] && ont.things(k).length) { const names = ont.things(k).map((x) => String(x._title ?? "")), find = finder(names, { short: k !== "item" }); out.push({ to: k, size: names.length, find: (v, h) => ((k === "item" ? ont.itemByName(v) : ont.get(k, v)) ? { v, as: "same" } : find(v, h)), called: (h) => NAMES[k].test(h) }); }
  const add = (id, name, keyHead, keys, more = {}) => { const own = stems(name), head = stems(words(keyHead)), people = PEOPLE.test(fold(name)) || WHO.test(words(keyHead)), dull = new Set(["number", "name", "id", "code", "line", "list", "in", "on", "the", "of"]); out.push({ to: id, own: true, size: keys.length, name, find: finder(keys, { lead: fold(name.split(" ").at(-1)), people }), called: (h) => (people && WHO.test(h)) || [...stems(h)].some((w) => (own.has(w) || head.has(w)) && !dull.has(w)), ...more }); };
  for (const g of groups) if (g.key != null) add(g.id, g.one, g.heads[g.key].h, g.heads[g.key].vs, { g });
  for (const [id, def] of Object.entries(ont?.kinds ?? {})) if (def.own && def.keyProp !== "entry" && !groups.some((g) => g.id === id) && ont.things(id).length) add(id, def.name, def.keyProp, ont.things(id).map((x) => String(x[def.keyProp])));
  return out;
}
/** Which of them a column names, or null: nearly every value under it is one of theirs, or its heading says so and most are. */
function linkFor(c, i, g, targets) {
  if (c.type !== "text" && c.type !== "choices") return null; if (c.made || NOTE.test(words(c.h)) || !c.vs.length) return null;
  const distinct = [...new Map(c.vs.map((v) => [fold(v), v])).values()], small = distinct.every((v) => /^\d{1,3}$/.test(v) || v.length < 3), h = words(c.h);
  let best = null;
  for (const t of targets) {
    if (t.g === g || t.to === g.id || (i === g.key && t.own && (t.size < g.rows.length || t.g?.linked?.has(g.id)))) continue;
    const called = t.called(h), hits = distinct.filter((v) => t.find(v, called)).length, share = hits / distinct.length; if (!hits) continue;
    if (!(called ? share >= 0.3 : !small && hits > 1 && share >= 0.75)) continue;
    const score = share + (called ? 0.5 : 0) + (t.own ? 0 : 0.6); if (!best || score > best.score) best = { ...t, score, share, called };
  }
  return best;
}
/**
 * The first sales, or another list of theirs, comes in after a list that names what is on it: joined to it now, by the same rule as when both come together.
 * Only to a kind that had nothing in it before (was: how many of each there were), so a link they took off stays off.
 */
export function linkAgain(setup, ont, was) {
  const targets = targetsOf([], ont).filter((t) => !was[t.to]); if (!targets.length || !setup?.pile) return setup;
  const kinds = { ...setup.kinds }; let did = false;
  for (const [id, x] of Object.entries(setup.pile)) {
    const spec = Object.hasOwn(kinds, id) ? kinds[id] : null, rows = Array.isArray(setup.entered?.[id]) ? setup.entered[id] : []; if (!spec || !rows.length) continue;
    const links = [...(spec.links ?? [])], properties = { ...spec.properties };
    for (const c of x.cols ?? []) {
      const f = properties[c.p]; if (f?.type !== "text" || links.length >= MAX_OWN_LINKS || links.some((l) => l.by === c.p)) continue;
      const col = { h: c.heading, p: c.p, type: "text", vs: rows.map((r) => r?.[c.p]).filter((v) => typeof v === "string" && v) }, l = linkFor(col, c.p === spec.key ? 0 : -1, { id, key: 0, rows }, targets.filter((t) => t.to !== id && !kinds[t.to]?.links?.some((x) => x.to === id))); if (!l) continue;
      links.push({ by: c.p, to: l.to, says: linkSaid({ ...col, link: l }), back: "is on" }); const { choices: _, ...open } = f; properties[c.p] = open;
    }
    if (links.length > (spec.links ?? []).length) { kinds[id] = { ...spec, properties, links }; did = true; }
  }
  return did ? { ...setup, kinds } : setup;
}
/** How many customers, suppliers and items stand on a map, and things of each kind of their own. */
export const namedOn = (ont) => Object.fromEntries(["customer", "supplier", "item", ...Object.keys(ont?.kinds ?? {}).filter((k) => ont.kinds[k].own)].map((k) => [k, ont ? ont.things(k).length : 0]));
const usedId = (id) => Object.hasOwn(THINGS, id) || Object.hasOwn(INTERFACES, id) || id in {};
/** The word a log is called by, at the end of its name. */
const LOG_WORD = /(?: (?:log|logs|history|schedule|board|tracker|tracking|calendar|diary|journal|planner|plan|sheet|list|book))+ $/, COUNTED = /^(.*\b(?:tests?|inspections?|repairs?|calls?|visits?|deliver(?:y|ies)|returns?|orders?|shipments?|loans?|claims?|tickets?|jobs?|complaints?|installs?))\s+(?:log|logs|history|tracker|tracking|board|book)$/i;
/** Whether the lines of a list with no name for each are each a thing apart: what was lent goes out many times, and each time is one loan. */
const apart = (g) => { const def = { keyProp: null, fields: Object.fromEntries(g.heads.filter((c) => !c.made).map((c) => [words(c.h).replace(/ /g, "_"), { type: c.type === "date" ? "date" : "text" }])) }; if (lends(def)) return true; const ids = g.heads.map((c, i) => [c, i]).filter(([c]) => !c.made && c.type === "text").slice(0, 2).map(([, i]) => i), said = g.rows.map((r) => ids.map((i) => fold(String(r.v[i] ?? ""))).join("|")); return ids.length > 0 && new Set(said).size === said.length; };
function callThem(groups, ont) {
  const taken = new Set(Object.keys(ont?.kinds ?? {}).filter((k) => ont.kinds[k].own));
  for (const g of groups) {
    if (g.had) { g.id = g.had.id; g.one = g.had.name; g.many = g.had.plural; taken.add(g.id); continue; }
    const head = g.key != null ? words(g.heads[g.key].h).replace(/\b(?:name|number|id|code|tag)\b/g, "").trim() : "", pair = g.heads.filter((c) => !c.made).slice(0, 2).map((c) => words(c.h)).join(" and "), noun = (g.names.over && /\p{L}{3}/u.test(head) ? nounOf(head) : null) ?? g.names.noun ?? nounOf(head || pair || partsOf(g.tables[0].file).base || "List") ?? { one: "Line", many: "Lines", log: true };
    // a job board whose lines are each named by their job is a list of jobs
    if (noun.log && g.key != null && head && single(head).length > 2 && ` ${partsOf(g.tables[0].tab ?? "").base || partsOf(g.tables[0].file).base} `.toLowerCase().replace(LOG_WORD, " ").endsWith(` ${single(head)} `) && !g.had) Object.assign(noun, nounOf(head) ?? {});
    // "Bench test log" with a number on each line is a list of bench tests, though its tab says only "Bench"
    else if (g.key != null) { const m = COUNTED.exec(partsOf(g.tables[0].file).base); if (m && g.tables.length === 1 && (noun.log || (fold(m[1]) !== fold(noun.one) && fold(m[1]).startsWith(`${fold(noun.one)} `)))) Object.assign(noun, { each: undefined }, nounOf(m[1]) ?? {}); }
    let one = noun.each ?? noun.one, { many } = noun; const grid = g.tables[0].table.way === "boxes"; g.made = g.key == null;
    // "parts shelf count": its rows are the parts, each under its own name
    const counted = /^(.*?) ?\b(?:count|inventory|stock)(?: lines?)?$/i.exec(noun.one), rowsAre = g.key != null && counted && /\p{L}{3}/u.test(head) && !/^(?:item|sku|product|description|what|entry|line)s?$/.test(head) ? nounOf(head) : null;
    if (rowsAre && !rowsAre.log) { one = rowsAre.one; many = rowsAre.many; }
    // a thing that goes out and comes back is on a line for each time it did, and so is anything kept by the day: "Weight log lines", and never weight lines
    const file = nounOf(partsOf(g.tables[0].file).base || "List"), about = g.heads.some((c) => c.type === "date" && !c.made), repeats = g.made && !noun.log && !g.board && !noun.each && !noun.signed && !apart(g);
    if (repeats && file?.signed) { one = file.one; many = file.many; }
    else if (repeats && /^(?:.* )?(?:tests?|inspections?|repairs?|calls?|visits?|deliver(?:y|ies)|returns?|shipments?|loans?|claims?|tickets?|complaints?|installs?|checks?|firings?|pours?|comebacks?|runs?|readings?|pickups?)$/i.test(noun.many)) { one = noun.one; many = noun.many; }
    else if (repeats && about && !/\b(?:orders?|jobs?|hours?|prices?|pricing|invoices?|bills?|schedules?|counts?|inventory)$/i.test(noun.many) && single(noun.one) === noun.one && noun.one !== noun.many) { one = `${noun.one} log line`; many = `${noun.one} log lines`; }
    // with no name of its own on a line, each is its thing where no two lines say the same one, or where each line is one time it was lent; else it is a line about it
    else if (repeats) { one = `${one} line`; many = `${noun.one} lines`; }
    // a sheet of jobs is their Jobs; a word for what Hubris reads from a file of its own (Orders) stays that file's
    if (usedId(ownId(one))) { if (many === one) { many = `${many} list lines`; one = `${one} list line`; } else { many = `${many} on your list`; one = `${one} on your list`; } } if (grid && !/line/.test(one)) one = `${one} line`;
    one = one.slice(0, 40).trim(); many = many.slice(0, 40).trim(); let id = ownId(one);
    // two lists by one name: the tab, or the file, says which
    for (const more of [g.tables[0].tab, partsOf(g.tables[0].file).base, ...Array.from({ length: 30 }, (_, k) => String(k + 2))]) { if (id && !taken.has(id) && !usedId(id)) break; if (!more || fold(one).includes(fold(more))) continue; const x = `${(noun.one).slice(0, 24)}, ${more}`.slice(0, 40); one = x; many = x; id = ownId(x); }
    Object.assign(g, { id, one, many }); taken.add(id);
  }
}
/** A property's own name, kept to what the map can hold. */
function propFor(h, g, used) {
  const w = oneLine(h).replace(/#/g, " number ").replace(/%/g, " percent ").replace(/\bno\.(?=\s|$)/gi, "number"), short = w.replace(/\([^)]*\)/g, " "), base = kindId(kindId(short) && /\p{L}/u.test(short) ? short : w).replace(/^k_(?=\d)/, "in_") || "column";
  let p = ["day", "by", "line", "sheet"].includes(base) || base in {} ? `${kindId(g.one).replace(/_line$/, "").slice(0, 26).replace(/_+$/, "")}_${base}` : base;
  if (used.has(p) && /\(/.test(w)) p = kindId(w); for (let k = 2; used.has(p) || p === "entry"; k += 1) p = `${base.slice(0, 36)}_${k}`;
  used.add(p); return p;
}

function finish(groups, { ont, files }) {
  callThem(groups, ont);
  for (const g of groups) g.made = g.key == null;
  const targets = targetsOf(groups, ont);
  // the longest lists first, so that of two that name each other the shorter links to the longer
  for (const g of groups) { g.linked = new Set(); let links = 0; g.heads.forEach((c, i) => { const l = links < MAX_OWN_LINKS ? linkFor(c, i, g, targets) : null; if (!l) return; c.link = l; links += 1; g.linked.add(l.to); }); }
  return groups.map((g) => kindOf(g, files)).filter(Boolean);
}
/** What joins the two is the word its column says ("for", "bolt"), or, where that is only the other's own name, that it names it. */
const linkSaid = (c) => { const w = words(c.h).replace(/#/g, " number").replace(/[^\p{L}\p{N}' /-]+/gu, " ").replace(/\s+/g, " ").trim(), own = [c.link.name, c.link.to].map((x) => single(words(String(x ?? "").replace(/_/g, " ")))); return !w || /^(?:who|whose|what|which|where|when)\b/i.test(w) || own.some((x) => x && (single(w).includes(x) || x.includes(single(w)))) ? "names" : w.slice(0, 40); };
/** A job with no number goes by what it is and who it is for. */
function jobBy(about) {
  const who = about.find((c) => !c.made && NAMES.customer.test(words(c.h))), what = about.find((c) => c !== who && !c.made && /^(?:job|what|piece|item|product|order|work|description|name)\b/.test(words(c.h))) ?? about.find((c) => c !== who && !c.made && !NOTE.test(words(c.h)) && !WHO.test(words(c.h)));
  return [what, who].filter(Boolean).length ? [what, who].filter(Boolean) : about.slice(0, 1);
}
function kindOf(g, files) {
  const used = new Set(), notes = [...g.notes], heads = g.heads.map((c, i) => ({ ...c, i })).filter((c) => c.vs.length || c.yes || !c.made);
  if (heads.length > MAX_OWN_PROPERTIES - 1) notes.push(`Only the first ${MAX_OWN_PROPERTIES - 1} columns are kept: ${n(heads.length - MAX_OWN_PROPERTIES + 1)} more are left out.`);
  const cols = heads.slice(0, MAX_OWN_PROPERTIES - 1).map((c) => ({ ...c, p: g.had?.cols.find((x) => x.heading === fold(c.h))?.p ?? propFor(c.h, g, used) })); for (const c of cols) used.add(c.p);
  const properties = {}, links = [];
  if (g.made) properties.entry = { type: "text", means: "what the line is about, and when" };
  for (const c of cols) {
    // "Pcs" down a plain list is how many, where nothing beside it is priced by the piece or the box; a model's year is no money either (lib/access.js needsOf)
    if (c.type === "number" && !c.unit && ((BARE.test(words(c.h)) && !heads.some((o) => o.i !== c.i && o.type === "number" && PER.test(words(o.h))) && c.vs.every((v) => WHOLE.test(v))) || (/^(?:model )?(?:year|yr)$/.test(words(c.h)) && c.vs.every((v) => /^(?:19|20)\d\d$/.test(oneLine(v)))))) c.says = "count";
    const money = c.type !== "number" && c.vs.some((v) => /\p{Sc}/u.test(v)), f = { type: c.type === "choices" ? "text" : c.type, means: `its ${said(c.p)}${money ? " ($)" : ""}`, ...(c.type === "number" && c.unit && !((PER.test(words(c.h)) || PER.test(fold(oneLine(c.h)))) && !/[$%]/.test(c.unit)) ? { unit: String(c.unit).slice(0, 20) } : c.says ? { unit: c.says } : {}) };
    if (c.type === "choices" && !c.link) f.choices = c.choices; properties[c.p] = f;
    if (c.link) { links.push({ by: c.p, to: c.link.to, says: linkSaid(c), back: "is on" }); const distinct = [...new Set(c.vs)], lost = distinct.filter((v) => !c.link.find(v, c.link.called)), near = distinct.filter((v) => c.link.find(v, c.link.called)?.as === "near"); if (near.length) notes.push(`${c.h}: ${andList(near.slice(0, 3).map((v) => `"${v}" is read as ${c.link.find(v, c.link.called).v}`))}${near.length > 3 ? `, and ${n(near.length - 3)} more like it` : ""}.`); if (lost.length) notes.push(`${c.h}: ${some(lost)} ${lost.length === 1 ? "isn't" : "aren't"} on your list of ${c.link.own ? c.link.name.toLowerCase() + "s" : `${c.link.to}s`}, so ${lost.length === 1 ? "it is" : "they are"} kept as written.`); }
  }
  // ── its lines ──
  const about = cols.filter((c) => c.type === "text" || c.type === "choices"), sides = g.tables[0].table.way === "boxes", lead = sides ? cols.filter((c) => !["Price", "Amount", "What it says"].includes(c.h) && !c.yes) : g.board ? jobBy(about) : [about.find((c) => c.link?.own && !WHO.test(words(c.h))) ?? about.find((c) => !c.made && !NOTE.test(words(c.h)) && !WHO.test(words(c.h))) ?? about[0] ?? cols[0], cols.find((c) => c.type === "date"), g.tabAt != null && !cols.some((c) => c.type === "date") ? cols.find((c) => c.i === g.tabAt) : null].filter(Boolean);
  const seen = new Map(), rows = [], bad = new Map(), wait = new Map(); let nameless = 0, twice = 0, over = [];
  const key = cols.find((c) => c.i === g.key), ways = (c, r) => files.get(`${g.at}|${r.t.file}`)?.way ?? null;
  for (const r of g.rows) {
    const row = {}, wrote = {}, unread = [];   // the boxes that say something and are left empty: none of them is an empty box (lib/pile_keep.js)
    for (const c of cols) {
      const raw = r.v[c.i] ?? "", v = oneLine(raw); if (r.unsure?.has(c.i)) { unread.push(c.p); continue; } // "n/a" under an invoice number says there is to be none, where an empty box says nothing
      if (!v || (blank(v) && c !== key && !((c.type === "text" || c.type === "choices") && /\p{L}/u.test(v) && INVOICED.test(words(c.h))))) continue;
      if (c.type === "text" || c.type === "choices") { const link = c.link?.find(v, c.link.called), t = link ? link.v : c === key || c.link ? v.slice(0, 300) : String(raw).split(/[\n\u2028]+/).map(oneLine).filter(Boolean).join(c === key ? " " : "\n"); row[c.p] = c.choices ? c.choices.find((x) => fold(x) === fold(t)) ?? t : t; continue; }
      const way = c.type === "date" && SL.test(v) ? ways(c, r) : null; if (way === "?" && eitherWay([v])) { wait.set(c.h, (wait.get(c.h) ?? 0) + 1); unread.push(c.p); wrote[c.p] = v; continue; }
      const got = readCell(raw, "x", "v", DAY.x(c.type, c.unit), way === "?" ? dayFirst([v]) : way); if (got.say) { const x = bad.get(c) ?? []; x.push([v, r.line]); bad.set(c, x); unread.push(c.p); wrote[c.p] = v; } else if (!got.empty) { row[c.p] = got.v; const at = c.type === "date" ? stampOf(got.v, v) : null; if (at) wrote[c.p] = at; }   // "4/9/26 7:40 PM": the day, and its time beside it
    }
    let name = key ? row[key.p] : lead.map((c) => { const v = row[c.p]; return v == null ? oneLine(r.v[c.i]) : c.type === "date" ? dayLong(v) : String(v); }).filter(Boolean).join(", ").slice(0, 200);
    if (!name) { nameless += 1; name = `No ${key ? key.h.toLowerCase() : "name"}, line ${r.line}`; }
    const k = fold(name), was = seen.get(k), called = name;   // what the sheet itself calls it, before a second of that name is told from the first
    if (was) { if (key && !g.tabs && JSON.stringify([was.row, was.wrote]) === JSON.stringify([row, wrote])) { twice += 1; continue; } was.n += 1; if (key) over.push(name); name = `${name} (${was.n})`; seen.set(fold(name), { n: 1, row, wrote }); } else seen.set(k, { n: 1, row: { ...row }, wrote });
    row[key ? key.p : "entry"] = name; rows.push({ row, ...(unread.length ? { unread } : {}), ...(Object.keys(wrote).length ? { wrote } : {}), called, from: { id: r.t.id, file: r.t.file, tab: r.tab, line: r.line } });
  }
  if (!rows.length) return null;
  for (const c of cols) if (c.type !== "date" && yearless(c.vs)) notes.push(`${c.h}: no year is written, so these days are kept as they are written.`);
  for (const t of g.tables) if (t.table.unheaded) notes.push(`${calledOf(t)} has no headings, so its columns go by their letters.`);
  const lone = g.tables.flatMap((t) => (t.table.unsure ?? []).map((r) => r.words)).filter(Boolean); if (lone.length) notes.push(`${some(lone)} ${lone.length === 1 ? "stands on a line by itself, and is" : "stand on lines by themselves, and are"} kept as ${lone.length === 1 ? "one" : "some"} of them.`);
  for (const [c, xs] of bad) notes.push(`${c.h}: ${some([...new Set(xs.map(([v]) => v))])} ${xs.length === 1 ? "isn't" : "aren't"} ${c.type === "date" ? "a day" : c.type === "number" ? "a number" : "a yes or a no"}, so ${xs.length === 1 ? `it is left empty on line ${n(xs[0][1])}` : `${n(xs.length)} boxes are left empty`}.`);
  for (const [h, c] of wait) notes.push(`${h}: ${count(c, "day")} could be read two ways and ${c === 1 ? "stays" : "stay"} empty until you say.`);
  if (nameless) notes.push(`${count(nameless, "line")} ${nameless === 1 ? "has" : "have"} no ${key ? key.h.toLowerCase() : "name"}, and ${nameless === 1 ? "is" : "are"} kept by line number.`);
  if (twice) notes.push(`${count(twice, "line")} ${twice === 1 ? "is" : "are"} on it twice, word for word, and kept once.`);
  if (over.length) notes.push(`${some([...new Set(over)])} ${new Set(over).size === 1 ? "is" : "are"} on more than one line. Each line is kept.`);
  for (const t of g.tables) { const ls = (t.table.left ?? []).filter((x) => ["note", "page", "setting"].includes(x.sort)).map((x) => x.say.replace(/^.*?: /, "")), margin = t.loose.map((r) => r.cells.filter(Boolean).join(", ")); const over = t.table.above.flatMap((r) => r.cells.map((c, i) => [oneLine(c), i])).filter(([x, i]) => x && (x !== t.title || i > 1) && (i > 1 || x === t.over || !g.shop.has(fold(x)))).map(([x]) => x); if (over.length) notes.push(`Above the headings of ${calledOf(t)}: ${some(over)}.`); if (ls.length || margin.length) notes.push(`Notes on ${calledOf(t)} that stand on no line: ${some([...ls, ...margin])}.`); const tot = (t.table.left ?? []).filter((x) => x.sort === "total").length; if (tot) notes.push(`${count(tot, "total")} on ${calledOf(t)} ${tot === 1 ? "is" : "are"} left out, since the lines add up to ${tot === 1 ? "it" : "them"}.`); }
  const from = [...new Set(g.tables.map((t) => t.file))], spec = { name: g.one, plural: g.many, means: `Each line of ${andList(from.slice(0, 3))}${from.length > 3 ? ` and ${n(from.length - 3)} more` : ""}`.slice(0, 300), key: g.made ? "entry" : key.p, title: g.made ? "entry" : key.p, properties, order: Object.keys(properties), ...(links.length ? { links } : {}) };
  return { id: g.id, spec, rows, notes, ids: g.tables.map((t) => t.id), noun: fold(g.names.noun?.one ?? ""), by: key ? fold(key.h) : null, cols: cols.map((c) => ({ heading: fold(c.h), said: c.h, p: c.p })), heads: g.heads.map((c) => fold(c.h)),
    // "green = picked up" above the headings: what a color on this list says of a line (lib/sheet_gaps.js)
    ...(colorSaysOver(g.tables.flatMap((t) => [...t.table.above, ...t.loose].flatMap((r) => r.cells.filter(Boolean).map(oneLine)))) ? { color_over: true } : {}) };
}
