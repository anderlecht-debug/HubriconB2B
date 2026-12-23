/**
 * What a piece of software written by the owner's Claude declares (docs/build/BUILDER.md, section 2). The server holds every call its code
 * makes to this, so nothing here is taken on trust: an unknown field is refused, and so is one that names something not there.
 *
 *   checkManifest(raw, { map, others, hide_money })   { manifest } tidied, or { say: [what to fix] }. map: lib/ontology.js ontologyOf; others: the
 *                                           manifests of this business's other pieces, by id
 *   builtKinds(manifests)                   { [kind]: def } in the map's own shape, so lib/access.js needsOf reads them too
 *   moneyIn(manifest, map, others)          { needs: ["costs", "prices"], props: ["order.total_usd"], kept: ["rental.fee"] } what in it is a cost or a
 *                                           price from the books, and the money that was only ever typed in, which the owner says who sees
 *   shapeOf(map, manifests)                 the map's kinds and the built ones, with hides(seat, kind, prop, entry): is it held back from this person
 *   copies(manifest, map, others)           [words]: where a price from the books could be written into money somebody without prices sees
 *   carried(manifest, map, others)          Map { "costs" | "prices" | "role:sales" => { of, by } }: money that could stand in what this piece shows or
 *                                           writes, words included, and where from. by: the piece it came through, or null when this one reads it itself
 *   barred(manifest, seat, map, others)     [what of it this person may not see]: any, and the piece is closed to them until the owner opens it
 *   mayOpen(manifest, seat, map, others, me)    null, or why this person may not. Asked at every open and every call. A manifest handed to these carries
 *                                           what is kept beside it: hide_money, marks ({ kind: [what those who saved it saw] }) and let_in (whom the owner
 *                                           opened it to)
 *   closedTo(manifest, people, map, others) for the owner: whom it is closed to by itself, whom they opened it to, and why, in words
 *   mayDo(manifest, seat, op, kind, props)  null, or why not
 *   saidOf(manifest, map, others)           what it reads, what it can change and who can open it, in plain words, for the owner to read
 *   standsIn(manifest, map), missingFrom(manifest, map, before, others)    what it reads that is no longer there
 *
 * Pure: no clock, no storage, no network.
 */
import { GIVEN, ROLES, needsOf } from "../access.js";
import { checkKind } from "../ontology.js";
import { checkReminders } from "./remind.js";
import { sourcesOf } from "./sources.js";

export const FILES = ["manifest.json", "index.html", "style.css", "app.js", "checks.js"];
export const MAX_FILES = 200_000;
export const DOES = ["add", "edit", "remove"];
export const OPS = ["=", "!=", "<", "<=", ">", ">=", "in", "contains", "empty", "filled"];
export const TYPES = ["text", "number", "date", "time", "yes/no"];
const TOP = ["name", "does", "adds", "reads", "changes", "open_to", "today", "reminders", "not", "checks"], KIND = ["id", "name", "plural", "means", "key", "properties", "links", "sheet", "signs"], PROP = ["type", "means", "unit", "choices", "renamed", "numbered"];
const ID = /^[a-z][a-z0-9_]{0,39}$/;
/** Names every row has already, and what to call a property instead. */
export const KEPT = { by: "made_by", day: "due", key: "code", linked: "goes_with" };
const KEPT_SAID = "by, who entered it; day, the day it was entered; key, which one it is; linked, what it goes with";
/** Words the owner's own lists keep for themselves and a piece may use: they are checked under another name, and put back. */
const LET = { line: "own_line", sheet: "own_sheet" };
const NAME = (r) => ROLES[r].name;
const isObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x), own = (o, k) => typeof k === "string" && Object.hasOwn(o ?? {}, k);
const list = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0] ?? "");
export const inWords = (p) => String(p).replace(/_usd$/, "").replace(/_pct$/, " percent").replace(/_/g, " ");

