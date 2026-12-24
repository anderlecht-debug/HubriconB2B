/**
 * The spreadsheet calls of lib/built/door.js (docs/build/BUILDER.md, section 9). What a sheet would do is worked out in lib/built/sheet.js; who may, and
 * what is kept, is decided here on every call, from the stored manifest, the person's seat and the bridge's own save.
 *
 *   hand { name, sheets }, handed, hand_out { id }     the owner alone, before or after a piece exists: a sheet put in Build for their Claude to fit to
 *   sheet { piece, n, name, sheets | from, .. }        what bringing it in would do, line by line. Keeps nothing
 *   sheet_keep { the same, seal }                      keeps what was shown, in one save. Something moved since: they see it again
 *   sheet_out { piece, save }                          takes one back out: what it added goes, what it changed says what it said, and anything
 *                                                      changed by hand since stays
 * What the owner ticked or picked while looking comes with the look and with the yes: which, kind, picks, pairs, and the ticks of lookAt.
 */
import { Refused, carriesOf } from "./bridge.js";
import { localNow } from "../local_time.js";
import { fold } from "../trade_words.js";
import { mayDo } from "./manifest.js";
import { MOST, fillable, keepFrom, lookAt, placesOf, saidBefore, sheetSaves } from "./sheet.js";
import { breaks } from "./signs.js";
import { restated, storable } from "./tried.js";

const say = (words, status = 422, more = {}) => ({ status, body: { say: words, ...more } });
const string = (x, max = 200) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : ""), n = (x) => x.toLocaleString("en-US");
const BIG = "That is more than I take in one go. Save the one sheet you need as its own file and choose that.";
const TABS = 100, whole = (x) => Number.isInteger(x) && x >= 0 && x < 1e7, some = (xs, ok) => (Array.isArray(xs) ? xs.slice(0, 200_000).filter(ok) : []), two = (x) => Array.isArray(x) && x.length === 2 && x.every(whole);
/** What the reader saw on a sheet beside its values (lib/formats.js), as nothing but places in it. */
const marksIn = (m) => { if (!m || typeof m !== "object") return {}; const box = some(m.boxes, (b) => b && whole(b.line) && whole(b.to) && whole(b.col) && b.to - b.line < 100_000).map(({ line, to, col }) => ({ line, to, col })), out = { ...Object.fromEntries(["hidden", "struck", "colored", "hidden_cols"].map((k) => [k, some(m[k], whole)])), ...Object.fromEntries(["struck_cells", "unworked"].map((k) => [k, some(m[k], two)])), boxes: box, hidden_sheets: some(m.hidden_sheets, (s) => s && whole(s.lines)).slice(0, 20).map((s) => ({ name: string(s.name, 60), lines: s.lines })) }; return Object.fromEntries(Object.entries(out).filter(([, xs]) => xs.length)); };
const sheetsOf = (raw) => (Array.isArray(raw) ? raw : []).slice(0, TABS).map((s) => { const marks = marksIn(s?.marks); return { name: string(s?.name, 60), text: typeof s?.text === "string" ? s.text : "", ...(Object.keys(marks).length ? { marks } : {}) }; }).filter((s) => s.text.trim());
const tooMany = (raw) => (Array.isArray(raw) && raw.length > TABS ? `That file has ${n(raw.length)} sheets, and I take ${TABS} in one go. Save the ones you need as their own file and choose that.` : null);
const sizeOf = (sheets) => sheets.reduce((t, s) => t + s.text.length, 0);
const listed = (s) => { const places = placesOf(s.sheets).filter((p) => !p.all); return { id: s.id, name: s.name, at: s.at, lines: places.reduce((t, p) => t + p.table.body.length, 0), sheets: s.sheets.length }; };

/** The saves that say which sheets stand, and which things each filled. What each thing said is read for the one sheet being taken back out. */
export const OF_SHEETS = { what: ["sheet", "sheet_out", "on", "clear", "undo"], brief: true };
export const HANDS = ["hand", "handed", "hand_out"], SHEETS = ["sheet", "sheet_keep", "sheet_out"];

/** Sheets put in Build for the owner's Claude. Theirs to put there and to take away. */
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
  if (body.do === "hand_out") await store.dropSheet(clientId, string(body.id, 40));
  return { status: 200, body: { handed: (await store.sheets(clientId)).map(listed) } };
}

