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
 *        over      which version of it that is (lib/argo.js versionOf), "" for none: a yes carries the one its screen showed
 *        older     the ids asked for earlier under this name: their addresses open this one
 *        moved     beside the one it replaces: { on, off, was }, how many rows come on and go off
 *        checks    what Argo looked at: [{ ok, says, look? }], ok null for what waits on a file, look for what is no fault and
 *                  the owner is to see before a yes: a typed number, a button that acts
 *        looks     those, in words
 *        parts     everything it holds (lib/draft_parts.js): how each figure is worked out, what can be filled in or pressed, the
 *                  AI's own words. Null where it can't be worked out
 *        why       why it can't be turned on, or null
 *   draftLists(waiting, inputs)       the ones to turn on, as lib/shape.js takes a list to start from
 *   olderOf(p, waiting)               the same list asked for earlier, answered with the newest
 *   answerDraft(inputs, p, yes, { at, over })   the owner's yes or no: { status, own?, refused?, log, said, answer } to keep, or { say }
 *   answered(setup, answer)           the setup with the answer in it, so their AI is told (lib/mcp/data.js describe)
 *   answersSaid(setup)                those answers in words, newest first
 *
 * Pure: no clock, no storage, no network.
 */
import { lastDay } from "./last_day.js";
import { keepVersion, versionOf } from "./argo.js";
import { mapShape } from "./ontology.js";
import { MAX_OWN, isList, namedLists, ownSaid, toolOf, workOut } from "./own.js";
import { dropOwn } from "./owner_yours.js";
import { toOwner, without, wrongWords } from "./ai_words.js";
import { calledWrong } from "./called.js";
import { standsOn } from "./build_map.js";
import { partsOf } from "./draft_parts.js";

/** What Argo says of a figure with a typed number in it (lib/typed_in.js), after the name the AI gave it. */
const TYPED_CHECK = { all: "is a number typed in, not read from your files. It is marked so wherever it shows", gaps: "has a number typed in wherever your files have none. It is marked so wherever it shows", part: "is worked out with a number typed in, so it is not what your files say on their own. It is marked so wherever it shows" };
/** What a list reads, and whether that came in a file or was entered by hand. */
function readsSaid(own, inputs, map) {
  const kinds = standsOn(own, inputs, map).filter((k) => map.kinds[k]), by = (hand) => and(kinds.filter((k) => (map.kinds[k].from === "entered") === hand).map((k) => map.kinds[k].plural.toLowerCase()));
  const files = by(false), hand = by(true);
  return `It reads ${[files ? `your ${files}, from your files` : "", hand ? `your ${hand}, which you enter yourself` : ""].filter(Boolean).join(", and ") || "what is in your business"}`;
}
const and = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

const DOES = { keep_list: "keep", drop_list: "drop" };
const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const n$ = (n) => Number(n).toLocaleString("en-US"), many = (n, one, more) => `${n$(n)} ${n === 1 ? one : more}`;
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
  const c = p.change, does = DOES[c.action], name = String(c.target?.key ?? ""), older = p.older ?? [];
  const has = namedLists(inputs?.own).find((o) => same(o.name, name)) ?? null, base = { id: p.id, key: `ai:${p.id}`, older, over: has ? versionOf(has) : "", does, name, made: p.created_at ?? null };
  const asOf = lastDay(inputs?.rows, inputs?.today), map = mapShape(inputs?.setup);
  if (does === "drop") return { ...base, name: has?.name ?? name, own: has, asked: has?.asked ?? "", on: Boolean(has), replaces: null, why: has ? null : "It isn't one of your lists any more.", today: null, needs: null, rows: [], moved: null, checks: [] };
  const own = { ...(c.args ?? {}), name, proposed: base.key }, known = isList(own, map), got = known && asOf ? workOut(own, inputs, asOf, { max: COMPARED }) : { why: "it is not a list this app knows" }, r = got.shown ?? null;
  const was = has && r ? workOut(has, inputs, asOf, { max: COMPARED }).shown ?? null : null, moved = movedOf(r, was);
  const full = !has && namedLists(inputs?.own).length >= MAX_OWN;
  const wrong = known ? wrongWords(own, inputs) ?? calledWrong(own, toolOf(own, inputs), map, (s) => without(s, inputs)) : null;
  const why = wrong ? toOwner(wrong) : !r ? "It can't be worked out on your files as they are now." : r.much ? "It looks through too much of your files to work out each morning." : full ? `Build holds ${MAX_OWN} at most. Take one out first.` : null;
  const parts = r && !wrong ? partsOf(own, inputs, map) : null, typed = (parts?.figures ?? []).filter((f) => f.typed);
  const checks = [
    { ok: known && Boolean(r), says: r ? readsSaid(own, inputs, map) : "Part of it reads something your business doesn't have here" },
    ...(r ? [{ ok: r.much ? false : r.needs ? null : true, says: r.much ? "It takes too long on your own files" : r.needs ? `Waits for ${r.needs}` : `Worked out on your own files: ${r.total ? `${n$(r.total)} on it today` : "nothing on it today"}` }] : []),
    ...(wrong ? [{ ok: false, says: toOwner(wrong) }] : []),
    ...(parts ? typed.length ? typed.map((f) => ({ ok: false, look: true, says: `“${f.words}” ${TYPED_CHECK[f.typed]}` })) : [{ ok: true, says: "No figure on it was typed in" }] : []),
    ...(has ? [{ ok: true, says: moved ? (moved.on || moved.off ? `Next to the one you have: ${[moved.on ? `${n$(moved.on)} more` : "", moved.off ? `${n$(moved.off)} fewer` : ""].filter(Boolean).join(", ")}` : "Next to the one you have: the same ones are on it today") : `The one you have shows ${n$(was?.total ?? 0)} today` },
      { ok: true, says: "The one you have is kept. One press puts it back" }] : [{ ok: true, says: "New. One press takes it out again" }]),
    ...(parts ? [parts.acts.length ? { ok: false, look: true, says: "It has something to fill in or press. Nothing changes until someone does, and your files stay as they are" } : { ok: true, says: "It only shows. It sends nothing and changes nothing in your files" }] : []),
  ];
  // words that could pass for ours, or that carry a number to call, are not put in front of the owner at all
  return { ...base, own, parts, ...(wrong ? { name: "A list your AI proposed" } : {}), looks: checks.filter((c) => c.look).map((c) => c.says), asked: wrong ? "" : String(own.asked ?? ""), said: r ? ownSaid(own, map) : "", on: Boolean(has), replaces: has, wasSaid: has ? ownSaid(has, map) : "", why, today: r?.needs ? null : r?.total ?? null, needs: r?.needs ?? null, rows: r?.rows ?? [], moved, checks };
}

