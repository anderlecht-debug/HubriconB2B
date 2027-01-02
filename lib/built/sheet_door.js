/**
 * The spreadsheet calls of lib/built/door.js (docs/build/BUILDER.md, section 9). What a sheet would do is worked out in lib/built/sheet.js; who may, and
 * what is kept, is decided here on every call, from the stored manifest, the person's seat and the bridge's own save.
 *
 *   hand { name, sheets }, handed, hand_out { id }     the owner alone, before or after a piece exists: a sheet put in Hubris for their Claude to fit to
 *   hand_say { id, sheet, areas }                      what the owner says of the tables on it, kept with it, so their Claude is told the same
 *   sheet { piece, n, name, sheets | from, .. }        what bringing it in would do, line by line. Keeps nothing
 *   sheet { .., list }                                 the same of a list of theirs that is on the map already, written out as the sheet it came in on (from_map.js)
 *   sheet_keep { the same, seal }                      keeps what was shown, in one save. Something moved since: they see it again
 *   sheet_out { piece, save }                          takes one back out: what it added goes, what it changed says what it said, and anything
 *                                                      changed by hand since stays
 *   sheet_words { piece }                              the words of a sheet that couldn't be read and still stand beside a box: [{ title, p, words }]
 * What the owner ticked or picked while looking comes with the look and with the yes: which, kind, picks, pairs, skip (lines left
 * out), also (lines that may be a note, or that change what was typed here, kept), as (one line
 * is an entry or a heading), hand ({ line: { property: what they typed } }), way (what one entry is: lines, boxes or columns), month, letters, and the ticks of lookAt.
 */
import { Refused, carriesOf } from "./bridge.js";
import { localNow } from "../local_time.js";
import { NOTHING } from "../own_sheet.js";
import { fold } from "../trade_words.js";
import { asKept, cashMark, cashSaid, couldSee, inBoxes, mayDo, saidOfHead, shapeOf, shownTag } from "./manifest.js";
import { MOST, countOf, fillable, tableSaid, fitsPiece, keepFrom, lookAt, placesOf, saidBefore, sheetSaves } from "./sheet.js";
import { mid, plainName } from "./words.js";
import { brokenBy } from "./rules.js";
import { breaks } from "./signs.js";
import { isExample } from "./came.js";
import { restated, storable } from "./tried.js";
import { keptFrom, listsFor, sheetOf } from "./from_map.js";
import { fileAfter } from "./file_after.js";
import { listOf } from "./held.js";

const say = (words, status = 422, more = {}) => ({ status, body: { say: words, ...more } });
const string = (x, max = 200) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : ""), n = (x) => x.toLocaleString("en-US");
const BIG = "That is more than I take in one go. Save the one sheet you need as its own file and choose that.";
const TABS = 100, whole = (x) => Number.isInteger(x) && x >= 0 && x < 1e7, some = (xs, ok) => (Array.isArray(xs) ? xs.slice(0, 200_000).filter(ok) : []), two = (x) => Array.isArray(x) && x.length === 2 && x.every(whole);
/** What the reader saw on a sheet beside its values (lib/formats.js), as nothing but places in it. */
const marksIn = (m) => { if (!m || typeof m !== "object") return {}; const box = some(m.boxes, (b) => b && whole(b.line) && whole(b.to) && whole(b.col) && b.to - b.line < 100_000).map(({ line, to, col }) => ({ line, to, col })), out = { ...Object.fromEntries(["hidden", "struck", "colored", "hidden_cols"].map((k) => [k, some(m[k], whole)])), ...Object.fromEntries(["struck_cells", "unworked", "money_cells"].map((k) => [k, some(m[k], two)])), boxes: box, hidden_sheets: some(m.hidden_sheets, (s) => s && whole(s.lines)).slice(0, 20).map((s) => ({ name: string(s.name, 60), lines: s.lines })) }; return Object.fromEntries(Object.entries(out).filter(([, xs]) => xs.length)); };
/** The tables of a sheet as the owner drew them (lib/built/sheet_tables.js), as nothing but places in it. */
const areasIn = (xs) => some(xs, (a) => a && whole(a.from) && whole(a.to) && a.from <= a.to && (a.cols == null || (two(a.cols) && a.cols[0] <= a.cols[1])) && (a.head === undefined || whole(a.head))).slice(0, 60).map((a) => ({ from: a.from, to: a.to, cols: a.cols ?? null, ...(a.head === undefined ? {} : { head: a.head }), ...(WAYS.includes(a.way) ? { way: a.way } : {}) }));
const WAYS = ["lines", "boxes", "columns"];
const sheetsOf = (raw) => (Array.isArray(raw) ? raw : []).slice(0, TABS).map((s) => { const marks = marksIn(s?.marks), areas = areasIn(s?.areas); return { name: string(s?.name, 60), text: typeof s?.text === "string" ? s.text : "", ...(Object.keys(marks).length ? { marks } : {}), ...(areas.length ? { areas } : {}) }; }).filter((s) => s.text.trim());
const tooMany = (raw) => (Array.isArray(raw) && raw.length > TABS ? `That file has ${n(raw.length)} sheets, and I take ${TABS} in one go. Save the ones you need as their own file and choose that.` : null);
const sizeOf = (sheets) => sheets.reduce((t, s) => t + s.text.length, 0);
const listed = (s) => { let places = []; try { places = placesOf(s.sheets).filter((p) => !p.all); } catch (err) { console.error(`sheet: ${err?.message ?? err}`); } return { id: s.id, name: s.name, at: s.at, lines: places.reduce((t, p) => t + countOf(p).lines, 0), sheets: s.sheets.length, tables: places.map((p, i) => tableSaid(p, i)) }; };