/** What the page around a piece says of sheets when it opens: which kinds one fills, those put here for it, and those brought in. */
export async function sheetsAt({ store, clientId, pid, manifest, seat, me, owner, draft }) {
  const kinds = fillable(manifest, seat).map((k) => ({ id: k.id, name: k.plural }));
  if (!kinds.length) return null;
  const kept = sheetSaves(await store.saves(clientId, pid, 5000, OF_SHEETS), draft ? { tried: true, alone: true } : {}).filter((s) => owner || s.person === me.id).slice(0, 10);
  return { kinds, handed: owner ? (await store.sheets(clientId, { names: true })).map((s) => ({ id: s.id, name: s.name, in: kept.some((k) => k.sheet.from === s.id) })) : [], kept: kept.map((s) => ({ save: s.id, name: s.sheet.name, at: s.at, by: s.by, added: s.sheet.added, changed: s.sheet.changed, dropped: s.sheet.dropped ?? 0, what: manifest.adds.find((k) => k.id === s.sheet.kind)?.plural.toLowerCase() ?? "" })) };
}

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
export async function sheetDoor({ store, clientId, pid, v, others, map, seat, me, owner, stamp, draft, zone, entries, tried = [], world, reminds = null, body }) {
  const { manifest } = v;
  if (body.do === "sheet_out") return takeOut({ store, clientId, pid, v, seat, me, owner, stamp, draft, entries, body });
  const from = body.from === undefined ? null : owner ? (await store.sheets(clientId)).find((s) => s.id === string(body.from, 40)) : null;
  if (body.from !== undefined && !from) return say("That sheet isn't here any more. Choose it again.", 404);
  const sheets = from ? from.sheets : sheetsOf(body.sheets), name = (from ? from.name : string(body.name, 120)) || "Your sheet";
  if (sizeOf(sheets) > MOST.chars) return say(BIG, 413);
  if (!from && tooMany(body.sheets)) return say(tooMany(body.sheets), 413);
  const object = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : null), places = placesOf(sheets), ticks = Object.fromEntries(["near", "bare", "maybe", "clear", "drop", "hidden", "struck", "each", "far", "again", "removed"].map((k) => [k, body[k] === true]));
  const saves = await store.saves(clientId, pid, 5000, OF_SHEETS), took = await removedHere({ store, clientId, kinds: fillable(manifest, seat), saves, entries, draft });
  const look = lookAt({ places, which: Number.isInteger(body.which) && places[body.which] ? body.which : null, kind: typeof body.kind === "string" ? body.kind : null, picks: object(body.picks), pairs: object(body.pairs) ?? {}, name, ...ticks, change: body.change !== false, map, seat, manifest, others, entries, saves, took, today: localNow(new Date(stamp), zone).date, gave: await gaveNumbers({ store, clientId, pid, manifest, owner }), draft, zone, next: world.next });
  if (look.say) return say(look.say);
  const shown = () => { const { seen, change: ch, clear, ...rest } = look, bare = ({ raw, ...x }) => x, plain = ({ row, ...c }) => c; return { name, ...rest, ...Object.fromEntries(["add", "maybe", "aside", "far", "removed", "ask"].map((k) => [k, look[k].map(bare)])), change: ch.map(plain), clear: clear.map(plain) }; };
  if (body.do === "sheet") {
    const out = shown(); if (!owner || look.asks || !manifest.reminders?.some((r) => r.kind === look.kind)) return { status: 200, body: { look: out } };
    // worked out as if it were kept, and nothing is
    keepFrom(look, world); const more = world.change.puts.length ? await reminds(world.change.puts) : null; return { status: 200, body: { look: { ...out, notes: [...out.notes, ...(more ? [more] : [])] } } };
  }
  // what stood here moved while they were reading: they see it again as it would be kept now
  if (look.asks || look.seal !== body.seal) return { status: 409, body: { look: shown(), say: "Something changed since you opened this sheet. Here it is again, as it would be kept now." } };
  const got = keepFrom(look, world);
  if (!got.added && !got.changed && !got.dropped) return say("There is nothing here to keep.");
  const many = (x) => `${n(x)} ${x === 1 ? look.one : look.many}`, did = [got.added ? `${many(got.added)} added` : "", got.changed ? `${many(got.changed)} changed` : "", got.dropped ? `${many(got.dropped)} taken out` : ""].filter(Boolean).join(", "), said = `${name}: ${did}.`;
  // where the numbering stood, for a sheet whose own numbers moved it: taken back out, it goes on from there
  const theirs = look.props.filter((p) => p.given && look.add.some((a) => a.row[p.id] != null)).map((p) => `${look.kind}/${p.id}`), counted = draft ? [] : world.change.numbers.filter((x) => theirs.includes(x.at));
  const { save } = await store.commit(clientId, { expect: world.change.expect, puts: [...world.change.puts, ...restated({ seen: entries, tried, puts: world.change.puts })].map(storable), ...(draft ? { tried: pid } : { numbers: world.change.numbers }), save: { piece: pid, version: v.n, person: me.id, by: me.name, at: stamp, what: "sheet", sheet: { kind: look.kind, name, from: from?.id ?? null, cols: Object.keys(look.cols), added: got.added, changed: got.changed, dropped: got.dropped, said: got.said, ...(counted.length ? { counted } : {}) }, changes: world.change.changes } });
  return { status: 200, body: { save, said: draft ? `${said} It is in this draft only.` : said } };
}

/**
 * The numbering as it stood before the sheet moved it, where nothing has been numbered since. A number Hubricon gave to a line of the sheet itself is
 * never given twice either, so then it only goes back from one so far above that it is not reached again.
 */
export const backTo = (counted, changes, now) => counted.filter((x) => { const [kind, p] = x.at.split("/"), top = x.was ?? 1, gave = changes.some((c) => c.kind === kind && !c.before && c.after?.row[p] != null && !(c.after.brought ?? []).includes(p)); return now[x.at] === x.next && (!gave || (x.next > top * 3 && x.next > 100_000)); }).map((x) => ({ at: x.at, was: x.next, next: x.was ?? 1, back: true }));

const said = (row) => JSON.stringify(Object.entries(row).filter(([, x]) => x != null).sort(([a], [b]) => (a < b ? -1 : 1)));
async function takeOut({ store, clientId, pid, v, seat, me, owner, stamp, draft, entries, body }) {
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
  const numbers = draft || stayed ? [] : backTo(s.sheet.counted ?? [], whole, await store.numbers(clientId));
  await store.commit(clientId, { expect, puts: puts.map(storable), ...(draft ? { tried: pid } : numbers.length ? { numbers } : {}), save: { piece: pid, version: v.n, person: me.id, by: me.name, at: stamp, what: "sheet_out", of: s.id, changes } });
  const did = [gone ? `${n(gone)} taken out` : "", back ? `${n(back)} put back as before` : "", stayed ? `${n(stayed)} changed here since, so ${stayed === 1 ? "it stays" : "they stay"}` : ""].filter(Boolean);
  return { status: 200, body: { said: `${s.sheet.name}: ${did.join(", ") || "nothing left of it to take out"}.` } };
}