/** Money in what a piece keeps: its unit says so, and nothing else does. A note about an invoice isn't a price. */
const MONEY = /[$€£¥]|\b(usd|cad|aud|eur|gbp|dollars?|cents?|euros?|money)\b/i;
export const isMoney = (f) => f?.type === "number" && MONEY.test(f.unit ?? "");

/** What a sign-off puts on a thing, to read like anything else: who, and when. */
export const signFields = (def) => Object.fromEntries(Object.entries(def?.signs ?? {}).flatMap(([s, x]) => [[`${s}_by`, { type: "text", means: `who said ${x.means}` }], [`${s}_at`, { type: "time", means: `when it was said that ${x.means}` }]]));

/** sees: the roles that see the money typed into it, which are those its piece is open to, less the ones the owner said not (hide_money). */
export function builtKinds(manifests) {
  const out = {};
  for (const m of manifests) for (const k of m.adds) out[k.id] = { own: true, built: true, name: k.name, plural: k.plural, means: k.means, keyProp: k.key, titleProp: k.key, fields: k.properties, links: k.links, signs: k.signs ?? {}, sees: (m.open_to ?? []).filter((r) => !m.hide_money?.includes(r)), books: [] };
  return out;
}
/** What of the owner's own files a manifest reads that is a cost or a price: { needs, props }. */
const fromBooks = (m, map) => {
  const needs = new Set(), props = [];
  for (const [k, ps] of Object.entries(m.reads ?? {})) {
    if (!own(map.kinds, k)) continue;
    const whole = needsOf(k, null, map); whole.forEach((n) => needs.add(n)); if (whole.length) props.push(k);
    for (const p of ps) { const n = needsOf(k, p, map); n.forEach((x) => needs.add(x)); if (n.length && !whole.length) props.push(`${k}.${p}`); }
  }
  return { needs, props };
};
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
      for (const [k, ps] of Object.entries(m.reads ?? {})) if (own(built, k) && !mine.has(k)) for (const p of ps) if (isMoney(built[k].fields[p])) for (const n of built[k].books) if (!h.needs.has(n)) { h.needs.add(n); h.props.push(`${k}.${p}`); more = true; }
      for (const k of mine) if (built[k].books.length !== h.needs.size) { built[k].books = ["costs", "prices"].filter((n) => h.needs.has(n)); more = true; }
    }
  }
  const shape = { kinds, held, propertiesOf: (k) => (own(built, k) ? built[k].fields : map.propertiesOf(k)) };
  /** entry: what was saved while its piece could see a cost or a price carries that with it, whatever a later version reads. */
  shape.hides = (seat, k, p = null, entry = null) => {
    if (!own(built, k)) return needsOf(k, p, shape).some((n) => !seat[n]);
    if (p == null || !isMoney(built[k].fields[p])) return false;
    if ([...built[k].books, ...(entry?.books ?? []).filter((n) => SIGHTS.includes(n))].some((n) => !seat[n])) return true;
    return seat.role !== "owner" && !built[k].sees.includes(seat.role);
  };
  /**
   * What money could stand in the words each piece writes. A piece that reads a cost or a price, or money typed in that somebody may not see, could write
   * it into anything it changes, so all of that counts as holding it; and so does all that a piece reading that writes, through any number of them.
   */
  shape.carries = new Map(manifests.map((m) => [m, new Map()])); shape.words = new Map(manifests.map((m) => [m, new Map()]));
  const writes = new Map(manifests.map((m) => [m, new Set(m.changes.filter((c) => c.may.some((d) => d !== "remove")).map((c) => c.kind))])), keeper = new Map(manifests.flatMap((m) => m.adds.map((k) => [k.id, m])));
  const seen = (m) => [...new Set([...m.adds.map((k) => k.id), ...Object.keys(m.reads ?? {}).filter((k) => own(built, k))])];
  for (const m of manifests) {
    const mine = shape.carries.get(m), h = held.get(m);
    for (const n of h.needs) mine.set(n, { of: h.props.map((x) => inWords(x.split(".").at(-1))), by: null });
    for (const k of seen(m)) {
      const keeps = keeper.get(k), all = keeps === m ? Object.keys(built[k].fields) : m.reads?.[k] ?? [], money = all.filter((p) => isMoney(built[k].fields[p]));
      if (money.length && !built[k].books.length) for (const r of GIVEN) if (!built[k].sees.includes(r)) mine.set(`role:${r}`, { of: money.map(inWords), by: null });
      // what was saved while something could see money keeps that, whatever its piece reads now
      const sees = Object.values(built[k].fields).some(isMoney) ? built[k].sees : [];
      for (const x of keeps?.marks?.[k] ?? []) { const t = x.replace(/^words:/, ""); if (!sees.some((r) => t === `role:${r}`)) shape.words.get(m).set(t, { of: [], by: null, was: built[k].plural.toLowerCase() }); }
    }
  }
  for (let more = true; more;) {
    more = false;
    for (const m of manifests) for (const w of manifests) if (w !== m && seen(m).some((k) => writes.get(w).has(k))) for (const from of [shape.carries, shape.words]) for (const t of from.get(w).keys()) if (!shape.words.get(m).has(t)) { shape.words.get(m).set(t, { of: [], by: w.name }); more = true; }
  }
  return shape;
}
const SIGHTS = ["costs", "prices"];
export function carried(m, map, others = [], shape = shapeOf(map, [...others, m])) { return new Map([...shape.words.get(m), ...shape.carries.get(m)]); }
/** What a save by this piece is marked with: "costs" for what it reads itself, "words:costs" for what could only have come to it in words. */
export const marksOf = (m, shape) => { const own_ = shape.held.get(m).needs; return [...SIGHTS.filter((n) => own_.has(n)), ...[...carried(m, null, [], shape).keys()].filter((t) => !own_.has(t)).map((t) => `words:${t}`)]; };
/** Money it reads and only shows is left out field by field. Money in words can't be, nor what a piece that saves could have put into them. */
const inIt = (m, shape) => new Map([...shape.words.get(m), ...(m.changes.length ? shape.carries.get(m) : [])]);
const blind = (t, seat) => (t.startsWith("role:") ? seat.role === t.slice(5) : !seat[t]);
export function barred(m, seat, map, others = [], shape = shapeOf(map, [...others, m])) { return seat.role === "owner" ? [] : [...inIt(m, shape).keys()].filter((t) => blind(t, seat)).sort(); }
/** A manifest with what is kept beside it: who the owner said doesn't see the money typed in, whom they opened it to, and what those who saved in it saw. */
export const asKept = (manifest, piece, marks = {}) => ({ ...manifest, hide_money: piece?.hide_money ?? [], let_in: piece?.let_in ?? [], marks });
/** Opened to this person by the owner, for all of this, while what they see was what it is now. A change to what they see and it is looked at afresh. */
export const letIn = (m, id, seat, of) => (m.let_in ?? []).some((x) => x.id === id && x.role === seat.role && x.costs === seat.costs && x.prices === seat.prices && of.every((t) => x.of.includes(t)));

