/**
 * The way in to the owner's own software from the signed-in app (docs/build/BUILDER.md): POST /api/owner { made: { do, ... } }.
 * Who asks is known already (lib/owner_route.js); what they may do is decided here, on every call, from the stored manifest and their seat.
 *
 *   madeDoor({ built, clientId, seat, me, at, load, body })    -> { status, body }
 *       built: { store (lib/built/store.js), limiter }; load: () => { map, as(seat) } (lib/built/kept.js)
 *
 *   list                                 what this person may open
 *   open { piece, draft, as }            a version's files, to run in the frame, and what the page around it says
 *   read { piece, n, asks, trial, as, empty }, save { piece, n, ops, trial, as, empty }    the two calls the frame's code makes
 *   undo { piece, save }                 the page's own, for a save this person made
 *   look { piece, since }                asked every couple of seconds by an open Build screen: is there a newer version, and is a run wanted
 *   on { piece, n }, out { piece }, back { piece }    the owner alone, by a press outside the frame
 *   hand, handed, hand_out, sheet, sheet_keep, sheet_out    a spreadsheet the owner keeps (lib/built/sheet_door.js)
 *   report { piece, n, turn, report }, failed { piece, n, what, said }    what the frame did, kept through the store
 *
 * A draft is the owner's alone. What is tried on it comes in `trial` with each call, is worked out on a copy, and is stored nowhere.
 */
import { randomUUID } from "node:crypto";
import { GIVEN, ROLES } from "../access.js";
import { Refused, MOST, builtIn, worldOf } from "./bridge.js";
import { backRows, checkFiles, movedRows, strays } from "./check.js";
import { mayDo, mayOpen, missingFrom, moneyIn, saidOf, standsIn } from "./manifest.js";
import { HANDS, SHEETS, handDoor, sheetDoor, sheetsAt } from "./sheet_door.js";
import { Changed } from "./store.js";

export const RATE = { limit: 60, windowMs: 10_000 };
const say = (words, status = 422, more = {}) => ({ status, body: { say: words, ...more } });
const GONE = "That one isn't here.", ONLY_OWNER = "Only the owner can do that.";
const string = (x, max = 200) => (typeof x === "string" ? x.slice(0, max) : null);
export const roleSeat = (role) => ({ role, costs: ROLES[role].costs, prices: ROLES[role].prices, full: ROLES[role].costs && ROLES[role].prices });

/** Everything about one version of one piece: its manifest, the others that are on beside it, and its place in the store. */
export async function standingOf(store, clientId, pid) {
  const pieces = await store.pieces(clientId), piece = pieces.find((p) => p.id === pid) ?? null, others = {}, owned = {};
  for (const p of pieces) if (p.id !== pid) {
    if (p.on) others[p.id] = (await store.version(clientId, p.id, p.on)).manifest;
    // what a piece that was on kept is still there after it is taken out, so nothing else takes its place
    else if (p.taken_out_at) for (const n of p.before.slice(-1)) for (const k of (await store.version(clientId, p.id, n)).manifest.adds) owned[k.id] = p.name;
  }
  const last = piece ? piece.on ?? piece.before.at(-1) ?? null : null;
  return { piece, pieces, others, owned, was: last ? (await store.version(clientId, pid, last)).manifest : null };
}
/** A version's files checked against the business as it is now. */
export async function checkedNow(store, clientId, pid, files, map) {
  const s = await standingOf(store, clientId, pid), c = checkFiles(files, { map, others: s.others, owned: s.owned, was: s.was });
  if (!c.manifest) return { ...c, ...s };
  const odd = strays(await store.entries(clientId, c.manifest.adds.map((k) => k.id)), c.manifest);
  return { ...(odd.length ? { say: odd, notes: c.notes } : c), ...s };
}

export async function madeDoor({ built, clientId, seat, me, at, load, body }) {
  try { return await door({ store: built.store, limiter: built.limiter, clientId, seat, me, at, load, body }); } catch (err) {
    if (err instanceof Refused) return say(err.say, err.code === "changed" ? 409 : 422, { code: err.code });
    if (err instanceof Changed) return say("Somebody else changed that at the same moment, so nothing of yours was kept. Look at it again.", 409, { code: "changed" });
    throw err;
  }
}

