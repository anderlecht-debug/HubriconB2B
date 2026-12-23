/**
 * The spreadsheet calls of lib/built/door.js (docs/build/BUILDER.md, section 9). What a sheet would do is worked out in lib/built/sheet.js; who may, and
 * what is kept, is decided here on every call, from the stored manifest, the person's seat and the bridge's own save.
 *
 *   hand { name, sheets }, handed, hand_out { id }     the owner alone, before or after a piece exists: a sheet put in Build for their Claude to fit to
 *   sheet { piece, n, name, sheets | from, .. }        what bringing it in would do, line by line. Keeps nothing
 *   sheet_keep { the same, seal }                      keeps what was shown, in one save. Something moved since: they see it again
 *   sheet_out { piece, save }                          takes one back out: what it added goes, what it changed says what it said, and anything
 *                                                      changed by hand since stays
 */
import { Refused, builtIn } from "./bridge.js";
import { mayDo } from "./manifest.js";
import { MOST, fillable, keepFrom, lookAt, placesOf, sheetSaves } from "./sheet.js";

const say = (words, status = 422, more = {}) => ({ status, body: { say: words, ...more } });
const string = (x, max = 200) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : ""), n = (x) => x.toLocaleString("en-US");
const BIG = "That is more than I take in one go. Save the one sheet you need as its own file and choose that.";
const sheetsOf = (raw) => (Array.isArray(raw) ? raw : []).slice(0, 60).map((s) => ({ name: string(s?.name, 60), text: typeof s?.text === "string" ? s.text : "" })).filter((s) => s.text.trim());
const sizeOf = (sheets) => sheets.reduce((t, s) => t + s.text.length, 0);
const listed = (s) => { const places = placesOf(s.sheets); return { id: s.id, name: s.name, at: s.at, lines: places.reduce((t, p) => t + p.table.body.length, 0), sheets: s.sheets.length }; };

export const HANDS = ["hand", "handed", "hand_out"], SHEETS = ["sheet", "sheet_keep", "sheet_out"];

