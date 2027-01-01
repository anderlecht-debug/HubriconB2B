/**
 * The boards and calendars every business has without asking (docs/build/ONTOLOGY.md, "A board and a calendar"): from a
 * kind's page, its things by any property that is one of a list or yes/no, and on a calendar by any day. It is so for
 * each kind of the business's own (its machines by state, its permits by the day they run out), and for the jobs and
 * quotes logged in Hubris. Each is a tool like any other (lib/tool.js), checked and cut by the same rules, so one the
 * owner keeps is a list in Hubris and on Today.
 *
 *   viewParams(sp)                       { view, by, at, span } of an address
 *   viewsOf(ont, kind)                   the views of a kind this person may open: [{ view, by, name }]
 *   viewTool(ont, kind, { view, by }, seat, inputs)   one of them as a tool, as this person may see it, or null
 *   viewProposals(inputs)                every one as a list ready to keep (lib/own_propose.js keepProposal), by its key
 *   viewKey(kind, { view, by })          that key
 *   viewAsked(words, inputs)             the one the owner's words ask for, as lib/own_kind_lists.js ownKindList says a
 *                                        list: { of, raw, why, sure }, or null where they do not ask for one plainly
 *
 * Pure: no clock, no storage, no network.
 */
import { cutTool } from "./access_lists.js";
import { mapShape } from "./ontology.js";
import { readOwn } from "./own.js";
import { fold } from "./own_intents.js";
import { at, root, roots, split } from "./own_kind_lists.js";
import { SPANS, checkTool, propSaid } from "./tool.js";

/** What is logged in Hubris and is not a kind of the business's own; its name says who it is for already. A finished job is on its board, not on the calendar of what is due. */
const LOGGED = {
  job: [{ view: "board", by: "status", show: ["due", "qty", "price_usd"], sort: [{ by: "due" }] }, { view: "calendar", by: "due", called: "due date", show: ["qty"], where: [{ property: "status", op: "=", value: "open" }] }],
  quote: [{ view: "board", by: "status", show: ["date", "total_usd"], sort: [{ by: "date", dir: "desc" }], measure: { op: "sum", property: "total_usd" } }],
};
/** What a view is by, in words. */
const bySaid = (v) => v.called ?? propSaid(v.by);
/** Properties on a card: enough to know the thing by, short of what fills a phone. */
const ON_CARD = 3;

export function viewParams(sp) {
  const view = sp.get("view"), by = sp.get("by") ?? "", turned = turnParams(sp);
  return ["board", "calendar"].includes(view) && /^[a-z][a-z0-9_]{0,39}$/.test(by) ? { view, by, ...turned } : turned;
}
/** Where a calendar is turned to. */
export function turnParams(sp) {
  const at = sp.get("at") ?? "", span = sp.get("span");
  return { ...(/^(?:19|20|21)\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/.test(at) ? { at } : {}), ...(SPANS.includes(span) ? { span } : {}) };
}

/** Each view of a kind, whoever asks: shape is the business's map, its things or its shape alone. */
function every(shape, kind) {
  const def = shape.kinds[kind];
  if (!def.own) return Object.hasOwn(LOGGED, kind) ? LOGGED[kind] : [];
  const fields = Object.entries(def.fields).filter(([p]) => p !== def.keyProp), listed = ([p, f]) => Boolean(def.choices?.[p]) || f.type === "yes/no";
  const card = (by) => fields.map(([p]) => p).filter((p) => p !== by).slice(0, ON_CARD);
  return [...fields.filter(listed).map(([by]) => ({ view: "board", by, show: card(by) })), ...fields.filter(([, f]) => f.type === "date").map(([by]) => ({ view: "calendar", by, show: card(by) }))];
}
const named = (v) => ({ view: v.view, by: v.by, name: `${v.view === "board" ? "Board" : "Calendar"} by ${bySaid(v)}` });
export const viewsOf = (ont, kind) => every(ont, kind).filter((v) => !ont.hides?.(kind) && !ont.hides?.(kind, v.by)).map(named);

