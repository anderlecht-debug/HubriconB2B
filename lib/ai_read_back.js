/**
 * Their AI's words as they are kept, cleaned the way they are at the door (lib/ai_words.js plainWords; docs/build/TOGETHER.md).
 * What was kept before the door was there, or came in another way, is read back through here, so a quote mark in it can't close
 * ours on any screen, page, push or answer. Only what is known to be the AI's is touched. The owner's own typing stays as typed,
 * and so does an entry from before it was kept who wrote it, which is shown with a warning instead (lib/memory.js).
 *
 *   cleanInputs(byKind)   the lists and the setup among what is kept for one business. A list's name that changes changes
 *                         wherever the setup names that list, so nothing it is on loses it
 *   cleanProposal(p), cleanDraft(d), cleanLine(l)   one of each, as the store reads it
 *   namesKnown(files), exactIn(args)   a value that has to match their files, as the files write it, and those of a change
 *   cleanChange(change, known)   a change as an assistant sends it: its free words, its reason, a list's words
 *   cleanNote(s)          a letter's words: each line cleaned, its lines kept
 *
 * Pure. What has nothing to clean comes back as the same object.
 */
import { anyQuote, plainWords } from "./ai_words.js";
import { freeFields } from "./ai_gate.js";
import { readBack } from "./worked_out.js";

const objects = (x) => (Array.isArray(x) ? x : []), text = (x) => typeof x === "string";
const NAMES = new Set(["who", "what", "code", "supplier", "kind", "category", "maker"]);
/**
 * What a value has to be to match their files: the name as the files write it, whatever kind of quote mark it was sent with. The
 * one road for it: the connector's door asks it here, and what is kept is read back through it too. A name is looked for once,
 * and only when a word that would change asks. files: a list of lists of rows. (s, value) -> the files' own spelling, or null.
 * value: what a condition compares with, where a part of a name counts ("contains")
 */
export function namesKnown(files = []) {
  let all = null;
  return (s, value = false) => {
    if (!text(s) || (plainWords(s) === s && !/['"]/.test(s))) return null;
    if (!all) { all = new Map(); for (const rows of files) for (const r of objects(rows)) for (const [k, v] of Object.entries(r ?? {})) if (text(v) && (NAMES.has(k) || rows.entered)) { const w = v.trim(), q = anyQuote(w); if (!all.has(q)) all.set(q, new Set()); all.get(q).add(w); } }
    const said = s.trim(), q = anyQuote(said), same = all.get(q);
    if (same) return same.has(said) ? said : [...same][0];
    if (!value || q.replace(/[^\p{L}\p{N}]/gu, "").length < 3) return null;
    for (const [name, as] of all) { const at = name.indexOf(q); if (at >= 0) { const w = [...as][0]; return w.length === name.length ? w.slice(at, at + said.length) : null; } }
    return null;
  };
}
/** What the door kept as their files hold it: the change carries these, so it is read back the same with no file at hand. */
export function exactIn(x) {
  const out = new Set(), look = (y) => { if (text(y)) { if (plainWords(y) !== y) out.add(y); } else if (y && typeof y === "object") Object.values(y).forEach(look); };
  look(x);
  return out.size ? { exact: [...out].slice(0, 60) } : {};
}
const orExact = (exact, known) => (Array.isArray(exact) ? (s, value) => (exact.includes(s) ? s : known(s, value)) : known);
/** How an entry from before 2026-12-23 was marked, typed by hand or said yes to for their AI alike (lib/memory.js unknownHand): left as it is, and no name to go by. */
const UNSAID = "action";
const byHand = (setup) => Object.values(setup?.entered ?? {}).filter(Array.isArray).map((rows) => Object.assign(rows.filter((r) => !r?.ai && !(r?.by === UNSAID && objects(setup.proposals_kept).length)), { entered: true }));
/** What one business's names are looked for in, from the inputs the app and the connector read. */
export const filesHeld = ({ inputs, setup }) => [inputs?.rows, inputs?.bills, inputs?.pos, inputs?.sheet, ...byHand(setup ?? inputs?.setup)];
/** Where their files are not at hand, a measure (6", 4') is taken for a name of theirs: it shuts no quote of ours. */
const measure = (s) => (/\d\s?["']/.test(s) && plainWords(s.replace(/["']/g, "")) === s.replace(/["']/g, "").replace(/\s+/g, " ").trim() ? s : null);
export const cleanNote = (s) => (text(s) ? s.split(/\r\n?|\n/).map((l) => plainWords(l)).join("\n") : s);
const cleanOwn = (o, known) => {
  if (!o || typeof o !== "object") return o;
  const held = orExact(o.ai?.exact, known), clean = (w, is) => plainWords(w, is === "value" ? held : null, true), next = readBack(o, clean), older = objects(o.versions), versions = older.map((v) => cleanOwn(v, known));
  return versions.some((v, i) => v !== older[i]) ? { ...next, versions } : next;
};
/** The words their AI filled in something entered, and what is kept beside them of what it gave (lib/ai_gate.js aiFields). */
function cleanRow(r, known) {
  const dirty = r?.ai && typeof r.ai === "object" ? Object.keys(r.ai).filter((k) => text(r[k]) && r[k] === r.ai[k] && !known(r[k]) && plainWords(r[k]) !== r[k]) : [];
  if (!dirty.length) return r;
  const now = Object.fromEntries(dirty.map((k) => [k, plainWords(r[k])]));
  return { ...r, ...now, ai: { ...r.ai, ...now } };
}
const mapped = (xs, f) => { if (!Array.isArray(xs)) return xs; const next = xs.map(f); return next.some((x, i) => x !== xs[i]) ? next : xs; };
const inEach = (o, f) => { if (!o || typeof o !== "object") return o; const next = Object.fromEntries(Object.entries(o).map(([k, xs]) => [k, mapped(xs, f)])); return Object.keys(o).some((k) => next[k] !== o[k]) ? next : o; };
/** A list named somewhere in the setup, by its name alone or as a rule names it ("l:" before it). */
const renamed = (x, to) => (text(x) ? to.get(x) ?? (x.startsWith("l:") && to.has(x.slice(2)) ? `l:${to.get(x.slice(2))}` : x) : Array.isArray(x) ? x.map((y) => renamed(y, to)) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [to.get(k) ?? k, renamed(v, to)])) : x);