async function door({ store, limiter, clientId, seat, me, at, load, body }) {
  const owner = seat.role === "owner", stamp = at.toISOString(), pid = string(body.piece, 40);
  if (body.do === "list") {
    const { map } = await load(), pieces = await store.pieces(clientId), on = [];
    for (const p of pieces) if (p.on) on.push([p, (await store.version(clientId, p.id, p.on)).manifest]);
    const out = on.filter(([p, m]) => !mayOpen(m, seat, map, on.filter(([q]) => q !== p).map(([, x]) => x))).map(([p]) => ({ id: p.id, name: p.name, does: p.does, on: true, draft: owner && Boolean(p.draft) }));
    if (owner) out.push(...pieces.filter((p) => !p.on).map((p) => ({ id: p.id, name: p.name, does: p.does, on: false, draft: Boolean(p.draft), out: Boolean(p.taken_out_at) })));
    return { status: 200, body: { pieces: out } };
  }
  if (body.do === "look") {
    if (!owner) return say(ONLY_OWNER, 403);
    await store.seen(clientId, stamp);
    const pieces = await store.pieces(clientId);
    // a run asked for in the last half minute of a draft of theirs, whichever screen of this kind they have open
    let run = null;
    for (const p of pieces) if (p.draft) { const r = await store.run(clientId, p.id, p.draft); if (r?.asked > r?.answered && at.getTime() - Date.parse(r.at) < 40000 && (!run || r.at > run.at)) run = { piece: p.id, n: p.draft, turn: r.asked, at: r.at }; }
    // waiting for the first version of a new one: the newest draft written since this screen opened
    if (pid === "new") { const since = body.since === undefined ? stamp : string(body.since, 40) ?? "", p = pieces.filter((x) => x.draft && x.changed_at > since).sort((a, b) => (a.changed_at < b.changed_at ? 1 : -1))[0]; return { status: 200, body: { piece: p?.id ?? null, since, run } }; }
    const p = pieces.find((x) => x.id === pid);
    return { status: 200, body: { piece: p?.id ?? null, draft: p?.draft ?? null, on: p?.on ?? null, run } };
  }

  if (HANDS.includes(body.do)) return handDoor({ store, clientId, owner, me, stamp, body });
  const { piece, others: beside } = await standingOf(store, clientId, pid);
  if (!piece) return say(GONE, 404);
  const others = Object.values(beside);

  // ── the presses that decide what runs: the owner's, outside the frame ──
  if (["on", "out", "back"].includes(body.do)) {
    if (!owner) return say(ONLY_OWNER, 403);
    const { map } = await load();
    if (body.do === "out") {
      if (!piece.on) return say("It isn't on.", 409);
      await store.commit(clientId, { piece: { id: pid, rev: piece.rev, set: { on: null, before: [...piece.before, piece.on].slice(-50), taken_out_at: stamp } } });
      return { status: 200, body: { said: `${piece.name} is out. What was entered in it is kept, and Put it back brings it all back.` } };
    }
    if (body.do === "on") {
      const n = piece.draft;
      // what was read before the press is what goes on: a version written in between has to be looked at first
      if (!n || body.n !== n) return say(n ? "A newer version came in while you were reading. Look at it, then turn it on." : "There is no draft to turn on.", 409);
      const v = await store.version(clientId, pid, n), c = await checkedNow(store, clientId, pid, v.files, map);
      if (c.say) return say(`It can't go on yet. ${c.say.join(" ")}`, 422);
      const rows = await store.entries(clientId, c.manifest.adds.map((k) => k.id)), change = changeOf(rows, movedRows(rows, c.manifest));
      await store.commit(clientId, { ...change, piece: { id: pid, rev: piece.rev, set: { on: n, draft: null, before: piece.on ? [...piece.before, piece.on].slice(-50) : piece.before, taken_out_at: null, name: c.manifest.name, does: c.manifest.does } },
        version: { piece: pid, n, set: { manifest: c.manifest, had: standsIn(c.manifest, map) } }, ...(change.puts.length ? { save: { piece: pid, version: n, person: me.id, by: me.name, at: stamp, what: "on", changes: change.changes } } : {}) });
      return { status: 200, body: { said: `${c.manifest.name} is on.` } };
    }
    // the version before: put back whole, or a piece taken out brought back as it was
    const n = piece.before.at(-1);
    if (!n) return say("There is no version before this one.", 409);
    const v = await store.version(clientId, pid, n), c = checkBack(v, map, beside);
    if (c) return say(`It can't come back as it was. ${c}`, 422);
    const now = piece.on ? (await store.version(clientId, pid, piece.on)).manifest : null, rows = await store.entries(clientId, v.manifest.adds.map((k) => k.id));
    const moved = now ? (await store.saves(clientId, pid, 5000)).find((x) => x.what === "on" && x.version === piece.on) ?? null : null, change = now ? changeOf(rows, backRows(rows, now, v.manifest, moved)) : { expect: [], puts: [], changes: [] };
    await store.commit(clientId, { ...change, piece: { id: pid, rev: piece.rev, set: { on: n, before: piece.before.slice(0, -1), taken_out_at: null, name: v.manifest.name, does: v.manifest.does } },
      ...(change.puts.length ? { save: { piece: pid, version: n, person: me.id, by: me.name, at: stamp, what: "back", changes: change.changes } } : {}) });
    return { status: 200, body: { said: now ? `The version before is back. What was entered stays.` : `${v.manifest.name} is back, with what was entered in it.` } };
  }

  // ── a version, and whether this person may have it ──
  const n = body.do === "open" ? (body.draft && piece.draft ? piece.draft : piece.on ?? piece.draft) : Number.isInteger(body.n) ? body.n : null;
  const draft = n != null && n !== piece.on;
  if (n == null || (draft && (!owner || n !== piece.draft))) return say(draft && owner ? "There is a newer version. It opens in a moment." : GONE, draft && owner ? 409 : 404, { code: "newer" });
  const v = await store.version(clientId, pid, n), kept = await load(), { map } = kept;
  // trying a draft as somebody on the team would see it: never on one that is on, and never by anybody but the owner
  const as = draft && GIVEN.includes(body.as) ? body.as : null, asSeat = as ? roleSeat(as) : seat;
  const shut = mayOpen(v.manifest, asSeat, map, others);
  if (body.do === "failed" || body.do === "report") {
    if (shut && !owner) return say(shut, 403);
    if (body.do === "failed") { await store.failed(clientId, { piece: pid, n, at: stamp, what: ["hung", "error", "left"].includes(body.what) ? body.what : "error", said: string(body.said, 1000), by: me.id }); return { status: 200, body: {} }; }
    if (!draft || JSON.stringify(body.report ?? null).length > MOST.chars) return say("That can't be kept.", 422);
    await store.report(clientId, pid, n, Number.isInteger(body.turn) ? body.turn : 0, body.report);
    return { status: 200, body: {} };
  }
  if (shut) return say(as ? `${ROLES[as].name}: ${shut}` : shut, 403, { code: "shut" });
  const day = map.day ?? map.asOf ?? stamp.slice(0, 10), who = { id: me.id, name: as ? `${ROLES[as].name}, tried by you` : me.name };

  if (body.do === "open") {
    const fails = (await store.failures(clientId, pid)).filter((f) => f.n === n);
    return { status: 200, body: {
      piece: pid, n, name: v.manifest.name, does: v.manifest.does, draft, on: piece.on, waiting: owner && !draft && piece.draft ? piece.draft : null, files: { "index.html": v.files["index.html"] ?? "", "style.css": v.files["style.css"] ?? "", "app.js": v.files["app.js"] ?? "", ...(draft ? { "checks.js": v.files["checks.js"] ?? "" } : {}) },
      me: { name: who.name ?? "", role: asSeat.role, sees_prices: Boolean(asSeat.prices), sees_costs: Boolean(asSeat.costs), today: day },
      reads: Object.keys(v.manifest.reads).filter((k) => map.kinds[k]), adds: v.manifest.adds.map((k) => k.id),
      sheet: await sheetsAt({ store, clientId, pid, manifest: v.manifest, seat: asSeat, me, owner: owner && !as, draft }),
      missing: missingFrom(v.manifest, map, v.had, others).map((x) => x.says), hung: fails.filter((f) => f.what === "hung").length,
      ...(owner ? { said: saidOf(v.manifest, map, others), checks: v.manifest.checks, can: { on: draft, out: Boolean(piece.on), back: piece.before.length > 0 },
        roles: draft ? v.manifest.open_to.map((r) => ({ id: r, name: ROLES[r].name })) : [], check_as: draft ? v.manifest.open_to.find((r) => !ROLES[r].prices) ?? null : null } : {}),
    } };
  }

  if (!["read", "save", "undo", ...SHEETS].includes(body.do)) return say("Not here.", 400);
  if (limiter && !limiter.hit(`${clientId}/${me.id}/${pid}`, at.getTime()).ok) return say("That is too many calls at once. Ask for more in each read: one trip holds 12.", 429, { code: "rate" });
  if (JSON.stringify({ ...body, sheets: null }).length > MOST.chars * (draft ? 5 : 1)) return say("That is more than one call can hold.", 413);
  const all = builtIn(v.manifest, others);

  if (body.do === "undo") {
    const s = draft ? null : await store.save(clientId, string(body.save, 40));
    if (!s || s.piece !== pid || s.what || (!owner && s.person !== me.id)) return say("There is nothing to undo.", 404);
    const by = new Map((await store.entries(clientId, all)).map((e) => [`${e.kind}/${e.key}`, e])), expect = [], puts = [];
    for (const c of s.changes) {
      const id = `${c.kind}/${c.key}`, now = by.get(id), op = !c.before ? "add" : !c.after ? "remove" : "edit";
      const no = c.followed ? null : mayDo(v.manifest, seat, op, c.kind, op === "edit" ? Object.keys(c.after.row).filter((p) => c.after.row[p] !== c.before.row[p]) : []);
      if (no) return say(no, 403);
      if (c.after ? now?.rev !== s.revs[id] : now) throw new Changed(id);
      expect.push({ kind: c.kind, key: c.key, rev: now?.rev ?? null });
      puts.push(c.before ? { kind: c.kind, key: c.key, ...c.before, gone: false } : { ...now, gone: true });
    }
    await store.commit(clientId, { expect, puts, save: { piece: pid, version: n, person: me.id, by: me.name, at: stamp, what: "undo", of: s.id, changes: s.changes.map((c) => ({ ...c, before: c.after, after: c.before })) } });
    return { status: 200, body: { said: "Undone." } };
  }

  let entries = draft && body.empty ? [] : await store.entries(clientId, all);
  if (draft) entries = movedRows(entries, v.manifest);
  const worldFor = (es) => { const w = worldOf({ map: kept.as(asSeat), seat: asSeat, manifest: v.manifest, others, entries: es, me: who, day, at: stamp, ...(draft ? {} : { newKey: () => randomUUID() }) }); if (draft && body.trial !== undefined) w.replay(body.trial); return w; };
  if (SHEETS.includes(body.do)) return sheetDoor({ store, clientId, pid, v, others, map: kept.as(asSeat), seat: asSeat, me, owner: owner && !as, stamp, draft, entries, worldFor, body });
  const world = worldFor(entries);
  if (body.do === "read") return { status: 200, body: { read: Array.isArray(body.asks) ? world.readAll(body.asks) : world.read(body.asks) } };
  const r = world.save(body.ops);
  if (draft) return { status: 200, body: { saved: { rows: r.rows }, tried: true } };
  const change = world.change;
  if (!change.puts.length) return { status: 200, body: { saved: { rows: r.rows } } };
  const { save } = await store.commit(clientId, { expect: change.expect, puts: change.puts, save: { piece: pid, version: n, person: me.id, by: me.name, at: stamp, changes: change.changes } });
  return { status: 200, body: { saved: { rows: r.rows }, save, n: change.puts.length } };
}

const changeOf = (rows, moved) => {
  const puts = moved.filter((e, i) => e !== rows[i]);
  return { expect: puts.map((e) => ({ kind: e.kind, key: e.key, rev: e.rev })), puts, changes: puts.map((e) => { const b = rows.find((x) => x.kind === e.kind && x.key === e.key); return { kind: e.kind, key: e.key, before: { name: b.name, row: b.row, by: b.by, day: b.day, made_at: b.made_at }, after: { name: e.name, row: e.row } }; }) };
};
/** The version before was good when it was on. What can have changed since: its kinds taken by another piece, or who sees what. */
function checkBack(v, map, beside) {
  const others = Object.values(beside), clash = v.manifest.adds.find((k) => others.some((m) => m.adds.some((x) => x.id === k.id)));
  if (clash) return `Another piece keeps ${clash.plural.toLowerCase()} now.`;
  const needs = moneyIn(v.manifest, map, others).needs;
  if (v.manifest.changes.length && needs.length && v.manifest.open_to.some((r) => needs.some((x) => !ROLES[r][x]))) return "It would show prices to somebody who doesn't see them.";
  return null;
}