function toolFor(shape, kind, { view, by }) {
  const v = every(shape, kind).find((x) => x.view === view && x.by === by);
  if (!v) return null;
  const { plural } = shape.kinds[kind];
  const block = view === "board" ? { id: "board", block: "board", by, show: v.show, ...(v.sort ? { sort: v.sort } : {}), ...(v.measure ? { measure: v.measure } : {}) } : { id: "calendar", block: "calendar", date: by, show: v.show };
  return checkTool({ name: `${plural.slice(0, 56 - bySaid(v).length).trim()} by ${bySaid(v)}`, of: kind, where: v.where ?? [], blocks: [block] }, shape).tool ?? null;
}
export function viewTool(ont, kind, asked, seat, inputs = null) {
  const tool = toolFor(ont, kind, asked);
  return tool && cutTool(tool, ont, seat, inputs, { own: false });
}

export const viewKey = (kind, { view, by }) => `view:${view}:${kind}:${by}`;
export function viewProposals(inputs) {
  const map = mapShape(inputs.setup);
  return Object.keys(map.kinds).flatMap((kind) => every(map, kind).map((v) => {
    const tool = toolFor(map, kind, v), many = map.kinds[kind].plural.toLowerCase();
    const r = tool && readOwn({ name: tool.name, asked: `Show me my ${many} by ${bySaid(v)}${v.view === "calendar" ? " on a calendar" : ""}.`, tool, every: "day" }, { rows: inputs.rows ?? [], map });
    return r?.own ? { key: viewKey(kind, v), name: r.own.name, own: r.own, when: "every morning" } : null;
  })).filter(Boolean);
}

// ── a view asked for in the owner's own words ──
/** "on a board", "a board of my machines". The word before it stays: "on a circuit board" is no view, "on a status board" says which. */
const BOARD = /\b(?:on|onto|in|into|as) (?:a|an|one|the) (?:\w+ )?board\b|\bboard (?:of|for|by|with)\b/;
const ON_CALENDAR = /\b(?:on|onto|in|into|as) (?:a|the) (?:\w+ )?calendar\b/;
/** Stands where the word for the view stood; fold leaves none of these in a sentence. */
const VIEW = "*";
/** What says no more than "show me". A word that is not here, nor the kind or the property, is something the view would leave out. */
const SAYS_SHOW = new Set("a an the my our all every each of by on onto in into as for to with me us i we i'd we'd want need would like love can could you please hubris show see put make build give get lay view page just hey ok so it its it's them they their group grouped sort sorted split organize organized arrange arranged display track column columns".split(" "));
/** What a shop calls how far along a thing is. One of these finds the property named by another. */
const STAGE = new Set("status state stage phase step condition".split(" ").map(root));
/** In a day's name, but never what the day is about: "next_service" is about service. */
const NOT_ABOUT = new Set("next last date day on at by is until of due".split(" ").map(root));
const AHEAD = /next|due|expir|until|renew|use_by|best_by/;
/** "we put our jobs on a board" tells what they do today; "can we put", "so I can see" and "I want" ask. */
const TELLS = /(?<!\b(?:can|could|let) )\b(?:i|we) (?!(?:just )?(?:want|need|would|could|can)\b)/;
/** Their own calendar is the one on their phone or their wall, not a page of Hubris. */
const THEIR_OWN = /\b(?:on|onto|in|into|to) (?:my|our) calendar\b/;
const outAsExpires = (s) => s.replace(/\b(?:runs?|running) out\b/g, "expires");

/** The one kind the words name that has a view of this sort: { kind, i, n }, or null for none or two. */
function kindIn(said, kinds, having) {
  const found = [];
  for (const kind of having) {
    const names = [roots(kinds[kind].name), roots(kinds[kind].plural)], last = names[0].at(-1);
    // "machines" for sewing machines, where no other kind ends on the word: a shop's jobs beside its countertop jobs are not told apart
    const alone = Object.values(kinds).filter((k) => roots(k.name).at(-1) === last).length === 1;
    const run = names.find((r) => at(said, r) >= 0 && (kinds[kind].own || alone)) ?? (alone && said.includes(last) ? [last] : null);
    if (run) found.push({ kind, i: at(said, run), n: run.length });
  }
  const whole = found.filter((a) => !found.some((b) => b.n > a.n && a.i >= b.i && a.i < b.i + b.n));
  return whole.length === 1 ? whole[0] : null;
}

