/**
 * What a piece of software written by the owner's Claude declares (docs/build/BUILDER.md, section 2). The server holds every call its code
 * makes to this, so nothing here is taken on trust: an unknown field is refused, and so is one that names something not there.
 *
 *   checkManifest(raw, { map, others, hide_money, spoken: the owner's own words, so a short one of theirs is a name })
 *                                             { manifest } tidied, or { say: [what to fix] }. map: lib/ontology.js ontologyOf; others: the
 *                                           manifests of this business's other pieces, by id
 *   builtKinds(manifests)                   { [kind]: def } in the map's own shape, so lib/access.js needsOf reads them too
 *   moneyIn(manifest, map, others)          { needs: ["costs", "prices"], props: ["order.total_usd"], kept: ["rental.fee"] } what in it is a cost or a
 *                                           price from the books, and the money that was only ever typed in, which the owner says who sees
 *   unitIs(id, property)                    "money", "no", or "unsure": the owner is asked, and until they answer it is money
 *   shapeOf(map, manifests)                 the map's kinds and the built ones, with hides(seat, kind, prop, entry): is it held back from this person
 *   copies(manifest, map, others)           [words]: where a price from the books could be written into money somebody without prices sees
 *   carried(manifest, map, others)          Map { mark => { of, by } }: money that could stand in what this piece shows or writes, words included, and
 *                                           where from. by: the piece it came through, or null when this one reads it itself. A mark names the field and
 *                                           what somebody must see to read it: "costs:item.last_cost_usd", "prices:order.total_usd", and for money typed in
 *                                           that the owner keeps from a role, "role:sales:rental.fee"
 *   kindMarks(manifests, map)               { [kind]: [marks] }: what every kind these pieces may change, in any way at all, could hold from then on. Kept
 *                                           for good when a piece goes on (built_kinds), so taking it out again opens nothing
 *   barred(manifest, seat, map, others)     [what of it this person may not see]: any, and the piece is closed to them until the owner opens it
 *   mayOpen(manifest, seat, map, others, me)    null, or why this person may not. Asked at every open and every call. A manifest handed to these carries
 *                                           what is kept beside it: hide_money, marks (kindMarks, of all that was ever on) and let_in (whom the owner opened
 *                                           it to, and for which marks)
 *   closedTo(manifest, people, map, others) for the owner: whom it is closed to by itself, whom they opened it to, and why, in words
 *   mayDo(manifest, seat, op, kind, props)  null, or why not
 *   saidOf(manifest, map, others)           what it reads, what it can change and who can open it, in plain words, for the owner to read
 *   standsIn(manifest, map), missingFrom(manifest, map, before, others)    what it reads that is no longer there
 *
 * Pure: no clock, no storage, no network.
 */
import { fold } from "../ontology.js";
import { spelled } from "../spelled.js";
import { GIVEN, ROLES, needsOf } from "../access.js";
import { checkKind } from "../ontology.js";
import { CURRENCY, saysMoney } from "./figures.js";
import { checkReminders } from "./remind.js";
import { checkRules, ruleSaid } from "./rules.js";
import { sourcesOf } from "./sources.js";
import { mid, plainName, saysOnlyItself } from "./words.js";