/** One condition, against a kind's properties: null, or what is wrong with it. */
export function conditionSay(c, fields, at) {
  if (!isObject(c)) return `${at} is { property, op, value }.`;
  const odd = Object.keys(c).find((k) => !["property", "op", "value"].includes(k));
  if (odd) return `${at}.${odd} isn't a field: a condition is { property, op, value }.`;
  if (!own(fields, c.property)) return `${at}.property is one of ${Object.keys(fields).join(", ")}.`;
  if (!OPS.includes(c.op)) return `${at}.op is one of ${OPS.join(" ")}.`;
  if (["empty", "filled"].includes(c.op)) return null;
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
  for (const [i, x] of (c.where ?? []).entries()) { const s = conditionSay(x, their, `${at}.where[${i}]`); if (s) return s; }
  if (!["=", "!=", "<", "<=", ">", ">="].includes(c.op)) return `${at}.op is one of = != < <= > >=.`;
  if (typeof c.value === "number" ? !Number.isFinite(c.value) : !(isObject(c.value) && Object.keys(c.value).join() === "property" && own(fields, c.value.property) && fields[c.value.property].type === "number")) return `${at}.value is a number, or { "property": one of ${kind}'s numbers }.`;
  return null;
}

export function checkManifest(raw, { map, others = {}, hide_money = [] }) {
  if (!isObject(raw)) return { say: ["manifest.json holds one object."] };
  const say = [], no = (s) => { say.push(s); }, text = (v, at, max) => { if (typeof v !== "string" || !v.trim()) { no(`${at} is words.`); return ""; } if (v.length > max) no(`${at} is at most ${max} characters.`); return v.trim(); };
  for (const k of Object.keys(raw)) if (!TOP.includes(k)) no(`"${k}" isn't a field of a manifest. They are ${TOP.join(", ")}.`);
  const array = (k) => { if (raw[k] === undefined) return []; if (!Array.isArray(raw[k])) { no(`${k} is a list.`); return []; } return raw[k]; };
  const out = { name: text(raw.name, "name", 40), does: text(raw.does, "does", 200), adds: [], reads: {}, changes: [], open_to: [], today: [], not: [], checks: [] };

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
      properties[p] = { type: f.type, means: f.means, ...(f.numbered ? { numbered: f.numbered } : {}), ...(f.unit ? { unit: String(f.unit).trim() } : {}), ...(f.choices ? { choices: f.choices } : {}), ...(f.renamed ? { renamed: f.renamed } : {}) };
    }
    const links = {};
    if (k.links !== undefined && !isObject(k.links)) no(`${at}.links is { property: kind }.`);
    for (const [by, to] of Object.entries(isObject(k.links) ? k.links : {})) {
      if (properties[by]?.type !== "text") no(`${at}.links.${by}: a link is made by a text property of ${k.id} that holds the other thing's name.`);
      else if (!linkTo(to) || to === k.id) no(`${at}.links.${by}: "${to}" isn't a kind on the map or in adds.`);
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
      const locks = x.locks ?? true;
      if (locks !== true && locks !== false && !(Array.isArray(locks) && locks.length && locks.every((p) => own(k.properties, p)))) no(`${sa}.locks is true, false, or a list of the properties nobody changes once it is signed.`);
      signs[s] = { means: x.means.trim(), roles: x.roles ?? [], locks };
    }
    const key = k.key ?? Object.keys(properties)[0];
    if (!own(properties, key) || properties[key].type !== "text") no(`${at}.key names the text property that says which one each is.`);
    if (say.length > before) continue;
    // the map's own rules for a kind: its name, its words and what it may not take
    const as = (p) => (own(LET, p) ? LET[p] : p), c = checkKind({ id: k.id, name: k.name, plural: k.plural, means: k.means, key: as(key), properties: Object.fromEntries(Object.entries(properties).map(([p, { renamed, numbered, ...f }]) => [as(p), { ...f, ...(f.type === "time" ? { type: "text" } : {}) }])), order: Object.keys(properties).map(as) }, {});
    if (c.say) { no(`${at}: ${c.say}`); continue; }
    if (c.kind.id !== k.id) { no(`${at}.id: use ${c.kind.id}.`); continue; }
    const kept = c.kind.spec;
    out.adds.push({ id: k.id, name: kept.name, plural: kept.plural, means: kept.means, key, properties: Object.fromEntries(Object.keys(properties).map((p) => [p, { ...properties[p], ...(kept.properties?.[as(p)] ?? {}), type: properties[p].type }])), links, ...(Object.keys(signs).length ? { signs } : {}), ...(Object.keys(sheet).length ? { sheet } : {}) });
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

  // ── Today, what it doesn't do, its checks ──
  const readable = (k) => (own(mine, k) ? mine[k].fields : own(otherKinds, k) && own(out.reads, k) ? Object.fromEntries(out.reads[k].map((p) => [p, otherKinds[k].fields[p]])) : null);
  for (const [i, t] of array("today").entries()) {
    if (poor(t?.kind)) continue;
    const at = `today[${i}]`, fields = isObject(t) && own(mine, t.kind) ? mine[t.kind].fields : null;
    if (!isObject(t)) { no(`${at} is { kind, when, title, day }.`); continue; }
    for (const f of Object.keys(t)) if (!["kind", "when", "title", "day"].includes(f)) no(`${at}.${f} isn't a field here. They are kind, when, title, day.`);
    if (!fields) { no(`${at}.kind is one this piece adds.`); continue; }
    if (!Array.isArray(t.when) || !t.when.length || t.when.length > 6) no(`${at}.when is 1 to 6 conditions.`);
    else for (const [j, c] of t.when.entries()) { const s = isTotal(c) ? totalSay(c, `${at}.when[${j}]`, { fields, kind: t.kind, of: readable, links: (k) => (mine[k] ?? otherKinds[k]).links ?? {} }) : conditionSay(c, fields, `${at}.when[${j}]`); if (s) no(s); }
    const title = text(t.title, `${at}.title`, 120), odd = [...title.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).filter((p) => !own(fields, p) && !(p === "total" && Array.isArray(t.when) && t.when.some(isTotal)));
    if (own(fields, "total") && Array.isArray(t.when) && t.when.some(isTotal)) no(`${at}: {total} is what a total comes to, and ${t.kind} has a property called total. Call that property something fuller.`);
    if (odd.length) no(`${at}.title: no ${odd.join(", ")} on ${t.kind}.`);
    if (t.day !== undefined && (!own(fields, t.day) || fields[t.day].type !== "date")) no(`${at}.day is a date property of ${t.kind}.`);
    out.today.push({ kind: t.kind, when: t.when, title, ...(t.day ? { day: t.day } : {}) });
  }
  if (out.today.length > 6) no("today: at most 6.");
  const reminders = checkReminders(array("reminders").filter((r) => !poor(r?.kind)), { kinds: mine, changes: out.changes, open_to: out.open_to, no }); if (reminders.length) out.reminders = reminders;
  for (const [k, most, max] of [["not", 10, 200], ["checks", 20, 120]]) { const xs = array(k); if (xs.length > most) no(`${k}: at most ${most}.`); out[k] = xs.map((x, i) => text(x, `${k}[${i}]`, max)); }
  if (new Set(out.checks).size !== out.checks.length) no("checks: two have the same name.");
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
  for (const [k, ps] of Object.entries(readsOf(m))) if (shape.kinds[k]?.built && !shape.kinds[k].books.length) for (const p of ps) if (isMoney(shape.kinds[k].fields[p])) kept.push(`${k}.${p}`);
  return { needs: ["costs", "prices"].filter((n) => needs.has(n)), props, kept };
}
/** Whichever of the two pieces came first: one that reads a price and can write money that somebody without prices sees in another. */
export function copies(m, map, others = []) {
  const all = [...others, m], shape = shapeOf(map, all), out = [];
  for (const w of all) {
    const { needs, props } = shape.held.get(w); if (!needs.size) continue;
    for (const c of w.changes) {
      const owner = all.find((x) => x !== w && x.adds.some((k) => k.id === c.kind)), def = shape.kinds[c.kind]; if (!owner || (w !== m && owner !== m)) continue;
      const can = Object.keys(def.fields).filter((p) => isMoney(def.fields[p]) && (c.may.includes("add") || (c.may.includes("edit") && (!c.only || c.only.includes(p))))), who = def.sees.filter((r) => [...needs].some((n) => !ROLES[r][n]));
      if (can.length && who.length) out.push(`"${w.name}" reads ${list(props.slice(0, 3))} and can change ${list(can.map((p) => `${c.kind}.${p}`))}, which ${list(who.map(NAME))} ${who.length === 1 ? "sees" : "see"} in "${owner.name}". A price could be copied into it. Let "${w.name}" only edit what isn't money, with "only", or take the price out of it.`);
    }
  }
  return [...new Set(out)];
}