/** Sheets put in Build for the owner's Claude. Theirs to put there and to take away. */
export async function handDoor({ store, clientId, owner, me, stamp, body }) {
  if (!owner) return say("Only the owner can do that.", 403);
  const all = await store.sheets(clientId);
  if (body.do === "hand") {
    const sheets = sheetsOf(body.sheets), name = string(body.name, 120) || "Your sheet", there = all.find((s) => s.name === name);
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
  const kept = draft ? [] : sheetSaves(await store.saves(clientId, pid, 5000)).filter((s) => owner || s.person === me.id).slice(0, 10);
  return { kinds, handed: owner ? (await store.sheets(clientId)).map((s) => ({ id: s.id, name: s.name, in: kept.some((k) => k.sheet.from === s.id) })) : [], kept: kept.map((s) => ({ save: s.id, name: s.sheet.name, at: s.at, by: s.by, added: s.sheet.added, changed: s.sheet.changed, what: manifest.adds.find((k) => k.id === s.sheet.kind)?.plural.toLowerCase() ?? "" })) };
}

/** worldFor(entries): the bridge's copy with those on it, and a draft's own tries played back. */
export async function sheetDoor({ store, clientId, pid, v, others, map, seat, me, owner, stamp, draft, entries, worldFor, body }) {
  const { manifest } = v;
  if (body.do === "sheet_out") return takeOut({ store, clientId, pid, v, others, seat, me, owner, stamp, draft, body });
  const from = body.from === undefined ? null : owner ? (await store.sheets(clientId)).find((s) => s.id === string(body.from, 40)) : null;
  if (body.from !== undefined && !from) return say("That sheet isn't here any more. Choose it again.", 404);
  const sheets = from ? from.sheets : sheetsOf(body.sheets), name = (from ? from.name : string(body.name, 120)) || "Your sheet";
  if (sizeOf(sheets) > MOST.chars) return say(BIG, 413);
  const world = worldFor(entries), tried = new Map(draft ? world.change.puts.map((e) => [`${e.kind}/${e.key}`, e]) : []);
  const now = tried.size ? [...entries.filter((e) => !tried.has(`${e.kind}/${e.key}`)), ...[...tried.values()].filter((e) => !e.gone)] : entries;
  const picks = body.picks && typeof body.picks === "object" && !Array.isArray(body.picks) ? body.picks : null, change = body.change !== false, maybe = body.maybe === true, places = placesOf(sheets);
  const look = lookAt({ places, which: Number.isInteger(body.which) && places[body.which] ? body.which : null, kind: typeof body.kind === "string" ? body.kind : null, picks, near: body.near === true, bare: body.bare === true, change, maybe, map, seat, manifest, others, entries: now, saves: await store.saves(clientId, pid, 5000), draft });
  if (look.say) return say(look.say);
  const shown = () => { const { seen, change: ch, ...rest } = look; return { name, ...rest, change: ch.map(({ row, ...c }) => c) }; };
  if (body.do === "sheet") return { status: 200, body: { look: shown() } };
  // what stood here moved while they were reading: they see it again as it would be kept now
  if (look.asks || look.seal !== body.seal) return { status: 409, body: { look: shown(), say: "Something changed since you opened this sheet. Here it is again, as it would be kept now." } };
  const got = keepFrom(look, world, { change, maybe });
  if (!got.added && !got.changed) return say("There is nothing here to keep.");
  const many = (x) => `${n(x)} ${x === 1 ? look.one : look.many}`, did = [got.added ? `${many(got.added)} added` : "", got.changed ? `${many(got.changed)} changed` : ""].filter(Boolean).join(", "), said = `${name}: ${did}.`;
  if (draft) return { status: 200, body: { tried: got.batches, said: `${said} Nothing is kept in a draft.` } };
  const { save } = await store.commit(clientId, { expect: world.change.expect, puts: world.change.puts, save: { piece: pid, version: v.n, person: me.id, by: me.name, at: stamp, what: "sheet", sheet: { kind: look.kind, name, from: from?.id ?? null, added: got.added, changed: got.changed, said: got.said }, changes: world.change.changes } });
  return { status: 200, body: { save, said } };
}

const said = (row) => JSON.stringify(Object.entries(row).filter(([, x]) => x != null).sort(([a], [b]) => (a < b ? -1 : 1)));
async function takeOut({ store, clientId, pid, v, others, seat, me, owner, stamp, draft, body }) {
  const all = await store.saves(clientId, pid, 5000), s = draft ? null : sheetSaves(all).find((x) => x.id === body.save);
  if (!s || (!owner && s.person !== me.id)) return say("There is no sheet here to take back out.", 404);
  const by = new Map((await store.entries(clientId, builtIn(v.manifest, others))).map((e) => [`${e.kind}/${e.key}`, e])), expect = [], puts = [], changes = [];
  let gone = 0, back = 0, stayed = 0;
  for (const c of s.changes) {
    const id = `${c.kind}/${c.key}`, now = by.get(id), op = c.before ? "edit" : "add";
    const no = c.followed ? null : mayDo(v.manifest, seat, op, c.kind, op === "edit" ? Object.keys(c.after.row).filter((p) => c.after.row[p] !== c.before.row[p]) : []);
    if (no) throw new Refused(no, "role");
    if (!now) continue;   // taken out by hand since
    if (now.name !== c.after.name || said(now.row) !== said(c.after.row)) { stayed += 1; continue; }
    expect.push({ kind: c.kind, key: c.key, rev: now.rev });
    puts.push(c.before ? { kind: c.kind, key: c.key, ...c.before, gone: false } : { ...now, gone: true });
    changes.push({ ...c, before: { name: now.name, row: now.row, by: now.by, day: now.day, made_at: now.made_at }, after: c.before ? { name: c.before.name, row: c.before.row } : null });
    if (c.before) back += 1; else gone += 1;
  }
  await store.commit(clientId, { expect, puts, save: { piece: pid, version: v.n, person: me.id, by: me.name, at: stamp, what: "sheet_out", of: s.id, changes } });
  const did = [gone ? `${n(gone)} taken out` : "", back ? `${n(back)} put back as before` : "", stayed ? `${n(stayed)} changed here since, so ${stayed === 1 ? "it stays" : "they stay"}` : ""].filter(Boolean);
  return { status: 200, body: { said: `${s.sheet.name}: ${did.join(", ") || "nothing left of it to take out"}.` } };
}
