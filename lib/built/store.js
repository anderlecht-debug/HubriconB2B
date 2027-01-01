/**
 * Where the software written by the owner's Claude is kept (docs/build/BUILDER.md, section 7): the one interface everything goes through.
 * This one keeps it in memory, for the trial server and tests; lib/built/db_store.js is the same calls over the database, and one test file holds both to
 * the same answers (lib/built/store.test.mjs). Nothing the builder waits for lives anywhere else, because the live site runs on several servers that
 * share no memory. Every call names the business first and touches no other.
 *
 *   memoryBuilt(backing, { sharing })    a handle on a backing. Two handles on one backing are two servers over one store. Unless sharing is true, it holds
 *                                everything for the owner alone (./alone.js), and so does databaseBuilt
 *   pieces(id), piece(id, pid)   { id, name, does, on, draft, before: [n], latest, rev, made_at, changed_at, taken_out_at }
 *   version(id, pid, n, { files })    { n, manifest, files, said, had, made_at }. files: false leaves the files out, where only the manifest is wanted
 *   addVersion(id, v)            v: { piece: null | id, was: the latest it was written on, manifest, files, said, at, moved, stamp, asked } -> { piece, version }
 *                                moved: tried entries as they stand from this version on. asked: [{ text, from, at }] of the owner's own words that come after
 *                                those the piece has (./asked.js): none it has is ever changed
 *   entries(id, kinds)           [{ kind, key, name, row, rev, by, day }], those not taken out
 *   gone(id, kind)               the ones of a kind that were, as they stood: a number one of them was given is never given again
 *   tried(id)                    what the owner entered while trying drafts: the same, each with `base`, the rev of the real one it was made from, and `ties`: { property: key }, what each link named when it was written
 *                                (null for a new one), and the piece it was entered in. The ones they took out are there too, with gone: true
 *   numbers(id)                  the next number of each kind that has them: { "job/number": 1043 }. It only goes up, but for a sheet taken out again (`back`)
 *   marks(id, kinds)             { [kind]: ["costs:item.last_cost_usd"] }: what the software that could ever change things of these kinds, or of any, could
 *                                see, taken out ones too: `kinds` in a commit. A kind never loses one, nor a thing its own (`books` on an entry), whatever
 *                                is put over it, undone or taken back
 *   history(id, kind, key, { tried, n })    the saves that changed this one thing, or any of its kind (key null), newest first, removed ones too.
 *                                tried: with what was entered in a draft and still stands in it
 *   commit(id, change)           all of it or none: { expect, puts, piece, version, save, tried, clear, numbers, under, stamp, kinds }; throws Changed when
 *                                a rev it expected has moved on, and Signed when it would change what a sign-off closed (lib/built/signs.js). tried: the
 *                                piece whose draft it is, and then nothing real is touched. clear: ["kind/key"] tried ones to drop. numbers: [{ at, was,
 *                                next }], and with back: true, next may be under was. kinds: { [kind]: [marks] } to keep for good
 *                                under: { on: { p1: 2 }, draft: { p3: 1 } }, every version that is on (and every draft) as it was when this was worked out:
 *                                Changed("versions") when that isn't how it stands. stamp: what stamp(id) said before the reading: Changed("stamp") when
 *                                anything at all was kept since. Both are looked at in the same step as the writing, so nothing gets in between
 *   saves(id, pid, n, { what, brief }), save(id, sid)     what was kept, newest first, each with what it was before and after. what: only saves of these
 *                                sorts (["sheet", "on"]); brief: which things each changed, and not what they said
 *   behind(id, pid)              what was left out each time it was turned on, and what of it was brought back since: [{ id, what, sheet }]
 *   ask(id, pid, n, at) -> turn, report(id, pid, n, turn, report, pictures, at), run(id, pid, n)    what software_check asked for and what the Build screen found:
 *                                { asked, at, answered, report }, asked and answered counting the times it was
 *                                asked for. run says when pictures came (pictured) and never holds them: pictures(id, pid, n) hands them over once, and they are gone
 *   hold(id, piece, files) -> hid, held(id, hid)    files sent that aren't a version yet, so what is wrong in them can be put right without sending them again
 *   putSheet(id, s) -> sid, sheets(id, { names }), dropSheet(id, sid)    spreadsheets the owner put in Hubris for their Claude to fit software to:
 *                                { id, name, sheets, at, by }. names: without what is in them
 *   seen(id, at, piece), screen(id)   when a Build screen was last open, and with which piece on it: { at, piece }
 *   failed(id, f), failures(id, pid)
 *   reminding()                  the one call that names no business: [{ client, day, waiting }], every business with software on whose live version has
 *                                reminders, the last morning looked at, and whether something found then has not gone out yet
 *   reminded(id, { day })        { day, said: [{ piece, rule, subject, due, day, sent }], ended }: the last morning looked at and what was last told of each
 *                                thing. day: only what was found that morning. ended: true where the business's plan is over, which only the database
 *                                knows, and then reminding() leaves it out
 *   remind(id, { day, was, marks, clear }) -> true, or false when another pass had that morning first, and then nothing is written
 *   remindSent(id, day)          what was found that morning is out
 *   stamp(id)                    changes when a piece or an entry does
 *   all(id), wipe(id)            the whole of it, for the export and for deleting a business
 */
