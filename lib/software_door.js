/**
 * The door a piece of software answers at (POST /api/owner { software }): a draft looked at and tried, turned on, worked in, changed, taken
 * out and put back (docs/build/SOFTWARE.md). Each press is one save of the business's setup, kept only on the setup it was worked out from,
 * so what somebody else saved a moment before is never written over.
 *
 *   softwareDoor({ store, clientId, read, body, seat, me, at, day, people })   -> { status, body }
 *   newAppHref({ words, gap }), appHref(id)
 */
import { ontologyOf } from "./ontology.js";
import { mayChange, NOT_YOURS_HERE, softwareAnswer, tryDraft } from "./software.js";
import { changeCard, draftPage, pasteCard, softwarePage, viewOf } from "./software_page.js";

const LATER = "That didn't go through. Try again in a minute.";
export const appHref = (id) => `#business?app=${encodeURIComponent(id)}`;
export const newAppHref = ({ words, gap = null }) => `#business?app=new&words=${encodeURIComponent(words)}${gap ? `&gap=${encodeURIComponent(gap)}` : ""}`;

/** app=… in an address of the map: one that is on, or a draft by the words it was asked for in. */
export function appParams(sp) {
  const id = sp.get("app");
  if (!id || !/^[a-z0-9-]{1,60}$/.test(id)) return {};
  return { app: { id, view: viewOf(sp), ...(id === "new" ? { words: (sp.get("words") ?? "").slice(0, 300), gap: /^[\w-]{1,40}$/.test(sp.get("gap") ?? "") ? sp.get("gap") : null } : {}) } };
}
/** The screen at that address. */
export function appScreen(inputs, app, { seat, today, at = `${today}T12:00:00Z`, me }) {
  if (app.id !== "new") return softwarePage(inputs, app, { seat, today, me });
  const r = lookAt(inputs, { words: app.words }, { seat, today, at, me, view: app.view });
  return r.html ?? `<section class="ob" data-room-body="business"><p class="ws-empty">${r.say.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p></section>`;
}

/** A draft as asked for now: its answers, its changes and every press on it, worked out again from the start. */
function lookAt(inputs, asked, { seat, today, at, me, view }) {
  if (!mayChange(seat)) return { say: NOT_YOURS_HERE };
  const got = softwareAnswer(inputs, { ...asked, do: "look" }, { at, day: today, seat, me });
  if (got.say) return got;
  const spec = got.spec, before = Array.isArray(asked.changes) ? asked.changes.length : 0, tried = tryDraft(inputs, spec, asked.presses, { at, day: today, me });
  if (tried.say) return tried;
  // a press or a change it could not take is said, and the browser lets it go
  const no = before && spec.changed?.at(-1)?.say ? { refused: "change", said: spec.changed.at(-1).say } : tried.last?.say && !(tried.made === false && /isn't here any more/.test(tried.last.say)) ? { refused: "press", said: tried.last.say, ...(tried.last.field ? { field: tried.last.field } : {}), ...(tried.last.line != null ? { line: tried.last.line } : {}) } : {};
  const shown = tried.last?.key && view.add ? { ...view, add: false, key: tried.last.key } : tried.last?.key && !view.place ? { ...view, key: tried.last.key } : view;
  const said = no.said ?? (asked.last === "changes" ? spec.changed?.at(-1)?.does?.join(" ") : null) ?? tried.last?.said ?? spec.changed?.at(-1)?.does?.join(" ") ?? "";
  return { ...no, said, made: tried.made, words: spec.words, does: spec.changed ?? [], html: draftPage(tried, spec, { seat, today, view: shown, me, hosted: asked.hosted === true }), name: spec.name, asks: spec.asks, cannot: spec.cannot.map(({ what, does }) => ({ what, does })), parts: { kinds: spec.kinds.map((k) => ({ id: k.id, name: k.def.many, new: k.new })), screens: spec.screens.map(({ id, name }) => ({ id, name })), needs: spec.needs.map((n) => n.name) } };
}

export async function softwareDoor({ store, clientId, read, body: asked, seat, me, at, day, people = [] }) {
  const stamp = at.toISOString(), view = viewOf(new URLSearchParams(typeof asked.view === "string" ? asked.view.slice(0, 1500) : ""));
  for (let tries = 0; tries < 4; tries++) {
    const { inputs } = await read();
    if (asked.do === "look") { const r = lookAt(inputs, asked, { seat, today: day, at: stamp, me, view }); return { status: r.html ? 200 : 422, body: r }; }
    const r = softwareAnswer(inputs, asked, { at: stamp, day, seat, me, people });
    if (r.look) return { status: 200, body: { card: changeCard(r.look.does), said: "" } };
    if (r.paste) { const spec = inputs.setup.apps.find((a) => a.id === r.id).spec; return { status: 200, body: { card: pasteCard(r.paste, spec, ontologyOf(inputs), day), said: "" } }; }
    if (r.say && !r.setup) return { status: r.stale ? 409 : 422, body: { say: r.say, ...(r.field ? { field: r.field } : {}), ...(r.line != null ? { line: r.line } : {}), ...(r.id ? { open: appHref(r.id) } : {}), ...(r.stale && asked.id ? { html: softwarePage(inputs, { id: asked.id, view }, { seat, today: day, me }) } : {}) } };
    if (!(await store.swapInput(clientId, "setup", { rows: r.setup, at: stamp, was: inputs.setupAt }))) continue;
    if (r.log) await store.log({ client_id: clientId, at: stamp, trigger: "owner", what: r.log.what, detail: r.log.detail });
    // something it can't be changed to is kept as asked for, and said
    if (r.say) return { status: 422, body: { say: r.say } };
    const after = (await read()).inputs, key = r.of && r.of === after.setup.apps?.find((a) => a.id === r.id)?.spec.of ? r.key : null;
    const next = asked.do === "gone" ? { ...view, key: null, place: null } : asked.do === "add" && key ? { ...view, add: false, key } : asked.do === "set" && key && !view.place ? { ...view, key } : view;
    const open = asked.do === "on" || asked.do === "back" ? appHref(r.id) : asked.do === "off" ? "#business?build=software" : null;
    return { status: 200, body: { said: r.said, undo: r.undo ?? null, ...(open ? { open } : {}), ...(asked.do === "off" ? {} : { html: softwarePage(after, { id: r.id, view: next }, { seat, today: day, me }), view: next }) } };
  }
  return { status: 409, body: { say: LATER } };
}