/** The saves that say which sheets stand, and which things each filled. What each thing said is read for the one sheet being taken back out. */
export const OF_SHEETS = { what: ["sheet", "sheet_out", "on", "clear", "undo"], brief: true };
export const HANDS = ["hand", "handed", "hand_out", "hand_say"], SHEETS = ["sheet", "sheet_keep", "sheet_out", "sheet_words"];

/** Sheets put in Hubris for the owner's Claude. Theirs to put there and to take away. */
export async function handDoor({ store, clientId, owner, me, stamp, body }) {
  if (!owner) return say("Only the owner can do that.", 403);
  const all = await store.sheets(clientId);
  if (body.do === "hand") {
    const sheets = sheetsOf(body.sheets), name = string(body.name, 120) || "Your sheet", there = all.find((s) => s.name === name);
    if (tooMany(body.sheets)) return say(tooMany(body.sheets), 413);
    if (!sheets.length || !placesOf(sheets).length) return say("There are no lines in that sheet.");
    if (sizeOf(sheets) > MOST.handed_chars) return say(BIG, 413);
    if (all.length >= MOST.handed && !there) return say(`${MOST.handed} are here already. Take one away first.`);
    // the same file again takes the place of the one before
    if (there) await store.dropSheet(clientId, there.id);
    await store.putSheet(clientId, { name, sheets, at: stamp, by: me.name ?? null });
  }
  if (body.do === "hand_say") {
    const s = all.find((x) => x.id === string(body.id, 40)); if (!s || !s.sheets[body.sheet]) return say("That sheet isn't here any more. Choose it again.", 404);
    const areas = areasIn(body.areas), sheets = s.sheets.map(({ areas: before, ...x }, i) => ({ ...x, ...(i === body.sheet ? (areas.length ? { areas } : {}) : before ? { areas: before } : {}) }));
    const id = await store.putSheet(clientId, { name: s.name, sheets, at: s.at, by: s.by ?? null }); await store.dropSheet(clientId, s.id); return { status: 200, body: { id, handed: (await store.sheets(clientId)).map(listed) } };
  }
  if (body.do === "hand_out") await store.dropSheet(clientId, string(body.id, 40));
  return { status: 200, body: { handed: (await store.sheets(clientId)).map(listed) } };
}

/** What the page around a piece says of sheets when it opens: which kinds one fills, those put here for it, and those brought in. */
export async function sheetsAt({ store, clientId, pid, manifest, seat, me, owner, draft, map = null, setup = null, asked = [] }) {
  const kinds = fillable(manifest, seat).map((k) => ({ id: k.id, name: k.plural }));
  if (!kinds.length) return null;
  const all = sheetSaves(await store.saves(clientId, pid, 5000, OF_SHEETS), draft ? { tried: true, alone: true } : {}).filter((s) => owner || s.person === me.id), kept = all.slice(0, 10);
  const lists = owner && map ? await listsAt({ store, clientId, pid, manifest, map, setup, asked, draft }) : [];
  // a file of a list it was filled from that came in since: the page looks at what it would change, and says nothing where that is nothing
  const newer = owner && !draft ? [...new Map(all.toReversed().filter((s) => s.sheet.list && kinds.some((k) => k.id === s.sheet.kind)).map((s) => [`${s.sheet.kind}/${s.sheet.list}`, s])).values()].flatMap((s) => { const last = fileAfter(setup, s.sheet.list, all.find((x) => x.sheet.kind === s.sheet.kind).at); return last ? [{ list: s.sheet.list, kind: s.sheet.kind, ...last }] : []; }) : [];
  return { kinds, lists, newer, handed: owner ? await handedFor({ store, clientId, pid, manifest, seat, mine: draft ? sheetSaves(await store.saves(clientId, pid, 5000, OF_SHEETS), { tried: true }) : all }) : [], kept: kept.map((s) => ({ save: s.id, name: s.sheet.name, at: s.at, by: s.by, added: s.sheet.added, changed: s.sheet.changed, dropped: s.sheet.dropped ?? 0, ...(s.sheet.list ? { list: s.sheet.list, left: s.sheet.left ?? [], one: manifest.adds.find((k) => k.id === s.sheet.kind)?.name.toLowerCase() ?? "line" } : {}), what: manifest.adds.find((k) => k.id === s.sheet.kind)?.plural.toLowerCase() ?? "" })) };
}

