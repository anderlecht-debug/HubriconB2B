/**
 * A list the owner's own AI built with them, waiting for their yes (docs/build/TOGETHER.md; Hermes and Argo in
 * docs/build/SYSTEMS.md). The connector's keep_list and drop_list (lib/mcp/lists.js) turn nothing on and take nothing off:
 * each leaves a draft where a proposed change to the map waits (mcp_changes), and it is read here again, on the files as they stand, every
 * time it is shown and once more at the yes.
 *
 *   asksList(p)                       is this proposal about a list?
 *   listsFirst(waiting)               what waits in the order it is shown
 *   draftsOf(waiting, inputs)         the lists that wait, the newest of each name:
 *        [{ id, key, does: "keep"|"drop", name, own, asked, on, made, replaces, why, today, needs, rows, moved, checks }]
 *        key       "ai:<id>": the address of its own screen (#business?build=ai:<id>), and what the shape screen starts from
 *        replaces  the list of that name they have on, or null
 *        moved     beside the one it replaces: { on, off, was }, how many rows come on and go off
 *        checks    what Argo looked at: [{ ok, says }], ok null for what waits on a file
 *        why       why it can't be turned on, or null
 *   draftLists(waiting, inputs)       the ones to turn on, as lib/shape.js takes a list to start from
 *   olderOf(p, waiting)               the same list asked for earlier, answered with the newest
 *   answerDraft(inputs, p, yes, { at })   the owner's yes or no: { status, own?, log, said, answer } to keep, or { say }
 *   answered(setup, answer)           the setup with the answer in it, so their AI is told (lib/mcp/data.js describe)
 *   answersSaid(setup)                those answers in words, newest first
 *
 * Pure: no clock, no storage, no network.
 */
import { keepVersion } from "./argo.js";
import { mapShape } from "./ontology.js";
import { MAX_OWN, isList, namedLists, ownSaid, workOut } from "./own.js";
import { dropOwn } from "./owner_yours.js";

const DOES = { keep_list: "keep", drop_list: "drop" };
const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const n$ = (n) => Number(n).toLocaleString("en-US"), many = (n, one, more) => `${n$(n)} ${n === 1 ? one : more}`;
const lastDay = (inputs) => (inputs?.rows ?? []).reduce((m, r) => (r.when > m ? r.when : m), "");
/** Rows read to say which came on and which went off; past it only how many there are is said. */
const COMPARED = 500;

export const asksList = (p) => Object.hasOwn(DOES, p?.change?.action ?? "");
/** What waits, the lists first and the newest of them on top: what an owner just asked their AI for is what they look for. */
export const listsFirst = (waiting) => [...waiting.filter(asksList).reverse(), ...waiting.filter((p) => !asksList(p))];

/** Which rows come on and go off beside the one it replaces, or null where not every row was read. */
function movedOf(now, was) {
  if (!now || !was || now.needs || was.needs || now.total > now.rows.length || was.total > was.rows.length) return null;
  // where one customer can be on it twice, an order each, a row is known by the lines of the file it stands on as well
  const once = [now, was].every((r) => new Set(r.rows.map((x) => x.who)).size === r.rows.length), key = (x) => (once ? x.who : JSON.stringify([x.who, x.lines ?? x.says]));
  const left = new Map(); for (const x of was.rows) left.set(key(x), (left.get(key(x)) ?? 0) + 1);
  let on = 0; for (const x of now.rows) { const n = left.get(key(x)) ?? 0; if (n) left.set(key(x), n - 1); else on++; }
  return { on, off: [...left.values()].reduce((a, n) => a + n, 0), was: was.total };
}

function draftOf(p, inputs) {
  const c = p.change, does = DOES[c.action], name = String(c.target?.key ?? ""), base = { id: p.id, key: `ai:${p.id}`, does, name, made: p.created_at ?? null };
  const has = namedLists(inputs?.own).find((o) => same(o.name, name)) ?? null, asOf = lastDay(inputs), map = mapShape(inputs?.setup);
  if (does === "drop") return { ...base, name: has?.name ?? name, own: has, asked: has?.asked ?? "", on: Boolean(has), replaces: null, why: has ? null : "It isn't one of your lists any more.", today: null, needs: null, rows: [], moved: null, checks: [] };
  const own = { ...(c.args ?? {}), name }, known = isList(own, map), got = known && asOf ? workOut(own, inputs, asOf, { max: COMPARED }) : { why: "it is not a list this app knows" }, r = got.shown ?? null;
  const was = has && r ? workOut(has, inputs, asOf, { max: COMPARED }).shown ?? null : null, moved = movedOf(r, was);
  const full = !has && namedLists(inputs?.own).length >= MAX_OWN;
  const why = !r ? "It can't be worked out on your files as they are now." : r.much ? "It looks through too much of your files to work out each morning." : full ? `Built holds ${MAX_OWN} at most. Take one out first.` : null;
  const checks = [
    { ok: known && Boolean(r), says: r ? "Every part of it is one Hubris knows, and reads only what is on your map" : "A part of it is not one Hubris knows, or is no longer on your map" },
    ...(r ? [{ ok: r.much ? false : r.needs ? null : true, says: r.much ? "It takes too long on your own files" : r.needs ? `Waits for ${r.needs}` : `Worked out on your own files: ${r.total ? `${n$(r.total)} on it today` : "nothing on it today"}` }] : []),
    ...(has ? [{ ok: true, says: moved ? (moved.on || moved.off ? `Beside the one you have: ${[moved.on ? `${n$(moved.on)} more` : "", moved.off ? `${n$(moved.off)} fewer` : ""].filter(Boolean).join(", ")}` : "Beside the one you have: the same ones are on it today") : `The one you have shows ${n$(was?.total ?? 0)} today` },
      { ok: true, says: "The one you have is kept. One press puts it back" }] : [{ ok: true, says: "New. One press takes it out again" }]),
    { ok: true, says: "It only shows. It sends nothing and changes nothing in your files" },
  ];
  return { ...base, own, asked: String(own.asked ?? ""), said: r ? ownSaid(own, map) : "", on: Boolean(has), replaces: has, wasSaid: has ? ownSaid(has, map) : "", why, today: r?.needs ? null : r?.total ?? null, needs: r?.needs ?? null, rows: r?.rows ?? [], moved, checks };
}

