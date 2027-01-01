/**
 * The door a piece of software answers at (POST /api/owner { software }): one that is on is worked in, changed, taken
 * out and put back (docs/build/SOFTWARE.md). Each press is one save of the business's setup, kept only on the setup it was worked out from,
 * so what somebody else saved a moment before is never written over.
 *
 *   softwareDoor({ store, clientId, read, body, seat, me, at, day, people })   -> { status, body }
 *   appHref(id)
 */
import { ontologyOf } from "./ontology.js";
import { appOf as kept, mayChange, softwareAnswer } from "./software.js";
import { softStage } from "./build_soft.js";
import { lastDay } from "./last_day.js";
import { businessHref, mapFor } from "./owner_business.js";
import { changeCard, pasteCard, softwarePage, viewOf } from "./software_page.js";

const LATER = "That didn't go through. Try again in a minute.";
/** What it stands on, for whoever may change it. */
const standing = (inputs, seat) => (mayChange(seat) ? { inputs, ont: mapFor(ontologyOf(inputs), seat), asOf: lastDay(inputs.rows, inputs.today), href: businessHref } : null);
/** One that is on, on its own screen in Hubris with the talk folded away (lib/build_soft.js); one that isn't there says so. */
function pageOf(inputs, { id, view = {} }, { seat, today, said = "", me = null }) {
  const app = kept(inputs?.setup, id), html = softwarePage(inputs, { id, view }, { seat, today, said, me, hosted: true });
  return app && html.startsWith("<div") ? softStage({ spec: app.spec, app, html, view, said, seat, rows: (inputs.setup.entered?.[app.spec.of] ?? []).length, on: standing(inputs, seat) }) : html;
}
export const appHref = (id) => `#business?app=${encodeURIComponent(id)}`;
/** app=… in an address of the map: one that is on. */
export function appParams(sp) {
  const id = sp.get("app");
  if (!id || !/^[a-z0-9-]{1,60}$/.test(id)) return {};
  return { app: { id, view: viewOf(sp) } };
}
/** The screen at that address. */
export function appScreen(inputs, app, { seat, today, me }) {
  if (app.id !== "new") return pageOf(inputs, app, { seat, today, me });
  return `<section class="ob" data-room-body="business"><p class="ws-empty">${SAY_IT} <a href="#built">Open Hubris</a></p></section>`;
}

/** Nothing new starts from words here: the owner's own LLM builds it (lib/built_page.js giveClaude). */
export const SAY_IT = "New software starts in Hubris: say what you need there and your own LLM builds it.";

export async function softwareDoor({ store, clientId, read, body: asked, seat, me, at, day, people = [] }) {
  if (asked.do === "look" || asked.do === "on") return { status: 422, body: { say: SAY_IT } };
  const stamp = at.toISOString(), view = viewOf(new URLSearchParams(typeof asked.view === "string" ? asked.view.slice(0, 1500) : ""));
  for (let tries = 0; tries < 4; tries++) {
    const { inputs } = await read();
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
    const open = asked.do === "back" ? appHref(r.id) : asked.do === "off" ? "#business?build=software" : null;
    return { status: 200, body: { said: r.said, undo: r.undo ?? null, ...(open ? { open } : {}), ...(asked.do === "off" ? {} : { html: pageOf(after, { id: r.id, view: next }, { seat, today: day, me }), view: next }) } };
  }
  return { status: 409, body: { say: LATER } };
}