/** What closes it by itself to a role that sees what that role usually does, in words for whoever writes it: null when nothing does. */
export function closedSaid(m, map, others = []) {
  const shape = shapeOf(map, [...others, m]), roles = m.open_to.filter((r) => barred(m, { role: r, ...ROLES[r] }, map, others, shape).length); if (!roles.length) return null;
  const from = inIt(m, shape), of = [...new Set(roles.flatMap((r) => barred(m, { role: r, ...ROLES[r] }, map, others, shape)))].map((t) => from.get(t)), props = [...new Set(of.flatMap((x) => x.of))], through = [...new Set(of.map((x) => x.by).filter(Boolean))];
  return `Closed by itself to ${list(roles.map(NAME))}, and to anybody else who may not see the money in it: ${[props.length ? `it reads ${list(props.slice(0, 6))} and also saves, so one could end up in words they read` : "", through.length ? `it shows what ${list(through.map((x) => `"${x}"`))} ${through.length === 1 ? "writes, and that" : "write, and those"} could hold a cost or a price in words` : "", !props.length && !through.length ? "what was entered in it before could hold a cost or a price in words" : ""].filter(Boolean).join(", and ")}. The owner can open it to people by name. If they work in it, leave the money out and show it in a second piece.`;
}
const seatFrom = (p) => ({ role: p.role, costs: p.sees_costs === true, prices: p.sees_prices === true });
export function closedTo(m, people, map, others = []) {
  const shape = shapeOf(map, [...others, m]), from = inIt(m, shape), out = [];
  for (const p of people) {
    if (!m.open_to.includes(p.role)) continue;
    const seat = seatFrom(p), of = barred(m, seat, map, others, shape); if (!of.length) continue;
    // what this one's own ticks decide is asked at Turn it on: said apart, so the words there follow the ticks
    out.push({ id: p.id, name: p.name, role: p.role, of, open: letIn(m, p.id, seat, of), typed: of.every((t) => t.startsWith("role:") && from.get(t).by === null && from.get(t).of.length && !m.open_to.every((r) => t !== `role:${r}`)) });
  }
  return { people: out, says: whyIn(m, out.filter((x) => !x.open), from), apart: whyIn(m, out.filter((x) => !x.open && !x.typed), from), opened: whyIn(m, out.filter((x) => x.open), from) };
}
/** Why, in words that name who. Nothing here says it is safe: it says what could happen. */
function whyIn(m, people, from) {
  const groups = new Map(); for (const p of people) { const k = p.of.join(); groups.set(k, [...(groups.get(k) ?? []), p]); }
  return [...groups.values()].flatMap((ps) => {
    const who = list(ps.map((p) => p.name)), of = ps[0].of, mine = of.filter((t) => from.get(t).of.length), sights = mine.filter((t) => SIGHTS.includes(t)), typed = [...new Set(mine.filter((t) => !SIGHTS.includes(t)).flatMap((t) => from.get(t).of))], rest = of.filter((t) => !from.get(t).of.length), through = [...new Set(rest.map((t) => from.get(t).by).filter(Boolean))], before = rest.filter((t) => !from.get(t).by);
    return [sights.length ? `This software can read ${list(sights)}, and it could write one into a note ${who} can read.` : "", typed.length ? `The ${list(typed)} typed into it ${typed.length === 1 ? "is" : "are"} hidden from ${who}, and it could write ${typed.length === 1 ? "it" : "them"} into a note they can read.` : "",
      through.length ? `It shows what ${list(through)} ${through.length === 1 ? "writes" : "write"}, and money ${who} may not see could be in those words.` : "", before.length ? `Things in it were entered by software that could read money ${who} may not see, and it could be in the words.` : ""].filter(Boolean).join(" ");
  });
}