export function draftsOf(waiting, inputs) {
  const newest = new Map();
  for (const p of (waiting ?? []).filter(asksList)) newest.set(String(p.change.target?.key ?? "").trim().toLowerCase(), p);   // oldest first, so the last one of a name stands
  return [...newest.values()].map((p) => draftOf(p, inputs));
}
/** The new ones as lists ready to turn on, for the screen one is changed on first (lib/shape.js startOf). */
export const draftLists = (waiting, inputs) => draftsOf(waiting, inputs).filter((d) => d.does === "keep" && !d.why).map((d) => ({ key: d.key, name: d.name, own: d.own, from: "ai", replaces: d.replaces?.name ?? null, over: d.over }));
/** The other ones of the same name, asked for earlier: the newest one's answer is theirs too. */
export const olderOf = (p, waiting) => (asksList(p) ? (waiting ?? []).filter((x) => x.id !== p.id && asksList(x) && same(x.change.target?.key, p.change.target?.key)) : []);

const DAYS_SAID = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const showsOn = (every) => (every === 0 ? "It is in Build whenever you want it." : every === "day" || every == null ? "It shows on Today every morning." : `It shows on Today every ${DAYS_SAID[every]}.`);

/** Said when the list of that name is not the one their screen showed beside this, or when it showed none. */
export const LOOK_AGAIN = "Your list of that name was made or changed after this was shown to you, so nothing was done. This is how it is now. Look at it, then press again.";
export function answerDraft(inputs, p, yes, { at = null, over = null } = {}) {
  const d = draftOf(p, inputs), about = { proposal: p.id, action: p.change.action, kind: "list", key: d.name };
  const answer = (said) => ({ id: p.id, what: p.change.action, name: d.name, said, at, ...(d.older.length ? { older: d.older } : {}) });
  // taken out already, by an earlier yes that was cut short or by them: either press says so, and their AI is told it is out
  if (d.does === "drop" && !d.own) return { status: "kept", log: { what: "own_dropped", detail: { own: { name: d.name }, proposed_by: "assistant", proposal: p.id } }, answer: answer("yes"), said: `${d.name} is out already.` };
  // the no is kept for the list as it is (lib/said_no.js), but not where it could not have gone on: that one may be asked for again, put right
  if (!yes) return { status: "refused", refused: d.does === "keep" && !d.why ? d.own : null, log: { what: "proposal_refused", detail: { ...about, args: p.change.args ?? {}, who: "owner" } }, answer: answer("no"), said: `${d.does === "drop" ? `${d.name} stays on` : `${d.name} stays off`}. Your AI will see that you said no.` };
  if (d.why) return { say: d.why };
  if (over != null && over !== d.over) return { say: LOOK_AGAIN };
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