export const FILES = ["manifest.json", "index.html", "style.css", "app.js", "checks.js", "answers.json"];
export const MAX_FILES = 200_000;
export const DOES = ["add", "edit", "remove"];
export const OPS = ["=", "!=", "<", "<=", ">", ">=", "in", "contains", "empty", "filled"];
export const TYPES = ["text", "number", "date", "time", "yes/no"];
const TOP = ["name", "does", "adds", "reads", "changes", "open_to", "rules", "today", "reminders", "not", "checks", "looks"], KIND = ["id", "name", "plural", "means", "key", "title", "properties", "links", "sheet", "signs"], PROP = ["type", "means", "unit", "choices", "renamed", "numbered"];
const ID = /^[a-z][a-z0-9_]{0,39}$/;
/** Every check of a piece by name: those on an empty copy, and the looks, which run over what is really entered. */
export const checksOf = (m) => [...m.checks, ...(m.looks ?? [])];
/** Names every row has already, and what to call a property instead. */
export const KEPT = { by: "made_by", day: "due", key: "code", linked: "goes_with", as_written: "notes" };
const KEPT_SAID = "by, who entered it; day, the day it was entered; key, which one it is; linked, what it goes with; as_written, words of a sheet that couldn't be read";
/** Words the owner's own lists keep for themselves and a piece may use: they are checked under another name, and put back. */
const LET = { line: "own_line", sheet: "own_sheet" };
const NAME = (r) => ROLES[r].name;
const isObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x), own = (o, k) => typeof k === "string" && Object.hasOwn(o ?? {}, k);
const list = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0] ?? "");
export const inWords = (p) => spelled(String(p).replace(/_usd$/, "").replace(/_pct$/, " percent"));
/** What a property of a kind software keeps is called when we speak of it: its id is their Claude's word, and an owner never sees one. Of the files' own kinds, its name. */
const PLAIN = new Set("fee fees wage wages pay rate rates freight margin markup deposit discount commission charge charges rent salary bonus tip toll duty note words says".split(" "));
export const called = (def, p) => {
  const properties = def?.properties ?? def?.fields; if (!(def?.built || def?.properties) || !own(properties, p) || (PLAIN.has(p) && !def.sheet?.[p])) return inWords(p);
  return mid(plainName({ ...def, properties }, p));
};
/** "the last cost", and "what it says" in quotes, where that is all there is to call it. */
export const the = (x) => (/^(?:what|which|who|whose|how|when|where|why|whether|is|if)\b/i.test(x) ? `"${x}"` : `the ${x}`);
/** A number Hubricon gives: "its number" where it goes by the thing's own name, or a job would be given its job. */
export const numberName = (def, p) => { const w = called(def, p); return w.toLowerCase() === String(def.name).toLowerCase() ? "number" : w; };
export const theOne = (def, p) => the(called(def, p));
/** The fee and freight; "what it says" and the fee. */
const theAll = (xs) => (xs.some((x) => the(x)[0] === '"') ? list(xs.map(the)) : `the ${list(xs)}`), up = (s) => s.replace(/^"?[a-z]/, (x) => x.toUpperCase());

/** Money in what a piece keeps is a number whose unit is a currency. A note about an invoice isn't a price. */
const MONEY = new RegExp(`${CURRENCY}|\\b(money|cash|currency)\\b`, "iu");
/** What is no thing to count, and may be money said without its currency. A cube, a place and a pallet are things. */
const VAGUE = /^(?:per|k|each|credits?|amounts?|totals?|value|worth|balance|rate|thousands?|millions?|numbers?|figures?|n\/?a|none|[^\p{L}%°]*$)(?!\p{L})/iu;
/** What makes a number that says it is a count, or a percent, one to ask the owner about: a wage counted in pieces is still a wage. */
const SPEAKS = /cost|price|wage|salar|markup|profit|margin|discount|commission|(?<![a-z])(?:pay|paid|pays|payment|fee|fees|spend|spent|budget|charge|charges|charged|earns?|earned)(?![a-z])/i;
/** The word that makes a number ask whether it is money, and not its unit: "price" in "the floor one price covers", counted in sq ft. null: the unit doesn't say what it counts. */
export const askedFor = (id, f) => new RegExp(`[\\w'-]*(?:${SPEAKS.source})[\\w'-]*`, "i").exec(`${String(id).replace(/_/g, " ")} ${String(f.unit ?? "").trim()} ${f.means ?? ""}`)?.[0].trim() ?? null;
export function unitIs(id, f) {
  const unit = String(f.unit ?? "").trim(), means = `${String(id).replace(/_/g, " ")} ${unit} ${f.means ?? ""}`;
  if (MONEY.test(unit)) return "money";
  if (SPEAKS.test(means)) return "unsure";
  return !VAGUE.test(unit) || /\bhow (?:many|long|far|heavy|wide|tall|deep|full)\b|\b(?:number|count) of\b/i.test(f.means ?? "") ? "no" : "unsure";
}
/** asks: nobody could tell, so the owner is asked (checkManifest). plain: they said it isn't. */
const byUnit = (f) => f?.type === "number" && !f.plain && (f.asks === true || MONEY.test(f.unit ?? ""));
/**
 * cash: a sheet brought money into it, whatever its type says (built_kinds "cash:rate"; asKept puts it on). true: the owner was asked at Turn it on, and
 * hide_money says who sees it. "new": nobody was asked yet, and "hide": they said to hide it on a piece that is on; both are kept from whoever may not
 * see costs and prices. "show": they said it is no money to hide. Those speak of the whole of a property, whose heading on the sheet said it was money. Where only some boxes
 * said so, only those are hidden: cashc speaks of them, and cashw of the words of a sheet that stand beside an empty box (inBoxes, below).
 */
export const isMoney = (f) => byUnit(f) || Boolean(f?.cash && f.cash !== "show");
const APART = ["new", "hide"], ticked = (f) => isMoney(f) && !APART.includes(f.cash), seesAll = (seat) => seat.role === "owner" || Boolean(seat.costs && seat.prices);

/**
 * Money in some boxes of a property that is otherwise words, counts or anything else. A mark on the entry says which value it was, by "cashc", the
 * property, the sheet it came with (a time, and so in order) and what the box held: what somebody writes over it is theirs, and hidden no more, and one
 * put back is hidden again. On the kind stand the same marks without the value. What the owner says of them is kept on the property: { to, ok, at }: shown
 * up to the sheet `to`, and those in `ok`; asked about up to `at`.
 * cashm is what the owner said of all that the software's own code writes there, whenever it does. copied is what they said of the copies there by
 * themselves, and hid when they last hid any of it.
 */
const heldAs = (v) => { let h = 0x811c9dc5; for (const c of typeof v === "number" ? String(v) : String(v).trim()) { h ^= c.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); };
export const inBoxes = (way, p, tag, v) => `${way}:${p}:${tag}:${heldAs(v)}`;
/** The sheet that brought the money this box holds now, or null where it holds none. */
const broughtBy = (entry, way, p, v) => { if (v == null || !entry?.books) return null; const its = entry.books.filter((m) => m.startsWith(`${way}:${p}:`)); if (!its.length) return null; const end = heldAs(v); return its.map((m) => m.split(":")).filter((m) => m[3] === end).map((m) => m[2]).sort().at(-1) ?? null; };
export const marked = (entry, way, p, v) => broughtBy(entry, way, p, v) != null;
/** The sheet whose money stands in this box now, or null. */
export const tagOf = (entry, p) => broughtBy(entry, "cashc", p, entry?.row?.[p]);
const lets = (said, tag) => Boolean(said?.to && tag <= said.to) || Boolean(said?.ok?.includes(tag));
/** The last sheet whose money in some boxes of this property is hidden as things stand: what is copied into another box of it goes by the same answer. */
export const hiddenTag = (f) => (f?.cashc?.tags ?? []).filter((t) => !lets(f.cashc, t)).at(-1) ?? null;
/**
 * Where a value came from, kept beside it (`books`) each time one is written, whatever is hidden just then (bridge.js veil). Who may read it is decided when
 * it is read (box, below), from what the owner says then, so Show, Hide and the one question act on all that stands, and on its history.
 *   by:<property>:<value>:t             a person typed or picked it there, or a sheet of theirs brought it
 *   by:<property>:<value>:b<when>       its code wrote it for somebody who was shown none of the money that was hidden then, so none of that is in it
 *   by:<property>:<value>:c<from>:<when>  it repeats money. from: "load.fee", or "load.note@<sheet>" for what a sheet brought into some boxes, "|" between
 *   by:<property>:<value>:n<from>       its code wrote it beside that money
 *   by:<property>:<value>:s<source>     its code said again, whole, what stood in a box beside it: "load.bay", how that came there, and what money it was near
 * One with none of these is its code's own, and so is what was saved before any of this was kept.
 */
export const noteOf = (p, v, what) => `by:${p}:${heldAs(v)}:${what}`;
const FROM_MOST = 12, NOTES_MOST = 200;
/** One more note on an entry that has these, as [mark], or []. Nothing kept beside it is ever lost, so a box written over all day stops there: from then on money is noted for the whole box, whatever stands in it, and the rest not at all. */
export const noteIn = (had, p, v, what) => { const one = noteOf(p, v, what), its = had.filter((m) => m.startsWith(`by:${p}:`)); return its.some((m) => m === one || (what[0] === "c" && m.startsWith(`${one.slice(0, one.lastIndexOf(":"))}:`))) ? [] : its.length < NOTES_MOST ? [one] : "cn".includes(what[0]) && !its.includes(`by:${p}:*:${what.split(":")[0]}`) ? [`by:${p}:*:${what.split(":")[0]}`] : []; };
/** "*": more kinds of money than are worth naming, so any there is. */
export const fromSaid = (os) => { const all = [...new Set(os)].sort(); return all.length > FROM_MOST || all.includes("*") ? "*" : all.join("|"); };
const fromIn = (x) => (x ? x.split("|") : []);
/** typed: "t", or "b" and when, as in the notes. */
export const sourceSaid = ({ k, p, typed = "", c = [], n = [] }) => `${k}.${p}~${typed}~${c.length ? fromSaid(c) : ""}~${n.length ? fromSaid(n) : ""}`;
/** What is kept of the value that stands in this box: { t, b: [when], c: [from], n: [from], s: [source], copies: [{ of: [from], at }] }, or null. */
export function notedOf(entry, p, v = entry?.row?.[p]) {
  if (v == null || !entry?.books) return null; const start = `by:${p}:`; let its = null; for (const m of entry.books) if (m.startsWith(start)) (its ??= []).push(m); if (!its) return null;
  const end = heldAs(v), it = { t: false, b: [], c: [], n: [], s: [], copies: [] }; let any = false;
  for (const m of its) {
    const [, , h, x, when = ALWAYS] = m.split(":"); if (h !== end && h !== "*") continue; any = true;
    if (x === "t") it.t = true; else if (x[0] === "b" || x[0] === "s") it[x[0]].push(x.slice(1)); else { const of = fromIn(x.slice(1)); it[x[0]].push(...of); if (x[0] === "c") it.copies.push({ of, at: when }); }
  }
  return any ? it : null;
}
/** Whether what stands in a property is its code's to write and the owner's to tick: numbers and words, and no name, choice, link or number of ours. */
export const byCode = (def, p, f = (def.fields ?? def.properties)[p]) => Boolean(f) && ["number", "text"].includes(f.type) && p !== (def.keyProp ?? def.key) && !f.numbered && !f.choices && !own(def.links ?? {}, p) && !isMoney(f);
/** What the owner said of what the code writes there: "show", "hide", or null where they weren't asked. */
export const saidMade = (f) => (!f?.cashm?.at ? null : f.cashm.to === ALWAYS ? "show" : "hide");
/**
 * What goes on an entry whose hidden box was written over: it stays hidden, whatever stands there now, until the owner says otherwise or somebody who sees
 * it empties the box. sheet: a spreadsheet said it, whose words are read for money by themselves, so there only a figure stays hidden.
 */
export const stillMoney = (e, row, { sheet = false } = {}) => [...new Set((e.books ?? []).filter((m) => m.startsWith("cashc:")).map((m) => m.split(":")[1]))].flatMap((p) => { const v = row[p], tag = broughtBy(e, "cashc", p, e.row[p]); return tag && v != null && v !== e.row[p] && (!sheet || /\d/.test(String(v))) ? [inBoxes("cashc", p, tag, v)] : []; });

/** Said with a dollar sign: any other money is said with its own unit. */
export const inDollars = (f) => /\$|\b(?:usd|us dollars?|dollars?)\b/i.test(f?.unit ?? "") && !/\b[a-z]{1,2}\$|\b(?:cad|aud|nzd|mxn|sgd|hkd)\b|canadian|australian/i.test(f?.unit ?? "");
/** Who entered a thing, and the day. */
export const STAMPS = { by: { type: "text", means: "who entered it" }, day: { type: "date", means: "the day it was entered" } };
/** What a sign-off puts on a thing, to read like anything else: who, and when. */
export const signFields = (def) => Object.fromEntries(Object.entries(def?.signs ?? {}).flatMap(([s, x]) => [[`${s}_by`, { type: "text", means: `who said ${x.means}` }], [`${s}_at`, { type: "time", means: `when it was said that ${x.means}` }]]));

/** What a reminder and Today call a thing: the property its manifest names as its title, where that is filled in, and otherwise what it goes by. */
export const titleOf = (def, e) => { const t = def?.title && e.row?.[def.title]; return typeof t === "string" && t.trim() ? t : e.name; };
/** sees: the roles that see the money typed into it, which are those its piece is open to, less the ones the owner said not (hide_money). */
export function builtKinds(manifests) {
  const out = {};
  for (const m of manifests) for (const k of m.adds) out[k.id] = { own: true, built: true, name: k.name, plural: k.plural, means: k.means, keyProp: k.key, titleProp: k.key, ...(k.title && !k.properties[k.title]?.cash ? { title: k.title } : {}), fields: k.properties, links: k.links, sheet: k.sheet, signs: k.signs ?? {}, sees: (m.open_to ?? []).filter((r) => !m.hide_money?.includes(r)), shy: m.hide_money ?? [], books: [] };
  return out;
}
/** What of the owner's own files a manifest reads that is a cost or a price: { needs, props, marks }. A kind that is nothing but that has a mark for each part of it. */
const fromBooks = (m, map) => {
  const needs = new Set(), props = [], marks = new Set();
  for (const [k, ps] of Object.entries(m.reads ?? {})) {
    if (!own(map.kinds, k)) continue;
    const whole = needsOf(k, null, map); whole.forEach((n) => { needs.add(n); marks.add(`${n}:${k}`); }); if (whole.length) props.push(k);
    for (const p of ps) { const n = needsOf(k, p, map); n.forEach((x) => { needs.add(x); marks.add(`${x}:${k}.${p}`); }); if (n.length && !whole.length) props.push(`${k}.${p}`); }
  }
  return { needs, props, marks };
};
/** What a mark names, in words: "last cost". */
const fieldOf = (t, kinds = {}) => { const [k, p = k] = t.split(":").at(-1).split("."); return called(kinds[k], p); };
/**
 * The map's kinds and the built ones together. Money a piece keeps is a cost or a price (`books`) when the piece that keeps it reads one, from the
 * files or from another piece that does: its code could have copied it. Otherwise somebody typed it, and it is seen by those the owner lets.
 */
export function shapeOf(map, manifests) {
  const built = builtKinds(manifests), kinds = { ...map.kinds, ...built }, held = new Map(manifests.map((m) => [m, fromBooks(m, map)]));
  for (let more = true; more;) {
    more = false;
    for (const m of manifests) {
      const mine = new Set(m.adds.map((k) => k.id)), h = held.get(m);
      for (const [k, ps] of Object.entries(m.reads ?? {})) if (own(built, k) && !mine.has(k)) for (const p of ps) if (ticked(built[k].fields[p])) for (const n of built[k].books) if (!h.needs.has(n)) { h.needs.add(n); h.props.push(`${k}.${p}`); more = true; }
      for (const k of mine) if (built[k].books.length !== h.needs.size) { built[k].books = ["costs", "prices"].filter((n) => h.needs.has(n)); more = true; }
    }
  }
  const shape = { kinds, held, propertiesOf: (k) => (own(built, k) ? built[k].fields : map.propertiesOf(k)) };
  /** Whom the money a kind keeps is shown to nowhere: somebody a piece that reads it is open to, who isn't one of those it is seen by. */
  const shyOf = new Map(Object.entries(built).map(([k, d]) => [k, d.shy.length > 0 || manifests.some((m) => own(m.reads ?? {}, k) && !m.adds.some((x) => x.id === k) && (m.open_to ?? []).some((r) => !d.sees.includes(r)))]));
  /**
   * Money by where it is kept, "load.fee", "load.note@<sheet>", or "item.last_cost_usd" in the owner's own books: whether it is hidden as things stand, and
   * since when the owner said so. What isn't kept any more is. seat: from this person; null: from anybody. A cost from the books, and money kept beside one,
   * is hidden from whoever doesn't see costs.
   */
  shape.moneyAt = (from, seat = null) => {
    if (from === "*") return { hid: shape.anyHid(), since: lastHid() }; const [at, tag] = from.split("@"), [k, p] = at.split("."), f = own(built, k) ? built[k].fields[p] : null, from_ = (ns) => ns.some((n) => !seat?.[n]);
    if (!f && !own(built, k) && own(map.kinds, k) && (p === undefined || own(map.propertiesOf(k), p))) return { hid: from_(needsOf(k, p ?? null, map)), since: "" };
    return { hid: !f || (isMoney(f) ? APART.includes(f.cash) || shyOf.get(k) || from_(built[k].books) : tag !== undefined && !lets(f.cashc, tag)), since: f?.hid ?? "" };
  };
  const once = (fn) => { let x; return () => (x ??= { is: fn() }).is; }, all_ = (fn) => Object.entries(built).flatMap(([k, d]) => Object.entries(d.fields).map(([p, f]) => fn(k, p, f)));
  shape.anyHid = once(() => manifests.some((m) => shape.sightsIn(m).length > 0) || all_((k, p, f) => (isMoney(f) ? shape.moneyAt(`${k}.${p}`).hid : Boolean(f.cashc?.tags?.length && hidden_(f.cashc).length))).some(Boolean));
  /** When anything was last hidden that wasn't: what its code wrote before then for somebody who was shown nothing hidden may hold that. */
  const lastHid = once(() => all_((k, p, f) => f.hid ?? "").sort().at(-1) ?? "");
  /** Whether this person is shown no money that is hidden from anybody, nor what stands for some. */
  shape.blindTo = (seat) => seat.role !== "owner" && !seat.costs && !seat.prices && all_((k, p, f) => (isMoney(f) ? !shape.moneyAt(`${k}.${p}`).hid || shape.hides(seat, k, p) : !f.copied?.show)).every(Boolean);
  const nowHid = (seat) => (from) => shape.moneyAt(from, seat).hid;
  /** A source is read still: it is no money and repeats none that is hidden, and it was typed, or its code may write it there. */
  const readStill = (seat) => (x) => { const [at, t, c, n] = x.split("~"), [k, p] = at.split("."), f = own(built, k) ? built[k].fields[p] : null; if (!f && !own(built, k)) return own(map.kinds, k) && own(map.propertiesOf(k), p) && !needsOf(k, p, map).length; return Boolean(f) && !isMoney(f) && !fromIn(c).some(nowHid(seat)) && (t === "t" || (t[0] === "b" && t.slice(1) > lastHid()) || saidMade(f) === "show" || (saidMade(f) === null && !fromIn(n).some(nowHid(seat)))); };
  /** Of a box that repeats money: "hidden", "shown" where the owner said these may be read though the money itself may not, or null where that money is hidden from nobody. */
  shape.copied = (k, p, entry, seat = null) => {
    const said = built[k].fields[p]?.copied, hid = (notedOf(entry, p)?.copies ?? []).flatMap(({ of, at }) => of.map((x) => ({ at, ...shape.moneyAt(x, seat) }))).filter((x) => x.hid); if (!hid.length) return null;
    return hid.every((x) => said?.show && x.at < said.at && said.at > x.since) ? "shown" : "hidden";
  };
  /** Not its code's own to tell: a person's, or written where no money could be seen, or what they read already, said again. */
  const readAnyway = (note, seat) => note.t || note.b.some((at) => at > lastHid()) || note.s.some(readStill(seat));
  /** Whether what stands in this box is hidden as its code's own, or would be, had the owner not let what it writes there be read. */
  shape.madeIn = (k, p, entry) => { const note = notedOf(entry, p), is = shape.box(k, p, entry); return is === "made" || Boolean(is === null && note && !readAnyway(note, null) && note.n.some(nowHid(null))); };
  /** One box that is no money by its property, for this person or, with none named, for anybody: true where it is hidden as money or as a repeat of some, "made" as what its code wrote, else null. */
  shape.box = (k, p, entry, seat = null) => {
    const f = built[k].fields[p], v = entry?.row?.[p]; if (!f || v == null) return null; const said = saidMade(f); if (!entry.books && said !== "hide") return null; const note = notedOf(entry, p, v);
    if (entry.books) { const by = broughtBy(entry, "cashc", p, v); if (by != null && !lets(f.cashc, by)) return true; }
    const copy = note?.c.length ? shape.copied(k, p, entry, seat) : null; if (copy) return copy === "hidden" ? true : null;
    if (said === "show" || (said === null && !note?.n.length) || !(byCode(built[k], p, f) || (note?.n.length && own(built[k].links, p)))) return null;
    return (note && readAnyway(note, seat)) || (said === null && !note.n.some(nowHid(seat))) ? null : "made";
  };
  /** What money a box holds or was written from, hidden just now or not: { from, made }, or null. made: only as its code wrote it beside some. */
  shape.tells = (k, p, entry) => {
    const f = built[k].fields[p], v = entry?.row?.[p]; if (!f || v == null) return null; if (isMoney(f) || f.cash) return { from: [`${k}.${p}`], made: false };
    const tag = entry.books ? broughtBy(entry, "cashc", p, v) : null, note = notedOf(entry, p, v), from = [...(tag != null ? [`${k}.${p}@${tag}`] : []), ...(note?.c ?? [])]; if (from.length) return { from, made: false };
    return note?.n.length && !note.t && !note.b.length && !note.s.length && saidMade(f) !== "show" ? { from: note.n, made: true } : null;
  };
  /** entry: what was saved while its piece could see a cost or a price carries that with it, whatever a later version reads. */
  shape.hides = (seat, k, p = null, entry = null) => {
    if (!own(built, k)) return needsOf(k, p, shape).some((n) => !seat[n]);
    const f = p == null ? null : built[k].fields[p]; if (!isMoney(f)) return Boolean(f) && !seesAll(seat) && Boolean(shape.box(k, p, entry, seat));
    if (APART.includes(f.cash)) return !seesAll(seat);
    if ([...built[k].books, ...(entry?.books ?? []).filter((n) => SIGHTS.includes(n))].some((n) => !seat[n])) return true;
    return seat.role !== "owner" && !built[k].sees.includes(seat.role);
  };
  /** Whether a box is kept from somebody by the owner's word or until they give it: the money a sheet brought, and what was typed in that they ticked away. "made": only as its code wrote it near some. */
  shape.hidesFromSome = (k, p, entry) => { const f = built[k].fields[p]; if (isMoney(f)) return APART.includes(f.cash) || built[k].shy.length > 0; return shape.box(k, p, entry) ?? false; };
  /** The words of a sheet kept beside a box: hidden with it, and by themselves where they hold a figure of money. */
  shape.hidesWords = (seat, k, p, words, entry = null) => { if (shape.hides(seat, k, p, entry)) return true; const f = own(built, k) ? built[k].fields[p] : null; if (!f || isMoney(f) || seesAll(seat)) return false; const by = broughtBy(entry, "cashw", p, words); return by != null ? !lets(f.cashw, by) : saysMoney(words) && f.cash !== "show" && !f.cashw?.to; };
  /**
   * What money could stand in the words each piece writes, or in which lines it left there: taking one out, signing it and numbering it tell as much as a
   * word does, so a piece that may change a kind in any way counts, and so do the kinds that name things of that one. A piece that reads a cost or a price, or money typed in that somebody may not see, could write
   * it into anything it changes, so all of that counts as holding it; and so does all that a piece reading that writes, through any number of them.
   */
  shape.carries = new Map(manifests.map((m) => [m, new Map()])); shape.words = new Map(manifests.map((m) => [m, new Map()]));
  const writes = shape.writes = new Map(manifests.map((m) => { const ks = new Set(m.changes.map((c) => c.kind)); for (const k of ks) for (const [k2, d] of Object.entries(built)) if (Object.values(d.links ?? {}).includes(k)) ks.add(k2); return [m, ks]; }));
  const saw = (t) => { const [s, r, at] = t.split(":"), [k, p] = (at ?? "").split("."); return s === "role" && own(built, k) && ticked(built[k].fields[p]) && built[k].sees.includes(r); };
  const seen = (m) => [...new Set([...m.adds.map((k) => k.id), ...Object.keys(m.reads ?? {}).filter((k) => own(built, k))])];
  for (const m of manifests) {
    const mine = shape.carries.get(m), h = held.get(m);
    for (const t of h.marks) mine.set(t, { of: [fieldOf(t, built)], by: null });
    for (const t of m.holds ?? []) shape.words.get(m).set(t, { of: [fieldOf(t, built)], by: null, held: true });
    for (const k of seen(m)) {
      const all = m.adds.some((x) => x.id === k) ? Object.keys(built[k].fields) : m.reads?.[k] ?? [];
      for (const p of all) if (ticked(built[k].fields[p])) for (const s of built[k].books.length ? built[k].books : GIVEN.filter((r) => !built[k].sees.includes(r)).map((r) => `role:${r}`)) mine.set(`${s}:${k}.${p}`, { of: [called(built[k], p)], by: null });
      // hidden since a sheet brought it: its code, run by somebody who sees it, could copy it into what the others read, on one that is on too
      else if (APART.includes(built[k].fields[p]?.cash)) for (const r of GIVEN) if (!seesAll(ROLES[r])) mine.set(`role:${r}:${k}.${p}`, { of: [called(built[k], p)], by: null });
      // what software that was on could see stays on the kinds it could change, whatever reads what now. Only the owner's own word on a figure typed in lifts that one
      for (const t of m.marks?.[k] ?? []) if (!CASH.test(t) && !saw(t)) shape.words.get(m).set(t, { of: [], by: null, was: built[k].plural.toLowerCase() });
    }
  }
  for (let more = true; more;) {
    more = false;
    for (const m of manifests) for (const w of manifests) if (w !== m && seen(m).some((k) => writes.get(w).has(k))) for (const from of [shape.carries, shape.words]) for (const t of from.get(w).keys()) if (!shape.words.get(m).has(t) || shape.words.get(m).get(t).was) { shape.words.get(m).set(t, { of: [], by: w.name }); more = true; }
  }
  /** Costs and prices of the owner's books that could stand in what a piece reads or writes, read by it or by whatever wrote there before it, through any number of them: { item: ["last_cost_usd"] }. */
  shape.booksIn = (m) => { const out = {}; for (const t of [...shape.carries.get(m).keys(), ...shape.words.get(m).keys()]) { const [s, at] = t.split(":"), [k, p] = at.split("."); if (SIGHTS.includes(s) && p !== undefined && !own(built, k) && own(map.kinds, k) && !(out[k] ??= []).includes(p)) out[k].push(p); } return out; };
  /** Which sights that takes: ["costs"]. */
  shape.sightsIn = (m) => SIGHTS.filter((n) => [...shape.carries.get(m).keys(), ...shape.words.get(m).keys()].some((t) => t.startsWith(`${n}:`)));
  return shape;
}
const SIGHTS = ["costs", "prices"];
export function carried(m, map, others = [], shape = shapeOf(map, [...others, m])) { return new Map([...shape.words.get(m), ...shape.carries.get(m)]); }
/**
 * What a save by this piece is marked with: "costs" or "prices" when it reads one itself, so a figure in it stays hidden from whoever may not see that
 * whatever a later version reads. In a draft, also everything it could have written or shown by what it left, as "words:" and the mark: nothing else says
 * that when a later draft is the one that goes on.
 */
export const marksOf = (m, shape, { draft = false } = {}) => [...SIGHTS.filter((n) => shape.held.get(m).needs.has(n)), ...(draft ? [...carried(m, null, [], shape).keys()].map((t) => `words:${t}`) : [])];
export function kindMarks(manifests, map, shape = shapeOf(map, manifests)) {
  const out = {};
  for (const m of manifests) { const all = [...carried(m, map, [], shape).keys()]; if (all.length) for (const k of shape.writes.get(m)) out[k] = [...new Set([...(out[k] ?? []), ...all])].sort(); }
  return out;
}
/** Money it reads and only shows is left out field by field. Money in words can't be, nor what a piece that saves could have put into them. */
const inIt = (m, shape) => new Map([...shape.words.get(m), ...(m.changes.length ? shape.carries.get(m) : [])]);
const blind = (t, seat) => { const [s, r] = t.split(":"); return s === "role" ? seat.role === r : !seat[s]; };
export function barred(m, seat, map, others = [], shape = shapeOf(map, [...others, m])) { return seat.role === "owner" ? [] : [...inIt(m, shape).keys()].filter((t) => blind(t, seat)).sort(); }
const seatFrom = (p) => ({ role: p.role, costs: p.sees_costs === true, prices: p.sees_prices === true });
/**
 * Whether money somebody types in is plainly what we charge, quote or sell a customer for. Only then does seeing prices do. Anything else may be a cost,
 * whoever's quote or invoice it is, so it takes both. The words have to say it from end to end: a word that isn't known here is a no, so this needs no
 * list of what a cost can be called. It only settles who starts out seeing it at Turn it on: the owner has the last word there.
 */
const WHOSE = "(?:(?:the|a|our|total|full|agreed|final|last|first|daily|hourly|weekly|monthly|yearly|day|hour|week|month|unit|net|gross|flat|whole) )*", SUM = `${WHOSE}(?:what|price|rate|fee|amount|total|sum|charge|money)`;
const BUYER = "(?:(?:the|a|an|each|every|this|our) )?(?:customer|client|buyer)s?", FOR = "(?: by the (?:hour|day|week|month|job|piece|foot|pound)| (?:for|at|per|a|an|each)(?: (?!(?:from|by|what|that|which|who\\w*|we|us|our|pa(?:y|id)\\w*|cost\\w*|suppl\\w*|vendor\\w*|b(?:uy|ought)|owe\\w*|charge\\w*|quote\\w*|bill\\w*|invoice\\w*|price\\w*) )\\w+){0,4})?";
const SOLD = [`${SUM}(?: that| which)? we (?:(?:will|would|did|have|usually|normally|also|now|then|first|last|always) )*(?:(?:charged?|quoted?|bill(?:ed)?|invoiced?)(?: ${BUYER})?|(?:sell|sold)(?: (?:it|them|one|this|that|these|those))?(?: to ${BUYER})?)${FOR}`,
  `${SUM} ${BUYER} (?:pays?|paid|owes?)(?: us)?${FOR}`, `${SUM} (?:(?:we )?(?:charged?|quoted?|billed?|invoiced?|sold)) to ${BUYER}${FOR}`, `${WHOSE}our (?:selling|sales?|retail|list|asking) price(?: to ${BUYER})?${FOR}`, `${WHOSE}(?:(?:selling|sales?|retail|list|asking) )?price to ${BUYER}${FOR}`].map((x) => new RegExp(`^${x} $`));
/** A name or a heading that says nothing against it. */
const NEUTRAL = new Set("our we the a an of for per to each customer client amt amount total sum net gross price prices rate fee charge charged charges quote quoted sell selling sold sale sales bill billed invoice invoiced value val money usd dollar dollars unit day hour week month job is".split(" "));
const inTokens = (s) => String(s ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}'\u2019]+/gu, " ").trim();
export function soldByUs(def, p) {
  const f = def.properties[p], says = inTokens(f.means), known = new Set(says.split(" ")), plain = (s) => inTokens(s).split(" ").every((w) => !w || NEUTRAL.has(w) || known.has(w) || /^\d+$/.test(w));
  return SOLD.some((re) => re.test(`${says} `)) && plain(p.replace(/_/g, " ")) && plain(def.sheet?.[p]) && !/\b(?:suppl|vendor|purchas|buy|bought)/i.test(`${def.name} ${def.plural} ${def.means}`);
}
/** The money typed into a piece's own kinds, where it is the owner's to say who sees it: ["rental.fee"]. */
export const typedIn = (m, map, others = []) => moneyIn(m, map, others).kept.filter((x) => m.adds.some((k) => k.id === x.split(".")[0]));
/**
 * Who starts out not seeing the money typed in: any role one of whose people doesn't see that sort already, or that usually doesn't where nobody has it yet.
 * What the owner said before stands (hide_money), and is asked again of money the version before (was) didn't have.
 */
export function startsHidden(m, map, others = [], { was = null, hide_money = null, people = [] } = {}) {
  const fresh = freshMoney(m, map, others, { was, hide_money }), needs = !fresh.length ? [] : maybeCost(m, fresh).length ? SIGHTS : ["prices"];
  const sees = (r) => { const of = people.filter((p) => p.role === r).map(seatFrom); return needs.every((n) => (of.length ? of.every((s) => s[n]) : ROLES[r][n])); };
  return m.open_to.filter((r) => (hide_money ?? []).includes(r) || !sees(r));
}
/** The money typed in that the owner hasn't been asked about, and of that what may be a cost: ["rental.fee"]. */
const freshMoney = (m, map, others, { was = null, hide_money = null }) => { const before = new Set(hide_money && was ? typedIn(was, map, others) : []); return typedIn(m, map, others).filter((x) => !before.has(x)); };
const maybeCost = (m, ids) => ids.filter((x) => { const [k, p] = x.split("."); return !soldByUs(m.adds.find((y) => y.id === k), p); });
const CASH = /^cash[cw]?:/, WAY = { cashc: "/boxes", cashw: "/words", cashm: "/made" }, PARTS = Object.keys(WAY);
/** What a sheet that brings money into a property leaves on the kind, by lookAt's cash (./sheet.js) and the sheet's own tag. */
/** shown: in a draft, the owner unticked it as they brought it in: marked all the same, and Turn it on asks with the tick off. */
export const cashMark = (x, tag, shown = false) => (x.col ? `cash:${x.p}${shown ? ":::shown" : ""}` : `${x.words ? "cashw" : "cashc"}:${x.p}:${tag}${x.head || shown ? `:${x.head ?? ""}` : ""}${shown ? ":shown" : ""}`);
/** A heading that may be money or may not (figures.js plainlyCounts), as a mark names it: what the owner said of it once holds for the next sheet. */
export const headMark = (h) => heldAs(fold(String(h || "none")));
/** The tag of the last sheet whose figures under this heading the owner lets everybody see. */
export const shownTag = (f, head) => Object.entries(f?.cashc?.heads ?? {}).filter(([t, h]) => h === head && lets(f.cashc, t)).map(([t]) => t).sort().at(-1);
/** What the owner said of the figures under a heading, the last time they were asked: "show", "hide", or null where they never were. */
export const saidOfHead = (f, head) => { const x = f?.cashc, t = Object.entries(x?.heads ?? {}).filter(([, h]) => h === head).map(([tag]) => tag).sort().at(-1); return !t ? null : lets(x, t) ? "show" : t <= x.at ? "hide" : null; };
/** What is said of the boxes of a property as things stand: the sheets that brought money there, and what the owner said before. */
const standing = (had, tags, heads) => ({ to: had?.to ?? "", ok: had?.ok ?? [], at: had?.at ?? "", tags, ...(heads.length ? { heads: Object.fromEntries(heads) } : {}) });
/** Whether all that is hidden in these boxes, or all there is where nothing is, is there because its heading might be money. */
const perhaps = (x) => { const of = hidden_(x).length ? hidden_(x) : x.tags; return of.every((t) => x.heads?.[t]); };
const waits = (x) => x.tags.some((t) => t > x.at && !lets(x, t)), hidden_ = (x) => x.tags.filter((t) => !lets(x, t));
/**
 * A manifest with what is kept beside it: who the owner said doesn't see the money typed in, whom they opened it to, what those who saved in it saw, and
 * which of its properties a sheet brought money into. draft: that is asked at Turn it on like any other money, unless the version before (was) has their
 * answer. plain: what they said there isn't money, by id, and "job.due/words" for the words beside a box.
 */
export function asKept(manifest, piece, marks = {}, { draft = false, was = null, plain = null } = {}) {
  const adds = manifest.adds.map((k) => {
    const cash = (marks[k.id] ?? []).filter((t) => CASH.test(t)).map((t) => t.split(":")).filter(([, p]) => p !== k.key && own(k.properties, p) && !byUnit(k.properties[p])), old = was?.adds.find((x) => x.id === k.id)?.properties ?? {}, properties = { ...k.properties };
    // what the owner said of what its code writes there holds before it has written any, and in the next version for a property that is still the same
    for (const [p, f] of Object.entries(k.properties)) { const o = old[p], said = f.cashm ?? (draft && o && o.means === f.means && o.type === f.type && o.unit === f.unit ? o.cashm : null); if (said?.at) properties[p] = { ...f, cashm: standing(said, [], []) }; else if (f.cashm) { const { cashm: _, ...rest } = f; properties[p] = rest; }
      if (draft && o && o.means === f.means && o.type === f.type && o.unit === f.unit) for (const at of ["copied", "hid"]) if (o[at] && !f[at]) properties[p] = { ...properties[p], [at]: o[at] }; }
    for (const [at, p] of cash) {
      const f = k.properties[p], o = old[p], same = o && o.means === f.means && o.type === f.type, id = `${k.id}.${p}${WAY[at] ?? ""}`;
      if (at === "cash") { properties[p] = { ...properties[p], cash: !draft ? f.cash ?? "new" : plain ? (plain.includes(id) ? "show" : true) : f.cash ?? (same && o.cash ? (o.cash === "show" ? "show" : true) : cash.every((x) => x[0] !== at || x[1] !== p || x[4] === "shown") ? "show" : true) }; continue; }
      const tags = [...new Set(cash.filter((x) => x[0] === at && x[1] === p).map((x) => x[2] ?? "0"))].sort(), had = standing(f[at] ?? (draft && same ? o[at] : null), tags, cash.filter((x) => x[0] === at && x[1] === p && x[3]).map((x) => [x[2], x[3]])), last = tags.at(-1), off = !draft ? [] : tags.filter((t) => t > had.at && cash.every((x) => x[0] !== at || x[1] !== p || x[2] !== t || x[4] === "shown")); if (off.length) had.ok = [...had.ok, ...off];
      // at Turn it on: ticked off, all of it is shown; ticked, what was shown before stays so, unless all of it was and they have put the tick back
      properties[p] = { ...properties[p], [at]: !draft || !plain ? had : plain.includes(id) ? { ...had, to: last, ok: [], at: last } : hidden_(had).length ? { ...had, at: last } : { ...had, to: "", ok: [], at: last } };
      if (draft && plain && at === "cashc") properties[p].copied = { show: plain.includes(id), at: ALWAYS };
    }
    return { ...k, properties };
  });
  return { ...manifest, adds, hide_money: piece?.hide_money ?? [], let_in: piece?.let_in ?? [], marks };
}
/**
 * All a sheet brought of money into a piece, with what is said of it: { id, k, p, way, state }. id: "job.rate" for the whole of a property, "job.note/boxes"
 * for some of its boxes, "job.due/words" for the words beside its empty ones, "job.left/made" for what its own code wrote there near hidden money. state: "open" (hidden, and nobody was asked), "hidden", "some", "shown".
 */
/** Later than any save: what the owner said of what the code writes into a property holds for all of it, before there is any and after. */
const ALWAYS = "~";
/** What the tag of a copy ends in where no sheet brought money there: its own money says whether it is hidden. */
export const COPIED = "_";
/**
 * What its code could write beside hidden money, by property: numbers and words of the kinds something may change (others: what else is on), and not
 * days, choices, links, yes or no, what Hubricon numbers, what a thing goes by, or money. read: whether the owner's tick starts on: a number whose unit
 * says it counts something other than money. state: "open" (nobody was asked), "show", "hide". The answer stands on the property, as cashm.
 */
export const besideIn = (m, others = []) => m.adds.flatMap((k) => {
  const may = [m, ...others].flatMap((x) => x.changes ?? []).filter((c) => c.kind === k.id && (c.may.includes("add") || c.may.includes("edit")));
  return Object.entries(k.properties).filter(([p, f]) => byCode(k, p, f) && (f.cashm?.at || may.some((c) => c.may.includes("add") || !c.only || c.only.includes(p))))
    .map(([p, f]) => { const say = saidMade(f), said = say && say === "show"; return { id: `${k.id}.${p}/made`, k: k.id, p, name: called(k, p), of: k.plural, ...(f.type === "text" ? { words: true } : { unit: f.unit }), read: said ?? (f.type === "number" && (f.plain === true || unitIs(p, f) === "no")), state: said === null ? "open" : said ? "show" : "hide" }; });
});
/** Everything that shows what this one keeps: itself, and each piece that is on and reads any of it. */
export const showing = (m, others = []) => [m, ...others.filter((o) => m.adds.some((k) => own(o.reads ?? {}, k.id)))];
/** Costs and prices of the owner's books that somebody here doesn't see, and that whatever writes into what this one keeps reads, itself or in what another piece wrote: ["costs"]. */
export const readsHidden = (m, shape, seats) => SIGHTS.filter((n) => seats.some((s) => !s[n]) && [...shape.held.keys()].some((w) => shape.sightsIn(w).includes(n) && w.changes.some((c) => m.adds.some((k) => k.id === c.kind))));
/** Whether anything in what it keeps, reads or changes is hidden from somebody as things stand, a cost its writers read in the books too. draft: or could be, once the owner has answered. */
export function hidesSome(m, shape, seats, { draft = false } = {}) {
  if (readsHidden(m, shape, seats).length) return true;
  const ks = new Set([...m.adds.map((k) => k.id), ...Object.keys(m.reads ?? {}), ...m.changes.map((c) => c.kind)]);
  return [...ks].filter((k) => shape.kinds[k]?.built).some((k) => Object.entries(shape.kinds[k].fields).some(([p, f]) => saidMade(f) === "hide" || (f.cashc?.tags?.length && hidden_(f.cashc).some((t) => !t.endsWith(COPIED))) || (isMoney(f) && (draft || seats.some((s) => shape.hides(s, k, p))))));
}
export const cashIn = (m) => m.adds.flatMap((k) => Object.entries(k.properties).flatMap(([p, f]) => [...(f.cash ? [{ id: `${k.id}.${p}`, k: k.id, p, way: "cash", state: f.cash === "new" ? "open" : f.cash === "show" ? "shown" : "hidden" }] : []),
  ...PARTS.filter((at) => f[at]?.tags?.length).map((at) => { const hid = hidden_(f[at]).length; return { id: `${k.id}.${p}${WAY[at]}`, k: k.id, p, way: at, ...(perhaps(f[at]) ? { maybe: true } : {}), state: waits(f[at]) ? "open" : !hid ? "shown" : hid < f[at].tags.length ? "some" : "hidden" }; })]));
/**
 * raw, the manifest as it is kept, with the owner's answers put on it: { "job.rate": "hide" or "show" }. m: the same as it stands (asKept). An answer to
 * what is asked is about what is asked, and leaves what was said of sheets before; any other is about all of it. only: about this one sheet, as it comes in.
 * when: the time of the press. copied(id): whether copies of hidden money stand in that group, which the answer is about as well.
 */
export const cashSaid = (raw, m, answers, { only = null, when = null, copied = () => false } = {}) => ({ ...raw, adds: raw.adds.map((k) => ({ ...k, properties: Object.fromEntries(Object.entries(k.properties).map(([p, f]) => {
  const now = m.adds.find((x) => x.id === k.id)?.properties[p] ?? {}, out = { ...f }, a = answers[`${k.id}.${p}`], boxes = only ? null : answers[`${k.id}.${p}/boxes`], made = answers[`${k.id}.${p}/made`]; if (a) out.cash = a;
  if (boxes && when && (f.copied || copied(`${k.id}.${p}/boxes`))) out.copied = { show: boxes === "show", at: when };
  if (when && ([a, boxes].includes("hide") || (made === "hide" && saidMade(now) === "show"))) out.hid = when;
  for (const at of PARTS) {
    // of what the code writes: for all of it, whenever it writes it
    if (at === "cashm") { const say = answers[`${k.id}.${p}/made`]; if (say) out[at] = { to: say === "show" ? ALWAYS : "", ok: [], at: ALWAYS }; continue; }
    const x = now[at], say = answers[`${k.id}.${p}${WAY[at]}`]; if (!x || !say) continue; const last = x.tags.at(-1), asked = only ? [only] : waits(x) ? x.tags.filter((t) => t > x.at && !lets(x, t)) : null, ok = say === "show" ? [...new Set([...x.ok, ...(asked ?? [])])] : x.ok.filter((t) => !asked?.includes(t));
    const next = !asked ? { to: say === "show" ? last : "", ok: [], at: last } : { to: x.to, ok, at: only && x.tags.some((t) => t > x.at && t !== only && !lets(x, t)) ? x.at : last };
    out[at] = x.tags.every((t) => lets(next, t)) ? { to: last, ok: [], at: next.at } : next;
  }
  return [p, out]; })) })) });
/** At Turn it on, when that is: what they said there of the copies speaks of those there are, and money of one that was on that goes out of somebody's sight does so now. */
export const saidAt = (m, when, more = false) => ({ ...m, adds: m.adds.map((k) => ({ ...k, properties: Object.fromEntries(Object.entries(k.properties).map(([p, f]) => [p, { ...f, ...(f.copied?.at === ALWAYS ? { copied: { ...f.copied, at: when } } : {}), ...(more && isMoney(f) ? { hid: when } : {}) }])) })) });
/** Copies of hidden money in properties no sheet brought any to: the owner's to show or hide by themselves too. As cashIn has the rest. */
export const copiesIn = (m, rows, shape) => m.adds.flatMap((k) => Object.keys(k.properties).filter((p) => !k.properties[p].cashc?.tags?.length && !isMoney(k.properties[p]) && rows.some((e) => e.kind === k.id && !e.gone && shape.copied(k.id, p, e))).map((p) => ({ id: `${k.id}.${p}/boxes`, k: k.id, p, way: "cashc", state: "hidden" })));
/** The version before, coming back: what the owner has said of a sheet's money since holds there too. */
export const cashSince = (m, now) => ({ ...m, adds: m.adds.map((k) => { const n = now?.adds.find((x) => x.id === k.id)?.properties ?? {}; return { ...k, properties: Object.fromEntries(Object.entries(k.properties).map(([p, f]) => [p, { ...f, ...Object.fromEntries(["cash", ...PARTS, "copied", "hid"].filter((at) => n[p]?.[at]).map((at) => [at, n[p][at]])) }])) }; }) });
/** Who could read money that nobody hid, of those it is open to: by name, or the role where nobody has it yet. */
export const couldSee = (m, people) => m.open_to.flatMap((r) => { const of = people.filter((p) => p.role === r); return of.length ? of.filter((p) => !seesAll(seatFrom(p))).map((p) => p.name) : seesAll({ role: r, ...ROLES[r] }) ? [] : [NAME(r)]; });
/** Opened to this person by the owner, for each of these marks by name, while their role and what they see are what they were then. */
const sameSeat = (x, seat) => x.role === seat.role && x.costs === seat.costs && x.prices === seat.prices;
export const letIn = (m, id, seat, of) => (m.let_in ?? []).some((x) => x.id === id && sameSeat(x, seat) && of.every((t) => x.of.includes(t)));

/** One condition, against a kind's properties: null, or what is wrong with it. */
/** two: its value may be another property of the same thing, { property }: "on the shelf" under "the least we keep". Only the lines for Today take that, in what they add up too. */
export function conditionSay(c, fields, at, { two = false } = {}) {
  if (!isObject(c)) return `${at} is { property, op, value }.`;
  const odd = Object.keys(c).find((k) => !["property", "op", "value"].includes(k));
  if (odd) return `${at}.${odd} isn't a field: a condition is { property, op, value }.`;
  if (!own(fields, c.property)) return `${at}.property is one of ${Object.keys(fields).join(", ")}.`;
  if (!OPS.includes(c.op)) return `${at}.op is one of ${OPS.join(" ")}.`;
  if (["empty", "filled"].includes(c.op)) return null;
  if (two && isObject(c.value)) {
    const f = fields[c.property], v = c.value.property; if (Object.keys(c.value).join() !== "property" || !own(fields, v)) return `${at}.value names another property of the same thing: { "property": one of ${Object.keys(fields).join(", ")} }.`;
    if (fields[v].type !== f.type) return `${at}: ${c.property} is ${f.type} and ${v} is ${fields[v].type}, so one can't be set beside the other.`;
    return (["text", "yes/no"].includes(f.type) ? ["=", "!="] : ["=", "!=", "<", "<=", ">", ">="]).includes(c.op) ? null : `${at}.op: two properties are set beside each other with ${["text", "yes/no"].includes(f.type) ? "= or !=" : "= != < <= > >="}.`;
  }
  const plain = (v) => ["string", "number", "boolean"].includes(typeof v);
  if (c.op === "in" ? !Array.isArray(c.value) || c.value.length > 200 || !c.value.every(plain) : !plain(c.value)) return `${at}.value is ${c.op === "in" ? "a list of up to 200 values" : "words, a number, or true or false"}.`;
  return null;
}

/** A condition on a total over what goes with a thing: { sum: "pallets", kind: "drop", by: "truck", where, op, value }, or count: true. */
export const isTotal = (c) => isObject(c) && ("sum" in c || "count" in c);
function totalSay(c, at, { fields, kind, of, links }) {
  const odd = Object.keys(c).find((k) => !["sum", "count", "kind", "by", "where", "op", "value"].includes(k));
  if (odd) return `${at}.${odd} isn't a field: a total is { sum or count, kind, by, where, op, value }.`;
  const their = of(c.kind); if (!their) return `${at}.kind is what is added up: a kind this piece adds, or one that software keeps and this piece reads.`;
  if (("sum" in c) === ("count" in c) || ("count" in c && c.count !== true)) return `${at} has sum: a number of ${c.kind}, or count: true.`;
  if ("sum" in c && (!own(their, c.sum) || their[c.sum].type !== "number")) return `${at}.sum: ${String(c.sum).slice(0, 40)} isn't a number of ${c.kind}.`;
  if (!own(their, c.by) || links(c.kind)[c.by] !== kind) return `${at}.by is the property of ${c.kind} that says which ${kind} it goes with, and is in its links.`;
  if (c.where !== undefined && (!Array.isArray(c.where) || c.where.length > 6)) return `${at}.where is up to 6 conditions on ${c.kind}.`;
  for (const [i, x] of (c.where ?? []).entries()) { const s = conditionSay(x, their, `${at}.where[${i}]`, { two: true }); if (s) return s; }
  if (!["=", "!=", "<", "<=", ">", ">="].includes(c.op)) return `${at}.op is one of = != < <= > >=.`;
  if (typeof c.value === "number" ? !Number.isFinite(c.value) : !(isObject(c.value) && Object.keys(c.value).join() === "property" && own(fields, c.value.property) && fields[c.value.property].type === "number")) return `${at}.value is a number, or { "property": one of ${kind}'s numbers }.`;
  return null;
}

/** A way to reach somebody, in a name that goes out in the subject of our mail. Years and dates are not a phone number. */
const DOT = "[.\u3002\uff61]", REACH = [/(?:\+|\b)\(?\d(?:[\s().\/_-]{0,3}\d){6,}\b/, /(?:\b1[\s.-]\(?8\d\d\)?[\s.-]|\b8(?:00|33|44|55|66|77|88)[.-])[a-z\d]{3}/i, /\b(?:https?|ftp|mailto|tel|sms):|\bwww\b|\S@\S/i, new RegExp(`[\\p{L}\\p{N}-]{2,}\\s?${DOT}\\s?(?:com|net|org|info|biz|shop|co|io|us|app|dev|me|xyz|online|site|store)\\b|[\\p{L}\\p{N}-]{2,}${DOT}\\p{L}{2,}`, "iu"), /\b\d{1,6}\s+(?:[\p{L}.'\u2019]+\s+){1,3}(?<!\b(?:on|in|at|along|off|for|from|down|across|by|to|per)\s+(?:the|our|a|each|every)\s+)(?:st|street|ave|avenue|rd|road|blvd|boulevard|lane|ln|drive|highway|hwy)\b/iu];
/** What counts a shop's own things and only looks like one: "3 day drive log", "24 foot lane", and a part or a lot by its number, where that is no telephone's. */
const OURS = [[/\b\d{1,6}[\s-]+(?:day|week|month|hour|hr|minute|min|foot|feet|ft|man|person|truck|speed|wheel)s?\s+(?=(?:drive|lane)\b)/gi, " "], [/\b((?:part|lot|batch|serial|item|order|job|sku|model|drawing|heat|bin)s?(?:\s+(?:no|number)\.?)?\s+)(\d(?:[-\s]?\d){7,8})(?![-\s]?\d)/gi, "$1"]];
const reaches = (s) => { const t = String(s).normalize("NFKC").replace(/\p{Cf}/gu, "").replace(/[\u2010-\u2015\u2212]/g, "-").replace(/\p{Nd}/gu, (d) => { let z = d.codePointAt(0); const at = z; while (/\p{Nd}/u.test(String.fromCodePoint(z - 1)) && at - z < 9) z -= 1; return String((at - z) % 10); }).replace(/\b(?:19|20)\d\d-(?:0[1-9]|1[0-2])-\d\d\b|\b(?:19|20)\d\d\s*[-\/]\s*(?:(?:19|20)\d\d|\d\d)\b/g, " "); const own_ = OURS.reduce((x, [re, to]) => x.replace(re, to), t); return REACH.some((re) => re.test(own_)); };

/** plain: ["note.rate"], the numbers nobody could tell the owner says aren't money. */
export function checkManifest(raw, { map, others = {}, hide_money = [], plain = [], spoken = "" }) {
  if (!isObject(raw)) return { say: ["manifest.json holds one object."] };
  const say = [], no = (s) => { say.push(s); }, text = (v, at, max) => { if (typeof v !== "string" || !v.trim()) { no(`${at} is words.`); return ""; } if (v.length > max) no(`${at} is at most ${max} characters.`); return v.trim(); };
  for (const k of Object.keys(raw)) if (!TOP.includes(k)) no(`"${k}" isn't a field of a manifest. They are ${TOP.join(", ")}.`);
  const array = (k) => { if (raw[k] === undefined) return []; if (!Array.isArray(raw[k])) { no(`${k} is a list.`); return []; } return raw[k]; };
  const out = { name: text(raw.name, "name", 40), does: text(raw.does, "does", 200), adds: [], reads: {}, changes: [], open_to: [], today: [], not: [], checks: [] };
  if (reaches(out.name)) no("name holds no phone number, web address, email address or street address: it stands in what Hubricon sends. Call it by what it does.");

  // ── the kinds it brings ──
  const theirs = Object.fromEntries(Object.values(others).flatMap((m) => m.adds.map((k) => [k.id, m.name]))), otherKinds = builtKinds(Object.values(others)), ids = array("adds").map((k) => k?.id);
  const linkTo = (to) => own(map.kinds, to) || own(otherKinds, to) || ids.includes(to), sound = (k) => out.adds.some((x) => x.id === k);
  /** A kind of its own that has something wrong already: what only follows from that isn't said again. */
  const poor = (k) => ids.includes(k) && !sound(k);
  for (const [i, k] of array("adds").entries()) {
    const at = `adds[${i}]`;
    if (!isObject(k)) { no(`${at} is an object.`); continue; }
    for (const f of Object.keys(k)) if (!KIND.includes(f)) no(`${at}.${f} isn't a field of a kind. They are ${KIND.join(", ")}.`);
    if (typeof k.id !== "string" || !ID.test(k.id)) { no(`${at}.id is small letters, numbers and _, such as press_job.`); continue; }
    if (ids.indexOf(k.id) !== i) { no(`${at}: ${k.id} is there twice.`); continue; }
    if (own(theirs, k.id)) { no(`${at}: "${theirs[k.id]}" already keeps ${k.id}. Leave it out of adds and put it in reads, and in changes if this one changes it.`); continue; }
    if (own(map.kinds, k.id)) { no(`${at}: ${k.id} is on the owner's map already. Read it, or give yours another id.`); continue; }
    if (!isObject(k.properties) || !Object.keys(k.properties).length) { no(`${at}.properties needs at least the one that names each.`); continue; }
    const properties = {}, before = say.length;
    for (const [p, f] of Object.entries(k.properties)) {
      const pa = `${at}.properties.${p}`;
      if (!ID.test(p)) { no(`${pa}: a property's id is small letters, numbers and _.`); continue; }
      if (own(KEPT, p)) { no(`${pa}: every row has ${p} already (${KEPT_SAID}). Call yours something else, such as ${KEPT[p]}.`); continue; }
      if (!isObject(f)) { no(`${pa} is { type, means }.`); continue; }
      for (const x of Object.keys(f)) if (!PROP.includes(x)) no(`${pa}.${x} isn't a field of a property. They are ${PROP.join(", ")}.`);
      if (!TYPES.includes(f.type)) no(`${pa}.type is one of ${TYPES.join(", ")}.`);
      if (f.type === "number" && !(typeof f.unit === "string" && f.unit.trim())) no(`${pa} is a number with no unit. Say what it counts: "$" for money, or hours, pieces, pounds. Without one, a price could be shown to someone who may not see it.`);
      if (f.choices !== undefined && (f.type !== "text" || !Array.isArray(f.choices) || f.choices.length < 2 || f.choices.length > 20 || f.choices.some((c) => typeof c !== "string" || !c.trim() || c.length > 40))) no(`${pa}.choices is 2 to 20 short words, on a text property.`);
      if (f.renamed !== undefined && (!isObject(f.renamed) || !Array.isArray(f.choices) || Object.entries(f.renamed).some(([a, b]) => !f.choices.includes(b) || f.choices.includes(a)))) no(`${pa}.renamed is { "the old choice": "the new one" }: the new one is in choices, and the old one isn't.`);
      if (f.numbered !== undefined) {
        const n = f.numbered;
        if (f.type !== "text" || f.choices || !isObject(n) || Object.keys(n).some((x) => !["from", "before"].includes(x)) || !Number.isInteger(n.from) || n.from < 1 || n.from > 1e9 || (n.before !== undefined && (typeof n.before !== "string" || n.before.length > 10 || /\d$/.test(n.before)))) no(`${pa}.numbered is { "from": 1042, "before": "J-" }, on a text property with no choices. before is up to 10 characters, doesn't end in a figure, and can be left out.`);
        else if (Object.values(properties).some((x) => x.numbered)) no(`${pa}.numbered: one number for each ${k.id} is enough.`);
        else if (own(k.links ?? {}, p)) no(`${pa}: a number Hubricon gives can't also name something else.`);
      }
      if (typeof f.means === "string" && ID.test(p) && saysOnlyItself(p, f.means, spoken)) no(`${pa}.means says what it is as the owner would, and not its id: "the order number". Hubricon's own words call it that.`);
      const asks = f.type === "number" && typeof f.unit === "string" && unitIs(p, f) === "unsure";
      properties[p] = { type: f.type, means: f.means, ...(asks ? { asks: true, ...(plain.includes(`${k.id}.${p}`) ? { plain: true } : {}) } : {}), ...(f.numbered ? { numbered: f.numbered } : {}), ...(f.unit ? { unit: String(f.unit).trim() } : {}), ...(f.choices ? { choices: f.choices } : {}), ...(f.renamed ? { renamed: f.renamed } : {}) };
    }
    const links = {};
    if (k.links !== undefined && !isObject(k.links)) no(`${at}.links is { property: kind }.`);
    for (const [by, to] of Object.entries(isObject(k.links) ? k.links : {})) {
      if (properties[by]?.type !== "text") no(`${at}.links.${by}: a link is made by a text property of ${k.id} that holds the other thing's name.`);
      else if (!linkTo(to)) no(`${at}.links.${by}: "${to}" isn't a kind on the map or in adds.`);
      else if (to === k.id && by === (k.key ?? Object.keys(properties)[0])) no(`${at}.links.${by}: ${by} is what each ${k.id} goes by, so it can't also name another one. Use a property of its own, such as part_of.`);
      else links[by] = to;
    }
    // which column of the owner's own spreadsheet fills each property, by its heading (lib/built/sheet.js)
    const sheet = {};
    if (k.sheet !== undefined && !isObject(k.sheet)) no(`${at}.sheet is { property: "the heading of the column that fills it" }.`);
    for (const [p, head] of Object.entries(isObject(k.sheet) ? k.sheet : {})) { if (!own(k.properties, p)) no(`${at}.sheet.${p}: ${k.id} has no ${p}.`); else if (typeof head !== "string" || !head.trim() || head.length > 200) no(`${at}.sheet.${p} is the heading of a column, as it is written there.`); else sheet[p] = head.trim(); }
    const signs = {};
    if (k.signs !== undefined && (!isObject(k.signs) || Object.keys(k.signs).length > 4)) no(`${at}.signs is { approved: { means, roles, locks } }, up to 4.`);
    for (const [s, x] of Object.entries(isObject(k.signs) ? k.signs : {}).slice(0, 4)) {
      const sa = `${at}.signs.${s}`, clash = [s, `${s}_by`, `${s}_at`].find((p) => own(k.properties, p));
      if (!ID.test(s) || s.length > 30) { no(`${sa}: its id is small letters, numbers and _, such as approved.`); continue; }
      if (clash) { no(`${sa}: ${k.id} has a property called ${clash}, and signing gives it ${s}_by and ${s}_at. Take the property out: Hubricon says who signed, and when.`); continue; }
      if (!isObject(x) || Object.keys(x).some((f) => !["means", "roles", "locks"].includes(f)) || typeof x.means !== "string" || !x.means.trim() || x.means.length > 200) { no(`${sa} is { means: "it may be made", roles, locks }.`); continue; }
      const locks = x.locks ?? false;
      if (locks !== true && locks !== false && !(Array.isArray(locks) && locks.length && locks.every((p) => own(k.properties, p)))) no(`${sa}.locks is true, false, or a list of the properties nobody changes once it is signed.`);
      signs[s] = { means: x.means.trim(), roles: x.roles ?? [], locks };
    }
    const key = k.key ?? Object.keys(properties)[0];
    if (!own(properties, key) || properties[key].type !== "text") no(`${at}.key names the text property that says which one each is.`);
    if (k.title !== undefined && (!own(properties, k.title) || properties[k.title].type !== "text")) no(`${at}.title names the text property a reminder and Today call each one by.`);
    if (say.length > before) continue;
    // the map's own rules for a kind: its name, its words and what it may not take
    const as = (p) => (own(LET, p) ? LET[p] : p), c = checkKind({ id: k.id, name: k.name, plural: k.plural, means: k.means, key: as(key), properties: Object.fromEntries(Object.entries(properties).map(([p, { renamed, numbered, asks, plain: _said, ...f }]) => [as(p), { ...f, ...(f.type === "time" ? { type: "text" } : {}) }])), order: Object.keys(properties).map(as) }, {});
    if (c.say) { no(`${at}: ${c.say}`); continue; }
    if (c.kind.id !== k.id) { no(`${at}.id: use ${c.kind.id}.`); continue; }
    const kept = c.kind.spec;
    out.adds.push({ id: k.id, name: kept.name, plural: kept.plural, means: kept.means, key, ...(k.title && k.title !== key ? { title: k.title } : {}), properties: Object.fromEntries(Object.keys(properties).map((p) => [p, { ...properties[p], ...(kept.properties?.[as(p)] ?? {}), type: properties[p].type }])), links, ...(Object.keys(signs).length ? { signs } : {}), ...(Object.keys(sheet).length ? { sheet } : {}) });
  }
  if (out.adds.length > 10) no("adds: at most 10 kinds in one piece.");
  const mine = builtKinds([out]), fieldsOf = (k) => (own(mine, k) ? mine[k].fields : own(otherKinds, k) ? otherKinds[k].fields : own(map.kinds, k) ? map.propertiesOf(k) : null);

  // ── what it reads ──
  if (raw.reads !== undefined && !isObject(raw.reads)) no("reads is { kind: [properties] }.");
  for (const [k, ps] of Object.entries(isObject(raw.reads) ? raw.reads : {})) {
    const fields = fieldsOf(k);
    if (ids.includes(k)) continue;   // what a piece adds it reads, all of it, said or not
    if (!fields) { no(`reads.${k} isn't a kind on the owner's map. They are ${[...Object.keys(map.kinds), ...Object.keys(otherKinds)].join(", ")}.`); continue; }
    if (!Array.isArray(ps) || !ps.length) { no(`reads.${k} lists the properties it reads.`); continue; }
    const odd = ps.filter((p) => !own(fields, p));
    if (odd.length) no(`reads.${k}: no ${odd.join(", ")} there. It has ${Object.keys(fields).join(", ")}.`);
    out.reads[k] = [...new Set(ps.filter((p) => own(fields, p)))];
  }

  // ── what it may change, and who may ──
  const roles = (v, at) => { if (!Array.isArray(v)) { no(`${at} is a list of roles.`); return []; } const odd = v.filter((r) => !GIVEN.includes(r)); if (odd.length) no(`${at}: ${odd.map(String).join(", ")} isn't a role to give. They are ${GIVEN.join(", ")}; the owner always may.`); return GIVEN.filter((r) => v.includes(r)); };
  out.open_to = roles(raw.open_to ?? [], "open_to");
  for (const [i, c] of array("changes").entries()) {
    const at = `changes[${i}]`;
    if (!isObject(c)) { no(`${at} is { kind, may, roles }.`); continue; }
    for (const f of Object.keys(c)) if (!["kind", "may", "roles", "only"].includes(f)) no(`${at}.${f} isn't a field here. They are kind, may, roles, only.`);
    if (poor(c.kind)) continue;
    const fields = own(mine, c.kind) ? mine[c.kind].fields : own(otherKinds, c.kind) ? otherKinds[c.kind].fields : null;
    if (!fields) { no(`${at}.kind: a piece changes only what pieces brought (${[...Object.keys(mine), ...Object.keys(otherKinds)].join(", ") || "none yet"}). What came from the owner's files stays as they sent it.`); continue; }
    if (!own(mine, c.kind) && !own(out.reads, c.kind)) no(`${at}: put ${c.kind} in reads too, with what it uses.`);
    if (!Array.isArray(c.may) || !c.may.length || c.may.some((d) => !DOES.includes(d))) no(`${at}.may is a list of ${DOES.join(", ")}.`);
    if (c.only !== undefined && (!Array.isArray(c.only) || !c.only.length || c.only.some((p) => !own(fields, p)))) no(`${at}.only lists properties of ${c.kind}.`);
    const who = roles(c.roles ?? [], `${at}.roles`), shut = who.filter((r) => !out.open_to.includes(r));
    if (shut.length) no(`${at}: ${list(shut)} may change it but may not open it. Add them to open_to.`);
    out.changes.push({ kind: c.kind, may: DOES.filter((d) => Array.isArray(c.may) && c.may.includes(d)), roles: who, ...(Array.isArray(c.only) ? { only: [...new Set(c.only)] } : {}) });
  }
  for (const [i, k] of out.adds.entries()) for (const [s, x] of Object.entries(k.signs ?? {})) {
    x.roles = roles(x.roles, `adds[${i}].signs.${s}.roles`); const shut = x.roles.filter((r) => !out.open_to.includes(r));
    if (shut.length) no(`adds[${i}].signs.${s}: ${list(shut)} may sign but may not open it. Add them to open_to.`);
    if (!out.changes.some((c) => c.kind === k.id)) no(`adds[${i}].signs.${s}: nobody can add or change ${k.id}, so there is nothing to sign. Say who may, in changes.`);
  }
  if (out.changes.length > 30) no("changes: at most 30 lines.");

  // ── what may not be saved, Today, what it doesn't do, its checks ──
  const readable = (k) => (own(mine, k) ? mine[k].fields : own(otherKinds, k) && own(out.reads, k) ? Object.fromEntries(out.reads[k].map((p) => [p, otherKinds[k].fields[p]])) : null);
  const linksOf_ = (k) => (mine[k] ?? otherKinds[k])?.links ?? {}, rules = checkRules(array("rules").filter((r) => !poor(r?.kind)), { adds: out.adds, fieldsOf, readsOf: (k) => (own(mine, k) ? null : out.reads[k] ?? []), total: (c, at, fields, kind) => totalSay(c, at, { fields, kind, of: readable, links: linksOf_ }), roles, open_to: out.open_to, no }); if (rules.length) out.rules = rules;
  for (const [i, t] of array("today").entries()) {
    if (poor(t?.kind)) continue;
    const at = `today[${i}]`, fields = isObject(t) && own(mine, t.kind) ? { ...mine[t.kind].fields, ...STAMPS, ...signFields(mine[t.kind]) } : null;
    if (!isObject(t)) { no(`${at} is { kind, when, title, day }.`); continue; }
    for (const f of Object.keys(t)) if (!["kind", "when", "title", "day"].includes(f)) no(`${at}.${f} isn't a field here. They are kind, when, title, day.`);
    if (!fields) { no(`${at}.kind is one this piece adds.`); continue; }
    if (!Array.isArray(t.when) || !t.when.length || t.when.length > 6) no(`${at}.when is 1 to 6 conditions.`);
    else for (const [j, c] of t.when.entries()) { const s = isTotal(c) ? totalSay(c, `${at}.when[${j}]`, { fields, kind: t.kind, of: readable, links: linksOf_ }) : conditionSay(c, fields, `${at}.when[${j}]`, { two: true }); if (s) no(s); }
    const title = text(t.title, `${at}.title`, 120), odd = [...title.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).filter((p) => !own(fields, p) && !(p === "total" && Array.isArray(t.when) && t.when.some(isTotal)));
    if (own(fields, "total") && Array.isArray(t.when) && t.when.some(isTotal)) no(`${at}: {total} is what a total comes to, and ${t.kind} has a property called total. Call that property something fuller.`);
    if (odd.length) no(`${at}.title: no ${odd.join(", ")} on ${t.kind}.`);
    if (t.day !== undefined && (!own(fields, t.day) || fields[t.day].type !== "date")) no(`${at}.day is a date property of ${t.kind}.`);
    out.today.push({ kind: t.kind, when: t.when, title, ...(t.day ? { day: t.day } : {}) });
  }
  if (out.today.length > 6) no("today: at most 6.");
  const reminders = checkReminders(array("reminders").filter((r) => !poor(r?.kind)), { kinds: mine, changes: out.changes, open_to: out.open_to, no }); if (reminders.length) out.reminders = reminders;
  for (const [k, most, max] of [["not", 10, 200], ["checks", 20, 120], ["looks", 6, 120]]) { const xs = array(k); if (xs.length > most) no(`${k}: at most ${most}.`); out[k] = xs.map((x, i) => text(x, `${k}[${i}]`, max)); }
  if (new Set([...out.checks, ...out.looks]).size !== out.checks.length + out.looks.length) no("checks and looks: two have the same name."); if (!out.looks.length) delete out.looks;
  if (say.length) return { say };

  // ── a price never reaches someone who may not see it ──
  const passed = copies({ ...out, hide_money }, map, Object.values(others));
  if (passed.length) return { say: passed };
  return { manifest: out };
}

/** Everything a manifest reads: what it lists, and all of what it adds. */
export const readsOf = (m) => ({ ...m.reads, ...Object.fromEntries(m.adds.map((k) => [k.id, Object.keys(k.properties)])) });

export function moneyIn(m, map, others = []) {
  const shape = shapeOf(map, [...others, m]), { needs, props } = shape.held.get(m), kept = [];
  for (const [k, ps] of Object.entries(readsOf(m))) if (shape.kinds[k]?.built && !shape.kinds[k].books.length) for (const p of ps) if (ticked(shape.kinds[k].fields[p])) kept.push(`${k}.${p}`);
  return { needs: ["costs", "prices"].filter((n) => needs.has(n)), props, kept };
}
/** Whichever of the two pieces came first: one that reads a price and can write money that somebody without prices sees in another. */
export function copies(m, map, others = []) {
  const all = [...others, m], shape = shapeOf(map, all), out = [];
  for (const w of all) {
    const { needs, props } = shape.held.get(w); if (!needs.size) continue;
    for (const c of w.changes) {
      const owner = all.find((x) => x !== w && x.adds.some((k) => k.id === c.kind)), def = shape.kinds[c.kind]; if (!owner || (w !== m && owner !== m)) continue;
      const can = Object.keys(def.fields).filter((p) => byUnit(def.fields[p]) && (c.may.includes("add") || (c.may.includes("edit") && (!c.only || c.only.includes(p))))), who = def.sees.filter((r) => [...needs].some((n) => !ROLES[r][n]));
      if (can.length && who.length) out.push(`"${w.name}" reads ${list(props.slice(0, 3))} and can change ${list(can.map((p) => `${c.kind}.${p}`))}, which ${list(who.map(NAME))} ${who.length === 1 ? "sees" : "see"} in "${owner.name}". A price could be copied into it. Let "${w.name}" only edit what isn't money, with "only", or take the price out of it.`);
    }
  }
  return [...new Set(out)];
}

/** What closes it by itself to a role that sees what that role usually does, in words for whoever writes it: null when nothing does. */
export function closedSaid(m, map, others = []) {
  const shape = shapeOf(map, [...others, m]), from = inIt(m, shape), shut = m.open_to.map((r) => [r, barred(m, { role: r, ...ROLES[r] }, map, others, shape)]).filter(([, of]) => of.length), roles = shut.filter(([, of]) => !of.every((t) => typedHere(m, from, t))).map(([r]) => r), apart = shut.filter(([r]) => !roles.includes(r));
  const left = apart.length ? `${up(theAll([...new Set(apart.flatMap(([, of]) => of.flatMap((t) => from.get(t).of)))]))} starts out hidden from ${list(apart.map(([r]) => NAME(r)))}: the owner says at Turn it on who sees it, and who opens the piece without it. A read leaves it out of their rows, so draw without it.` : null;
  if (!roles.length) return left;
  const of = [...new Set(roles.flatMap((r) => barred(m, { role: r, ...ROLES[r] }, map, others, shape)))].map((t) => from.get(t)), props = [...new Set(of.filter((x) => !x.held).flatMap((x) => x.of))], code = [...new Set(of.filter((x) => x.held).flatMap((x) => x.of))], through = [...new Set(of.map((x) => x.by).filter(Boolean))], before = of.some((x) => !x.of.length && !x.by);
  return `Closed by itself to ${list(roles.map(NAME))}, and to anybody else who may not see the money in it: ${[props.length ? `it reads ${list(props.slice(0, 6))} and also saves, so one could end up in what they see` : "", code.length ? `a figure in its code is the ${list(code.slice(0, 4))} of something in the owner's books` : "", through.length ? `it shows what ${list(through.map((x) => `"${x}"`))} ${through.length === 1 ? "changes" : "change"}, and that could hold a cost or a price` : "", before ? "software that could read a cost or a price was able to change things in it before" : ""].filter(Boolean).join(", and ")}. The owner can open it to people by name. If they work in it, leave the money out and show it in a second piece.${left ? ` ${left}` : ""}`;
}
/** Money typed into a kind of its own that the owner hides, and nothing it reads, shows or once held. */
const typedHere = (m, from, t) => { const [s, r, at] = t.split(":"); return s === "role" && m.open_to.includes(r) && from.get(t).by === null && from.get(t).of.length > 0 && m.adds.some((k) => k.id === at.split(".")[0]); };
export function closedTo(m, people, map, others = []) {
  const shape = shapeOf(map, [...others, m]), from = inIt(m, shape), out = [];
  for (const p of people) {
    if (!m.open_to.includes(p.role)) continue;
    const seat = seatFrom(p), of = barred(m, seat, map, others, shape); if (!of.length) continue;
    // opened once, for less than it can show now: the owner is told what is new
    const open = letIn(m, p.id, seat, of), had = open ? null : (m.let_in ?? []).find((x) => x.id === p.id && sameSeat(x, seat)) ?? null, names = (ts) => [...new Set(ts.filter((t) => !t.includes(".") || !ts.includes(t.split(".")[0])).map((t) => fieldOf(t, shape.kinds)))];
    // what this one's own ticks decide is asked at Turn it on: said apart, so the words there follow the ticks
    out.push({ id: p.id, name: p.name, role: p.role, of, fields: names(of), open, ...(had ? { lost: names(of.filter((t) => !had.of.includes(t))), had: names(had.of) } : {}), typed: of.every((t) => typedHere(m, from, t)) });
  }
  const lost = new Map(); for (const p of out) if (p.lost) { const k = JSON.stringify([p.had, p.lost]); lost.set(k, [...(lost.get(k) ?? []), p]); }
  return { people: out.map(({ had, ...p }) => p), says: whyIn(m, out.filter((x) => !x.open), from), apart: whyIn(m, out.filter((x) => !x.open && !x.typed), from), opened: whyIn(m, out.filter((x) => x.open), from),
    lost: [...lost.values()].map((ps) => `You opened it to ${list(ps.map((p) => p.name))} for ${theAll(ps[0].had)}. Now it can also show ${theAll(ps[0].lost)}, so it closes to them again.`) };
}
/** A draft as it would be with everybody let in whom only the money typed into it keeps out: they open it with that left out, as the owner is asked at Turn it on. */
export const asLeft = (m, people, map, others = []) => ({ ...m, let_in: [...(m.let_in ?? []), ...closedTo(m, people, map, others).people.filter((p) => !p.open && p.typed).map(({ id, role, of }) => { const { costs, prices } = seatFrom(people.find((p) => p.id === id)); return { id, role, costs, prices, of }; })] });
/** Why, in words that name who. Nothing here says it is safe: it says what could happen. */
function whyIn(m, people, from) {
  const asks = besideIn(m).length > 0, groups = new Map(); for (const p of people) { const k = p.of.join(); groups.set(k, [...(groups.get(k) ?? []), p]); }
  return [...groups.values()].flatMap((ps) => {
    const who = list(ps.map((p) => p.name)), of = ps[0].of, uniq = (xs) => [...new Set(xs)], code = uniq(of.filter((t) => from.get(t).held).flatMap((t) => from.get(t).of)), mine = of.filter((t) => from.get(t).of.length && !from.get(t).held), sights = uniq(mine.map((t) => t.split(":")[0]).filter((s) => SIGHTS.includes(s))), typed = uniq(mine.filter((t) => t.startsWith("role:")).flatMap((t) => from.get(t).of));
    const rest = of.filter((t) => !from.get(t).of.length), through = uniq(rest.map((t) => from.get(t).by).filter(Boolean)), before = rest.filter((t) => !from.get(t).by);
    return [sights.length ? `This software can read ${list(sights)}. ${asks ? `A box you tick for ${who} could hold a figure worked out from one.` : `What it saves could tell ${who} of one.`}` : "", typed.length ? `${up(theAll(typed))} typed into it ${typed.length === 1 ? "is" : "are"} hidden from ${who}. ${asks ? `A box you tick could hold a figure worked out from ${typed.length === 1 ? "it" : "them"}.` : `What it saves could tell them of ${typed.length === 1 ? "it" : "them"}.`}` : "",
      code.length ? `Its code has a figure that is ${theAll(code)} of something in your books, and whoever opens it is sent that.` : "",
      through.length ? `It shows what ${list(through)} ${through.length === 1 ? "changes" : "change"}, and money ${who} may not see could be told by that.` : "", before.length && !through.length ? `Software that could read money ${who} may not see was able to change things in it, and that money could be in them.` : ""].filter(Boolean).join(" ");
  });
}

export function mayOpen(m, seat, map, others = [], me = null) {
  if (seat.role !== "owner" && !m.open_to.includes(seat.role)) return "This one isn't open to your role. The owner can change who opens it.";
  const of = barred(m, seat, map, others); if (!of.length || letIn(m, me?.id, seat, of)) return null;
  return "This one could show you costs or prices you may not see, so it is closed to you. The owner can open it to you, or have one made without them.";
}
/** What those of a kind are called: by the piece that keeps them, or the map. */
const those = (kinds, kind) => (own(kinds, kind) ? kinds[kind].plural.toLowerCase() : "of those");
/** kinds: every kind this piece can meet, for what each is called ({ [id]: { plural, fields } }). */
export function mayDo(m, seat, op, kind, props = [], kinds = builtKinds([m])) {
  const of = m.changes.filter((c) => c.kind === kind && c.may.includes(op)), owner = seat.role === "owner";
  if (!of.length) return `This piece doesn't ${op} any ${those(kinds, kind)}. Its manifest has to say so first.`;
  const mine = owner ? of : of.filter((c) => c.roles.includes(seat.role));
  if (!mine.length) return `Your role can't ${op} that here. The owner can change it.`;
  const odd = op === "edit" && mine.every((c) => c.only) ? props.find((p) => !mine.some((c) => c.only.includes(p))) : null;
  return odd == null ? null : owner ? `This piece doesn't change ${theOne(kinds[kind], odd)}. Its manifest has to say so first.` : `Your role can't change ${theOne(kinds[kind], odd)} here. The owner can change it.`;
}

/** null, or why this person can't put this sign-off on, or take it off (`signed`: the one that is on). */
export function maySign(m, seat, me, def, kind, sign, signed = null, kinds = builtKinds([m])) {
  if (!m.adds.some((k) => k.id === kind) && !m.changes.some((c) => c.kind === kind)) return `This piece doesn't change any ${those(kinds, kind)}. Its manifest has to say so first.`;
  if (seat.role === "owner") return null;
  if (signed) return signed.id === me.id ? null : `${signed.by ?? "Somebody else"} signed that. Only they or the owner can take it off.`;
  return def.signs[sign].roles.includes(seat.role) ? null : "Your role can't sign that. The owner can change who does.";
}

/** before: { was, hide_money }, the version before and what the owner said of it, so what is asked now is known from what they settled. */
export function saidOf(m, map, others = [], before = {}) {
  const all = [...others, m], built = builtKinds(all), name = (k) => (built[k] ?? map.kinds[k])?.plural ?? `${inWords(k)} (gone)`, brought = new Set(m.adds.map((k) => k.id)), shape = shapeOf(map, all), has = moneyIn(m, map, others);
  // a kind it reads may be gone since: the piece that kept it was taken out
  const money = (k, p) => (!built[k] && !own(map.kinds, k) ? false : built[k] ? isMoney(built[k].fields[p]) : Boolean(needsOf(k, p, shape).length || needsOf(k, null, shape).length)), mine = typedIn(m, map, others);
  return {
    reads: Object.entries(m.reads).map(([k, ps]) => { const src = built[k] || !map.kinds[k] ? null : sourcesOf(map, k, ps); return { name: name(k), of: ps.map((p) => ({ name: called(built[k], p), money: money(k, p), from: built[k] ? "entered in Hubricon" : src?.of[p] ?? src?.file ?? null })) }; }),
    keeps: m.adds.map((k) => ({ name: k.plural, of: Object.keys(k.properties).map((p) => ({ name: called(k, p), money: money(k.id, p) })) })),
    signs: m.adds.flatMap((k) => Object.entries(k.signs ?? {}).map(([, x]) => ({ name: k.name, means: x.means, who: ["You", ...x.roles.map(NAME)], locks: x.locks === true || (x.locks ? x.locks.map((p) => called(k, p)) : false) }))),
    rules: (m.rules ?? []).map((r) => ({ say: r.say, how: ruleSaid(r, ROLES) })),
    numbered: m.adds.flatMap((k) => Object.entries(k.properties).filter(([, f]) => f.numbered).map(([p, f]) => ({ name: k.name, of: numberName(k, p), from: `${f.numbered.before ?? ""}${f.numbered.from}` }))),
    // money typed into it, and who sees that: the owner's to say before it goes on
    typed: mine.length && m.open_to.length ? { ids: mine, says: theAll(mine.map((x) => called(built[x.split(".")[0]], x.split(".")[1]))), of: mine.map((x) => called(built[x.split(".")[0]], x.split(".")[1])), roles: m.open_to.map((r) => ({ id: r, name: NAME(r), sees: !m.hide_money?.includes(r) })), maybe: maybeCost(m, freshMoney(m, map, others, before)) } : null,
    // a number nobody could tell from its unit and its words: the owner's to say, and money until they do
    ask: m.adds.flatMap((k) => Object.entries(k.properties).flatMap(([p, f]) => [...(f.asks || f.cash ? [{ id: `${k.id}.${p}`, name: called(k, p), of: k.plural, ...(f.asks ? { unit: f.unit, word: askedFor(p, f) } : {}), ...(f.cash ? { sheet: true } : {}), money: f.cash ? f.cash !== "show" : !f.plain }] : []), ...["cashc", "cashw"].filter((at) => f[at]?.tags?.length).map((at) => ({ id: `${k.id}.${p}${WAY[at]}`, name: called(k, p), of: k.plural, sheet: true, [at === "cashw" ? "words" : "boxes"]: true, ...(perhaps(f[at]) ? { maybe: true } : {}), money: hidden_(f[at]).length > 0 }))])),
    changes: m.changes.map((c) => ({ name: name(c.kind), new: brought.has(c.kind), may: c.may, only: (c.only ?? []).map((p) => called(built[c.kind], p)), who: ["You", ...c.roles.map(NAME)] })),
    open: ["You", ...m.open_to.map(NAME)], money: has.needs, not: m.not,
  };
}

// ── what it reads that is no longer there ──
/** Which of what it reads holds anything now: { [kind]: { n, props: [those with a value somewhere] } }. Kept beside a version when it is turned on. */
export function standsIn(m, map) {
  const out = {};
  for (const [k, ps] of Object.entries(m.reads)) { if (!own(map.kinds, k)) continue; const all = map.things(k); out[k] = { n: all.length, props: ps.filter((p) => all.some((x) => x[p] != null && x[p] !== "")) }; }
  return out;
}
/** [{ kind, property, says }]: a kind or a property it reads that is off the map, or that held something at `before` and holds nothing now. */
export function missingFrom(m, map, before = null, others = []) {
  const out = [], built = builtKinds(others), now = standsIn(m, map);
  for (const [k, ps] of Object.entries(m.reads)) {
    if (own(built, k)) { for (const p of ps) if (!own(built[k].fields, p)) out.push({ kind: k, property: p, says: `${called(built[k], p)} is no longer kept on ${built[k].plural}` }); continue; }
    if (!own(map.kinds, k)) { out.push({ kind: k, property: null, says: `${inWords(k)} is no longer on your map` }); continue; }
    const name = map.kinds[k].plural.toLowerCase(), had = before?.[k];
    if (had?.n && !now[k].n) { out.push({ kind: k, property: null, says: `there are no ${name} in your files any more` }); continue; }
    for (const p of ps) {
      if (!own(map.propertiesOf(k), p)) out.push({ kind: k, property: p, says: `${inWords(p)} is no longer on your ${name}` });
      else if (had?.props.includes(p) && !now[k].props.includes(p)) out.push({ kind: k, property: p, says: `your files no longer say ${inWords(p)} for ${name}` });
    }
  }
  return out;
}