export function mayOpen(m, seat, map, others = [], me = null) {
  if (seat.role !== "owner" && !m.open_to.includes(seat.role)) return "This one isn't open to your role. The owner can change who opens it.";
  const of = barred(m, seat, map, others); if (!of.length || letIn(m, me?.id, seat, of)) return null;
  return "This one could show you costs or prices you may not see, so it is closed to you. The owner can open it to you, or have one made without them.";
}
export function mayDo(m, seat, op, kind, props = []) {
  const of = m.changes.filter((c) => c.kind === kind && c.may.includes(op)), owner = seat.role === "owner";
  if (!of.length) return `This piece doesn't ${op} any ${inWords(kind)}. Its manifest has to say so first.`;
  const mine = owner ? of : of.filter((c) => c.roles.includes(seat.role));
  if (!mine.length) return `Your role can't ${op} that here. The owner can change it.`;
  const odd = op === "edit" && mine.every((c) => c.only) ? props.find((p) => !mine.some((c) => c.only.includes(p))) : null;
  return odd == null ? null : owner ? `This piece doesn't change ${inWords(odd)}. Its manifest has to say so first.` : `Your role can't change ${inWords(odd)} here. The owner can change it.`;
}

/** null, or why this person can't put this sign-off on, or take it off (`signed`: the one that is on). */
export function maySign(m, seat, me, def, kind, sign, signed = null) {
  if (!m.adds.some((k) => k.id === kind) && !m.changes.some((c) => c.kind === kind)) return `This piece doesn't change any ${inWords(kind)}. Its manifest has to say so first.`;
  if (seat.role === "owner") return null;
  if (signed) return signed.id === me.id ? null : `${signed.by ?? "Somebody else"} signed that. Only they or the owner can take it off.`;
  return def.signs[sign].roles.includes(seat.role) ? null : "Your role can't sign that. The owner can change who does.";
}