import { fold } from "../trade_words.js";
import { ownerOnly } from "./alone.js";
import { breaks } from "./signs.js";

export class Changed extends Error { constructor(what) { super(`changed since: ${what}`); this.name = "Changed"; this.what = what; } }
export class Signed extends Error { constructor(what) { super(`signed: ${what}`); this.name = "Signed"; this.what = what; } }
/** Without what no database holds as text: a null character, and half of a character that takes two. */
const BAD = /(?<!\\)((?:\\\\)*)\\u(0000|d[89a-f][0-9a-f]{2})/gi;
export function tidy(x) { const t = JSON.stringify(x); if (t === undefined || t.search(BAD) < 0) return x; return JSON.parse(t.replace(BAD, (_, s, c) => s + (c === "0000" ? "" : "\ufffd"))); }
const copy = (x) => (x == null ? null : JSON.parse(JSON.stringify(x)));

export function memoryBuilt(backing = { of: {} }, { sharing = false } = {}) {
  if (process.env.VERCEL_ENV) throw new Error("the store in memory is for this machine and its tests, never the live site");
  const of = (id) => (backing.of[id] ??= { pieces: {}, versions: {}, entries: {}, tried: {}, numbers: {}, kinds: {}, trials: 0, saves: [], runs: {}, failures: [], screen: null, stamp: 0, made: 0 });
  const moved = (b) => { b.stamp += 1; };
  const s = {
    async pieces(id) { return copy(Object.values(of(id).pieces)); },
    async piece(id, pid) { const b = of(id).pieces; return Object.hasOwn(b, pid) ? copy(b[pid]) : null; },
    async version(id, pid, n, { files = true } = {}) { const { files: f, ...v } = of(id).versions[`${pid}/${n}`] ?? {}; return v.n ? copy(files ? { ...v, files: f } : v) : null; },
    async addVersion(id, { piece: pid = null, was = null, manifest, files, said = "", at, moved: tried = [], stamp = null, asked = [] }) {
      const b = of(id); if (stamp != null && stamp !== `built ${b.stamp}`) throw new Changed("stamp"); manifest = tidy(manifest); said = tidy(said); tried = tidy(tried);
      if (pid == null) { b.made += 1; pid = `p${b.made}`; b.pieces[pid] = { id: pid, on: null, draft: null, before: [], latest: 0, rev: 0, made_at: at, taken_out_at: null }; }
      const p = b.pieces[pid];
      if (!p || (was != null && was !== p.latest)) throw new Changed(pid);
      const n = p.latest + 1;
      b.versions[`${pid}/${n}`] = copy({ n, manifest, files, said, had: null, made_at: at });
      Object.assign(p, { latest: n, draft: n, rev: p.rev + 1, name: manifest.name, does: manifest.does, changed_at: at, ...(asked.length ? { asked: [...(p.asked ?? []), ...tidy(asked)] } : {}) });
      for (const e of tried) if (b.tried[`${e.kind}/${e.key}`]?.rev === e.rev) b.tried[`${e.kind}/${e.key}`] = copy({ ...e, rev: `t${(b.trials += 1)}` });
      moved(b);
      return copy({ piece: p, version: b.versions[`${pid}/${n}`] });
    },
    async entries(id, kinds) { return copy(Object.values(of(id).entries).filter((e) => !e.gone && kinds.includes(e.kind))); },
    async gone(id, kind) { return copy(Object.values(of(id).entries).filter((e) => e.gone && e.kind === kind)); },
    async marks(id, kinds = null) { return copy(Object.fromEntries(Object.entries(of(id).kinds).filter(([k]) => !kinds || kinds.includes(k)))); },
    async numbers(id) { return copy(of(id).numbers); },
    async history(id, kind, key = null, { tried = false, n = 100 } = {}) {
      const b = of(id), about = (s) => (c) => c.kind === kind && (key === null || c.key === key) && (!s.tried || (tried && Boolean(b.tried[`${c.kind}/${c.key}`])));
      return copy(b.saves.map((s) => { const changes = s.changes.filter(about(s)); return { ...s, changes, revs: Object.fromEntries(changes.map((c) => `${c.kind}/${c.key}`).map((k) => [k, s.revs[k]])) }; }).filter((s) => s.changes.length).slice(-n).reverse());
    },
    async tried(id) { return copy(Object.values(of(id).tried)); },
    async commit(id, { expect = [], puts = [], piece = null, version = null, save = null, tried = null, clear = [], numbers = [], under = null, stamp = null, kinds = {} }) {
      puts = tidy(puts); save = tidy(save);
      const b = of(id), at = (e) => `${e.kind}/${e.key}`, stands = tried ? { ...b.entries, ...b.tried } : b.entries;
      // everything is looked at before anything is written, in one step no other call can come between
      if (stamp != null && stamp !== `built ${b.stamp}`) throw new Changed("stamp");
      if (under) for (const which of ["on", "draft"]) if (under[which]) { const now = Object.values(b.pieces).filter((p) => p[which] != null); if (now.length !== Object.keys(under[which]).length || now.some((p) => under[which][p.id] !== p[which])) throw new Changed("versions"); }
      for (const e of expect) { const now = stands[at(e)]; if ((now && !now.gone ? now.rev : null) !== e.rev) throw new Changed(at(e)); }
      for (const x of numbers) if ((b.numbers[x.at] ?? null) !== x.was || x.next <= (x.back === true ? 0 : x.was ?? 0)) throw new Changed(x.at);
      if (piece && b.pieces[piece.id]?.rev !== piece.rev) throw new Changed(piece.id);
      const going = new Set(puts.map(at)), names = new Set(Object.values(stands).filter((e) => !e.gone && !going.has(at(e))).map((e) => `${e.kind}/${fold(e.name)}`));
      for (const e of puts) if (!e.gone) { const n = `${e.kind}/${fold(e.name)}`; if (names.has(n)) throw new Changed(n); names.add(n); }
      const into = tried ? b.tried : b.entries;
      if (!tried) for (const e of puts) if (into[at(e)] && breaks(into[at(e)], e)) throw new Signed(at(e));
      for (const { rev, base, piece: from, ties, ...e } of puts) { if (tried && ties) e.ties = ties; const books = [...new Set([...(into[at(e)]?.books ?? []), ...(e.books ?? [])])].sort(); if (books.length) e.books = books; into[at(e)] = copy(tried ? { ...e, rev: `t${(b.trials += 1)}`, base: into[at(e)] ? into[at(e)].base : b.entries[at(e)] && !b.entries[at(e)].gone ? b.entries[at(e)].rev : null, piece: tried } : { ...e, rev: (into[at(e)]?.rev ?? 0) + 1 }); }
      for (const k of clear) delete b.tried[k];
      if (!tried) for (const x of numbers) b.numbers[x.at] = x.next;
      for (const [k, ms] of Object.entries(kinds)) if (ms.length) b.kinds[k] = [...new Set([...(b.kinds[k] ?? []), ...ms])].sort();
      if (piece) Object.assign(b.pieces[piece.id], copy(piece.set), { rev: piece.rev + 1 });
      for (const x of [version ?? []].flat()) Object.assign(b.versions[`${x.piece}/${x.n}`], copy(x.set));
      let sid = null;
      if (save) { sid = `s${b.saves.length + 1}`; b.saves.push(copy({ ...save, id: sid, ...(tried ? { tried: true } : {}), revs: Object.fromEntries(puts.map((e) => [at(e), into[at(e)].rev])) })); }
      moved(b);
      return { save: sid };
    },
    async saves(id, pid, n = 50, { what = null, brief = false } = {}) { return copy(of(id).saves.filter((x) => x.piece === pid && (!what || what.includes(x.what))).slice(-n).reverse().map((x) => (brief ? { ...x, changes: x.changes.map(({ before, after, ...c }) => c) } : x))); },
    async behind(id, pid) { return copy(of(id).saves.filter((x) => x.piece === pid && ["on", "behind"].includes(x.what) && x.sheet).map(({ id: sid, what, sheet }) => ({ id: sid, what, sheet }))); },
    async save(id, sid) { return copy(of(id).saves.find((x) => x.id === sid)); },
    async ask(id, pid, n, at) { const r = (of(id).runs[`${pid}/${n}`] ??= { asked: 0, answered: 0 }); Object.assign(r, { asked: r.asked + 1, at, pictures: null, pictured: null }); return r.asked; },
    async report(id, pid, n, turn, report, pictures = null, at = null) { const r = of(id).runs[`${pid}/${n}`]; if (r && turn <= r.asked && turn > r.answered) Object.assign(r, copy(tidy({ report, answered: turn })), pictures?.length ? { pictures: copy(pictures), pictured: at } : { pictures: null, pictured: null }); },
    async pictures(id, pid, n) { const r = of(id).runs[`${pid}/${n}`], got = r?.pictures ?? []; if (r) Object.assign(r, { pictures: null, pictured: null }); return copy(got); },
    async run(id, pid, n) { const r = of(id).runs[`${pid}/${n}`]; if (!r) return copy(r); const { pictures, pictured, ...rest } = r; return copy({ ...rest, ...(pictured ? { pictured } : {}) }); },
    async hold(id, piece, files) { const b = of(id), hid = `h${(b.holds = (b.holds ?? 0) + 1)}`; (b.held ??= {})[hid] = copy({ piece, files }); for (const old of Object.keys(b.held).slice(0, -20)) delete b.held[old]; return hid; },
    async held(id, hid) { const b = of(id).held ?? {}; return Object.hasOwn(b, hid) ? copy(b[hid]) : null; },
    async putSheet(id, s) { const b = of(id), sid = `f${(b.puts = (b.puts ?? 0) + 1)}`; (b.sheets ??= []).push(copy({ ...tidy(s), id: sid })); return sid; },
    async sheets(id, { names = false } = {}) { return copy((of(id).sheets ?? []).map(({ sheets, ...s }) => (names ? s : { ...s, sheets }))); },
    async dropSheet(id, sid) { const b = of(id); b.sheets = (b.sheets ?? []).filter((s) => s.id !== sid); },
    async seen(id, at, piece = null) { Object.assign(of(id), { screen: at, on_it: piece }); },
    async screen(id) { const b = of(id); return b.screen ? { at: b.screen, piece: b.on_it ?? null } : null; },
    async failed(id, f) { const all = of(id).failures; all.push(copy(tidy(f))); if (all.length > 500) all.shift(); },
    async failures(id, pid = null) { return copy(of(id).failures.filter((f) => pid == null || f.piece === pid)); },
    async reminding() {
      return Object.entries(backing.of).filter(([, b]) => Object.values(b.pieces).some((p) => p.on != null && !p.taken_out_at && b.versions[`${p.id}/${p.on}`]?.manifest.reminders?.length)).map(([client, b]) => ({ client, day: b.reminded?.day ?? null, waiting: Object.values(b.reminded?.said ?? {}).some((x) => !x.sent) }));
    },
    async reminded(id, { day = null } = {}) { const r = of(id).reminded; return copy({ day: r?.day ?? null, said: Object.values(r?.said ?? {}).filter((x) => day === null || x.day === day) }); },
    async remind(id, { day, was, marks = [], clear = [] }) {
      const b = of(id), r = (b.reminded ??= { day: null, said: {} }), at = (x) => JSON.stringify([x.piece, x.rule, x.subject]); marks = tidy(marks);
      if (r.day !== (was ?? null) || (r.day !== null && day <= r.day)) return false;
      for (const x of clear) delete r.said[at(x)]; for (const x of marks) r.said[at(x)] = { piece: x.piece, rule: x.rule, subject: x.subject, due: x.due, day, sent: false };
      r.day = day; return true;
    },
    async remindSent(id, day) { for (const x of Object.values(of(id).reminded?.said ?? {})) if (x.day === day) x.sent = true; },
    async stamp(id) { return `built ${of(id).stamp}`; },
    async all(id) { const { pieces, versions, entries, tried, numbers, kinds, saves, failures, sheets = [], reminded = { day: null, said: {} } } = of(id); return copy({ reminded: { day: reminded.day, said: Object.values(reminded.said) }, sheets, pieces: Object.values(pieces), versions: Object.entries(versions).map(([k, v]) => ({ piece: k.split("/")[0], ...v })), entries: Object.values(entries), tried: Object.values(tried), numbers, kinds, saves, failures }); },
    async wipe(id) { delete backing.of[id]; },
  };
  /** Another server on the same store. */
  s.open = () => memoryBuilt(backing, { sharing: true });
  s.sharing = true;
  return sharing === true ? s : ownerOnly(s);
}
