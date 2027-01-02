/**
 * The way in to the owner's own software from the signed-in app (docs/build/BUILDER.md): POST /api/owner { made: { do, ... } }.
 * Who asks is known already (lib/owner_route.js); what they may do is decided here, on every call, from the stored manifest and their seat.
 *
 *   madeDoor({ built, clientId, seat, me, at, load, body })    -> { status, body }
 *       people: () => the business's people as lib/people.js has them, for the owner's own screens
 *       signedIn: (person) => whether they ever signed in: until then no email goes to them, so the owner is told they won't hear a reminder
 *       setup: () => the business's setup alone, where that is all that is wanted: Today asks before anything has read the files
 *       built: { store (lib/built/store.js), limiter }; load: () => { map, as(seat) } (lib/built/kept.js)
 *
 *   list                                 what this person may open
 *   open { piece, draft, as }            a version's files, to run in the frame, and what the page around it says. as: a role, of a draft; of one that is on, a
 *                                        person's id, let in or not. The owner's alone, and only open, read and history are answered
 *   read { piece, n, asks, as }, save { piece, n, ops, typed, pressed, as }    the two calls the frame's code makes. typed, of a draft: for
 *                                        each change, which of its values a person typed into a box; pressed: it came close after a press of theirs. A check of a draft runs apart: it sends the
 *                                        presses made so far in `trial`, over nothing entered (empty) or what is there (apart), and nothing is kept
 *   today { piece, n }                   what a draft's lines for Today would say of what is entered in it
 *   one { piece, n, kind, key }          one thing it keeps, as it stands now and as this person may see it: { one: { kind, key, name, of, facts: [[name, value]] } }
 *   history { piece, n, kind, key }      who changed what, of one thing or of all of a kind, newest first
 *   undo { piece, save, with }           the page's own, for a save this person made. with: the saves before it that the same press made: all go back or none does, and it says how many things
 *   clear { piece, what }                the owner's: out of a draft of it, any of "typed" (what they entered while trying), "pressed" (what it wrote after a press), "examples" (what their Claude put
 *                                        in), "added" (what the piece's own code put in or changed with nobody near) and "sheet:<its name>". All of it, where nothing is said (lib/built/came.js)
 *   look { piece, since, requests }      asked by an open page, often while something is being built and every half minute else (`soon`): is there a newer version, and is a run wanted.
 *                                        requests: those of Build a hand-over stands open for. -> wrote: [{ request, piece }], each with what was written for it (./requests.js writtenFor)
 *   on { piece, n, keep, examples, began, added }    keep: what they entered and what their sheets brought stays. added: ["press/k1"], or "all": which of
 *                                        what nobody typed stays; the rest never does. Examples never do either, but for one something of theirs
 *                                        names: examples: { "press/k1": "keep" | "leave" } answers each. began: "keep" or "leave", for the examples
 *                                        they changed, which go as keep says otherwise
 *                                        pressed: the same of what the piece wrote after a press of theirs. came: the stamp of what they read (came.stamp in "open"),
 *                                        refused where anything in the draft is another since
 *   behind { piece, what }               the owner's: brings back what was left out at Turn it on, for thirty days. what: ids from `left` in "open", or "all"
 *   out { piece }, back { piece }           the owner alone, by a press outside the frame, as the one above
 *   let { piece, people }, unlet { piece, people }    the owner alone: opens one that is closed by itself to people who may not see the money in it, after
 *                                        the page said who and why. people: [{ id, of }], of: what they read that it was closed for
 *   reminders                            what waits on Today for this person from every piece that reminds (lib/built/remind_run.js)
 *                                        beside: { "job.left/made": "show" or "hide" }, in the same press and with on: what its code writes beside hidden money
 *                                        that they may read (besideIn in manifest.js)
 *   cash { piece, answers }              { "job.rate": "hide" or "show" }: what the owner says of money a sheet brought to one that is on, or of what its code
 *                                        writes beside hidden money, at any time
 *   done { piece, rule, key, due }       marks one of those done: an ordinary save of the day, so it has its history and its undo
 *   answers { piece, request, no }       the owner alone: which of what they asked for in Hubris this piece is (./requests.js), or with no, that it isn't
 *   remind_to { piece, to, open }        the owner alone: who hears each reminder, { rule: ["owner", a role, a person's id] }. open: to whom the words of one
 *                                        that has a number in it are opened, { rule: { words: as they were read, people: [id] } }
 *   file { piece, n, file }              rows off its screen as a spreadsheet (lib/built/file.js)
 *   hand, handed, hand_out, sheet, sheet_keep, sheet_out, sheet_words    a spreadsheet the owner keeps (lib/built/sheet_door.js)
 *   report { piece, n, turn, report }, failed { piece, n, what, said }    what the frame did, kept through the store
 *
 * A draft is the owner's alone. What they enter in it is kept beside what the business entered, never in it (lib/built/tried.js), until they turn
 * it on and say whether it stays.
 */
import { createHash, randomUUID } from "node:crypto";
import { GIVEN, ROLES, seatOf } from "../access.js";
import { mapShape } from "../ontology.js";
import { addedIn, asTheirs, broughtBack, cameOf, chosen, exampleIn, isExample, isTheirs, pointed, wayOf } from "./came.js";
import { SEEN, picturesIn } from "./seen.js";
import { Refused, MOST, builtIn, carriesOf, worldOf } from "./bridge.js";
import { olderSaid, readsNow } from "./now_on.js";
import { ACCOUNT, accountOf } from "./asked.js";
import { answerFor, answersIt, requestsIn, standsAs, tied, untied, writtenFor } from "./requests.js";
import { backRows, checkFiles, losesOf, movedRows, strays } from "./check.js";
import { asKept, asLeft, besideIn, builtKinds, called, cashIn, cashSaid, cashSince, closedTo, copies, copiesIn, couldSee, hidesSome, isMoney, kindMarks, marked, mayDo, mayOpen, missingFrom, saidAt, saidOf, shapeOf, readsHidden, showing, standsIn, startsHidden, theOne } from "./manifest.js";
import { figuresIn, saysMoney } from "./figures.js";
import { sheetFile } from "./file.js";
import { leftOf, newsOf } from "./news.js";
import { HANDS, SHEETS, backTo, handDoor, sheetDoor, sheetsAt } from "./sheet_door.js";
import { fold } from "../trade_words.js";
import { breaks } from "./signs.js";
import { Changed, Signed } from "./store.js";
import { doneSaid, heldWords, inQuotes, named, rulesOf, valueSaid } from "./remind.js";
import { deafTo, forecast, remindersToday, sheetReminds, toOf, waitingOn, zoneOf } from "./remind_run.js";
import { dayShort, stampAt, timeWords } from "./time.js";
import { brokenBy, ruleSaid } from "./rules.js";
import { listed } from "./listed.js";
import { ownRules, ruleDoes, rulesBeside, rulesOff } from "./rules_stand.js";
import { aloneFiles, mayShare } from "./alone.js";
import { goneSaid } from "../gone.js";
import { overlaid, restated, seenIn, storable, triedIn, turnedOn } from "./tried.js";

export const RATE = { limit: 60, windowMs: 10_000 };
const say = (words, status = 422, more = {}) => ({ status, body: { say: words, ...more } });
/** The presses worked out from all that is kept: written only if nothing was kept since it was read. And the calls that keep something. */
const andOf = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const DECIDE = ["let", "unlet", "on", "out", "back", "clear", "behind"], KEEPS = ["save", "undo", "sheet", "sheet_keep", "sheet_out"];
const GONE = "That one isn't here.", ONLY_OWNER = "Only the owner can do that.";
const string = (x, max = 200) => (typeof x === "string" ? x.slice(0, max) : null);
export const roleSeat = (role) => ({ role, costs: ROLES[role].costs, prices: ROLES[role].prices, full: ROLES[role].costs && ROLES[role].prices });

/** Somebody's role or what they may see is about to change, or they are leaving: what was opened to them is over, in every piece, and giving it back opens nothing. */
export async function endOpenings(store_, clientId, id) {
  const store = store_.kept ?? store_;   // while software is the owner's alone too: an opening from before is over all the same
  await again(async () => {
    const stamp = await store.stamp(clientId), words = (x) => Object.values(x.remind_to ?? {}).some((r) => r.open?.people.some((l) => l.id === id)), p = (await store.pieces(clientId)).find((x) => (x.let_in ?? []).some((l) => l.id === id) || words(x)); if (!p) return;
    const remind_to = words(p) ? Object.fromEntries(Object.entries(p.remind_to).map(([k, r]) => [k, r.open ? { ...r, open: { ...r.open, people: r.open.people.filter((l) => l.id !== id) } } : r])) : null;
    await store.commit(clientId, { stamp, piece: { id: p.id, rev: p.rev, set: { let_in: (p.let_in ?? []).filter((l) => l.id !== id), ...(remind_to ? { remind_to } : {}) } } }); await endOpenings(store, clientId, id);
  });
}

