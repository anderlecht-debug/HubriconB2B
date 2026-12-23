/**
 * A whole piece of software in Build (docs/build/BUILD.md, docs/build/SOFTWARE.md): what they said, the one or two questions, the changes they
 * said after and what each did on the left; the software itself on the right at full size, with its own screens across its top. Being
 * tried it says so, with "Turn it on" over it. Once it is on they work in it, and the left is folded away until they press "Change it".
 *
 *   softStage({ spec, html, view, said, made, app, seat, took })
 *        spec: lib/compose.js; html: the working software without a left of its own (lib/software_page.js, hosted); app: the kept one, or null
 *        while it is tried; made: its rows are made up; seat: whoever may change it is drawn the left, nobody else;
 *        on: { inputs, ont, asOf, href } the map it stands on, as this person sees it, for "How it's built"; left out, that tab isn't there
 *        took: what else the sentence asked for, and the closest others (lib/took.js)
 *
 * assets/software.js answers every press here. Pure: strings in, a string out.
 */
import { SAFE, boxRows, headLeft, piece, took } from "./build_stage.js";
import { boxOf, firstBox } from "./build_box.js";
import { softWiring } from "./build_map.js";
import { wiring } from "./build_page.js";
import { listTile, tile } from "./icons.js";
import { MARK } from "./software_card.js";
import { mayChange } from "./software.js";
import { asksBox, viewQuery } from "./software_page.js";
import { threePart } from "./three_part.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n$ = (x) => Number(x).toLocaleString("en-US");
const ask = (body) => ` data-sw="${esc(JSON.stringify(body))}"`;

/** The drawing and the rows behind each of its boxes, every one there already, so a press only shows it. */
function howBuilt(spec, { inputs, ont, asOf, href, name, running, made }) {
  const w = softWiring(spec, { inputs, ont, name, on: running }), first = `k:${spec.of}`, at = (id) => `#box:${encodeURIComponent(id)}`;
  const drawn = { ...w, built: { ...w.built, href: null, says: running ? "On" : "Being tried" }, files: w.files.map((f) => ({ ...f, href: at(`f:${f.id}`) })), kinds: w.kinds.map((k) => ({ ...k, ...(k.kind === spec.of ? { icon: MARK[spec.sort] ?? "job" } : {}), href: at(`k:${k.kind}`), here: `k:${k.kind}` === first })) };
  const main = spec.kinds.find((k) => k.id === spec.of), said = (main?.def.links ?? []).map((l) => `${l.says} a ${(ont.kinds[l.to]?.name ?? l.to).toLowerCase()}`.replace(/ a (?=[aeiou])/, " an "));
  const boxes = [...w.files.map((f) => `f:${f.id}`), ...w.kinds.map((k) => `k:${k.kind}`)].map((id) => { const b = boxOf(id, { w, inputs, ont, asOf, href }); return b ? `<div data-soft-box="${esc(id)}"${id === first ? "" : " hidden"}>${boxRows(made && (id === "f:entered" || w.kinds.some((k) => `k:${k.kind}` === id && k.from === "entered")) ? { ...b, from: "Made up to try it with", href: null } : b, href)}</div>` : ""; }).join("");
  const pic = wiring(drawn, { href }).replace(/href="#sw:([\w-]+)"/g, (_, id) => `href="#" data-sw-go="s=${id}"`);
  return `<div class="hb-map">${pic}</div>${said.length ? `<p class="hb-line">Each ${esc(spec.one)} ${esc(said.join(" and "))}, on the same map as everything else you run.</p>` : ""}${boxes}`;
}