/** The lists on the map this piece is for and has nothing of yet (from_map.js). The owner's alone. */
export async function listsAt({ store, clientId, pid, manifest, map, setup, asked = [], draft }) {
  if (!Object.keys(setup?.kinds ?? {}).length || !manifest.adds.some((k) => Object.keys(k.sheet ?? {}).length)) return [];
  const ids = manifest.adds.map((k) => k.id), beside = (await store.pieces(clientId)).filter((p) => p.id !== pid && p.on != null && !p.taken_out_at);
  const [saves, real, tried, ...others] = await Promise.all([store.saves(clientId, pid, 5000, OF_SHEETS), store.entries(clientId, ids), draft ? store.tried(clientId) : [], ...beside.map((p) => store.saves(clientId, p.id, 5000, OF_SHEETS))]);
  return listsFor({ manifest, map, setup, asked, saves, entries: [...real, ...tried.filter((e) => ids.includes(e.kind))].filter((e) => !isExample(e)), kept: keptFrom(setup, others) });
}

/**
 * The sheets put in Hubris, for one piece. fits: it is for this one, and only then is it offered here. waits: it is for this one, by the headings the piece names, and nothing from it is in anywhere: not here, and
 * not in another piece, where the same sheet may have filled what it is really for. again: one of the same name came in before this was put here.
 */
async function handedFor({ store, clientId, pid, manifest, seat, mine }) {
  const names = await store.sheets(clientId, { names: true }), left = names.filter((s) => !mine.some((k) => k.sheet.from === s.id)), out = new Map(names.map((s) => [s.id, { id: s.id, name: s.name, fits: false, waits: false, again: mine.some((k) => k.sheet.name === s.name) }]));
  if (names.length) {
    const kinds = fillable(manifest, seat), all = (await store.sheets(clientId)).filter((s) => out.has(s.id) && isFor(kinds, s)), fits = all.filter((s) => left.some((l) => l.id === s.id)); for (const s of all) out.get(s.id).fits = true;
    const others = fits.length ? (await store.pieces(clientId)).filter((p) => p.id !== pid) : [], there = new Set((await Promise.all(others.map((p) => store.saves(clientId, p.id, 5000, OF_SHEETS)))).flatMap((saves) => sheetSaves(saves, { tried: true }).flatMap((s) => [s.sheet.from, s.sheet.name])));
    for (const s of fits) if (!there.has(s.id) && !there.has(s.name)) out.get(s.id).waits = true;
  }
  return [...out.values()];
}

/** One that can't be read is for none, and never keeps a piece from opening. */
function isFor(kinds, s) { try { return fitsPiece(kinds, placesOf(s.sheets)); } catch (err) { console.error(`sheet: ${err?.message ?? err}`); return false; } }

/** Every save that may have given a number, with what it said: wanted only where the owner can bring in numbers of their own. */
const gaveNumbers = ({ store, clientId, pid, manifest, owner }) => (owner && manifest.adds.some((k) => Object.values(k.properties).some((f) => f.numbered)) ? store.saves(clientId, pid, 5000) : []);

