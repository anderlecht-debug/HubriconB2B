/**
 * The door a piece of software answers at (POST /api/owner { software }): a draft looked at and tried, turned on, worked in, changed, taken
 * out and put back (docs/build/SOFTWARE.md). Each press is one save of the business's setup, kept only on the setup it was worked out from,
 * so what somebody else saved a moment before is never written over.
 *
 *   softwareDoor({ store, clientId, read, body, seat, me, at, day, people })   -> { status, body }
 *   newAppHref({ words, gap }), appHref(id)
 */
import { ontologyOf } from "./ontology.js";
import { appOf as kept, mayChange, NOT_YOURS_HERE, softwareAnswer, tryDraft } from "./software.js";
import { softStage } from "./build_soft.js";
import { lastDay } from "./last_day.js";
import { businessHref, mapFor } from "./owner_business.js";
import { checkOf } from "./covers.js";
import { checkScreen } from "./build_stage.js";
import { ours } from "./owner_gaps.js";
import { tookOf } from "./took.js";
import { changeCard, draftPage, pasteCard, softwarePage, viewOf } from "./software_page.js";

const LATER = "That didn't go through. Try again in a minute.";
/** What it stands on, for whoever may change it. */
const standing = (inputs, seat) => (mayChange(seat) ? { inputs, ont: mapFor(ontologyOf(inputs), seat), asOf: lastDay(inputs.rows, inputs.today), href: businessHref } : null);
/** One that is on, on its own screen in Build with the talk folded away (lib/build_soft.js); one that isn't there says so. */
function pageOf(inputs, { id, view = {} }, { seat, today, said = "", me = null }) {
  const app = kept(inputs?.setup, id), html = softwarePage(inputs, { id, view }, { seat, today, said, me, hosted: true });
  return app && html.startsWith("<div") ? softStage({ spec: app.spec, app, html, view, said, seat, rows: (inputs.setup.entered?.[app.spec.of] ?? []).length, on: standing(inputs, seat) }) : html;
}
export const appHref = (id) => `#business?app=${encodeURIComponent(id)}`;
export const newAppHref = ({ words, gap = null }) => `#business?app=new&words=${encodeURIComponent(words)}${gap ? `&gap=${encodeURIComponent(gap)}` : ""}`;

/** Where words that ask for a whole piece of software open: the one turned on from them, else its draft. null for any other gap. */
export const softAt = (gap, setup) => { const on = (setup?.apps ?? []).find((a) => a.spec?.words === gap.words); return on ? appHref(on.id) : gap.software ? newAppHref({ words: gap.words, gap: gap.id }) : null; };

/** app=… in an address of the map: one that is on, or a draft by the words it was asked for in. */
export function appParams(sp) {
  const id = sp.get("app");
  if (!id || !/^[a-z0-9-]{1,60}$/.test(id)) return {};
  return { app: { id, view: viewOf(sp), ...(id === "new" ? { words: (sp.get("words") ?? "").slice(0, 300), gap: /^[\w-]{1,40}$/.test(sp.get("gap") ?? "") ? sp.get("gap") : null } : {}) } };
}
/** The screen at that address. */
export function appScreen(inputs, app, { seat, today, at = `${today}T12:00:00Z`, me }) {
  if (app.id !== "new") return pageOf(inputs, app, { seat, today, me });
  const r = lookAt(inputs, { words: app.words, gap: app.gap }, { seat, today, at, me, view: app.view });
  return r.html ?? `<section class="ob" data-room-body="business"><p class="ws-empty">${r.say.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p></section>`;
}

/** Asked for in words they typed, and not pressed yet: what it is, held up beside them (lib/covers.js), in place of the draft. */
function heldUp(inputs, asked, spec, seat) {
  const gap = (inputs.setup?.gaps ?? []).find((g) => g?.id === asked.gap && g.words === asked.words), key = `s:${gap?.id}`;
  if (!gap || inputs.setup.opened?.[key] || ours(gap.words)) return null;
  const { stop: _s, ...c } = checkOf(gap.words, { spec });
  return checkScreen({ id: gap.id, words: gap.words, guess: spec.sure < 0.6, check: { key, name: spec.name, soft: true, ...c } }, { also: tookOf(gap, { name: spec.name, inputs, asOf: lastDay(inputs.rows, inputs.today) }).also, door: seat?.role === "owner" });
}
/** The sentence a draft was asked for in, answered: what else it asked for and the closest others. null once it is taken out. */
function heardFrom(inputs, id, spec) {
  const gap = (inputs.setup?.gaps ?? []).find((g) => g?.id === id && g.words === spec.words);
  const left = checkOf(spec.words, { spec, trusted: ours(spec.words) }).left;   // after what they changed, so a part put in is no longer missing
  return gap ? { ...tookOf(gap, { name: spec.name, inputs, asOf: lastDay(inputs.rows, inputs.today) }), left } : left.length ? { left } : null;
}