export function cleanInputs(byKind) {
  const known = namesKnown([...["invoices", "bills", "purchase_orders", "stock_count"].map((k) => byKind?.[k]?.rows), ...byHand(byKind?.setup?.rows)]), own = mapped(byKind?.own?.rows, (o) => cleanOwn(o, known)), was = byKind?.setup?.rows;
  let setup = was;
  if (was && typeof was === "object") {
    const off = mapped(was.turned_off, (x) => { const o = cleanOwn(x?.own, known); return o === x?.own ? x : { ...x, own: o }; }), entered = inEach(was.entered, (r) => cleanRow(r, known)), edits = mapped(was.edits, (e) => cleanRow(e, known));
    const outs = inEach(was.taken_out, (o) => { const row = cleanRow(o?.row, known); return row === o?.row ? o : { ...o, row }; });
    const answers = mapped(was.ai_answers, (a) => (text(a?.name) && a.what === "keep_list" && plainWords(a.name) !== a.name ? { ...a, name: plainWords(a.name) } : a));
    if (off !== was.turned_off || entered !== was.entered || edits !== was.edits || outs !== was.taken_out || answers !== was.ai_answers) setup = { ...was, ...(off ? { turned_off: off } : {}), ...(entered ? { entered } : {}), ...(edits ? { edits } : {}), ...(outs ? { taken_out: outs } : {}), ...(answers ? { ai_answers: answers } : {}) };
    const before = [...objects(byKind.own?.rows), ...objects(was.turned_off).map((x) => x?.own)], after = [...objects(own), ...objects(off).map((x) => x?.own)], to = new Map(before.flatMap((o, i) => (o?.name && after[i].name !== o.name ? [[o.name, after[i].name]] : [])));
    if (to.size) setup = renamed(setup, to);
  }
  if (own === byKind?.own?.rows && setup === was) return byKind;
  return { ...byKind, ...(byKind.own ? { own: { ...byKind.own, rows: own } } : {}), ...(byKind.setup ? { setup: { ...byKind.setup, rows: setup } } : {}) };
}

export function cleanChange(c, known = () => false) {
  if (!c || typeof c !== "object") return c;
  const why = text(c.why) ? { why: plainWords(c.why) } : {};
  if (c.action === "keep_list" || c.action === "drop_list") return { ...c, ...why, ...(c.args ? { args: plainWords(c.args, known) } : {}), ...(c.action === "keep_list" && c.target ? { target: { ...c.target, ...plainWords({ key: c.target.key, title: c.target.title }) } } : {}) };
  const free = new Set(freeFields(c.action, c.args));
  return { ...c, ...why, ...(c.args ? { args: Object.fromEntries(Object.entries(c.args).map(([k, v]) => [k, free.has(k) ? plainWords(v, known) : v])) } : {}) };
}
export const cleanProposal = (p) => (p?.change ? { ...p, change: cleanChange(p.change, orExact(p.change.exact, measure)) } : p);
export const cleanDraft = (d) => (d?.draft ? { ...d, draft: { ...d.draft, ...(text(d.draft.words) ? { words: cleanNote(d.draft.words) } : {}), ...(text(d.draft.asked) ? { asked: plainWords(d.draft.asked) } : {}) } } : d);
export function cleanLine(l) {
  const d = l?.detail;
  if (!d || typeof d !== "object") return l;
  const own = d.own && typeof d.own === "object" ? cleanOwn(d.own, measure) : d.own, args = d.proposed_by === "assistant" && d.args ? cleanChange({ action: d.action, args: d.args }, measure).args : d.args;
  const name = own !== d.own && text(d.name) && d.name === d.own?.name ? { name: own.name } : {};
  return own === d.own && args === d.args ? l : { ...l, detail: { ...d, ...(own ? { own } : {}), ...(args ? { args } : {}), ...name } };
}
