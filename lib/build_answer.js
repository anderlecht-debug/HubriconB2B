/**
 * What Build's own buttons do (docs/build/BUILD.md): a piece of software turned on as it is tried, turned off and back, and a change asked in
 * the owner's words. Nothing of the list comes from the request but its name and what was moved on it (lib/knobs.js): it is worked out
 * again here from what is kept or ready.
 *
 *   buildAnswer(inputs, asked, ctx)   asked: { do, at, as, words, name, id }; ctx: { at, today, me, seat, people, proposals, drafts, map }
 *       "row" and "unrow" are the work on one row, and taking it back (lib/row_work.js)
 *       -> { say, status }  nothing is kept, or
 *          { own, setup, logs, said, open, draft }   what to keep: own and setup are the whole of each as it should now stand, or absent; draft: the
 *             AI's proposal it answers, or
 *          { as, heard } | { press, heard }          a sentence that moved something and kept nothing yet
 *   offOf(setup, name)       a list that was turned off and can be turned on again, or null
 *
 * Pure: no clock, no storage, no network.
 */
import { LOOK_AGAIN } from "./ai_draft.js";
import { keepVersion } from "./argo.js";
import { freeName, movedTo, nameAfter, nameClash, nameFollows } from "./list_name.js";
import { waitingOn } from "./built_page.js";
import { changeSaid } from "./change_said.js";
import { triesIn, triesOut, turned, knobsOf } from "./knobs.js";
import { lastDay } from "./last_day.js";
import { MAX_OWN, WEEKDAYS, namedLists, ownResult, sameList } from "./own.js";
import { dropOwn } from "./owner_yours.js";
import { mapShape, ontologyOf } from "./ontology.js";
import { mapFor } from "./owner_business.js";
import { keptKey } from "./own_propose.js";
import { rowAnswer } from "./row_work.js";
import { goesTo } from "./build_screen.js";
import { ruleAnswer } from "./rule_book.js";
import { picksOf } from "./work.js";
import { quoted } from "./worked_out.js";

const MAX_OFF = 10, MAX_ASKED = 50;
const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const objects = (xs) => (Array.isArray(xs) ? xs.filter((x) => x && typeof x === "object") : []);
const at = (name) => `#business?${new URLSearchParams({ build: name })}`;
const onToday = (every) => (every === 0 ? "It opens from Build." : `It's on Today, ${every == null || every === "day" ? "every morning" : `every ${WEEKDAYS[every]}`}.`);

export const offOf = (setup, name) => objects(setup?.turned_off).find((x) => same(x.own?.name, name)) ?? null;

/** The piece an address names: one kept, one turned off, one their AI drafted, or one ready. */
function found(inputs, name, { proposals, drafts }) {
  const kept = namedLists(inputs.own).find((o) => same(o.name, name));
  if (kept) return { own: kept, name: kept.name, kept };
  const off = offOf(inputs.setup, name);
  if (off) return { own: off.own, name: off.own.name, off };
  if (name.startsWith("ai:")) { const d = drafts().find((x) => x.key === name && x.does === "keep" && !x.why); return d ? { own: d.own, name: d.name, draft: d } : null; }
  const p = proposals(name).find((x) => same(x.name, name));
  return p ? { own: p.own, name: p.name, ready: p } : null;
}
const GONE = "That one isn't in Build any more.";