/** The view the words name by its property, the only one there could be, or null. `words`: the roots that name it. */
function viewIn(said, def, views) {
  const own = new Set([...roots(def.name), ...roots(def.plural)]);
  const list = views.map((v) => {
    const all = roots(outAsExpires(`${v.by.replace(/_/g, " ")} ${v.called ?? ""}`)), about = all.filter((r) => !own.has(r) && !NOT_ABOUT.has(r)), words = new Set(all);
    const named = (about.length ? about : all).some((r) => said.includes(r));
    return { v, words, named, score: named ? [...words].filter((r) => said.includes(r)).length : 0, unsaid: [...words].filter((r) => !said.includes(r)).length };
  });
  const by = list.filter((x) => x.named).sort((a, b) => b.score - a.score || a.unsaid - b.unsaid);
  if (by.length) return by[1] && by[1].score === by[0].score && by[1].unsaid === by[0].unsaid ? null : by[0];
  if (said.some((r) => STAGE.has(r))) { const far = list.filter((x) => [...x.words].some((r) => STAGE.has(r))); return far.length === 1 ? { ...far[0], named: true, words: new Set([...far[0].words, ...STAGE]) } : null; }
  const listed = views.length === 1 ? list : list.filter((x) => def.choices?.[x.v.by]);
  return listed.length === 1 ? listed[0] : null;
}

/**
 * "Put my machines on a board by state", "show my permits on a calendar": the very list the kind's page offers. Every
 * word is the view, the kind, the property or a way of saying show me; with any other ("late", a customer's name, a
 * number) it is null, since a board of every machine is not the board of the late ones, and the rest of the ear answers.
 */
export function viewAsked(words, inputs) {
  let t = outAsExpires(fold(words)).replace(/\b(set|put|lay)((?: me| us)?) (?:up|out)\b/g, "put$2");
  const kanban = /\bkanban\b/.test(t), calendar = /\bcalendar\b/.test(t), on = ON_CALENDAR.test(t);
  t = t.replace(/\bkanban(?: board)?\b/g, VIEW);
  const board = kanban || BOARD.test(t);
  if (board === calendar || TELLS.test(t) || THEIR_OWN.test(t)) return null;
  t = calendar ? t.replace(/\bcalendar\b/, VIEW) : t.replace(BOARD, (m) => m.replace(/\bboard\b/, VIEW));
  const w = t.split(/[ /]+/).filter(Boolean), said = w.map(root), view = board ? "board" : "calendar";
  const { kinds } = mapShape(inputs?.setup), viewsIn = (kind) => every({ kinds }, kind).filter((v) => v.view === view);
  const k = kindIn(said, kinds, Object.keys(kinds).filter((kind) => viewsIn(kind).length));
  if (!k) return null;
  const def = kinds[k.kind], x = viewIn(said, def, viewsIn(k.kind)), end = k.i + k.n;
  // "my calendar jobs" are some of the jobs
  if (!x || w[k.i - 1] === VIEW) return null;
  // "put this job on the board" is one job; "every job", "a job board" and "by job status" are all of them
  const one = w[end - 1] === split(def.name).at(-1) && w[end - 1] !== split(def.plural).at(-1);
  if (one && !/^(?:every|each|all)$/.test(w[k.i - 1] ?? "") && w[end] !== VIEW && !x.words.has(said[end])) return null;
  // where boards or calendars are what they make or sell, only a sentence that cannot mean those
  const sold = new RegExp(`\\b${view}s?\\b`, "i");
  if (!(board ? kanban || x.named : on) && (Object.values(kinds).some((d) => sold.test(d.name)) || (inputs.rows ?? []).some((r) => sold.test(r.what ?? "")))) return null;
  const when = calendar && w.includes("when");
  const plain = (r, i) => r === VIEW || SAYS_SHOW.has(w[i]) || (i >= k.i && i < end) || x.words.has(r) || (r === said[end - 1]) || (calendar && (/^(?:when|dates?)$/.test(w[i]) || (w[i] === "day" && w[i - 1] === "the"))) || (when && /^(?:is|are)$/.test(w[i])) || (calendar && w[i] === "due" && AHEAD.test(x.v.by));
  if (!said.every(plain)) return null;
  const p = viewProposals(inputs).find((o) => o.key === viewKey(k.kind, x.v));
  if (!p) return null;
  const { name, tool, every: often } = p.own, many = def.plural.toLowerCase();
  return { of: k.kind, raw: { name, tool, every: often }, why: `Your ${many} on a ${view} by ${bySaid(x.v)}, the same one the page of your ${many} opens.`, sure: 0.95 };
}