/** What a sheet brought and somebody removed here by hand since, by "kind/key": who, and when. One that a sheet took out itself is none of these. */
async function removedHere({ store, clientId, kinds, saves, entries, draft }) {
  const here = new Set(entries.map((e) => `${e.kind}/${e.key}`)), gone = kinds.flatMap((k) => [...saidBefore(saves, k.id, draft).keys()].map((key) => [k.id, key])).filter(([k, key]) => !here.has(`${k}/${key}`)), out = new Map();
  const note = (kind, key, s) => { const c = s?.changes.find((x) => x.kind === kind && x.key === key); if (c && !c.after && (!s.what || s.what === "undo")) out.set(`${kind}/${key}`, { by: s.by ?? null, at: s.at }); };
  // a few are looked up one by one; many at once, from everything kept of that kind
  if (gone.length <= 20) await Promise.all(gone.map(async ([kind, key]) => note(kind, key, (await store.history(clientId, kind, key, { tried: draft, n: 1 }))[0])));
  else for (const kind of new Set(gone.map(([k]) => k))) { const last = new Map(); for (const s of await store.history(clientId, kind, null, { tried: draft, n: 5000 })) for (const c of s.changes) if (!last.has(c.key)) last.set(c.key, s); for (const [k, key] of gone) if (k === kind) note(kind, key, last.get(key)); }
  return out;
}