export function buildAnswer(inputs, asked, ctx) {
  const { at: stamp, me, seat, people } = ctx, setup = inputs?.setup ?? {}, map = mapShape(setup), name = String(asked?.at ?? asked?.name ?? "").slice(0, 120);
  if (asked?.do === "unask") {
    const list = objects(setup.changes_asked), gone = list.find((x) => x.id === asked.id);
    return gone ? { setup: { ...setup, changes_asked: list.filter((x) => x !== gone) }, logs: [{ what: "change_dropped", detail: { words: gone.words, list: gone.list } }], said: "Taken out." } : { say: "That one isn't here any more.", status: 404 };
  }
  if (asked?.do === "row" || asked?.do === "unrow") return rowAnswer(inputs, asked, { day: ctx.today, at: stamp, seat, me, ont: mapFor(ontologyOf(inputs), seat) });
  if (asked?.do === "off") {
    const r = dropOwn(inputs.own ?? [], name);
    if (r.say) return { say: r.say, status: 404 };
    return { own: r.list, setup: { ...setup, turned_off: [{ own: r.gone, at: stamp }, ...objects(setup.turned_off).filter((x) => !same(x.own?.name, r.gone.name))].slice(0, MAX_OFF) }, logs: [{ what: "own_dropped", detail: { own: r.gone } }], open: at(r.gone.name), said: `${quoted(r.gone)} is off. It no longer shows on Today.` };
  }
  const it = found(inputs, name, ctx);
  if (!it) return { say: GONE, status: 404 };
  const picks = picksOf(it.own, inputs, { me, people }), rule = it.kept ? goesTo(setup, it.kept) : null, mine = picks[0]?.id ?? null, now = rule?.do.who ?? mine;
  const as = triesIn(typeof asked.as === "string" ? asked.as : JSON.stringify(asked.as ?? {})), t = turned(it.own, as, { inputs, picks, who: now });

  if (asked?.do === "say") {
    const words = String(asked.words ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
    if (words.length < 2) return { say: "Say what to change.", status: 422 };
    const own = t.say ? it.own : t.own, r = changeSaid(words, { own, as: t.say ? {} : as, knobs: knobsOf(own, { inputs, picks, who: t.who ?? now }), inputs, picks });
    if (r.press) return r;
    if (r.as) { const n = turned(it.own, r.as, { inputs, picks, who: now }); if (!n.say) return { as: JSON.parse(triesOut(r.as) || "{}"), heard: r.heard, ...(r.missed ? { missed: r.missed } : {}) }; r.why = n.say; }
    const id = `c${1 + Math.max(0, ...objects(setup.changes_asked).map((x) => Number(String(x.id).slice(1)) || 0))}`;
    return { setup: { ...setup, changes_asked: [...objects(setup.changes_asked), { id, list: it.name, words, ...(r.why ? { why: r.why } : {}), at: stamp }].slice(-MAX_ASKED) }, logs: [{ what: "change_asked", detail: { list: it.name, words } }], heard: "" };
  }
  // a name they gave it that still says the old number, changed on their press (lib/list_name.js)
  if (asked?.do === "rename") {
    const c = it.kept ? nameClash(it.kept, inputs) : null;
    if (!c) return { say: "Its name is right as it is.", status: 422 };
    const to = freeName(c.to, namedLists(inputs.own).filter((o) => o !== it.kept)), kept = { ...it.kept, name: to };
    return { own: inputs.own.map((o) => (o === it.kept ? kept : o)), setup: movedTo(setup, it.name, to), logs: [{ what: "own_shaped", detail: { was: it.name, own: { ...kept, versions: undefined } } }], open: at(to), said: `It's called ${to} now.` };
  }
  if (asked?.do !== "on") return { say: "Not here.", status: 400 };
  if (t.say) return { say: t.say, status: 422 };
  const next = { ...t.own, name: it.name, ...(it.own.asked ? { asked: it.own.asked } : {}) }, unmoved = sameList(next, it.own) && (next.every ?? "day") === (it.own.every ?? "day");
  let own = inputs.own ?? [], logs = [], kept = it.kept, base = setup, renamed = null, clash = null;
  if (it.kept) {
    if (!unmoved) { const r = keepVersion(own, next, stamp); const n = nameFollows({ list: r.list, kept: r.kept, was: it.own, setup, inputs }); own = n.list; kept = n.kept; base = n.setup; renamed = n.renamed; clash = n.clash; logs.push({ what: "own_shaped", detail: { was: it.name, own: { ...r.kept, versions: undefined } } }); }
  } else {
    if (own.length >= MAX_OWN && !it.draft?.replaces) return { say: `Build holds ${MAX_OWN} at most. Turn one off, then turn this one on.`, status: 409 };
    // their AI's new version of one they have, changed first: judged beside the one their screen showed, and that one is kept
    if (it.draft && asked.over != null && asked.over !== it.draft.over) return { say: LOOK_AGAIN, status: 409 };
    const takes = Boolean(it.draft?.replaces);
    if (!takes && namedLists(own).some((o) => same(o.name, it.name))) return { open: at(it.name), said: `${quoted({ ...it.own, name: it.name })} is on already.` };
    const key = it.off ? it.off.own.proposed : it.draft ? it.draft.key : keptKey(it.ready.key), first = it.off ? { ...it.off.own } : { ...it.own, ...(key ? { proposed: key } : {}), made_at: stamp };
    kept = unmoved || !it.off ? { ...first, ...(unmoved ? {} : next), ...(key ? { proposed: key } : {}), made_at: first.made_at ?? stamp } : keepVersion([first], next, stamp).kept;
    if (takes) { const r = keepVersion(own, kept, stamp); own = r.list; kept = r.kept; }
    else if (!unmoved) { const n = nameFollows({ list: [...own, kept], kept, was: it.own, setup, inputs }); own = n.list; kept = n.kept; clash = n.clash; } else own = [...own, kept];
    logs.push({ what: "own_kept", detail: { own: { ...kept, versions: undefined } } });
  }
  let after = it.off ? { ...base, turned_off: objects(base.turned_off).filter((x) => x !== it.off) } : base;
  const who = t.who ?? now;
  if (who !== now) {
    // who gets it is a rule of theirs, like any other: the one there is stands down, and it goes to somebody new
    if (rule) after = { ...after, rules: objects(after.rules).map((r) => (r.id === rule.id ? { ...r, on: false } : r)) };
    if (who !== mine) {
      const r = ruleAnswer({ ...inputs, own, setup: after }, { do: "keep", form: { about: `l:${kept.name}`, what: "give", who, now: true } }, { at: stamp, today: ctx.today, me, seat, people });
      if (r.say) return { say: r.say, status: 422 };
      after = r.setup; own = r.own ?? own; logs = [...logs, ...r.logs];
    }
  }
  if (!logs.length && after === setup) return { open: at(kept.name), said: `${quoted(kept)} is on already.` };
  const named = picks.find((p) => p.id === who), day = lastDay(inputs.rows, inputs.today), waits = !it.kept && day ? waitingOn(ownResult(kept, inputs, day).needs) : null;
  return { ...(own !== inputs.own ? { own } : {}), ...(after !== setup ? { setup: after } : {}), logs, open: at(kept.name), ...(it.draft ? { draft: it.draft.id, name: kept.name, moved: !unmoved } : {}),
    said: `${it.kept ? renamed ? `It's called ${renamed} now. The version before is kept.` : `${quoted(kept)} is changed. The version before is kept.${clash ? " Its name still says what it was." : ""}` : `${quoted(kept)} is on. ${waits ? `It's waiting on ${waits.on}.` : onToday(kept.every)}`}${who !== now && named ? (who === mine ? " It's yours now." : ` It goes to ${named.name}.`) : ""}` };
}