/** Everything about one version of one piece: its manifest, the others that are on beside it, and its place in the store. */
export async function standingOf(store, clientId, pid) {
  const [pieces, marks] = await Promise.all([store.pieces(clientId), store.marks(clientId)]), piece = pieces.find((p) => p.id === pid) ?? null, others = {}, owned = {}, outs = {}, drafts = {}, rest = pieces.filter((p) => p.id !== pid);
  // money a sheet brought into a draft is asked about there, and says nothing of what is on
  const trying = pieces.some((p) => p.draft) ? withMarks(marks, cashTried(await store.tried(clientId))) : marks;
  const saysOf = async (p, n) => (await store.version(clientId, p.id, n, { files: false })).manifest, last = piece ? piece.on ?? piece.before.at(-1) ?? null : null;
  const [was, ...found] = await Promise.all([last ? saysOf(piece, last) : null, ...rest.map((p) => Promise.all([p.on ? saysOf(p, p.on) : p.taken_out_at && p.before.length ? saysOf(p, p.before.at(-1)) : null, !p.on && p.draft ? saysOf(p, p.draft) : null]))]);
  rest.forEach((p, i) => {
    const [stands, tried] = found[i];
    if (p.on) others[p.id] = asKept(stands, p, marks);
    // what a piece that was on kept is still there after it is taken out, so nothing else takes its place
    else if (stands) for (const k of stands.adds) { owned[k.id] = p.name; outs[k.id] = { piece: p.id, name: p.name, at: p.taken_out_at, plural: k.plural }; }
    // one that isn't on yet, as another draft may read it while both are tried
    if (tried) drafts[p.id] = asKept(tried, p, trying, { draft: true, was: stands });
  });
  return { piece, pieces, others, drafts, owned, outs, was, marks, trying };
}
const cashTried = (tried) => { const out = {}; for (const e of tried) for (const m of e.gone ? [] : e.books ?? []) if (/^words:cash[cw]?:/.test(m)) (out[e.kind] ??= []).push(m.slice(6)); return out; };
/** The marks of every kind, with those a turn would add. */
const withMarks = (marks, kinds) => Object.fromEntries([...new Set([...Object.keys(marks), ...Object.keys(kinds)])].map((k) => [k, [...new Set([...(marks[k] ?? []), ...(kinds[k] ?? [])])].sort()]));
/** What was tried, on its way to what is real: all it could hold goes to its kind (built_kinds), and on the thing itself only what hides a figure in it. */
const bare = (e) => { if (!e.books?.some((m) => m.startsWith("words:"))) return e; const { books, ...x } = e, own_ = books.filter((m) => !m.startsWith("words:")); return own_.length ? { ...x, books: own_ } : x; };
const uses = (m) => [...new Set([...Object.keys(m.reads), ...m.changes.map((c) => c.kind)])];
/** Every kind a version shows: what it keeps, and what it reads or changes of another's. */
const seenBy = (m) => [...new Set([...m.adds.map((k) => k.id), ...uses(m)])];
const at_ = (e) => `${e.kind}/${e.key}`, keyIn = (ms) => { const by = new Map(ms.flatMap((m) => m.adds.map((k) => [k.id, k.key]))); return (kind) => by.get(kind) ?? null; };
/** What a draft holds, in a word: another as soon as anything in it is another. */
const stampOf_ = (tried) => createHash("sha256").update(tried.map((e) => `${at_(e)} ${e.rev}`).sort().join("\n")).digest("hex").slice(0, 16);
/** What stays of a draft where nobody changes a tick. */
const asMeant = (tried, manifests) => chosen(tried, { keep: true, began: "keep", pressed: "all", added: [], key: keyIn(manifests) }).stays;
/** The same with each value as an owner reads it. */
const cameSaid = (came, manifests) => { const defs = new Map(manifests.flatMap((m) => m.adds.map((k) => [k.id, k]))), says = (x) => ({ ...x, ...listed(x.of, defs, itemSaid) }); return { ...came, pressed: says(came.pressed), added: says(came.added), real: says(came.real) }; };
const itemSaid = ({ kind, values, ...x }, def) => ({ ...x, one: def?.name ?? kind, values: values.filter((v) => def?.properties[v.p]).map(({ p, was, now, fresh }) => { const f = def.properties[p], to = (y, max) => (y == null || y === "" ? null : valueSaid(f, y, max)), short = [to(was, 200), to(now, 200)], [a, b] = short[0] === short[1] && short[0] !== null ? [to(was, 5000), to(now, 5000)] : short; return { of: called(def, p), ...(fresh ? {} : { was: a }), now: b }; }) });
/** What was left out at Turn it on can be brought back for thirty days. */
/** How long a run asked for is still waited for, and how long after something was written or checked a page looks often. */
const RUN_WAITS = 80_000, BUSY = 10 * 60_000;
const KEPT = 30, untilOf = (at) => new Date(at.getTime() + KEPT * 86400000).toISOString().slice(0, 10);
const leftIn = (saves, at) => { const back = new Set(saves.flatMap((s) => (s.what === "behind" ? s.sheet?.back ?? [] : []))); return saves.filter((s) => s.what === "on" && s.sheet?.left && s.sheet.until >= at.toISOString().slice(0, 10)).flatMap((s) => s.sheet.left.map((x, i) => ({ ...x, no: `${s.id}.${i}`, until: s.sheet.until }))).filter((x) => !back.has(x.no)); };
const leftSaid = (left, manifest, day) => { const defs = new Map(manifest.adds.map((k) => [k.id, k])), mine = left.filter((x) => defs.has(x.kind)); return mine.length ? { on: dayShort(mine.map((x) => x.until).sort()[0], day), ...listed(mine.map((x) => ({ id: x.no, kind: x.kind, name: x.name, did: { add: "added", set: "changed", remove: "removed" }[x.do], values: x.do === "set" ? Object.entries(x.values).map(([p, [was, now]]) => ({ p, was, now })) : x.do === "add" ? Object.entries(x.entry.row).filter(([, v]) => v != null).map(([p, now]) => ({ p, now, fresh: true })) : [] })), defs, itemSaid) } : null; };
/** What really stood was put there by whoever put it there, whatever way the draft's change to it came. */
const cameBack = ({ came, ...e }, was) => ({ ...e, ...(was ? (was.came ? { came: { ...was.came, ...(came?.changed ? { changed: true } : {}) } } : {}) : came ? { came } : {}) });
/** Which drafts keep something this one reads or changes: they have to go on first. */
const waitsFor = (m, drafts) => Object.values(drafts).filter((d) => d.adds.some((k) => uses(m).includes(k.id)));
/** A version's reminders as they would go from the next morning (./remind_run.js forecast), on what is entered now and, in a draft, on what was entered while trying it. */
export async function remindsOf({ store, clientId, piece, manifest, others, map, now, zone, people = [], elsewhere = null, asking = false }) {
  const kinds = [...new Set((manifest.reminders ?? []).map((r) => r.kind))]; if (!kinds.length) return [];
  let entries = await store.entries(clientId, kinds);
  if (elsewhere) entries = seenIn({ real: entries, tried: triedIn(await store.tried(clientId), { manifest, pid: piece.id, elsewhere }).filter((e) => !isExample(e) && kinds.includes(e.kind) && (!e.gone || e.base != null)), manifest, manifests: [...others, manifest] });
  return forecast({ piece, manifest, others, map, entries, state: await store.reminded(clientId), now, zone, people, asking });
}
/** A version's files checked against the business as it is now. going: it is about to go on, so only what is on counts beside it. */
export async function checkedNow(store, clientId, pid, files, map, { hide_money = null, going = false, plain = null, people = [], spoken: said = "" } = {}) {
  const alone = mayShare(store) ? null : aloneFiles(files); if (alone) ({ files } = alone);
  const s = await standingOf(store, clientId, pid), spoken = [said, ...(s.piece?.asked ?? []).map((x) => x.text)].join("\n"), all = { ...s.others, ...s.drafts }, hidden = hide_money ?? ((m) => startsHidden(m, map, Object.values(s.others), { was: s.was, hide_money: s.piece?.hide_money, people }));
  let c = checkFiles(files, { map, others: all, owned: s.owned, was: s.was, marks: s.trying, plain, spoken, hide_money: hidden, shares: !alone });
  if (!c.manifest) return { ...c, ...s };
  // a kind the version that is on doesn't have, and things of it stand: an earlier version of this piece kept them, or they aren't this piece's to take
  const rows = await store.entries(clientId, c.manifest.adds.map((k) => k.id)), had = [...(s.was?.adds ?? [])];
  for (const k of c.manifest.adds) if (!had.some((x) => x.id === k.id) && rows.some((e) => e.kind === k.id)) {
    let old = null; for (const n of [...(s.piece?.before ?? [])].reverse()) if ((old = (await store.version(clientId, pid, n, { files: false }))?.manifest.adds.find((x) => x.id === k.id) ?? null)) break;
    if (!old) return { say: [`adds: another piece kept ${k.id} before, and what was entered in it is still there. Give yours another id.`], notes: c.notes, ...s };
    had.push(old);
  }
  const was = had.length ? { ...s.was, adds: had } : s.was;
  if (had.length > (s.was?.adds.length ?? 0)) { c = checkFiles(files, { map, others: all, owned: s.owned, was, marks: s.trying, plain, spoken, hide_money: hidden, shares: !alone }); if (!c.manifest) return { ...c, ...s }; }
  const waits = waitsFor(c.manifest, s.drafts), ring = waits.find((d) => !s.piece?.on && d.adds && uses(d).some((k) => c.manifest.adds.some((x) => x.id === k)));
  if (ring) return { say: [`This one and "${ring.name}", which isn't on yet, each read what the other keeps, so neither could go on first. Keep both kinds in one of them.`], notes: c.notes, ...s };
  if (going && waits.length) return { say: [`It reads what ${waits.map((d) => `"${d.name}"`).join(" and ")} ${waits.length === 1 ? "keeps, and that isn't" : "keep, and those aren't"} on yet. Turn ${waits.length === 1 ? "that one" : "those"} on first.`], notes: [], ...s };
  if (going && Object.keys(s.drafts).length) { c = checkFiles(files, { map, others: s.others, owned: s.owned, was, marks: s.trying, plain, spoken, hide_money: hidden, shares: !alone }); if (!c.manifest) return { ...c, ...s }; }
  if (alone?.said) c.notes.push("Software opens for the owner alone for now, so whoever else the manifest names is left out.");
  for (const d of waits) c.notes.push(`It reads what "${d.name}" keeps, and that one isn't on yet. Both can be tried now. The owner turns "${d.name}" on first.`);
  // a reminder and Today call each thing by its name: "Renewal 27" tells nobody which
  for (const k of c.manifest.adds) {
    const better = Object.entries(k.properties).filter(([p, f]) => p !== k.key && f.type === "text" && !f.choices).map(([p]) => p); if (k.title || !better.length || !(c.manifest.today.some((t) => t.kind === k.id) || c.manifest.reminders?.some((r) => r.kind === k.id && r.over === undefined))) continue;
    const said = `${k.name} 1`, ours = (n) => new RegExp(`^${k.name.replace(/[^\p{L}\p{N} ]/gu, "\\$&")} \\d+$`, "iu").test(n), f = k.properties[k.key].numbered, bare = !new RegExp(`\\b${k.key}\\b`).test(`${files["app.js"]} ${files["index.html"] ?? ""}`);
    const one = [...rows, ...(await store.tried(clientId))].find((e) => e.kind === k.id && !e.gone && ours(e.name))?.name ?? (f ? `${f.before ?? ""}${f.from}` : bare ? said : null);
    if (one) c.notes.push(`Today and reminders would call a ${k.name.toLowerCase()} "${one}". If people know it by something else, name that property as title in its kind: "title": "${better[0]}"${better.length > 1 ? `, or ${better.slice(1, 4).join(", ")}` : ""}.`);
  }
  const odd = strays(rows, c.manifest, was);
  if (c.manifest.reminders) {
    c.manifest.reminders = named(c.manifest.reminders, rulesOf(s.was ?? { adds: [] }).map((x) => ({ ...x.r, id: x.key })), Object.keys(s.piece?.remind_to ?? {}));
    if (c.manifest.reminders.some((r) => r.unsure)) c.notes.push("A reminder may be one of the last version changed, or a new one: it can't be told which. Only the owner hears it until they choose again.");
  }
  // the rules of what is on look at this one too: none of them goes quiet because of it
  const turn = rulesBeside({ map, next: c.manifest, now: s.piece?.on || s.was ? s.was : null, others: s.others }), say = [...odd, ...turn.breaks]; c.notes = [...c.notes, ...turn.news, ...turn.quiet];
  return { ...(say.length ? { say, notes: c.notes } : c), ...s, turn };
}

/** The next version of a piece, or the first of a new one: what was tried on the version before is tried on this one too, with a renamed choice moved. */
export async function writeVersion(store, clientId, { piece, was, manifest, files, said, at, asked = [] }) {
  return again(async () => {
    const stamp = await store.stamp(clientId), tried = await store.tried(clientId), moved = movedRows(tried, manifest).filter((e, i) => e !== tried[i]);
    return store.addVersion(clientId, { moved, piece, was, manifest, files, said, at, stamp, asked });
  });
}
/** Worked out again from the start when a version was turned, or anything was kept, between the reading and the writing: nothing was written then. */
async function again(work) {
  for (let turns = 0; ; turns += 1) try { return await work(turns); } catch (err) { if (!(err instanceof Changed) || !["versions", "stamp"].includes(err.what) || turns >= 20) throw err; }
}
/**
 * The store for what somebody saves in a piece: every commit says which versions it was worked out under, and the store refuses it when those aren't the
 * ones any more. What an undo puts back is said in the words of the version that is on now, or it isn't put back.
 */
const under = (store, versions, manifests) => ({ ...store, commit: (id, c) => {
  let { puts = [], save } = c;
  if (["undo", "sheet_out"].includes(save?.what) && !c.tried) {
    for (const m of manifests) puts = movedRows(puts, m);
    const by = new Map(puts.map((e) => [`${e.kind}/${e.key}`, e])), odd = manifests.flatMap((m) => m.adds).flatMap((k) => puts.filter((e) => e.kind === k.id && !e.gone).flatMap((e) => Object.entries(k.properties).filter(([p, f]) => f.choices && e.row[p] != null && !f.choices.includes(e.row[p])).map(([p]) => [e.name, e.row[p]])))[0];
    if (odd) throw new Refused(`${odd[0]} said "${odd[1]}" before, and the version that is on now has no such choice. Nothing was put back. Change it by hand.`, "newer");
    save = { ...save, changes: save.changes.map((x) => (x.after ? { ...x, after: { ...x.after, name: by.get(`${x.kind}/${x.key}`).name, row: by.get(`${x.kind}/${x.key}`).row } } : x)) };
  }
  return store.commit(id, { ...c, puts, save, under: versions });
} });

export async function madeDoor({ built, clientId, seat, me, business = "", at, load, people = async () => [], signedIn = null, setup = async () => (await load()).setup, body }) {
  try { return await again((turns) => door({ store: built.store, limiter: turns ? null : built.limiter, clientId, seat, me, business, at, load, people, signedIn, setup, body })); } catch (err) {
    if (err instanceof Refused) return say(err.say, err.code === "changed" ? 409 : 422, { code: err.code, ...(err.asks ? { asks: err.asks } : {}) });
    if (err instanceof Changed) return say("Somebody else changed that at the same moment, so nothing of yours was kept. Look at it again.", 409, { code: "changed" });
    if (err instanceof Signed) return say("Something in that is signed, and what is signed stays as it was. Nothing was kept.", 409, { code: "locked" });
    throw err;
  }
}

/**
 * Who hears each reminder, and to whom words with a number in them are opened, as the owner chose it: { to } tidied over what stood, or what is wrong with it.
 * An opening is for the very words the owner read, so it is dropped when they are others.
 */
function chosenTo({ to: asked = {}, open = {} }, manifest, piece, all) {
  if ([asked, open].some((x) => x === null || typeof x !== "object" || Array.isArray(x))) return { say: "Say who hears which reminder." };
  const rules = new Map(rulesOf(manifest).map((x) => [x.key, x])), out = { ...(piece.remind_to ?? {}) }, same = (a, b) => JSON.stringify(a) === JSON.stringify(b), set = (k, more) => { out[k] = { to: toOf(piece, rules.get(k)), ...out[k], ...more }; };
  for (const [k, x] of rules) if (out[k]?.open && !same(out[k].open.words, heldWords(x))) { const { open: gone, ...rest } = out[k]; out[k] = rest; }
  for (const [k, to] of Object.entries(asked)) {
    if (!rules.has(k)) return { say: "That reminder isn't in it any more. Look at it again." };
    if (!Array.isArray(to) || !to.every((t) => t === "owner" || manifest.open_to.includes(t) || all.some((p) => p.id === t))) return { say: "Somebody on that list isn't one of your people any more. Look at it again." };
    set(k, { to: [...new Set(to)] });
  }
  for (const [k, x] of Object.entries(open)) {
    const held = rules.has(k) ? heldWords(rules.get(k)) : []; if (!held.length || !same(x?.words, held)) return { say: "The words of that reminder have changed since you read them. Look at it again." };
    if (!Array.isArray(x.people) || !x.people.every((id) => all.some((p) => p.id === id))) return { say: "Somebody on that list isn't one of your people any more. Look at it again." };
    set(k, { open: { words: held, people: [...new Set(x.people)].map((id) => ({ id, role: all.find((p) => p.id === id).role })) } });
  }
  return { to: out };
}