/** entries, world: as they stand for whoever asks, a draft with what was entered in it. */
/** reminds: what the software's reminders would say of the lines, given what the sheet would put (lib/built/remind_run.js sheetReminds), or null. */
export async function sheetDoor({ store, clientId, pid, v, others, map, seat, me, owner, stamp, draft, zone, entries, seen = entries, tried = [], world, reminds = null, people = [], day, setup = null, body }) {
  const { manifest } = v;
  if (body.do === "sheet_words") return { status: 200, body: { words: wordsLeft({ manifest, map, others, seat, entries }) } };
  if (body.do === "sheet_out") return takeOut({ map, others, zone, day, store, clientId, pid, v, seat, me, owner, stamp, draft, entries, body });
  const from = body.from === undefined ? null : owner ? (await store.sheets(clientId)).find((s) => s.id === string(body.from, 40)) : null;
  if (body.from !== undefined && !from) return say("That sheet isn't here any more. Choose it again.", 404);
  const list = body.list === undefined ? null : owner ? sheetOf(setup, map, string(body.list, 60)) : null;
  if (body.list !== undefined && !list) return say("That list isn't on your map any more.", 404);
  const given = from ?? list, sheets = given ? given.sheets : sheetsOf(body.sheets), name = (given ? given.name : string(body.name, 120)) || "Your sheet";
  if (sizeOf(sheets) > MOST.chars) return say(BIG, 413);
  if (!given && tooMany(body.sheets)) return say(tooMany(body.sheets), 413);
  const object = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : null), places = placesOf(sheets), ticks = Object.fromEntries(["near", "bare", "maybe", "clear", "drop", "hidden", "struck", "each", "far", "again", "removed", "flat", "units"].map((k) => [k, body[k] === true]));
  ticks.clear = body.clear !== false;   // a box emptied in the sheet is a change like any other: ticked, and theirs to untick
  if (typeof body.heads === "boolean") ticks.heads = body.heads;   // unsaid, the software's own word for it holds
  const typed = Object.fromEntries(Object.entries(object(body.hand) ?? {}).filter(([k, x]) => /^\d{1,7}$/.test(k) && object(x)).slice(0, 500).map(([k, x]) => [k, Object.fromEntries(Object.entries(x).filter(([, v]) => typeof v === "string" && v.trim()).slice(0, 60).map(([p, v]) => [p, v.trim().slice(0, 4000)]))]).filter(([, x]) => Object.keys(x).length));
  const saves = await store.saves(clientId, pid, 5000, OF_SHEETS), took = await removedHere({ store, clientId, kinds: fillable(manifest, seat), saves, entries, draft });
  const look = lookAt({ places, which: (Number.isInteger(body.which) && places[body.which]) || two(body.which) ? body.which : null, way: WAYS.includes(body.way) ? body.way : null, hand: typed, kind: typeof body.kind === "string" ? body.kind : null, picks: object(body.picks), pairs: object(body.pairs) ?? {}, name, ...ticks, change: body.change === true, year: body.year !== false, month: string(body.month, 10) || "first", letters: Object.fromEntries(Object.entries(object(body.letters) ?? {}).filter(([k, x]) => /^(K|MM?)$/.test(k) && [1000, 1000000].includes(x))), skip: some(body.skip, whole).slice(0, MOST.lines), also: some(body.also, whole).slice(0, MOST.lines), as: Object.fromEntries(Object.entries(object(body.as) ?? {}).slice(0, MOST.lines).filter(([k, x]) => /^\d{1,7}$/.test(k) && ["entry", "heading"].includes(x))), map, seat, manifest, others, entries, saves, took, fromList: list?.list ?? null, whose: (s) => listOf(s, setup?.pile ?? {}), today: localNow(new Date(stamp), zone).date, gave: await gaveNumbers({ store, clientId, pid, manifest, owner }), draft, zone, next: world.next });
  if (look.say) return say(look.say);
  if (list?.where) { look.where = list.where; look.mixed = true; }   // lines of more than one file, each said by its own
  // money in a column nobody said is money: whoever could see it is named, and it is hidden from them until the owner says it needn't be
  const could = couldSee(manifest, people), told = object(body.cash) ?? {}, ticks_ = owner && could.length > 0, asks_ = ticks_ && !draft, props_ = manifest.adds.find((k) => k.id === look.kind)?.properties ?? {};
  // every column of figures is listed, ours ticked where it is money or may be: a count is listed unticked, and what they said of a heading before holds
  const all_ = look.cash.map((x) => { const id = `${look.kind}.${x.p}${x.col ? "" : x.words ? "/words" : "/boxes"}`, before = x.head ? saidOfHead(props_[x.p], x.head) : null, hide = ticks_ && ["show", "hide"].includes(told[id]) ? told[id] === "hide" : before ? before === "hide" : !x.count; return { ...x, id, hide, asked: Boolean(told[id]) }; });
  // what is hidden, or was to be and the owner said not, is listed as money's; the rest as a count
  const isCash = (x) => x.hide || (!x.count && !draft && (!x.maybe || (x.asked && saidOfHead(props_[x.p], x.head) !== "show"))), stamped = Date.parse(stamp).toString(36);
  // every figure under a heading that was asked about is marked, whatever was said: Show and Hide speak of the same boxes. One they said to show goes by that answer
  const marks_ = all_.filter((x) => x.hide || !x.count || (x.head && saidOfHead(props_[x.p], x.head))).map((x) => ({ ...x, tag: !x.hide && !x.col && x.head && saidOfHead(props_[x.p], x.head) === "show" ? shownTag(props_[x.p], x.head) : stamped }));
  look.counts = ticks_ ? all_.filter((x) => !isCash(x)).map(({ asked, hide, vals, ...x }) => ({ ...x, hide: false })) : [];
  look.cash = all_.filter(isCash).map(({ asked, hide, ...x }) => ({ ...x, ...(ticks_ ? { hide } : {}), ...(owner ? {} : { staff: true }) })); look.could = owner ? could : [];
  const shown = () => { const { seen, change: ch, clear, cash: cash_, ...rest } = look, bare = ({ raw, ...x }) => x, plain = ({ row, ...c }) => c; return { name, ...rest, cash: cash_.map(({ vals, ...x }) => x), ...Object.fromEntries(["add", "maybe", "aside", "far", "removed", "skipped", "ask"].map((k) => [k, look[k].map(bare)])), change: ch.map(plain), clear: clear.map(plain) }; };
  const held = !look.asks && [manifest, ...others].some((m) => m.rules?.length);
  if (body.do === "sheet") {
    const out = shown(), rules = owner && !look.asks ? (manifest.reminders ?? []).filter((r) => r.kind === look.kind) : []; if (!rules.length && !held) return { status: 200, body: { look: out } };
    // worked out as if it were kept, and nothing is
    const got = keepFrom(look, world, name); if (got.left.length) { const off = (x) => !got.left.some((l) => (l.key ? l.key === x.key : l.line === x.line)); for (const k of ["add", "maybe", "change"]) out[k] = out[k].filter(off); out.notes = [...out.notes, ...ruledOut(got.left, look)]; } if (!rules.length) return { status: 200, body: { look: out } };
    const puts = world.change.puts, more = puts.length ? await reminds(puts) : null; return { status: 200, body: { look: { ...out, notes: [...out.notes, ...dayless({ rules, puts, look, world, said: got.said, def: manifest.adds.find((k) => k.id === look.kind) }), ...(more ? [more] : [])] } } };
  }
  // what stood here moved while they were reading: they see it again as it would be kept now
  if (look.asks || look.seal !== body.seal) return { status: 409, body: { look: shown(), say: "Something changed since you opened this sheet. Here it is again, as it would be kept now." } };
  const got = keepFrom(look, world, name);
  if (!got.added && !got.changed && !got.dropped) return say(["There is nothing here to keep.", ...ruledOut(got.left, look)].join(" "));
  const many = (x) => `${n(x)} ${x === 1 ? look.one : look.many}`, did = [got.added ? `${many(got.added)} added` : "", got.changed ? `${many(got.changed)} changed` : "", got.dropped ? `${many(got.dropped)} taken out` : ""].filter(Boolean).join(", "), words = world.change.puts.reduce((t, e) => t + (e.gone || e.kind !== look.kind || !e.wrote ? 0 : Object.keys(e.wrote).filter((p) => e.row[p] == null && !NOTHING.test(e.wrote[p])).length), 0), said = `${name}: ${did}.${words ? ` ${n(words)} ${words === 1 ? "box is empty with what the sheet said kept beside it" : "boxes are empty with what the sheet said kept beside them"}: Bring in a spreadsheet lists ${words === 1 ? "it" : "them"}.` : ""}${ruledOut(got.left, look).map((x) => ` ${x}`).join("")}`;
  // where the numbering stood, for a sheet whose own numbers moved it: taken back out, it goes on from there
  const theirs = look.props.filter((p) => p.given && look.add.some((a) => a.row[p.id] != null)).map((p) => `${look.kind}/${p.id}`), counted = draft ? [] : world.change.numbers.filter((x) => theirs.includes(x.at));
  // what of it is money stays with it: a whole property on the kind, and where only some boxes are, each entry's own box as well (lib/built/manifest.js
  // inBoxes). In a draft all of that goes with what was tried, and is asked about at Turn it on
  const met = new Set(), boxOf = (x, e) => (x.words ? (e.row[x.p] == null ? e.wrote?.[x.p] : null) : e.row[x.p]), has = (x, e) => { const v = boxOf(x, e); return e.kind === look.kind && v != null && x.vals.has(String(v).trim()); };
  world.settle({
    marks: (e) => (e.kind !== look.kind ? [] : marks_.flatMap((x) => { if (x.col || !has(x, e)) return []; met.add(x); const m = inBoxes(x.words ? "cashw" : "cashc", x.p, x.tag, boxOf(x, e)); return [m, ...(draft ? [`words:${cashMark(x, x.tag, !x.hide)}`] : [])]; }).concat(draft ? marks_.filter((x) => x.col).map((x) => `words:${cashMark(x, x.tag, !x.hide)}`) : [])),
    hides: (e, p) => { const its = marks_.filter((x) => !x.words && x.p === p && (x.col ? e.kind === look.kind : has(x, e))); return its.length ? its.some((x) => x.hide) : null; },
  });
  const brought = marks_.filter((x) => x.col || met.has(x)), cash = brought.map((x) => cashMark(x, x.tag)), fresh = brought.filter((x) => x.col || x.tag === stamped), put = world.change.puts;
  const copies_ = world.change.kinds, raw = asks_ && fresh.length ? (await store.version(clientId, pid, v.n)).manifest : null, answered = raw ? { version: { piece: pid, n: v.n, set: { manifest: cashSaid(raw, asKept(raw, null, { ...manifest.marks, [look.kind]: [...(manifest.marks?.[look.kind] ?? []), ...cash] }), Object.fromEntries(fresh.map((x) => [x.id, x.hide ? "hide" : "show"])), { only: stamped }) } } } : {};
  const { save } = await store.commit(clientId, { ...(draft || !(cash.length || Object.keys(copies_).length) ? {} : { kinds: { ...copies_, [look.kind]: [...(copies_[look.kind] ?? []), ...cash] } }), ...answered, expect: world.change.expect, puts: [...put, ...restated({ seen, tried, puts: world.change.puts })].map(storable), ...(draft ? { tried: pid } : { numbers: world.change.numbers }), save: { piece: pid, version: v.n, person: me.id, by: me.name, at: stamp, what: "sheet", sheet: { kind: look.kind, name, of: look.of, from: from?.id ?? null, ...(list ? { list: list.list, left: leftSaid(look, got) } : {}), cols: Object.keys(look.cols), added: got.added, changed: got.changed, dropped: got.dropped, said: got.said, ...(counted.length ? { counted } : {}) }, changes: world.change.changes } });
  return { status: 200, body: { save, said: draft ? `${said} It is in this draft only.` : said, added: got.added, ...(list ? { left: leftSaid(look, got) } : {}) } };
}