export function softStage({ spec, html, view = {}, said = "", made = false, app = null, seat, rows = null, took: heard = null, on = null }) {
  const draft = !app, may = mayChange(seat), talk = (spec.changed ?? []).filter((c) => c.words), name = app?.name ?? spec.name, last = app?.versions?.at(-1);
  const pieces = [...spec.kinds.map((k) => ({ icon: tile(k.is === "place" ? "thing" : MARK[spec.sort] ?? "job"), name: k.def.plural ?? k.def.name, says: k.id === spec.of && rows != null && !made ? n$(rows) : k.new ? "New" : "On your map", state: "in" })),
    { icon: tile("list"), name: spec.screens.map((s) => s.name).join(", "), says: `${spec.screens.length} ${spec.screens.length === 1 ? "screen" : "screens"}`, state: "in" }];
  // "Here it is" is said only of what holds everything they said
  const unsure = draft && spec.sure != null && spec.sure < 0.6, part = draft && heard?.left?.length > 0, toTry = made ? " What is in it is made up to try it with, and goes when you turn it on." : " Nothing is kept until you turn it on.";
  const line = unsure ? `I'm not sure I have this right. This is the closest I can make.${toTry}` : part ? `This is the part I understood.${toTry}` : !draft ? "It's on. Say what to change and look at it before it is kept." : made ? "Here it is, working. What is in it is made up to try it with, and goes when you turn it on." : "Here it is, working. Nothing is kept until you turn it on.";
  const cannot = part ? spec.cannot.filter((x) => x.id !== "missed") : spec.cannot;
  const left = !may ? "" : `${headLeft}<div class="hb-l"><div class="hb-top"><p class="hb-said">${esc(spec.words)}</p><p class="hb-line">${line}</p>${draft ? took(heard, { parts: false, door: seat?.role === "owner" }) : ""}${draft && spec.asks.length ? `<div class="hb-asks sw">${asksBox(spec)}</div>` : ""}</div>`
    + `<div class="hb-rest"><ul class="hb-ps">${pieces.map(piece).join("")}</ul>`
    + `<div class="hb-talk" aria-live="polite">${talk.map((c) => `<p class="hb-said">${esc(c.words)}</p><p class="hb-line${c.say ? " hb-missed" : ""}">${esc(c.say ?? (c.does ?? []).join(" "))}</p>`).join("")}</div>`
    + (cannot.length ? `<details class="hb-not" open><summary>What it doesn't do</summary>${cannot.map((x) => `<p class="hb-line hb-missed">${esc(x.what)} ${esc(x.does)}</p>`).join("")}</details>` : "")
    + (draft ? "" : `<div class="hb-before"><p>${last ? `<b>The version before</b>${esc(last.said)}` : "<b>Take it out</b>What is in it is kept."}</p>${last ? `<button type="button" class="ws-btn"${ask({ do: "earlier" })}>Put it back</button>` : ""}<button type="button" class="ws-btn"${ask({ do: "off" })}>Turn it off</button></div>`)
    + `</div></div><form class="hb-say" data-sw-change><label class="sr-only" for="sw-change">Say what to change</label><textarea id="sw-change" name="words" rows="3" maxlength="200" placeholder="Say what to change"></textarea><div class="hb-look" data-sw-look role="status" aria-live="polite"></div><div class="hb-say-f"><button class="ow-yes" type="submit">Change it</button></div></form>`;
  const right = draft ? `${SAFE}<button type="button" class="hb-on" data-sw-on>Turn it on</button>` : may ? '<button type="button" class="ws-btn" data-bs-unfold aria-expanded="false">Change it</button>' : "";
  // how it's built: what it stands on and what it keeps, each box with its own rows under the drawing (lib/build_map.js softWiring)
  const built = on ? howBuilt(spec, { ...on, name, running: !draft, made }) : "", tab = (k, t, is) => `<button type="button" role="tab" id="bs-t-${k}" aria-controls="bs-p-${k}" aria-selected="${is}" tabindex="${is ? 0 : -1}" data-bs-tab="${k}">${t}</button>`;
  const tabs = `<div role="tablist" class="hb-soft-t" aria-label="Two ways to see it">${tab("app", "Your software", true)}${tab("map", "How it's built", false)}</div>`;
  const head = `<header class="tp-h hb-soft-h">${listTile(name)}<h2>${esc(name)}</h2><span class="hb-tag is-${draft ? "try" : "on"}">${draft ? "Trying it" : "On"}</span>${built ? tabs : ""}<div class="hb-do">${right}</div></header>`;
  return `<section class="hb is-soft${draft ? "" : " is-on"}" data-room-body="business" data-software="${esc(app?.id ?? "")}" data-view="${esc(viewQuery(view))}"${draft ? " data-sw-draft" : ""}>`
    + threePart({ name: "build", left, middle: `${head}<div class="hb-sw sw" id="bs-p-app"${built ? ' role="tabpanel" aria-labelledby="bs-t-app"' : ""}>${html}</div>${built ? `<div class="hb-pane" id="bs-p-map" role="tabpanel" aria-labelledby="bs-t-map" hidden>${built}</div>` : ""}` }) + `<div class="sw-said" role="status" aria-live="polite" data-sw-said>${esc(said)}</div></section>`;
}
