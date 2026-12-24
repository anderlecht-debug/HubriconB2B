/**
 * What is said of a piece, set beside the piece itself (docs/build/BUILDER.md, section 5). Their Claude writes the answers the owner reads (./asked.js);
 * here is looked at what can be looked at: that a thing said to be done has a place that is there, that somebody can fill in and that is drawn; that what
 * is said never to happen is held by something; and which sentences are about one thing. Each finding is for their Claude to settle, one by one.
 *
 *   placeOf(at, { manifest, run })    at: "part.spot", "today", "reminders", "rules", or words on the screen -> null, or what is wrong with it
 *   knownTo({ manifest, fieldsOf, run }), nameless(words, known)    the words of a request that nothing in the piece goes by
 *   unheld(manifest, says)      the sentences that say something can't or never happens, with no rule, sign-off or role behind them. says: [text]
 *   twoOf(says)                 [[a, b]]: pairs about the same thing. says: [{ of, text, no, at }], no: it says what isn't done, at: the places it names
 * It reads words, so it can be wrong both ways: it asks, and never decides. Pure.
 */
import { ROLES } from "../access.js";

const own = (o, k) => typeof k === "string" && Object.hasOwn(o ?? {}, k), WORD = /[\p{L}\p{N}]+(?:'[\p{L}]+)*/gu;
/** Words that name nothing: small ones, and the plain verbs and adverbs any request is full of. */
const COMMON = new Set("a an and also are as at be been being but by can can't cannot cheers could day days did didn't do does doesn't doing don't done each either else every everything everybody everyone for from gets get getting give gives go goes going good got had has have having hello her here hey hi him his hour hours how i id if in instead into is isn't it it's its just keep keeps kept know knows let lets like list lists lot lots made make makes making many may me more most much must my need needs never new no nobody not nothing now of off oh ok on once one ones only or other others our out over own people please put puts ready right same say says see sees set she he should show shows so some somebody someone something soon still such take takes tell tells than thank thanks that that's the their them then there these they thing things this those through time times to today together tomorrow too two under until up us use used uses using want wants was way we week weeks well were what whatever when whenever where which while who whole whose why will with without won't work works would yes yet you your always any anybody anyone anything around away back because before after again all already ask asks asked add adds added able about above below between both bit big best better come comes start starts started stop stops end ends find finds found first last next look looks month months year years needed number numbers open opens page pages pick picks picked plan plans planned screen software app system spreadsheet sheet hubricon really sometimes somewhere sure think try turn turned wherever written write writes ever even far few long later left less little min minute minutes old quick quickly read run runs send sent short side simple small track type types whichever name names call calls called change changes changed check checks checked enter enters entered move moves moved bring brings count counts total totals board form card button view table column".split(" "));
const flat = (t) => String(t ?? "").toLowerCase().replace(/\u2019/g, "'").match(WORD) ?? [], squash = (t) => flat(t).join(" ");
/** One form for "rack", "racks" and "racking", near enough to compare by. */
const stem = (w) => {
  let x = w.replace(/'s?$/, ""); if (x.length > 4 && x.endsWith("ies")) x = `${x.slice(0, -3)}y`; else if (x.length > 3 && /[^su]s$/.test(x)) x = x.slice(0, -1);
  if (x.length > 5 && x.endsWith("ing")) x = x.slice(0, -3); else if (x.length > 4 && x.endsWith("ed")) x = x.slice(0, -2);
  return x.replace(/([b-df-hj-np-tv-z])\1$/, "$1").replace(/e$/, "").replace(/y$/, "i");
};
const telling = (t) => [...new Map(flat(t).map((w) => w.replace(/'s$/, "")).filter((w) => !COMMON.has(w) && !/^\d/.test(w) && w.length > 2).map((w) => [stem(w), w]))];

const partsOf = (run) => [run, ...(run?.checks ?? []), ...(run?.roles ?? [])].filter(Boolean), screenOf = (run) => ` ${partsOf(run).map((x) => squash(x.drawn)).join(" ")} `;
const LISTS = ["today", "reminders", "rules"];
export function placeOf(at, { manifest: m, run = null }) {
  const s = String(at ?? "").trim(); if (LISTS.includes(s.toLowerCase())) return m[s.toLowerCase()]?.length ? null : `the manifest has no ${s.toLowerCase()}`;
  const x = /^([a-z]\w*)\.(\w+)$/i.exec(s); if (!x) return !squash(s) || (run && !screenOf(run).includes(` ${squash(s)} `)) ? `"${s.slice(0, 80)}" stands on no screen that was drawn. Name the property, as kind.property, or words as they stand on the screen` : null;
  const [, k, p] = x, def = (m.adds ?? []).find((y) => y.id === k), stamp = ["by", "day"].includes(p) || Object.keys(def?.signs ?? {}).some((n) => [`${n}_by`, `${n}_at`].includes(p));
  if (def ? !own(def.properties, p) && !stamp : !(m.reads?.[k] ?? []).includes(p)) return `there is no ${s}: ${def ? `${k} has ${Object.keys(def.properties).join(", ")}` : own(m.reads, k) ? `it reads ${m.reads[k].join(", ")} of ${k}` : `it keeps and reads no ${k}`}`;
  if (def && !stamp) {
    const f = def.properties[p]; if (!(m.changes ?? []).some((c) => c.kind === k && c.may.some((o) => o === "add" || (o === "edit" && (!c.only || c.only.includes(p)))))) return `nobody can fill in ${s}: changes lets nobody`;
    if (!f.numbered && !own(def.sheet, p) && p !== def.key && Array.isArray(run?.wrote) && !run.wrote.includes(s)) return `no check had the piece itself save anything in ${s}. Does the form ask for it? Fill it in and save it in a check, as a person would`;
  }
  return Array.isArray(run?.shown) && ![s, `*.${p}`].some((y) => run.shown.includes(y)) ? `${s} is never drawn: nothing that stands in it was on a screen in the run. If something else shows it, name those words` : null;
}

/** Where a request asks where something is kept, a place has to be kept somewhere. */
const PLACE = /\b(?:where (?:it|they|each|this|that)\b(?! stands?\b)|place|location|bin|shelf|shelves|rack|bay|spot|aisle|address|site|yard|zone|room|drawer|cabinet|area|station|dock|warehouse|building)\b/i, ASKS_PLACE = /\bwhere\b.*\b(?:kept|keep|is|are|stored|sits?|goes|put|lives?|hangs?)\b/i;
export function knownTo({ manifest: m, fieldsOf = () => null, run = null }) {
  const fields = (fs) => Object.entries(fs ?? {}).flatMap(([p, f]) => [p.replace(/_/g, " "), f?.name, f?.means, f?.unit, ...(f?.choices ?? [])]);
  const names = [m.name, ...(m.adds ?? []).flatMap((k) => [k.name, k.plural, k.means, ...fields(k.properties), ...Object.values(k.sheet ?? {}).flat(), ...Object.entries(k.signs ?? {}).flatMap(([s, x]) => [s.replace(/_/g, " "), x.means])]), ...Object.entries(m.reads ?? {}).flatMap(([k, ps]) => [k.replace(/_/g, " "), ...fields(Object.fromEntries(ps.map((p) => [p, fieldsOf(k)?.[p]])))]),
    ...(m.today ?? []).map((t) => t.title), ...(m.reminders ?? []).map((r) => r.says), ...(m.rules ?? []).map((r) => r.say), ...(m.open_to ?? []).map((r) => ROLES[r]?.name)].filter((x) => typeof x === "string");
  return { stems: new Set(flat(`${names.join(" ")} ${screenOf(run)}`).map(stem)), place: names.some((x) => PLACE.test(x)) };
}
export const nameless = (words, known) => [...(ASKS_PLACE.test(words) && !known.place ? ["where"] : []), ...telling(words).filter(([s]) => !known.stems.has(s)).map(([, w]) => w)];

/** What is said never to happen. Of the piece itself, "It never emails anybody" is no such promise, and "It never lets a job go" is one. */
const CANT = /\b(?:can't|cannot|can not|never|may not|must not|mustn't|not allowed|isn't allowed|aren't allowed|(?:nobody|no one|no \w+) (?:can|may))\b|\b(?:won't|doesn't|does not|will not) (?:let|allow|accept|take)\b|\b(?:refuses|blocks)\b/i, LETS = /\b(?:lets?|allows?|accepts?|refuses|blocks)\b/i, ITSELF = /^(?:and |but |so )?(?:it|this|that|there|you|we|i|hubricon|the (?:piece|software|page|screen|board))\b/i;
const near = (a, b) => { const x = telling(a).map(([s]) => s), y = new Set(telling(b).map(([s]) => s)), both = x.filter((s) => y.has(s)).length, few = Math.min(x.length, y.size); return few > 0 && both >= Math.min(2, few) && both / few >= 0.5; };
export function unheld(m, says) {
  const locks = (m.adds ?? []).some((k) => Object.values(k.signs ?? {}).some((x) => x.locks)), given = Object.keys(ROLES).filter((r) => r !== "owner"), may = (r, k, o) => (m.changes ?? []).some((c) => c.kind === k && c.may.includes(o) && !c.only && c.roles.includes(r)), less = (r) => !(m.open_to ?? []).includes(r) || (m.adds ?? []).some((k) => ["add", "edit", "remove"].some((o) => !may(r, k.id, o)));
  return [...new Set(says.flatMap((t) => String(t ?? "").replace(/\u2019/g, "'").split(/(?<=[.!?;])\s+|\n+/).map((x) => x.trim()).filter(Boolean)))].filter((s) => {
    if (!CANT.test(s) || (ITSELF.test(s) && !LETS.test(s)) || (m.rules ?? []).some((r) => near(r.say, s))) return false;
    if (locks && /\b(?:sign\w*|clos\w+|lock\w*|approv\w+)\b/i.test(s)) return false;
    const said = given.filter((r) => new RegExp(`\\b${ROLES[r].name}\\b`, "i").test(s)); if (said.length ? said.some(less) : /\b(?:staff|nobody but|no one but|only (?:you|the owner))\b/i.test(s) && given.some(less)) return false;
    return !/\b(?:twice|same (?:name|number))\b/i.test(s);   // Hubricon itself lets no two of a kind go by one name, and gives no number again
  });
}

export function twoOf(says, most = 12) {
  const all = says.map((x) => ({ ...x, w: new Set(telling(x.text).map(([s]) => s)), by: squash(x.text) })).filter((x) => x.w.size), out = [];
  for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) {
    if (a.by === b.by || a.of === b.of) continue; let both = 0; for (const s of a.w) if (b.w.has(s)) both += 1; if (!both) continue;
    const part = both / Math.min(a.w.size, b.w.size), placed = (a.at ?? []).some((x) => (b.at ?? []).includes(x)), apart = Boolean(a.no) !== Boolean(b.no);
    if ((both > 1 && part >= (apart ? 0.4 : 0.6)) || (both > 1 && placed && part >= 0.34)) out.push({ pair: [a.text, b.text], by: part + apart + placed / 2 });
  }
  return out.sort((x, y) => y.by - x.by).slice(0, most).map((x) => x.pair);
}
export const sameWords = (a, b) => squash(a) === squash(b);