export function saidOf(m, map, others = []) {
  const all = [...others, m], built = builtKinds(all), name = (k) => (built[k] ?? map.kinds[k])?.plural ?? `${inWords(k)} (gone)`, brought = new Set(m.adds.map((k) => k.id)), shape = shapeOf(map, all), has = moneyIn(m, map, others);
  // a kind it reads may be gone since: the piece that kept it was taken out
  const money = (k, p) => (!built[k] && !own(map.kinds, k) ? false : built[k] ? isMoney(built[k].fields[p]) : Boolean(needsOf(k, p, shape).length || needsOf(k, null, shape).length)), mine = has.kept.filter((x) => brought.has(x.split(".")[0]));
  return {
    reads: Object.entries(m.reads).map(([k, ps]) => { const src = built[k] || !map.kinds[k] ? null : sourcesOf(map, k, ps); return { name: name(k), of: ps.map((p) => ({ name: inWords(p), money: money(k, p), from: built[k] ? "entered in Hubricon" : src?.of[p] ?? src?.file ?? null })) }; }),
    keeps: m.adds.map((k) => ({ name: k.plural, of: Object.keys(k.properties).map((p) => ({ name: inWords(p), money: money(k.id, p) })) })),
    signs: m.adds.flatMap((k) => Object.entries(k.signs ?? {}).map(([, x]) => ({ name: k.name, means: x.means, who: ["You", ...x.roles.map(NAME)], locks: x.locks === true || (x.locks ? x.locks.map(inWords) : false) }))),
    numbered: m.adds.flatMap((k) => Object.entries(k.properties).filter(([, f]) => f.numbered).map(([p, f]) => ({ name: k.name, of: inWords(p), from: `${f.numbered.before ?? ""}${f.numbered.from}` }))),
    // money typed into it, and who sees that: the owner's to say before it goes on
    typed: mine.length && m.open_to.length ? { of: mine.map((x) => inWords(x.split(".")[1])), roles: m.open_to.map((r) => ({ id: r, name: NAME(r), sees: !m.hide_money?.includes(r) })) } : null,
    changes: m.changes.map((c) => ({ name: name(c.kind), new: brought.has(c.kind), may: c.may, only: (c.only ?? []).map(inWords), who: ["You", ...c.roles.map(NAME)] })),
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
    if (own(built, k)) { for (const p of ps) if (!own(built[k].fields, p)) out.push({ kind: k, property: p, says: `${inWords(p)} is no longer kept on ${built[k].plural}` }); continue; }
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