/** A draft as asked for now: its answers, its changes and every press on it, worked out again from the start. */
function lookAt(inputs, asked, { seat, today, at, me, view }) {
  if (!mayChange(seat)) return { say: NOT_YOURS_HERE };
  const got = softwareAnswer(inputs, { ...asked, do: "look" }, { at, day: today, seat, me });
  if (got.say) return got;
  const held = heldUp(inputs, asked, got.spec, seat);
  if (held) return { html: held, name: got.spec.name, words: got.spec.words, said: "" };
  const spec = got.spec, before = Array.isArray(asked.changes) ? asked.changes.length : 0, tried = tryDraft(inputs, spec, asked.presses, { at, day: today, me });
  if (tried.say) return tried;
  // a press or a change it could not take is said, and the browser lets it go
  const no = before && spec.changed?.at(-1)?.say ? { refused: "change", said: spec.changed.at(-1).say } : tried.last?.say && !(tried.made === false && /isn't here any more/.test(tried.last.say)) ? { refused: "press", said: tried.last.say, ...(tried.last.field ? { field: tried.last.field } : {}), ...(tried.last.line != null ? { line: tried.last.line } : {}) } : {};
  const shown = tried.last?.key && view.add ? { ...view, add: false, key: tried.last.key } : tried.last?.key && !view.place ? { ...view, key: tried.last.key } : view;
  const said = no.said ?? (asked.last === "changes" ? spec.changed?.at(-1)?.does?.join(" ") : null) ?? tried.last?.said ?? spec.changed?.at(-1)?.does?.join(" ") ?? "";
  return { ...no, said, made: tried.made, words: spec.words, does: spec.changed ?? [], html: softStage({ spec, html: draftPage(tried, spec, { seat, today, view: shown, me, hosted: true }), view: shown, made: tried.made, seat, on: standing(tried.inputs, seat), took: heardFrom(inputs, asked.gap, spec) }), name: spec.name, asks: spec.asks, cannot: spec.cannot.map(({ what, does }) => ({ what, does })), parts: { kinds: spec.kinds.map((k) => ({ id: k.id, name: k.def.many, new: k.new })), screens: spec.screens.map(({ id, name }) => ({ id, name })), needs: spec.needs.map((n) => n.name) } };
}

export async function softwareDoor({ store, clientId, read, body: asked, seat, me, at, day, people = [] }) {
  const stamp = at.toISOString(), view = viewOf(new URLSearchParams(typeof asked.view === "string" ? asked.view.slice(0, 1500) : ""));
  for (let tries = 0; tries < 4; tries++) {
    const { inputs } = await read();
    if (asked.do === "look") { const r = lookAt(inputs, asked, { seat, today: day, at: stamp, me, view }); return { status: r.html ? 200 : 422, body: r }; }
    const r = softwareAnswer(inputs, asked, { at: stamp, day, seat, me, people });
    if (r.look) return { status: 200, body: { card: changeCard(r.look.does), said: "" } };
    if (r.paste) { const spec = inputs.setup.apps.find((a) => a.id === r.id).spec; return { status: 200, body: { card: pasteCard(r.paste, spec, ontologyOf(inputs), day), said: "" } }; }
    if (r.say && !r.setup) return { status: r.stale ? 409 : 422, body: { say: r.say, ...(r.field ? { field: r.field } : {}), ...(r.line != null ? { line: r.line } : {}), ...(r.id ? { open: appHref(r.id) } : {}), ...(r.stale && asked.id ? { html: pageOf(inputs, { id: asked.id, view }, { seat, today: day, me }) } : {}) } };
    if (!(await store.swapInput(clientId, "setup", { rows: r.setup, at: stamp, was: inputs.setupAt, ...(r.undo ? { undo: r.undo } : {}) }))) continue;
    if (r.log) await store.log({ client_id: clientId, at: stamp, trigger: "owner", what: r.log.what, detail: r.log.detail });
    // something it can't be changed to is kept as asked for, and said
    if (r.say) return { status: 422, body: { say: r.say } };
    const after = (await read()).inputs, key = r.of && r.of === after.setup.apps?.find((a) => a.id === r.id)?.spec.of ? r.key : null;
    const next = asked.do === "gone" ? { ...view, key: null, place: null } : asked.do === "add" && key ? { ...view, add: false, key } : asked.do === "set" && key && !view.place ? { ...view, key } : view;
    const open = asked.do === "on" || asked.do === "back" ? appHref(r.id) : asked.do === "off" ? "#business?build=software" : null;
    return { status: 200, body: { said: r.said, undo: r.undo ?? null, ...(open ? { open } : {}), ...(asked.do === "off" ? {} : { html: pageOf(after, { id: r.id, view: next }, { seat, today: day, me }), view: next }) } };
  }
  return { status: 409, body: { say: LATER } };
}