/** What of a list didn't come in with the rest, a sentence each: nobody looked at it line by line first, so the page says it after. */
function leftSaid(look, got) {
  const line = (x) => look.where?.[x.line] ?? `line ${n(x.line)}`, on = (xs) => { const at = xs.slice(0, 6).map(line), all = xs.length > 6 ? [...at, `${n(xs.length - 6)} more`] : at; return (all.length > 1 ? `${all.slice(0, -1).join(", ")} and ${all.at(-1)}` : all[0]); }, many = (x) => `${n(x)} ${x === 1 ? look.one : look.many}`;
  const some = [["aside", "hidden or struck through in your spreadsheet"], ["far", "with a number far above the rest"], ["ask", "that may be one of the others"], ["removed", "you took out here before"]].flatMap(([k, why]) => (look[k].length ? [`${many(look[k].length)} ${why}: ${on(look[k])}.`] : [])), maybe = look.maybe.filter((m) => !m.on);
  return [...some, ...(maybe.length ? [`${n(maybe.length)} that may be ${maybe.length === 1 ? "a note" : "notes"}: ${on(maybe)}.`] : []), ...look.left.filter((x) => x.line && !x.to).slice(0, 6).map((x) => `${line(x).replace(/^l/, "L")} ${x.say}.`), ...ruledOut(got.left, look)].slice(0, 12);
}
/** The lines a rule of the piece keeps out, by the rule: "Lines 4 and 9 stay out: A bar with no cert can't be put in a job." */
function ruledOut(left, look) {
  const by = new Map(); for (const x of left) (by.get(x.say) ?? by.set(x.say, []).get(x.say)).push(x);
  return [...by].map(([rule, xs]) => { const at = xs.map((x) => (x.line ? look.where?.[x.line] ?? `line ${n(x.line)}` : x.title)), some = at.slice(0, 8), all = at.length > 8 ? [...some, `${n(at.length - 8)} more`] : some, words = all.length > 1 ? `${all.slice(0, -1).join(", ")} and ${all.at(-1)}` : all[0]; return `${words.replace(/^l/, "L")} ${xs.length === 1 ? "stays" : "stay"} out: ${rule}${xs[0].ask ? ` That asks first, so enter ${xs.length === 1 ? "it" : "them"} by hand.` : ""}`; });
}