async function door({ store, limiter, clientId, seat, me, business, at, load, people, signedIn, setup, body }) {
  /** Those of them who may be reminded, each with whether they have signed in. One that can't be asked about is left unsaid. */
  const heard_ = async (all, m) => (!signedIn || !m.reminders?.length ? all : Promise.all(all.map(async (p) => (m.open_to.includes(p.role) ? { ...p, signed_in: await Promise.resolve(signedIn(p)).catch(() => undefined) } : p))));
  const owner = seat.role === "owner", shares = mayShare(store); if (!shares) { if (!owner) return body.do === "list" ? { status: 200, body: { pieces: [] } } : body.do === "reminders" ? { status: 200, body: { reminders: { on: [], today: [] } } } : say(GONE, 404); people = async () => []; }
  const stamp = at.toISOString(), when = at.getTime().toString(36), pid = string(body.piece, 40);
  if (body.do === "list") {
    const { map } = await load(), [pieces, marks] = await Promise.all([store.pieces(clientId), store.marks(clientId)]), on = [];
    for (const p of pieces) if (p.on) on.push([p, asKept((await store.version(clientId, p.id, p.on, { files: false })).manifest, p, marks)]);
    const out = on.filter(([p, m]) => !mayOpen(m, seat, map, on.filter(([q]) => q !== p).map(([, x]) => x), me)).map(([p]) => ({ id: p.id, name: p.name, does: p.does, on: true, draft: owner && Boolean(p.draft) }));
    if (owner) out.push(...pieces.filter((p) => !p.on).map((p) => ({ id: p.id, name: p.name, does: p.does, on: false, draft: Boolean(p.draft), out: Boolean(p.taken_out_at) })));
    return { status: 200, body: { pieces: out } };
  }
  if (body.do === "reminders") return { status: 200, body: { reminders: await remindersToday({ built: { store }, clientId, setup: await setup(), now: at, who: { id: me.id, seat }, people: owner ? await people() : [] }) } };
  if (body.do === "look") {
    if (!owner) return say(ONLY_OWNER, 403);
    const pieces = await store.pieces(clientId), stands = standsAs(pieces); await store.seen(clientId, stamp, pieces.some((p) => p.id === pid) ? pid : null);
    // a run still waited for (lib/mcp/software.js, WAIT.most) of a draft of theirs, whichever screen of this kind they have open
    let run = null, ran = 0, missed = null;
    // soon: something was written or checked in the last few minutes, so the page looks often; else it rests (assets/made.js)
    const lately = (iso) => at.getTime() - Date.parse(iso ?? "") < BUSY; let soon = pieces.some((p) => lately(p.changed_at));
    for (const p of pieces) if (p.draft) { const r = await store.run(clientId, p.id, p.draft); if (lately(r?.at)) soon = true; if (p.id === pid) ran = r?.answered ?? 0; if (r?.pictured && at.getTime() - Date.parse(r.pictured) > SEEN.waits) await store.pictures(clientId, p.id, p.draft); if (r?.asked > r?.answered && at.getTime() - Date.parse(r.at) < RUN_WAITS && (!run || r.at > run.at)) run = { piece: p.id, name: p.name, n: p.draft, turn: r.asked, at: r.at };
      // one that got no answer while it was waited for: said where the owner comes back to. ago: how long since, in ms, for a page whose own clock may be another
      else if (r?.asked > r?.answered && at.getTime() - Date.parse(r.at) >= RUN_WAITS && (!missed || r.at > missed.at)) missed = { piece: p.id, name: p.name, turn: r.asked, at: r.at, ago: at.getTime() - Date.parse(r.at) }; }
    // waiting for the first version of a new one: each request a hand-over stands open for has its own answer; with none, the newest draft written since this screen opened
    if (pid === "new") {
      const since = body.since === undefined ? stamp : string(body.since, 40) ?? "", ids = [...new Set((Array.isArray(body.requests) ? body.requests : [body.request]).slice(0, 40).map((x) => string(x, 40)).filter(Boolean))], kept = ids.length ? requestsIn(await setup()) : [];
      const wrote = ids.flatMap((id) => { const p = writtenFor(pieces, kept, id, since); return p ? [{ request: id, piece: p.id }] : []; }), p = ids.length ? null : pieces.filter((x) => x.draft && x.changed_at > since).sort((a, b) => (a.changed_at < b.changed_at ? 1 : -1))[0];
      return { status: 200, body: { piece: p?.id ?? wrote[0]?.piece ?? null, ...(ids.length ? { wrote } : {}), since, run, soon, stands, ...(missed ? { missed } : {}) } };
    }
    const p = pieces.find((x) => x.id === pid);
    // their Claude puts examples in through the connector: the screen that shows the draft hears of it. Looked at only when something was kept since
    const now_ = p?.draft ? await store.stamp(clientId) : null, more = now_ && now_ !== body.stamp ? { stamp: now_, examples: exampleIn(await store.tried(clientId), seenBy((await store.version(clientId, p.id, p.draft, { files: false })).manifest)).length } : {};
    return { status: 200, body: { piece: p?.id ?? null, draft: p?.draft ?? null, on: p?.on ?? null, run, ran, soon, stands, ...(missed ? { missed } : {}), ...more } };
  }

  if (HANDS.includes(body.do)) return handDoor({ store, clientId, owner, me, stamp, body });
  const read_at = DECIDE.includes(body.do) ? await store.stamp(clientId) : null, { piece, pieces, others: beside, drafts, owned, outs, was, marks, trying } = await standingOf(store, clientId, pid);
  if (!piece) return say(GONE, 404);
  const elsewhere = Object.values(drafts).flatMap((m) => m.adds.map((k) => k.id));

  // ── whom one that is closed by itself is opened to: the owner's press, for what they read ──
  if (["let", "unlet"].includes(body.do)) {
    if (!owner) return say(ONLY_OWNER, 403);
    if (!piece.on) return say("It isn't on.", 409);
    const asked = (Array.isArray(body.people) ? body.people : []).slice(0, 60).map((x) => ({ id: string(x?.id, 60), of: Array.isArray(x?.of) ? x.of.filter((t) => typeof t === "string") : [] })), all = await people();
    let let_in = (piece.let_in ?? []).filter((x) => !asked.some((a) => a.id === x.id)); const names = [];
    const { map } = await load(), raw = (await store.version(clientId, pid, piece.on, { files: false })).manifest, m = asKept(raw, piece, marks), beside_ = body.do === "let" ? besideOf(body.beside, m, Object.values(beside)) : {}, now = closedTo(m, all, map, Object.values(beside)).people;
    for (const a of asked) {
      const p = all.find((x) => x.id === a.id); if (!p) return say("Somebody on that list isn't one of your people any more. Look at it again.", 409);
      names.push(p.name); if (body.do === "unlet") continue;
      const c = now.find((x) => x.id === a.id); if (!c) continue;
      // what they read is what they open: more could stand in it since
      if (!c.of.every((t) => a.of.includes(t))) return say("What it could show them has changed since you read this. Look at it again.", 409, { code: "changed" });
      let_in = [...let_in, { id: p.id, role: p.role, costs: p.sees_costs === true, prices: p.sees_prices === true, of: c.of, at: stamp }];
    }
    if (!names.length) return say("Say who.");
    await store.commit(clientId, { stamp: read_at, piece: { id: pid, rev: piece.rev, set: { let_in } }, ...(Object.keys(beside_).length ? { version: { piece: pid, n: piece.on, set: { manifest: cashSaid(raw, m, beside_, { when }) } } } : {}) });
    return { status: 200, body: { said: `${piece.name} is ${body.do === "let" ? "open" : "closed"} to ${names.join(", ")}.${Object.keys(beside_).length ? ` ${besideSays(beside_, names)}` : ""}` } };
  }

  // ── its reminders: who hears them, and one marked done on Today ──
  if (body.do === "remind_to") {
    if (!owner) return say(ONLY_OWNER, 403);
    const n = piece.on ?? piece.draft; if (!n) return say("It isn't on.", 409);
    const { say: wrong, to } = chosenTo(body, (await store.version(clientId, pid, n, { files: false })).manifest, piece, await people()); if (wrong) return say(wrong);
    await store.commit(clientId, { piece: { id: pid, rev: piece.rev, set: { remind_to: to } } });
    return { status: 200, body: { said: "Saved. It counts from the next one that goes out." } };
  }
  // ── which of what they asked for in Hubris it is: theirs to say, or to take off again ──
  if (body.do === "answers") {
    if (!owner) return say(ONLY_OWNER, 403);
    const request = requestsIn(await setup()).find((x) => x.id === body.request); if (!request) return say("That request isn't in Hubris any more.", 404);
    await store.commit(clientId, { piece: { id: pid, rev: piece.rev, set: { asked: body.no === true ? untied(piece.asked, request.id) : tied(piece.asked, request, stamp) } } });
    return { status: 200, body: { said: body.no === true ? "Taken off. Hubris shows that request as not built yet." : `Saved. Hubris shows ${piece.name} as what you asked for.` } };
  }
  if (body.do === "done") {
    if (!piece.on) return say(GONE, 404);
    const manifest = asKept((await store.version(clientId, pid, piece.on, { files: false })).manifest, piece, marks), others = Object.values(beside), kept = await setup(), map = mapShape(kept), zone = zoneOf(kept), no = mayOpen(manifest, seat, map, others, me); if (no) return say(no, 403, { code: "shut" });
    const gone = () => say("That was marked done already, or it has changed since. Look at Today again.", 409, { code: "changed" }), entries = await store.entries(clientId, builtIn(manifest, others));
    const w = waitingOn({ piece, manifest, others, map, entries, state: await store.reminded(clientId), now: at, zone, rule: string(body.rule, 400), subject: string(body.key, 60), due: string(body.due, 10) }); if (!w) return gone();
    const { kind, done } = w.rule.r, world = worldOf({ map, seat, manifest, others, entries, me, day: w.day, at: stamp, zone }); world.save([{ do: "edit", kind, key: w.item.subject, values: { [done]: w.day }, was: { [done]: w.item.of[0].row[done] ?? null } }]);
    const { expect, puts, changes } = world.change;
    try { const { save } = await store.commit(clientId, { expect, puts: puts.map(storable), save: { piece: pid, version: piece.on, person: me.id, by: me.name, at: stamp, changes } }); return { status: 200, body: { said: doneSaid(w.rule, w.item, w.day, piece.name).said, save, n: piece.on, undo: { do: "undo", piece: pid, save, n: piece.on } } }; } catch (err) { if (err instanceof Changed) return gone(); throw err; }
  }

  // ── money a sheet brought to one that is on: hidden from whoever may not see money until the owner says, and theirs to change again at any time ──
  if (body.do === "cash") {
    if (!owner) return say(ONLY_OWNER, 403);
    if (!piece.on) return say("It isn't on.", 409);
    const { manifest } = await store.version(clientId, pid, piece.on), now = asKept(manifest, piece, marks), shape_ = mapShape(await setup()), shapeWith = (m) => shapeOf(shape_, [...Object.values(beside), m]), rows = await store.entries(clientId, builtIn(now, Object.values(beside))), cash_ = [...cashIn(now).filter((x) => x.way !== "cashm"), ...copiesIn(now, rows, shapeWith(now))], all = [...cash_, ...besideIn(now, Object.values(beside))], answers = Object.fromEntries(all.map(({ id }) => [id, body.answers?.[id]]).filter(([, a]) => ["hide", "show"].includes(a)));
    if (!Object.keys(answers).length) return say("That isn't in this one any more. Open it again.", 409, { code: "changed" });
    const stands = shapeWith(now), next = cashSaid(manifest, now, answers, { when, copied: (id) => { const [k, p] = id.split("/")[0].split("."); return rows.some((e) => e.kind === k && !e.gone && stands.copied(k, p, e)); } });
    await store.commit(clientId, { version: { piece: pid, n: piece.on, set: { manifest: next } } });
    const could = readersOf(now, Object.values(beside), await people()), wrote = Object.fromEntries(Object.entries(answers).filter(([id]) => id.endsWith("/made"))); if (Object.keys(wrote).length > 1) return { status: 200, body: { said: besideSays(wrote, could) } };
    return { status: 200, body: { said: coverSaid({ cash: cash_, now: asKept(next, piece, marks), answers, rows, could, shapeWith }) } };
  }

  // ── the presses that decide what runs: the owner's, outside the frame ──
  if (["on", "out", "back", "clear", "behind"].includes(body.do)) {
    if (!owner) return say(ONLY_OWNER, 403);
    if (body.do === "clear") {
      if (!piece.draft) return say("There is no draft.", 409);
      const { manifest } = await store.version(clientId, pid, piece.draft, { files: false }), tried = await store.tried(clientId), mine = triedIn(tried, { manifest, pid, elsewhere }), all_ = cameOf(mine, keyIn([manifest])), named = Array.isArray(body.what) ? new Set(body.what.filter((x) => typeof x === "string")) : null, on_ = (w) => !named || named.has(w);
      // the examples that stand in it, whichever piece keeps their kind: what the page around it counted
      const examples = on_("examples") ? exampleIn(tried, seenBy(manifest)) : [], mine_ = mine.filter((e) => isTheirs(e) && (wayOf(e) === "sheet" ? on_(`sheet:${e.came.name}`) : on_(wayOf(e)))), added = on_("added") ? [...addedIn(tried, seenBy(manifest)), ...mine.filter((e) => wayOf(e) === "added" && (e.gone || !isExample(e)))] : [], gone = [...examples, ...added, ...mine_, ...(named ? [] : mine.filter((e) => ![...examples, ...added, ...mine_].includes(e)))];
      if (named && !gone.length) return say("There is nothing of that in it any more. Look at it again.", 409, { code: "changed" });
      const cleared = all_.sheets.map((x) => x.name).filter((x) => on_(`sheet:${x}`)), of_ = (w) => mine_.filter((e) => wayOf(e) === w && (!e.gone || e.base != null)).length, typed = of_("typed"), pressed = of_("pressed"), brought = of_("sheet");
      // what is left and names one of those: the name stays written there, and that is said
      const left = pointed({ theirs: mine.filter((e) => !gone.includes(e) && isTheirs(e)), examples: gone.filter((e) => !e.gone && e.base == null), manifests: [manifest, ...Object.values(beside), ...Object.values(drafts)] });
      await store.commit(clientId, { stamp: read_at, tried: pid, expect: gone.filter((e) => !e.gone).map((e) => ({ kind: e.kind, key: e.key, rev: e.rev })), clear: gone.map((e) => `${e.kind}/${e.key}`), save: { piece: pid, version: piece.draft, person: me.id, by: me.name, at: stamp, what: "clear", ...(named ? { sheet: { cleared } } : {}), changes: [] } });
      const many = (x, one, more) => (x ? `${x.toLocaleString("en-US")} ${x === 1 ? one : more}` : ""), did = [many(typed, "thing you entered", "things you entered"), many(pressed, "thing written after you pressed", "things written after you pressed"), many(brought, "line", "lines") && `${many(brought, "line", "lines")} from ${cleared.join(" and ")}`, many(examples.length, "example", "examples"), many(added.length, "thing its own code saved by itself", "things its own code saved by itself")].filter(Boolean);
      return { status: 200, body: { said: `${did.length ? `Gone: ${did.join(", ")}.` : "What you entered while trying is gone."}${left.map((x) => ` ${x.n === 1 ? `${x.by[0]} still names` : `${x.n} things of yours still name`} ${x.name}, which ${examples.some((e) => `${e.kind}/${e.key}` === x.id) ? "was an example" : "is gone"}.`).join("")}` } };
    }
    const { map } = await load(), on_now = piece.on ? asKept((await store.version(clientId, pid, piece.on, { files: false })).manifest, piece, marks) : null;
    /** The rules of other pieces that call a choice what it is called from here on, written where each stands. */
    const carriedIn = (carried) => Promise.all(Object.entries(carried).map(async ([id, set]) => { const n = pieces.find((p) => p.id === id).on; return { piece: id, n, set: { manifest: { ...(await store.version(clientId, id, n, { files: false })).manifest, ...set } } }; }));
    /** What each kind could hold from here on: of all that is on as it stands, and as it will be. */
    const kindsWith = (next = null) => { const a = kindMarks([...Object.values(beside), ...(on_now ? [on_now] : [])], map), b = next ? kindMarks([...Object.values(beside), next], map) : {}; return Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, [...new Set([...(a[k] ?? []), ...(b[k] ?? [])])]])); };
    if (body.do === "out") {
      if (!piece.on) return say("It isn't on.", 409);
      // what reads a list this one keeps goes empty with it: said before the press counts, by name
      const all_ = Object.entries(beside), starved = all_.flatMap(([id, m]) => { const rest_ = all_.filter(([x]) => x !== id).map(([, x]) => x), had_ = new Set(missingFrom(m, map, null, [...rest_, on_now]).map((x) => x.says)), lost_ = missingFrom(m, map, null, rest_).filter((x) => !had_.has(x.says)); return lost_.length ? [{ name: m.name, of: [...new Set(lost_.map((x) => on_now.adds.find((k) => k.id === x.kind)?.plural.toLowerCase()).filter(Boolean))] }] : []; });
      if (starved.length && body.sure !== true) return { status: 409, body: { ask: `${starved.map((x) => `${x.name} reads ${andOf(x.of)} from this one.`).join(" ")} ${starved.length === 1 ? "It has" : "They have"} nothing to show until you put ${piece.name} back.` } };
      await store.commit(clientId, { stamp: read_at, kinds: kindsWith(), piece: { id: pid, rev: piece.rev, set: { on: null, before: [...piece.before, piece.on].slice(-50), taken_out_at: stamp } } });
      const lost = Object.values(beside).flatMap((m) => [...rulesOff({ map, manifest: m, others: Object.values(beside).filter((x) => x !== m) }).keys()].map((x) => ` While it is out, ${m.name} can't hold its rule ${inQuotes(x, 200)}`));
      return { status: 200, body: { said: `${piece.name} is out.${lost.join("")}` } };
    }
    if (body.do === "on") {
      const n = piece.draft;
      // what was read before the press is what goes on: a version written in between has to be looked at first
      if (!n || body.n !== n) return say(n ? "A newer version came in while you were reading. Look at it, then turn it on." : "There is no draft to turn on.", 409);
      const v = await store.version(clientId, pid, n), asked = Array.isArray(body.hide_money) ? [...new Set(body.hide_money)] : null, stray = asked?.find((r) => !GIVEN.includes(r)); if (stray !== undefined) return say(`${String(stray).slice(0, 40)} isn't a role money can be hidden from. They are ${GIVEN.join(", ")}.`);
      const plain = Array.isArray(body.plain) ? body.plain.filter((x) => typeof x === "string") : null, c = await checkedNow(store, clientId, pid, v.files, map, { hide_money: asked, plain, going: true, people: await people() }), { hide_money } = c, next_ = c.as_kept;
      if (c.say) return say(`It can't go on yet. ${c.say.join(" ")}`, 422);
      const heard = chosenTo({ to: body.remind_to, open: body.remind_open }, c.manifest, piece, await people()); if (heard.say) return say(heard.say);
      const numbers = next_.adds.flatMap((k) => Object.entries(k.properties).map(([p, f]) => [`${k.id}.${p}`, f])), sure = plain?.find((x) => !numbers.some(([id, f]) => (id === x && (f.asks || f.cash)) || (`${id}/boxes` === x && f.cashc) || (`${id}/words` === x && f.cashw))); if (sure !== undefined) { const [k, p] = String(sure).split("/")[0].split("."), kind = c.manifest.adds.find((x) => x.id === k); return say(`${kind?.properties[p] ? `${theOne(kind, p).replace(/^t/, "T")} of ${kind.plural.toLowerCase()} is money by its unit` : "That isn't a number of this one"}. Nothing was turned on.`); }
      if (asked?.length && !numbers.some(([, f]) => isMoney(f))) return say(`Nothing it keeps is counted as money, so there is nothing to hide from ${asked.map((r) => ROLES[r].name).join(", ")}. Turn it on without that, or have your LLM give the number its unit.`);
      // whoever opens it is sent what stands in its code, so the owner says yes to that themselves
      if (c.figures.length && body.figures !== c.figures.length) return say(`There ${c.figures.length === 1 ? "is one figure of money" : `are ${c.figures.length} figures of money`} written into it. Read ${c.figures.length === 1 ? "it" : "them"} under Turn it on and say everybody who opens it may see ${c.figures.length === 1 ? "it" : "them"}.`);
      for (const [id, set] of Object.entries(c.turn.carried)) beside[id] = { ...beside[id], ...set };
      const on = [c.manifest, ...Object.values(beside)], rows = await store.entries(clientId, builtIn(c.manifest, Object.values(beside))), mine = triedIn(await store.tried(clientId), { manifest: c.manifest, pid, elsewhere });
      // examples are left behind. One that something of theirs names is theirs to keep or to leave, and nothing goes on until they have said
      const came_ = cameOf(mine, keyIn(on)), ticks = (x) => (x === "all" ? "all" : Array.isArray(x) ? x.filter((y) => typeof y === "string") : []);
      // what was read is what goes on: its own code may have saved something since
      if (body.came !== undefined && body.came !== stampOf_(mine)) return say("Something in it changed while you were reading. Look at it again, then turn it on.", 409, { code: "changed" });
      if (came_.pressed.n && body.pressed === undefined) return say("Some of what is in it was written after you pressed. Say whether that stays. Nothing was turned on.", 422, { code: "pressed" });
      // examples are left behind. One that something of theirs names is theirs to keep or to leave, and nothing goes on until they have said
      const { stays: theirs, left: leaves } = chosen(mine, { keep: body.keep === true, began: body.began, pressed: ticks(body.pressed), added: ticks(body.added), key: keyIn(on) }), kept_as = new Set(theirs.map(at_)), examples = mine.filter((e) => !kept_as.has(at_(e)) && isExample(e) && !e.gone), asks_ = pointed({ theirs, examples, manifests: on }), answers = body.examples && typeof body.examples === "object" ? body.examples : {}, open_ = asks_.filter((x) => !["keep", "leave"].includes(Object.hasOwn(answers, x.id) ? answers[x.id] : null));
      if (open_.length) return say(`${open_.map((x) => `${x.name} is ${x.added ? "something its own code saved by itself" : "an example"}, and ${x.n === 1 ? `${x.by[0]} names` : `${x.n} things of yours name`} it.`).join(" ")} Say whether to keep ${open_.length === 1 ? "it" : "each"}. Nothing was turned on.`, 422, { code: "examples", points: open_ });
      const kept_ = new Set(asks_.filter((x) => answers[x.id] === "keep").flatMap((x) => [x.id, ...x.with])), stays = [...theirs, ...examples.filter((e) => kept_.has(at_(e))).map(asTheirs)], behind = examples.filter((e) => wayOf(e) === "example" && !kept_.has(at_(e))).length, left = leaves.filter((x) => !kept_.has(x.id)), left_n = new Set(left.map((x) => x.id)).size;
      // what was entered while trying: kept if they say so, but never over what somebody changed since
      const next_n = await store.numbers(clientId), { k, broke } = ruledOn({ rows, stays, manifest: c.manifest, manifests: on, map, me, next: next_n, at, zone: zoneOf(await setup()) }), stood = new Map(rows.map((e) => [`${e.kind}/${e.key}`, e])), change = changeOf(rows, k.puts.map((e) => cameBack(bare(e), stood.get(`${e.kind}/${e.key}`))));
      const next = { ...cashSaid(saidAt(next_, when, Boolean(piece.on) && hide_money.some((r) => !(piece.hide_money ?? []).includes(r))), next_, besideOf(body.beside, next_, Object.values(beside)), { when }), let_in: piece.let_in ?? [] }, kinds = kindsWith(next); for (const e of k.puts) for (const m of e.books ?? []) if (m.startsWith("words:")) (kinds[e.kind] ??= []).push(m.slice(6));
      // whom it stays open to: those it was opened to for all it can show now, and those the owner opens it to again in this press, for what they read
      const all = await people(), standing = closedTo({ ...next, marks: withMarks(marks, kinds) }, all, map, Object.values(beside)).people, again_ = (Array.isArray(body.let) ? body.let : []).slice(0, 60).map((x) => ({ id: string(x?.id, 60), of: Array.isArray(x?.of) ? x.of : [] }));
      const more = standing.filter((x) => !x.open && again_.some((a) => a.id === x.id)); if (more.some((x) => !x.of.every((t) => again_.find((a) => a.id === x.id).of.includes(t)))) return say("What it could show them has changed since you read this. Look at it again.", 409, { code: "changed" });
      const let_in = [...(piece.let_in ?? []).filter((x) => standing.some((p) => p.id === x.id && p.open)), ...more.map((x) => { const p = all.find((y) => y.id === x.id); return { id: p.id, role: p.role, costs: p.sees_costs === true, prices: p.sees_prices === true, of: x.of, at: stamp }; })];
      await store.commit(clientId, { ...change, stamp: read_at, kinds, numbers: k.numbers, clear: mine.map((e) => `${e.kind}/${e.key}`), piece: { id: pid, rev: piece.rev, set: { on: n, draft: null, before: piece.on ? [...piece.before, piece.on].slice(-50) : piece.before, taken_out_at: null, name: c.manifest.name, does: c.manifest.does, hide_money, let_in, ...(heard.to ? { remind_to: heard.to } : {}) } },
        version: [{ piece: pid, n, set: { manifest: { ...c.manifest, adds: next.adds }, had: standsIn(c.manifest, map) } }, ...await carriedIn(c.turn.carried)], ...(change.puts.length || mine.length ? { save: { piece: pid, version: n, person: me.id, by: me.name, at: stamp, what: "on", ...(left.length ? { sheet: { left, until: untilOf(at) } } : {}), changes: change.changes } } : {}) });
      const closed = standing.filter((x) => !let_in.some((l) => l.id === x.id)).map((x) => x.name);
      const onNow = { ...next, let_in, marks: withMarks(marks, kinds) }, deaf = deafTo({ piece: { remind_to: heard.to }, manifest: onNow, others: Object.values(beside), map, people: await heard_(all, onNow) });
      // what a sheet of theirs brought is said to be from that sheet, and only what they typed is what they entered
      const put_ = new Set(k.puts.map(at_)), sheets_ = stays.filter((e) => wayOf(e) === "sheet" && !e.gone && put_.has(at_(e))), names_ = [...new Set(sheets_.map((e) => e.came?.name).filter(Boolean))], from_ = names_.length === 1 ? names_[0] : "your spreadsheets", n_sheet = Math.min(k.kept, sheets_.length), kept_n = { sheet: n_sheet, rest: k.kept - n_sheet };
      const some = (x, one, more) => (x ? ` ${x} ${x === 1 ? one : more}` : "");
      return { status: 200, body: { said: `${c.manifest.name} is on.${closed.length ? ` It is closed to ${closed.join(", ")} until you open it to them.` : ""}${deaf.map((x) => ` ${x.name} won't hear all of its reminders: they ${x.why}.`).join("")}${some(kept_n.sheet, `line from ${from_} is kept.`, `lines from ${from_} are kept.`)}${some(kept_n.rest, "thing you entered is kept.", "things you entered are kept.")}${some(behind, "example is left behind.", "examples are left behind.")}${left_n ? ` ${left_n} other ${left_n === 1 ? "thing is" : "things are"} left out. You can bring ${left_n === 1 ? "it" : "them"} back from here until ${dayShort(untilOf(at), stamp.slice(0, 10))}.` : ""}${some(k.changed, "was left out: somebody changed the same one since.", "were left out: somebody changed the same ones since.")}${some(k.taken, "was left out: there is one by that name already.", "were left out: there are ones by those names already.")}${some(k.loose, "of them names something that was left out, or isn't there any more.", "of them name something that was left out, or isn't there any more.")}${some(k.emptied, "value no longer fitted, so it is empty.", "values no longer fitted, so they are empty.")}${some(k.unsigned, "sign-off made while trying is left off.", "sign-offs made while trying are left off.")}${some(k.shut, "was left out: the real one is signed.", "were left out: the real ones are signed.")}${brokeSaid(broke)}${c.turn.news.map((x) => ` ${x}`).join("")}` } };
    }
    if (body.do === "behind") {
      if (!piece.on) return say("Turn it on first.", 409);
      const others_ = Object.values(beside), all = leftIn(await store.behind(clientId, pid), at), want = body.what === "all" ? null : new Set(Array.isArray(body.what) ? body.what : []), left = all.filter((x) => (!want || want.has(x.no)) && on_now.adds.some((k) => k.id === x.kind));
      if (!left.length) return say(all.length ? "Tick what should come back." : "Nothing that was left out is here any more.", 409);
      const on = [on_now, ...others_], rows = await store.entries(clientId, builtIn(on_now, others_)), { stays, moved } = broughtBack({ left, rows, key: keyIn(on) }), stood = new Map(rows.map((e) => [at_(e), e]));
      const { k, broke } = ruledOn({ rows, stays, manifest: on_now, manifests: on, map, me, next: await store.numbers(clientId), at, zone: zoneOf(await setup()) }), change = changeOf(rows, k.puts.map((e) => cameBack(bare(e), stood.get(at_(e))))), stuck = moved.length + k.changed;
      const kinds = kindsWith(); for (const e of k.puts) for (const m of e.books ?? []) if (m.startsWith("words:")) (kinds[e.kind] ??= []).push(m.slice(6));
      if (!change.puts.length) return say(`Nothing came back.${stuck ? " Somebody changed the same ones since." : ""}${k.taken ? " There is one by that name already." : ""}${brokeSaid(broke)}`, 409);
      // what couldn't come back is still there to be brought
      const put = new Set(change.puts.map(at_)), back = left.filter((x) => put.has(x.id)).map((x) => x.no);
      await store.commit(clientId, { ...change, stamp: read_at, kinds, numbers: k.numbers, save: { piece: pid, version: piece.on, person: me.id, by: me.name, at: stamp, what: "behind", sheet: { back }, changes: change.changes } });
      return { status: 200, body: { said: `${back.length === 1 ? "1 thing is" : `${back.length} things are`} back.${back.length < left.length ? ` ${left.length - back.length} couldn't come back.` : ""}${stuck ? " Somebody changed the same one since." : ""}${k.taken ? " There is one by that name already." : ""}${k.shut ? " What is signed stays as it is." : ""}${brokeSaid(broke)}` } };
    }
    // the version before: put back whole, or a piece taken out brought back as it was. look: what that would change, with nothing changed yet
    const n = piece.before.at(-1);
    if (!n) return say("There is no version before this one.", 409);
    if (body.look !== true && body.n !== undefined && (body.n !== n || body.now !== piece.on)) return say("Another version was turned on while you were reading. Look at it again.", 409, { code: "changed" });
    const was_ = await store.version(clientId, pid, n), v = { ...was_, manifest: on_now ? cashSince(was_.manifest, on_now) : was_.manifest }, c = checkBack({ ...v, manifest: asKept(v.manifest, piece, marks) }, map, beside);
    if (c) return say(`It can't come back as it was. ${c}`, 422);
    const back_ = ownRules({ map, next: v.manifest, others: Object.values(beside) }), turn = rulesBeside({ map, next: v.manifest, now: on_now, others: beside }), broke_ = [...back_.breaks, ...turn.breaks];
    if (broke_.length) return say(`It can't come back as it was. ${broke_.join(" ")}`, 422);
    if (back_.rules.length) v.manifest = { ...v.manifest, rules: back_.rules }; for (const [id, set] of Object.entries(turn.carried)) beside[id] = { ...beside[id], ...set };
    const now = on_now, rows = await store.entries(clientId, v.manifest.adds.map((k) => k.id));
    const went = now ? (await store.saves(clientId, pid, 5000, { what: ["on"], brief: true })).find((x) => x.version === piece.on) ?? null : null, moved = went ? await store.save(clientId, went.id) : null, change = now ? changeOf(rows, backRows(rows, now, v.manifest, moved).filter((e, i) => e !== rows[i])) : { expect: [], puts: [], changes: [] };
    const stood = new Map(rows.map((e) => [`${e.kind}/${e.key}`, e])), shut = change.puts.filter((e) => breaks(stood.get(`${e.kind}/${e.key}`), e));
    if (shut.length) return say(`It can't come back as it was. ${shut.length === 1 ? `${shut[0].name} is signed` : `${shut.slice(0, 5).map((e) => e.name).join(", ")}${shut.length > 5 ? ` and ${shut.length - 5} more` : ""} are signed`} with a choice the version before doesn't have.`, 422);
    if (body.look === true) {
      const next = asKept(v.manifest, piece, withMarks(marks, kindsWith(asKept(v.manifest, piece, marks)))), after = new Map(rows.map((e) => [`${e.kind}/${e.key}`, e])); for (const e of change.puts) after.set(`${e.kind}/${e.key}`, e);
      const all_ = await people(), shuts = closedTo(next, all_, map, Object.values(beside)).people.filter((x) => !x.open).map((x) => x.name);
      return { status: 200, body: { n, now: piece.on, waits: piece.draft !== null && piece.draft !== undefined, news: now ? [...newsOf({ was: { manifest: now, files: (await store.version(clientId, pid, piece.on)).files }, now: v, map, others: Object.values(beside) }), ...turn.news, ...turn.quiet] : [], loses: now ? losesOf({ rows, was: now, manifest: v.manifest }) : [], left: now ? leftOf({ rows: [...after.values()], to: v.manifest }) : [], shuts } };
    }
    // the later one waits as a draft where nothing newer does: the way forward again is Turn it on
    await store.commit(clientId, { ...change, stamp: read_at, kinds: kindsWith(asKept(v.manifest, piece, marks)), piece: { id: pid, rev: piece.rev, set: { on: n, before: piece.before.slice(0, -1), taken_out_at: null, name: v.manifest.name, does: v.manifest.does, ...(now && !piece.draft ? { draft: piece.on } : {}) } }, version: [{ piece: pid, n, set: { manifest: v.manifest } }, ...await carriedIn(turn.carried)],
      ...(change.puts.length ? { save: { piece: pid, version: n, person: me.id, by: me.name, at: stamp, what: "back", changes: change.changes } } : {}) });
    return { status: 200, body: { ...(now ? { ahead: true } : {}), said: now ? `The version before is back. What was entered stays.` : `${v.manifest.name} is back, with what was entered in it.` } };
  }

  // ── a version, and whether this person may have it ──
  const n = body.do === "open" ? (body.draft && piece.draft ? piece.draft : piece.on ?? piece.draft) : Number.isInteger(body.n) ? body.n : null;
  // taken out: the owner is told so, with the way to bring it back; to anybody else it isn't there
  if (body.do === "open" && !body.draft && piece.on == null && owner && piece.taken_out_at) return { status: 200, body: { piece: pid, name: piece.name, does: piece.does, out: true, waiting: piece.draft ?? null, can: { back: piece.before.length > 0 } } };
  const draft = n != null && n !== piece.on, others = Object.values(draft ? { ...beside, ...drafts } : beside);
  if (n == null || (draft && (!owner || n !== piece.draft))) {
    if (draft && owner && (piece.draft || !piece.on)) return say("There is a newer version. It opens in a moment.", 409, { code: "newer" });
    // one that was on a moment ago, on the screen of somebody who may open the one that is on now
    if (n >= 1 && piece.on && (owner || !body.draft && !mayOpen(asKept((await store.version(clientId, pid, piece.on, { files: false })).manifest, piece, marks), seat, (await load()).map, Object.values(beside), me))) return say(`Another version of this was turned on while you had it open${KEEPS.includes(body.do) ? ", so nothing was kept" : ""}. Open it again to go on.`, 409, { code: "newer" });
    return say(GONE, 404, { code: "newer" });
  }
  store = under(store, { on: Object.fromEntries(pieces.filter((p) => p.on != null).map((p) => [p.id, p.on])), ...(draft ? { draft: Object.fromEntries(pieces.filter((p) => p.draft != null).map((p) => [p.id, p.draft])) } : {}) }, [(await store.version(clientId, pid, n, { files: false }))?.manifest, ...others].filter(Boolean));
  const kept_v = await store.version(clientId, pid, n), kept = await load(), { map } = kept, stands_ = draft ? asKept(kept_v.manifest, piece, trying, { draft: true, was }) : asKept(kept_v.manifest, piece, marks), hide_money = draft ? startsHidden(stands_, map, Object.values(beside), { was, hide_money: piece.hide_money, people: await people() }) : piece.hide_money, v = { ...kept_v, manifest: { ...stands_, hide_money } };
  // as somebody on the team would see it, by nobody but the owner: a draft as a role, and one that is on as one of them by name, let in or not yet, only to look (of a sheet, as says how its lines are read, and is no name)
  const as = shares && draft && GIVEN.includes(body.as) ? body.as : null, named_ = !draft && owner && typeof body.as === "string", them = named_ ? (await people()).find((p) => p.id === body.as && v.manifest.open_to.includes(p.role)) ?? null : null, asSeat = as ? roleSeat(as) : them ? seatOf(them) : seat;
  if (named_ && !them) return say("They aren't one of the people this is open to any more. Open it again.", 404);
  if (them && !["open", "read", "one", "history"].includes(body.do)) return say(`You are looking at this as ${them.name}, so nothing is kept or sent from here. Go back to your own view first.`, 403);
  // seen as a role, a draft opens with what that role may not see left out: whether it is closed to somebody is said of the people themselves
  const shut = them || (as && v.manifest.open_to.includes(as)) ? null : mayOpen(v.manifest, asSeat, map, others, me);
  if (body.do === "failed" || body.do === "report") {
    if (shut && !owner) return say(shut, 403);
    if (body.do === "failed") { await store.failed(clientId, { piece: pid, n, at: stamp, what: ["hung", "error", "left"].includes(body.what) ? body.what : "error", said: string(body.said, 1000), by: me.id }); return { status: 200, body: {} }; }
    if (!draft || JSON.stringify(body.report ?? null).length > MOST.chars) return say("That can't be kept.", 422);
    // the pictures go with an answer somebody is still waiting for, and with no other: nobody would take them away again
    const r = await store.run(clientId, pid, n), waited = r && at.getTime() - Date.parse(r.at) < SEEN.waits;
    await store.report(clientId, pid, n, Number.isInteger(body.turn) ? body.turn : 0, body.report, waited ? picturesIn(body.pictures) : null, stamp);
    return { status: 200, body: {} };
  }
  if (shut) return say(as ? `${ROLES[as].name}: ${shut}` : shut, 403, { code: "shut" });
  const triedNow = async () => triedIn(await store.tried(clientId), { manifest: v.manifest, pid, elsewhere }).filter((e) => !e.gone || e.base != null);
  /** Who put in what stands in it: theirs by hand, each sheet, and the examples of every kind it shows; and those of theirs that name one. */
  const cameNow = async () => { const all_ = await store.tried(clientId), mine = triedIn(all_, { manifest: v.manifest, pid, elsewhere }), examples = exampleIn(all_, seenBy(v.manifest)); return { ...cameSaid(cameOf(mine, keyIn([v.manifest, ...others])), [v.manifest, ...others]), of: { pressed: mine.filter((e) => wayOf(e) === "pressed" && (!e.gone || e.base != null)).length, added: mine.filter((e) => wayOf(e) === "added" && (!e.gone || e.base != null)).length }, stamp: stampOf_(mine), examples: examples.length, points: pointed({ theirs: mine.filter(isTheirs), examples: mine.filter((e) => isExample(e) && !e.gone), manifests: [v.manifest, ...others] }) }; };
  /** Who may not open it as things stand, and why; and of a draft, whom its going on would close another piece to. */
  const shutNow = async () => {
    const all = await people(), on = Object.values(beside), mine = closedTo(v.manifest, all, map, on), now = piece.on ? asKept((await store.version(clientId, pid, piece.on, { files: false })).manifest, piece, marks) : null;
    const closes = !draft ? [] : on.flatMap((o) => { const rest = on.filter((x) => x !== o), had = new Set(closedTo(o, all, map, now ? [...rest, now] : rest).people.filter((x) => !x.open).map((x) => x.id)), got = closedTo(o, all.filter((p) => !had.has(p.id)), map, [...rest, v.manifest]); return got.says.length ? [{ name: o.name, who: got.people.filter((x) => !x.open).map((x) => x.name), says: got.says }] : []; });
    return { ...mine, closes, staff: all.filter((p) => v.manifest.open_to.includes(p.role)).map(({ id, name, role }) => ({ id, name, role })), roles: Object.fromEntries(v.manifest.open_to.map((r) => [r, all.filter((p) => p.role === r).map((p) => p.name)])) };
  };
  /** What a draft takes away once it is on, and what of the owner's own trying it can't keep: read before the press. */
  const losesNow = async () => {
    if (!draft) return [];
    const rows = await store.entries(clientId, [...new Set([...builtIn(v.manifest, Object.values(beside)), ...(was?.adds ?? []).map((k) => k.id)])]), mine = asMeant(await triedNow(), [v.manifest, ...others]);
    const k = turnedOn({ real: rows, tried: mine, manifest: v.manifest, manifests: [v.manifest, ...Object.values(beside)], me, next: await store.numbers(clientId) });
    const left = (x, why) => (x ? [`${x === 1 ? "One thing" : `${x} things`} you entered or changed ${x === 1 ? "is" : "are"} left out: ${why}.`] : []);
    return [...losesOf({ rows, was, manifest: v.manifest }), ...left(k.taken, "there is one by that name already"), ...left(k.changed, "somebody changed the same one since"), ...(k.loose ? [`${k.loose === 1 ? "One of the things you entered names" : `${k.loose} of the things you entered name`} something that is left out or isn't there any more, so look at what ${k.loose === 1 ? "it says" : "they say"} there once this is on.`] : []), ...(k.shut ? [`${k.shut === 1 ? "One thing" : `${k.shut} things`} you changed while trying ${k.shut === 1 ? "is" : "are"} signed. What was signed stays as it was signed, and your change to it is left out.`] : []), ...(k.unsigned ? ["Sign-offs made or taken off while trying don't count: each stays as it really is."] : [])];
  };
  /** What the owner asked for, beside what their Claude says it made of it. */
  const askedNow = (run) => { const { tips, left, ...a } = accountOf({ asked: piece.asked, text: v.files[ACCOUNT], manifest: v.manifest, run }); return a; };
  /** Money a sheet brought into something nobody said is money: with what it looks like, and of one that is on, whom it is hidden from and who would see it. */
  const moneyNow = async (said_) => {
    if (as && !draft) return said_; const tagged = cashIn(v.manifest).filter((x) => x.way !== "cashm"); if (draft && !tagged.length) return said_;
    const team = (await people()).filter((p) => v.manifest.open_to.includes(p.role)), could = couldSee(v.manifest, await people()), shape = shapeOf(map, [...others, v.manifest]), real = await store.entries(clientId, v.manifest.adds.map((k) => k.id)), all_ = draft ? tagged : [...tagged, ...copiesIn(v.manifest, real, shape)], rows = draft ? [...(await triedNow()).filter((e) => !e.gone), ...real] : real, kindOf = (k) => v.manifest.adds.find((y) => y.id === k);
    /** The boxes it speaks of: every filled one of a property that is money whole, and otherwise those that are marked. */
    const boxes = (x) => rows.filter((e) => e.kind === x.k && !e.gone).map((e) => ({ e, v: x.way === "cashw" ? e.wrote?.[x.p] : e.row[x.p] ?? (x.way === "cash" ? e.wrote?.[x.p] : null) })).filter((y) => y.v != null && (x.way === "cash" || marked(y.e, x.way, x.p, y.v) || (x.way === "cashw" ? saysMoney(y.v) : Boolean(shape.copied(x.k, x.p, y.e)))));
    /** What stands: of single boxes by what each is now, as a copy goes by the money it repeats too. */
    const stateOf = (x) => { if (x.way !== "cashc") return x.state; const bs = boxes(x), n = bs.filter((y) => shape.hidesFromSome(x.k, x.p, y.e) === true).length; return !n ? "shown" : x.state === "open" ? "open" : n < bs.length ? "some" : "hidden"; };
    const told = new Map(all_.map((x) => { const bs = boxes(x), eg = bs.find((y) => saysMoney(String(y.v))) ?? bs.find((y) => /\d[.,]\d\d?$/.test(String(y.v))) ?? bs.find((y) => /\d/.test(String(y.v))); return [x.id, { eg: eg ? String(eg.v).slice(0, 60) : null, n: bs.length }]; }));
    if (draft) return { ...said_, ask: said_.ask.map((x) => (x.sheet ? { ...x, ...told.get(x.id), could } : x)) };
    const from_ = (x) => (x.way === "cash" ? team.filter((p) => shape.hides({ role: p.role, costs: p.sees_costs === true, prices: p.sees_prices === true }, x.k, x.p)).map((p) => p.name) : x.state === "shown" ? [] : could);
    const cash = all_.map((x) => ({ ...x, state: stateOf(x) })).map((x) => { const kind = kindOf(x.k), from = from_(x); return { id: x.id, name: called(kind, x.p), of: kind.plural, ...told.get(x.id), could: x.way === "cash" && x.state !== "shown" ? [...new Set([...could, ...from])] : could, from, state: x.way === "cash" && x.state === "hidden" && !from.length ? "shown" : x.state, ...(x.way === "cashw" ? { words: true } : x.way === "cashc" ? { boxes: true } : {}), ...(x.maybe ? { maybe: true } : {}) }; }).filter((x) => x.n && x.could.length);
    return cash.length ? { ...said_, cash } : said_;
  };
  /** What its code could write beside hidden money, who of the team would lose it, and the owner's answer: one question for all of it, by property. */
  const besideNow = async () => {
    const all_ = await people(), shows = showing(v.manifest, others), seats = all_.filter((p) => shows.some((m) => m.open_to.includes(p.role))).map((p) => ({ p, seat: seatOf(p) })).filter((x) => !(x.seat.costs && x.seat.prices)), team = seats.filter((x) => v.manifest.open_to.includes(x.p.role)), who_ = readersOf(v.manifest, others, all_), shape = shapeOf(map, [...others, v.manifest]); if (!who_.length || as) return {};
    if (!hidesSome(v.manifest, shape, seats.map((x) => x.seat), { draft })) return {}; const list_ = besideIn(v.manifest, others), books = readsHidden(v.manifest, shape, seats.map((x) => x.seat));
    const rows = (await store.entries(clientId, [...new Set(list_.map((x) => x.k))])).filter((e) => !e.gone);
    return { beside: { who: who_, ...(books.length ? { books } : {}), as: draft ? [] : team.map(({ p }) => ({ id: p.id, name: p.name, open: !mayOpen(v.manifest, seatOf(p), map, others, { id: p.id, name: p.name }) })), ask: list_.map(({ k, p, ...x }) => { const of_ = rows.filter((e) => e.kind === k && e.row[p] != null && shape.madeIn(k, p, e)), eg = of_.find((e) => /\d/.test(String(e.row[p]))) ?? of_[0]; return { ...x, ...(of_.length ? { n: of_.length, eg: String(eg.row[p]).slice(0, 60) } : {}) }; }) } };
  };
  /** Its rules, as the panel lists them: which things that are really there don't keep one (they stay as they are), and which of what was entered while trying would stay out. */
  const rulesNow = async () => {
    const own_ = v.manifest.rules ?? [], off = rulesOff({ map, manifest: v.manifest, others }), said_ = (r) => ({ say: r.say, how: ruleSaid(r, ROLES), does: ruleDoes(r, { map, manifests: [v.manifest, ...others] }), ...(off.has(r.say) ? { off: off.get(r.say) } : {}) }); if (!draft || as || !own_.length) return own_.map(said_);
    const on = [v.manifest, ...Object.values(beside)], rows = await store.entries(clientId, builtIn(v.manifest, Object.values(beside))), zone_ = zoneOf(await setup()), stand = brokenBy({ map, manifests: on, clock: { zone: zone_, now: at.getTime(), day: map.day || map.asOf || stamp.slice(0, 10) }, rows: [], puts: rows });
    const { broke } = ruledOn({ rows, stays: asMeant(await triedNow(), on), manifest: v.manifest, manifests: on, map, me, next: await store.numbers(clientId), at, zone: zone_ });
    return own_.map((r) => ({ ...said_(r), stand: stand.filter((x) => x.rule.say === r.say && x.rule.kind === r.kind).map((x) => x.e.name), out: broke.filter((x) => x.say === r.say).map((x) => x.name) }));
  };
  /** The roles this version was never drawn as, and those it broke for: nobody has seen what they would. */
  const staffNow = (run) => { const of = (f) => v.manifest.open_to.filter((r) => f((run?.roles ?? []).find((x) => x.role === r))).map((r) => ROLES[r].name); return { unseen: of((x) => !x || x.late), broke: of((x) => x && !x.late && x.errors?.length) }; };
  /** What a draft changes from the one that is on, or was last. */
  const newsNow = async () => { const last = piece.on ?? piece.before.at(-1); if (!draft || !last) return null; const turn = rulesBeside({ map, next: v.manifest, now: was, others: beside }); return [...newsOf({ was: await store.version(clientId, pid, last), now: v, map, others: Object.values(beside) }), ...turn.breaks, ...turn.news, ...turn.quiet]; };
  const day = map.day || map.asOf || stamp.slice(0, 10), zone = kept.setup?.time_zone ?? kept.setup?.timezone ?? "America/Chicago", who = them ? { id: them.id, name: them.name } : { id: me.id, name: as ? `${ROLES[as].name}, tried by you` : me.name };

  /** A list that another piece keeps now is read as it stands there, and never as the file had it. */
  const nowFor = async (m) => readsNow({ store, clientId, map: m, piles: (kept.setup ?? (await setup()))?.pile ?? {}, seat: asSeat, me: them ?? me, but: pid, kinds: Object.keys(v.manifest.reads) });

  if (body.do === "open") {
    const lost_ = missingFrom(v.manifest, map, v.had, others);
    const fails = (await store.failures(clientId, pid)).filter((f) => f.n === n), last_ = owner && draft && !as ? await store.run(clientId, pid, n) : null, run = last_?.report ?? null;
    /** Its reminders as they would go from the next morning, on what is entered now. */
    const remindsNow = async () => { const all = await heard_(await people(), v.manifest); return remindsOf({ store, clientId, piece, manifest: draft ? asLeft(v.manifest, all, map, others) : v.manifest, others, map, now: at, zone, people: all, elsewhere: draft ? elsewhere : null, asking: draft }); };
    /** Which of what they typed in Hubris it answers, and which of the rest nothing does yet. */
    const requestsNow = async () => { const all = requestsIn(kept.setup ?? (await setup())), alive = pieces.filter((p) => p.on || p.draft); return { answers: all.filter((x) => answersIt(piece, x)), open: all.filter((x) => !x.change && !answerFor(alive, x)).slice(-8) }; };
    return { status: 200, body: {
      ...(shares ? {} : { alone: true }), ...(owner && !as ? { requests: await requestsNow() } : {}), piece: pid, n, name: v.manifest.name, does: v.manifest.does, draft, on: piece.on, waiting: owner && !them && !draft && piece.draft ? piece.draft : null, files: { "index.html": v.files["index.html"] ?? "", "style.css": v.files["style.css"] ?? "", "app.js": v.files["app.js"] ?? "", ...(draft ? { "checks.js": v.files["checks.js"] ?? "" } : {}) },
      me: { name: who.name ?? "", role: asSeat.role, sees_prices: Boolean(asSeat.prices), sees_costs: Boolean(asSeat.costs), today: day, now: stampAt(at.getTime(), zone), time_zone: zone },
      reads: Object.keys(v.manifest.reads).filter((k) => map.kinds[k]), adds: v.manifest.adds.map((k) => k.id),
      sheet: them ? null : await sheetsAt({ store, clientId, pid, manifest: v.manifest, seat: asSeat, me, owner: owner && !as, draft, map, setup: kept.setup ?? (await setup()), asked: piece.asked ?? [] }),
      older: olderSaid((await nowFor(kept.as(asSeat))).older), missing: lost_.map((x) => x.says), ...(owner && lost_.length ? { gone: goneSaid(lost_, kept.setup ?? (await setup()), outs) } : {}), hung: fails.filter((f) => f.what === "hung").length,
      ...(them ? { as: { id: them.id, name: them.name } } : {}),
      ...(owner && !them && draft ? { ran: last_?.answered ?? 0 } : {}), ...(owner && !them ? { said: { ...(draft && !as ? { asked: askedNow(run), staff: staffNow(run) } : {}), ...(await moneyNow(saidOf(v.manifest, map, others, { was, hide_money: piece.hide_money }))), ...(await besideNow()), rules: await rulesNow(), figures: draft && v.manifest.open_to.length ? figuresIn(v.files, v.manifest, map).map(({ of, ...f }) => f) : [], shut: as ? null : await shutNow(), loses: as ? [] : await losesNow(), news: as ? null : await newsNow(), ...(shares ? {} : { ask: [], typed: null, money: [], staff: null }) }, ...(v.manifest.reminders?.length && !as ? { reminders: await remindsNow(), team: { roles: v.manifest.open_to.map((r) => ({ id: r, name: ROLES[r].name })), people: (await people()).filter((p) => v.manifest.open_to.includes(p.role)).map((p) => ({ id: p.id, name: p.name, role: p.role })) } } : {}), checks: v.manifest.checks, looks: v.manifest.looks ?? [], today: v.manifest.today.length, can: { on: draft, out: Boolean(piece.on), back: piece.before.length > 0 },
        tried: draft ? (await triedNow()).length : 0, ...(draft ? { came: await cameNow() } : !as && piece.on === n ? { left: leftSaid(leftIn(await store.behind(clientId, pid), at), v.manifest, day) } : {}),
        roles: draft ? v.manifest.open_to.map((r) => ({ id: r, name: ROLES[r].name })) : []} : {}),
    } };
  }

  const apart = draft && Boolean(body.empty || body.apart || body.trial !== undefined);   // a check of a draft: nothing it does is kept
  if (!["read", "one", "save", "history", "undo", "file", ...(draft ? ["today"] : []), ...(apart ? [] : SHEETS)].includes(body.do)) return say("Not here.", 400);
  // a check's calls are its own: they never use up what the person at the screen has
  if (limiter && !apart && body.do !== "today" && !limiter.hit(`${clientId}/${me.id}/${pid}`, at.getTime()).ok) return say(`That is more than ${RATE.limit} calls in 10 seconds. Ask for more in each read: one trip holds 12.`, 429, { code: "rate" });
  if (JSON.stringify({ ...body, sheets: null, ...(body.do === "file" ? { file: null } : {}) }).length > MOST.chars * (draft ? 5 : 1)) return say("That is more than one call can hold.", 413);
  const all = builtIn(v.manifest, others);
  // a file outlives the draft: nothing made up goes into one
  if (body.do === "file" && draft) { const all_ = await store.tried(clientId), x = exampleIn(all_, seenBy(v.manifest)).length, y = addedIn(all_, seenBy(v.manifest)).length; if (!x && y) return say(`${y === 1 ? "One thing its own code saved by itself is" : `${y} things its own code saved by itself are`} in this, so no spreadsheet is saved from it. Take ${y === 1 ? "it" : "them"} away first, or turn this on and say what stays.`, 422, { code: "examples" }); if (x) return say(`${x === 1 ? "An example" : `${x} examples`} your LLM put in ${x === 1 ? "is" : "are"} in this, so no spreadsheet is saved from it. Take the examples away first.`, 422, { code: "examples" }); }
  if (body.do === "file") { const got = sheetFile(body.file, { name: v.manifest.name, manifest: v.manifest, map, others, business, day }); return got.say ? say(got.say) : { status: 200, body: got }; }

  // a rule looks at more than what is saved: whoever changed the other end of it in between, everything is worked out again
  const held_at = !apart && [v.manifest, ...others].some((m) => m.rules?.length) && ["save", "undo", "sheet_keep", "sheet_out"].includes(body.do) ? await store.stamp(clientId) : null, ruled = held_at === null ? store : { ...store, commit: (id, c) => store.commit(id, { stamp: held_at, ...c }) };
  if (body.do === "undo") {
    const ids = [...new Set([...(Array.isArray(body.with) ? body.with : []), body.save].map((x) => string(x, 40)))];
    if (ids.length > TOGETHER) return say("That press saved more than one Undo can take back. Nothing was undone.", 413);
    const all_saves = await Promise.all(ids.map((id) => store.save(clientId, id)));
    if (all_saves.some((s) => !s || s.piece !== pid || Boolean(s.tried) !== draft || s.what || (!owner && s.person !== me.id))) return say("There is nothing to undo.", 404);
    const s = asOne(all_saves);
    const by = new Map((draft ? overlaid(await store.entries(clientId, all), await store.tried(clientId)) : await store.entries(clientId, all)).map((e) => [`${e.kind}/${e.key}`, e])), expect = [], puts = [];
    for (const c of s.changes) {
      const id = `${c.kind}/${c.key}`, now = by.get(id), op = !c.before ? "add" : !c.after ? "remove" : "edit";
      const signs = c.before && c.after && JSON.stringify(c.before.signed ?? null) !== JSON.stringify(c.after.signed ?? null);
      const no = c.followed || (signs && JSON.stringify(c.before.row) === JSON.stringify(c.after.row)) ? null : mayDo(v.manifest, seat, op, c.kind, op === "edit" ? Object.keys(c.after.row).filter((p) => c.after.row[p] !== c.before.row[p]) : [], builtKinds([...Object.values(others), v.manifest]));
      if (no) return say(no, 403);
      if (c.after ? now?.rev !== s.revs[id] : now) throw new Changed(id);
      if (now && breaks(now, c.before ?? { ...now, gone: true })) return say(`${now.name} is signed, so it stays as it is. Nothing was undone.`, 409, { code: "locked" });
      expect.push({ kind: c.kind, key: c.key, rev: now?.rev ?? null });
      puts.push(c.before ? { kind: c.kind, key: c.key, ...c.before, gone: false } : { ...now, gone: true });
    }
    // a rule holds on the way back too: what this undoes may be what kept it
    const day_ = { zone, now: at.getTime(), day }, broke = brokenBy({ map, manifests: [...others, v.manifest], clock: day_, rows: [...by.values()], puts, seat }), yes_ = yesTo(body);
    if (broke.length) { const x = broke.find((b) => b.blind) ?? broke.find((b) => !b.rule.ask || !(owner || b.rule.ask.includes(seat.role))) ?? broke.find((b) => !yes_.includes(b.rule.say)); if (x) return x.blind ? say("Whether that may be undone turns on something your role isn't shown. The owner can undo it.", 403) : say(`${x.rule.say} Undoing this would make it so of ${x.e.name}. Nothing was undone.`, 422, x.rule.ask && (owner || x.rule.ask.includes(seat.role)) ? { code: "ask", asks: [{ say: x.rule.say, on: `Undoing this would make it so of ${x.e.name}.` }] } : { code: "rule" }); }
    const numbers = draft || !s.sheet?.counted ? [] : backTo(s.sheet.counted, s.changes, await store.numbers(clientId));
    await ruled.commit(clientId, { expect, puts, ...(draft ? { tried: pid } : numbers.length ? { numbers } : {}), save: { piece: pid, version: n, person: me.id, by: me.name, at: stamp, what: "undo", of: s.id, changes: s.changes.map((c) => ({ ...c, before: c.after, after: c.before })) } });
    const n_ = s.changes.filter((c) => !c.followed).length;
    return { status: 200, body: { said: n_ > 1 ? `Undone, all ${n_.toLocaleString("en-US")} of them.` : "Undone.", undone: n_, ...(draft ? { tried: (await triedNow()).length, came: await cameNow() } : {}) } };
  }

  // a number two people reach for at once is given to one, and the other's save is worked out again with the next
  for (let turns = 0; ; turns += 1) try { return await call(); } catch (err) { if (!(err instanceof Changed) || err.what?.split?.("/").length !== 2 || !numbersOf(v.manifest, others).has(err.what) || turns > 30) throw err; }
  async function call() {
  let entries = draft && body.empty ? [] : await store.entries(clientId, all);
  const over = draft && !body.empty ? (await store.tried(clientId)).filter((e) => all.includes(e.kind) && !(body.do === "today" && isExample(e))) : [];
  if (draft) entries = seenIn({ real: entries, tried: over, manifest: v.manifest, manifests: [...others, v.manifest] });
  // a number typed by hand: the ones Hubricon gave to what was taken out since are never given again
  const typed = body.do === "save" && !apart && Array.isArray(body.ops) ? numbersOf(v.manifest, others) : null, byHand = typed ? [...typed].filter((at_) => { const [k, p] = at_.split("/"); return body.ops.some((op) => op?.kind === k && ["add", "edit"].includes(op.do) && ![undefined, null, "", "next"].includes(op.values?.[p])); }) : [];
  const given = Object.fromEntries(await Promise.all(byHand.map(async (at_) => { const [k, p] = at_.split("/"); return [at_, new Set((await store.gone(clientId, k)).filter((e) => e.row[p] != null && !e.brought?.includes(p)).map((e) => fold(String(e.row[p]))))]; })));
  const world = worldOf({ given, owned, map: await nowFor(kept.as(asSeat)), seat: asSeat, manifest: v.manifest, others, entries, me: who, day, at: stamp, zone, draft, numbers: draft && body.empty ? {} : await store.numbers(clientId), ...(apart ? {} : { newKey: () => randomUUID() }) });
  if (SHEETS.includes(body.do)) return sheetDoor({ day, store: ruled, clientId, pid, v, others, map: kept.as(asSeat), seat: asSeat, me, owner: owner && !as, stamp, draft, zone, entries: entries.filter((e) => !isExample(e)), seen: entries, tried: over, world, body, people: await people(), setup: kept.setup ?? (await setup()),
    reminds: async (puts) => { const by = new Map(entries.filter((e) => !isExample(e)).map((e) => [`${e.kind}/${e.key}`, e])); for (const e of puts) by.set(`${e.kind}/${e.key}`, e); return sheetReminds({ piece, manifest: v.manifest, others, map, entries: [...by.values()], state: await store.reminded(clientId), now: at, zone, draft, keys: new Set(puts.filter((e) => !e.gone).map((e) => e.key)) }); } });
  if (apart && body.trial !== undefined) world.replay(body.trial);
  if (body.do === "today") { const { lines, cant } = world.onToday(); return { status: 200, body: { today: lines.slice(0, 20).map(({ day: on_day, on, kind, key, says }) => ({ day: on_day, on, kind, key, says })), more: Math.max(0, lines.length - 6), ...(cant.length ? { cant: cant.map(({ title, why }) => ({ title, why })) } : {}) } }; }
  if (body.do === "read") return { status: 200, body: { read: Array.isArray(body.asks) ? world.readAll(body.asks) : world.read(body.asks) } };
  if (body.do === "one") {
    const kind = string(body.kind, 40), key = string(body.key, 60), def = v.manifest.adds.find((k) => k.id === kind), shape = shapeOf(map, [...others, v.manifest]), e = def && !shape.hides(asSeat, kind) ? entries.find((x) => x.kind === kind && x.key === key && !x.gone) : null, hid = (p) => shape.hides(asSeat, kind, p, e);
    if (!e || hid(def.key)) return say(`What you opened isn't in ${piece.name} any more, or your role isn't shown it.`, 404);
    const facts = Object.entries(def.properties).filter(([p]) => p !== def.key && e.row[p] != null && e.row[p] !== "" && !hid(p)).map(([p, f]) => [called(def, p).replace(/^\p{Ll}/u, (c) => c.toUpperCase()), f.type === "date" && /^\d{4}-\d\d-\d\d/.test(e.row[p]) ? dayShort(e.row[p].slice(0, 10), day) : f.type === "time" ? `${dayShort(String(e.row[p]).slice(0, 10), day)}, ${timeWords(e.row[p])}` : `${valueSaid(f, e.row[p], 400)}${f.type === "number" && f.unit && !isMoney(f) ? ` ${f.unit}` : ""}`]);
    return { status: 200, body: { one: { kind, key, name: e.name, of: def.name, facts } } };
  }
  if (body.do === "history") {
    const kind = string(body.kind, 40), key = body.key == null ? null : string(body.key, 60), saves = apart ? [] : await store.history(clientId, kind, key, { tried: draft }), here = apart ? world.steps.map((changes) => ({ at: stamp, by: who.name, changes: changes.filter((c) => key === null || c.key === key) })) : [];
    return { status: 200, body: { history: world.history([...here, ...saves], kind).slice(0, 200) } };
  }
  // in a draft, what a person typed, what was written close after a press of theirs, and what was saved with nobody near are told apart (./came.js)
  const r = world.save(body.ops, { typed: draft && !apart && Array.isArray(body.typed) ? body.typed : null, pressed: body.pressed === true, hands: apart ? null : Array.isArray(body.hands) ? body.hands : [], how: Array.isArray(body.how) ? body.how : null, yes: yesTo(body) });
  if (apart) return { status: 200, body: { saved: { rows: r.rows }, apart: true } };
  const change = world.change;
  if (!change.puts.length) return { status: 200, body: { saved: { rows: r.rows } } };
  // where the numbering stood before one typed by hand moved it: an Undo of that puts it back, as a sheet taken back out does
  const counted = draft ? [] : change.numbers.filter((x) => byHand.includes(x.at));
  const { save } = await ruled.commit(clientId, { expect: change.expect, puts: [...change.puts, ...restated({ seen: entries, tried: over, puts: change.puts })].map(storable), ...(draft ? { tried: pid } : { numbers: change.numbers, ...(Object.keys(change.kinds).length ? { kinds: change.kinds } : {}) }), save: { piece: pid, version: n, person: me.id, by: me.name, at: stamp, ...(counted.length ? { sheet: { counted } } : {}), changes: change.changes } });
  // what they put in and somebody who may open this can't read: said once, as it is saved. Whom it is closed to altogether stands above the piece
  const team = draft || !r.claims.size ? [] : (await people()).filter((p) => p.id !== me.id && !mayOpen(v.manifest, seatOf(p), map, others, { id: p.id, name: p.name })).map((p) => ({ ...seatOf(p), name: p.name })), kept_from = team.length ? unseenSaid(world.unseen(r, team), owner) : null;
  return { status: 200, body: { saved: { rows: r.rows }, save, n: change.puts.length, ...(kept_from ? { unseen: kept_from } : {}), ...(draft ? { tried: (await triedNow()).length, came: await cameNow() } : {}) } };
  }
}
/** The most saves of one press that one Undo takes back: 200 times 50 changes [inference]. */
const TOGETHER = 200;
/** The saves one press made, oldest first, as one: each thing as it was before the first of them and after the last. Somebody else's change in between stops it. */
function asOne(saves) {
  if (saves.length === 1) return saves[0];
  const changes = new Map(), revs = {}, counted = new Map();
  for (const s of saves) {
    for (const c of s.changes) { const id = `${c.kind}/${c.key}`, was = changes.get(id); if (was && JSON.stringify(was.after?.row ?? null) !== JSON.stringify(c.before?.row ?? null)) throw new Changed(id); changes.set(id, was ? { ...c, before: was.before, followed: was.followed && c.followed } : c); }
    Object.assign(revs, s.revs); for (const x of s.sheet?.counted ?? []) counted.set(x.at, { ...x, was: counted.get(x.at)?.was ?? x.was });
  }
  // one put in and taken out again by the same press is as it was
  return { ...saves.at(-1), changes: [...changes.values()].filter((c) => c.before || c.after), revs, ...(counted.size ? { sheet: { counted: [...counted.values()] } } : {}) };
}
/**
 * What goes on, held to the rules of all that will be on (./rules.js): what one of them doesn't let in stays out, and whatever that leaves broken too. One that somebody was asked
 * about in the draft and said yes to was asked about already. -> { k: as turnedOn, broke: [{ name, say }] }
 */
function ruledOn({ rows, stays, manifest, manifests, map, me, next, at, zone }) {
  const out = new Map(), idOf = (e) => `${e.kind}/${e.key}`, clock = { zone, now: at.getTime(), day: map.day || map.asOf || at.toISOString().slice(0, 10) };
  for (;;) {
    const k = turnedOn({ real: rows, tried: stays.filter((e) => !out.has(idOf(e))), manifest, manifests, me, next }), mine = new Set(stays.map(idOf)), was = out.size;
    for (const { rule, e, by } of brokenBy({ map, manifests, clock, rows, puts: k.puts })) { const id = mine.has(by) && !out.has(by) ? by : idOf(e); if (mine.has(id) && !out.has(id) && !(rule.ask && e.agreed?.[rule.say])) out.set(id, { name: k.puts.find((x) => idOf(x) === id)?.name ?? e.name, say: rule.say }); }
    if (out.size === was) return { k, broke: [...out.values()] };
  }
}
/**
 * What a press on Show or Hide did, counted from what is kept: how many boxes it speaks of, and those of the same property it doesn't, with what they say.
 * And those elsewhere that repeat it or were written from it, which go with it. cash: what there was to answer. now: the manifest as it stands.
 */
function coverSaid({ cash, now, answers, rows, could, shapeWith }) {
  const shape = shapeWith(now), them = could.length ? andNames(could) : "whoever may not see costs and prices", many = (n) => `${n.toLocaleString("en-US")} ${n === 1 ? "box" : "boxes"}`, seat = { role: "warehouse", costs: false, prices: false }, eg = (xs) => { const all = [...new Set(xs.map((x) => String(x).slice(0, 40)))]; return `${all.slice(0, 3).map((x) => `\u201c${x.replace(/["\u201c\u201d]/g, "'")}\u201d`).join(", ")}${all.length > 3 ? " and more" : ""}`; };
  return cash.filter((x) => answers[x.id]).map((x) => {
    const kind = now.adds.find((k) => k.id === x.k), its = rows.filter((e) => e.kind === x.k && !e.gone), hide = answers[x.id] === "hide", of = `${called(kind, x.p)} on ${kind.plural.toLowerCase()}`, words = x.way === "cashw";
    const all = its.map((e) => ({ e, v: words ? (e.row[x.p] == null ? e.wrote?.[x.p] : null) : e.row[x.p] })).filter((y) => y.v != null), hid = (y) => (words ? shape.hidesWords(seat, x.k, x.p, y.v, y.e) : shape.hidesFromSome(x.k, x.p, y.e)), mine = all.filter((y) => (x.way === "cash" || marked(y.e, x.way, x.p, y.v) || (words ? saysMoney(y.v) : Boolean(shape.copied(x.k, x.p, y.e)))) && Boolean(hid(y)) === hide);
    // of words only those with a figure in them could be money
    const rest = all.filter((y) => !mine.includes(y) && Boolean(hid(y)) !== hide && (typeof y.v === "number" || /\d/.test(String(y.v)))), n = rest.length, one = n === 1, more = `${n.toLocaleString("en-US")} more ${one ? "box" : "boxes"} there`;
    // what its code wrote from it, wherever that is: what repeats it is hidden and shown with it, and what stands where the owner lets nothing of its code's be read stays hidden
    const base = `${x.k}.${x.p}`, went = words ? [] : rows.filter((e) => !e.gone && shape.kinds[e.kind]?.built).flatMap((e) => Object.keys(shape.kinds[e.kind].fields).filter((p) => e.row[p] != null && !isMoney(shape.kinds[e.kind].fields[p]) && !all.some((y) => y.e === e && p === x.p)).flatMap((p) => { const t = shape.tells(e.kind, p, e); return t?.from.some((o) => o === "*" || o.split("@")[0] === base) ? [{ at: `${called(shape.kinds[e.kind], p)} on ${shape.kinds[e.kind].plural.toLowerCase()}`, made: t.made, hid: Boolean(shape.hidesFromSome(e.kind, p, e)) }] : []; }));
    const where = (xs) => { const at = [...new Set(xs.map((y) => y.at))]; return at.length > 3 ? `${at.slice(0, 3).join(", ")} and more` : andNames(at); }, from = (xs, more = "") => `${xs.length.toLocaleString("en-US")} ${more}${xs.length === 1 ? "box" : "boxes"} elsewhere ${xs.some((y) => y.made) ? "written from it" : xs.length === 1 ? "that repeats it" : "that repeat it"}`, gone = went.filter((y) => y.hid === hide), stay = hide ? [] : went.filter((y) => y.hid), and = gone.length ? `, and ${from(gone)}: ${where(gone)}` : "", still = stay.length ? ` ${from(stay, "more ").replace(/^./, (c) => c.toUpperCase())} ${stay.length === 1 ? "stays" : "stay"} hidden: ${where(stay)}.` : "";
    const did = `${hide ? `Hidden from ${them}: ${many(mine.length)} of ${of}` : `${them.replace(/^w/, "W")} can see ${many(mine.length)} of ${of}`}${and}.${still}`; if (!n) return did;
    return `${did} ${hide ? `${more} ${one ? "isn't" : "aren't"} covered and can still be seen: ${eg(rest.map((y) => y.v))}.` : `${more} ${one ? "stays" : "stay"} hidden.`}`;
  }).join(" ") || "Saved.";
}
/** What the owner answered of what its code writes beside prices: { "job.left/made": "show" or "hide" }, of the properties there are. */
const besideOf = (raw, m, others) => Object.fromEntries(besideIn(m, others).map(({ id }) => [id, raw && typeof raw === "object" && Object.hasOwn(raw, id) ? raw[id] : null]).filter(([, a]) => ["show", "hide"].includes(a)));
const besideSays = (answers, who) => { const n = Object.values(answers).filter((a) => a === "show").length, no = Object.keys(answers).length - n, them = who.length ? andNames(who) : "whoever may not see costs and prices"; return `${n ? `${them.replace(/^w/, "W")} may read ${n === no + n ? (n === 1 ? "it" : `all ${n} of these`) : `${n} of these`}.${no ? ` ${no} ${no === 1 ? "stays" : "stay"} hidden.` : ""}` : `${no === 1 ? "It stays" : `All ${no} stay`} hidden from ${them}.`}${n ? " A figure that repeats a hidden price stays hidden too." : ""}`; };
/** Who could read what this one keeps, here or in another piece that shows it. */
const readersOf = (m, others, people) => [...new Set(showing(m, others).flatMap((x) => couldSee(x, people)))];
/** After a save: what the person put in and somebody can't read. names: the owner is told who. */
function unseenSaid(all, names) {
  if (!all.length) return null; const n = all.length, who = [...new Set(all.flatMap((x) => x.who.map((s) => s.name)))], why = [...new Set(all.map((x) => x.why))];
  const because = why.length > 1 || why[0] === "software" ? (n === 1 ? "it holds what your software wrote" : "they hold what your software wrote") : why[0] === "repeats" ? `${n === 1 ? "it repeats" : "they repeat"} a cost or price that is hidden` : "a hidden price stood there before";
  return `${names ? andNames(who) : "Not everybody"} can${names ? "'t" : ""} see ${n === 1 ? `${all[0].named} you put in` : `${n} of the boxes you filled in`}, because ${because}.`;
}
const andNames = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const brokeSaid = (broke) => [...new Set(broke.map((x) => x.say))].map((s) => { const all = broke.filter((x) => x.say === s).map((x) => x.name), some = all.length > 5 ? [...all.slice(0, 5), `${all.length - 5} more`] : all; return ` ${some.length > 1 ? `${some.slice(0, -1).join(", ")} and ${some.at(-1)} were` : `${some[0]} was`} left out: ${s}`; }).join("");
/** The rules somebody was asked about by the page, outside the piece, and said yes to: by their words. */
const yesTo = (body) => (Array.isArray(body.yes) ? body.yes.filter((x) => typeof x === "string").slice(0, 20) : []);
const numbersOf = (m, others) => new Set([m, ...others].flatMap((x) => x.adds.flatMap((k) => Object.entries(k.properties).filter(([, f]) => f.numbered).map(([p]) => `${k.id}/${p}`))));

/** For the store: what each thing put was expected to be, and both sides of it for the history. puts: only what differs from rows. */
const changeOf = (rows, puts) => {
  const by = new Map(rows.map((e) => [`${e.kind}/${e.key}`, e])), was = (e) => by.get(`${e.kind}/${e.key}`) ?? null;
  return { expect: puts.map((e) => ({ kind: e.kind, key: e.key, rev: was(e)?.rev ?? null })), puts,
    changes: puts.map((e) => { const b = was(e); return { kind: e.kind, key: e.key, before: b ? { name: b.name, row: b.row, by: b.by, day: b.day, made_at: b.made_at, ...carriesOf(b) } : null, after: e.gone ? null : { name: e.name, row: e.row, ...carriesOf(e) } }; }) };
};
/** The version before was good when it was on. What can have changed since: its kinds taken by another piece, or who sees what. */
function checkBack(v, map, beside) {
  const others = Object.values(beside), clash = v.manifest.adds.find((k) => others.some((m) => m.adds.some((x) => x.id === k.id)));
  if (clash) return `Another piece keeps ${clash.plural.toLowerCase()} now.`;
  return copies(v.manifest, map, others)[0] ?? null;
}