export function draftsOf(waiting, inputs) {
  const newest = new Map();
  for (const p of (waiting ?? []).filter(asksList)) newest.set(String(p.change.target?.key ?? "").trim().toLowerCase(), p);   // oldest first, so the last one of a name stands
  return [...newest.values()].map((p) => draftOf(p, inputs));
}
/** The new ones as lists ready to turn on, for the screen one is changed on first (lib/shape.js startOf). */
export const draftLists = (waiting, inputs) => draftsOf(waiting, inputs).filter((d) => d.does === "keep" && !d.why).map((d) => ({ key: d.key, name: d.name, own: d.own, from: "ai", replaces: d.replaces?.name ?? null }));
/** The other ones of the same name, asked for earlier: the newest one's answer is theirs too. */
export const olderOf = (p, waiting) => (asksList(p) ? (waiting ?? []).filter((x) => x.id !== p.id && asksList(x) && same(x.change.target?.key, p.change.target?.key)) : []);

const DAYS_SAID = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const showsOn = (every) => (every === 0 ? "It is in Built whenever you want it." : every === "day" || every == null ? "It shows on Today every morning." : `It shows on Today every ${DAYS_SAID[every]}.`);

export function answerDraft(inputs, p, yes, { at = null } = {}) {
  const d = draftOf(p, inputs), about = { proposal: p.id, action: p.change.action, kind: "list", key: d.name };
  const answer = (said) => ({ id: p.id, what: p.change.action, name: d.name, said, at });
  if (!yes) return { status: "refused", log: { what: "proposal_refused", detail: { ...about, args: p.change.args ?? {}, who: "owner" } }, answer: answer("no"), said: `${d.does === "drop" ? `${d.name} stays on` : `${d.name} stays off`}. Your AI will see that you said no.` };
  if (d.why) return { say: d.why };
  if (d.does === "drop") {
    const r = dropOwn(inputs.own, d.name);
    return r.say ? r : { status: "kept", own: r.list, log: { what: "own_dropped", detail: { own: r.gone, proposed_by: "assistant", proposal: p.id } }, answer: answer("yes"), said: `Taken out: ${r.gone.name}. It no longer shows on Today.` };
  }
  const r = keepVersion(inputs.own ?? [], { ...d.own, proposed: d.key, ...(at ? { made_at: at } : {}) }, at);
  return { status: "kept", ...(r.same ? {} : { own: r.list }), log: { what: "own_kept", detail: { own: r.kept, proposed_by: "assistant", proposal: p.id, ...(r.replaced ? { was: d.replaces.name } : {}) } }, answer: answer("yes"),
    said: `Turned on: ${r.kept.name}. ${showsOn(r.kept.every)}${r.replaced ? " The version before it can be put back." : ""}` };
}

/** Answers kept for their AI: enough to look back over, few enough to send with every question it asks. */
export const ANSWERS = 12;
export const answered = (setup, a) => ({ ...(setup ?? {}), ai_answers: [...(setup?.ai_answers ?? []).filter((x) => x?.id !== a.id), a].slice(-ANSWERS) });
const objects = (xs) => (Array.isArray(xs) ? xs.filter((x) => x && typeof x === "object") : []);
const SAID = { keep_list: { yes: "turned it on", no: "said no, so it is not on", changed: "changed it first, then turned it on" }, drop_list: { yes: "took it out", no: "said no, so it is still on" } };
export function answersSaid(setup) {
  return objects(setup?.ai_answers).map((a) => ({ proposal: String(a.id ?? "").slice(0, 8), what: a.what, name: a.name, answer: a.said, on: String(a.at ?? "").slice(0, 10), ...(a.as && !same(a.as, a.name) ? { now_called: a.as } : {}),
    says: `${SAID[a.what]?.[a.said] ?? (a.said === "no" ? "said no" : "kept it")}${a.as && !same(a.as, a.name) ? `, as ${a.as}` : ""}` })).reverse();
}