/** Those a reminder is there for and can't speak of, because the sheet gives them no day for it: said before they are kept. */
function dayless({ rules, puts, look, world, said, def }) {
  // where Hubricon names each, its name says nothing to them yet: the line does. What was added comes first in what was said, by line
  const at = new Map(look.cols[def.key] == null ? [...look.add, ...look.maybe.filter((m) => m.on)].sort((a, b) => a.line - b.line).map((a, i) => [Object.keys(said)[i], look.where?.[a.line] ?? `Line ${n(a.line)}`]) : []);
  const fresh = new Set(puts.filter((e) => !e.gone && e.kind === look.kind).map((e) => e.key)), by = new Map();
  for (const r of rules) if (r.date && r.date !== "day") for (const x of world.match(look.kind, r.where ?? [])) if (fresh.has(x.key) && x.row[r.date] == null && !(r.done && x.row[r.done] != null)) (by.get(r.date) ?? by.set(r.date, new Map()).get(r.date)).set(x.key, x);
  return [...by].map(([p, xs]) => { const all = [...xs.values()], names = all.slice(0, 5).map((x, i) => { const w = at.get(x.key) ?? x.name; return i && !look.where ? w.replace(/^Line /, "line ") : w; }), one = all.length === 1, what = mid(look.props.find((q) => q.id === p)?.says ?? plainName(def, p)); return `${n(all.length)} ${one ? look.one : look.many} can't warn you: no ${what} ${/\b(?:date|day)\b/i.test(what) ? "" : "date "}on ${one ? "it" : "them"}. ${names.length > 1 && all.length === names.length ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names.join(", ")}${all.length > names.length ? ` and ${n(all.length - names.length)} more` : ""}.`; });
}
/** "Task 4" is Hubricon's name for it and says nothing: the first words the sheet had of it do. */
function named(k, e, seat, shape) { if (e.name !== `${k.name} ${/\d+$/.exec(e.name)?.[0]}`) return null; const p = Object.keys(k.properties).find((q) => q !== k.key && k.properties[q].type === "text" && e.row[q] && !shape.hides(seat, k.id, q, e)); return p ? { of: String(e.row[p]).slice(0, 80) } : null; }
/** The words that couldn't be read and still stand beside a box, for the owner to find them by. */
function wordsLeft({ manifest, map, others, seat, entries }) {
  const shape = shapeOf(map, [...others, manifest]);
  return manifest.adds.flatMap((k) => (shape.hides(seat, k.id) ? [] : entries.filter((e) => e.kind === k.id && !e.gone && e.wrote).flatMap((e) => Object.entries(e.wrote).filter(([p, words]) => e.row[p] == null && !NOTHING.test(words) && Object.hasOwn(k.properties, p) && !shape.hidesWords(seat, k.id, p, words, e)).map(([p, words]) => ({ title: e.name, ...(named(k, e, seat, shape) ?? {}), p: mid(plainName(k, p)), words })))));
}

/**
 * The numbering as it stood before the sheet moved it, where nothing has been numbered since. A number Hubricon gave to a line of the sheet itself is
 * never given twice either, so then it only goes back from one so far above that it is not reached again.
 */
export const backTo = (counted, changes, now) => counted.filter((x) => { const [kind, p] = x.at.split("/"), top = x.was ?? 1, gave = changes.some((c) => c.kind === kind && !c.before && c.after?.row[p] != null && !(c.after.brought ?? []).includes(p)); return now[x.at] === x.next && (!gave || (x.next > top * 3 && x.next > 100_000)); }).map((x) => ({ at: x.at, was: x.next, next: x.was ?? 1, back: true }));

const said = (row) => JSON.stringify(Object.entries(row).filter(([, x]) => x != null).sort(([a], [b]) => (a < b ? -1 : 1)));
async function takeOut({ map, others, zone, day, store, clientId, pid, v, seat, me, owner, stamp, draft, entries, body }) {
  const all = await store.saves(clientId, pid, 5000, OF_SHEETS), s = sheetSaves(all, draft ? { tried: true, alone: true } : {}).find((x) => x.id === body.save);
  if (!s || (!owner && s.person !== me.id)) return say("There is no sheet here to take back out.", 404);
  const still = new Set(s.changes.map((c) => `${c.kind}/${c.key}`)), whole = (await store.save(clientId, s.id)).changes.filter((c) => still.has(`${c.kind}/${c.key}`));
  const by = new Map(entries.map((e) => [`${e.kind}/${e.key}`, e])), expect = [], puts = [], changes = [];
  let gone = 0, back = 0, stayed = 0;
  for (const c of whole) {
    const id = `${c.kind}/${c.key}`, now = by.get(id), op = !c.after ? "remove" : c.before ? "edit" : "add";
    const no = c.followed ? null : mayDo(v.manifest, seat, op, c.kind, op === "edit" ? Object.keys(c.after.row).filter((p) => c.after.row[p] !== c.before.row[p]) : []);
    if (no) throw new Refused(no, "role");
    // it took this one out: back it comes, unless its name is another's by now
    if (!c.after) { if (now) continue; if ([...by.values()].some((e) => e.kind === c.kind && fold(e.name) === fold(c.before.name))) { stayed += 1; continue; } expect.push({ kind: c.kind, key: c.key, rev: null }); puts.push({ kind: c.kind, key: c.key, ...c.before, gone: false }); changes.push({ ...c, before: null, after: { name: c.before.name, row: c.before.row, ...carriesOf(c.before) } }); back += 1; continue; }
    if (!now) continue;   // taken out by hand since
    if (now.name !== c.after.name || said(now.row) !== said(c.after.row) || JSON.stringify(now.signed ?? null) !== JSON.stringify(c.after.signed ?? null) || breaks(now, c.before ?? { ...now, gone: true })) { stayed += 1; continue; }
    expect.push({ kind: c.kind, key: c.key, rev: now.rev });
    puts.push(c.before ? { kind: c.kind, key: c.key, ...c.before, gone: false } : { ...now, gone: true });
    changes.push({ ...c, before: { name: now.name, row: now.row, by: now.by, day: now.day, made_at: now.made_at, ...carriesOf(now) }, after: c.before ? { name: c.before.name, row: c.before.row, ...carriesOf(c.before) } : null });
    if (c.before) back += 1; else gone += 1;
  }
  // what the sheet brought may be what kept a rule: then that part of it stays
  for (let broke; (broke = brokenBy({ map, manifests: [...others, v.manifest], clock: { zone, now: Date.parse(stamp), day }, rows: entries, puts, seat })).length;) { const off = new Set(broke.map((x) => x.by)), keep = (e) => !off.has(`${e.kind}/${e.key}`); stayed += off.size; for (const xs of [expect, puts, changes]) xs.splice(0, xs.length, ...xs.filter(keep)); gone = changes.filter((c) => !c.after).length; back = changes.length - gone; }
  const numbers = draft || stayed ? [] : backTo(s.sheet.counted ?? [], whole, await store.numbers(clientId));
  await store.commit(clientId, { expect, puts: puts.map(storable), ...(draft ? { tried: pid } : numbers.length ? { numbers } : {}), save: { piece: pid, version: v.n, person: me.id, by: me.name, at: stamp, what: "sheet_out", of: s.id, changes } });
  const did = [gone ? `${n(gone)} taken out` : "", back ? `${n(back)} put back as before` : "", stayed ? `${n(stayed)} changed here since, so ${stayed === 1 ? "it stays" : "they stay"}` : ""].filter(Boolean);
  return { status: 200, body: { said: `${s.sheet.name}: ${did.join(", ") || "nothing left of it to take out"}.` } };
}
