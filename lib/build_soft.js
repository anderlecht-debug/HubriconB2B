/**
 * A whole piece of software in Build (docs/build/BUILD.md, docs/build/SOFTWARE.md): what they said, the one or two questions, the changes they
 * said after and what each did on the left; the software itself on the right at full size, with its own screens across its top. Being
 * tried it says so, with "Turn it on" over it. Once it is on they work in it, and the left is folded away until they press "Change it".
 *
 *   softStage({ spec, html, view, said, made, app, seat, took })
 *        spec: lib/compose.js; html: the working software without a left of its own (lib/software_page.js, hosted); app: the kept one, or null
 *        while it is tried; made: its rows are made up; seat: whoever may change it is drawn the left, nobody else;
 *        took: what else the sentence asked for, and the closest others (lib/took.js)
 *
 * assets/software.js answers every press here. Pure: strings in, a string out.
 */
import { headLeft, piece, took } from "./build_stage.js";
import { listTile, tile } from "./icons.js";
import { mayChange } from "./software.js";
import { asksBox, viewQuery } from "./software_page.js";
import { threePart } from "./three_part.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n$ = (x) => Number(x).toLocaleString("en-US");
const ask = (body) => ` data-sw="${esc(JSON.stringify(body))}"`;

export function softStage({ spec, html, view = {}, said = "", made = false, app = null, seat, rows = null, took: heard = null }) {
  const draft = !app, may = mayChange(seat), talk = (spec.changed ?? []).filter((c) => c.words), name = app?.name ?? spec.name, last = app?.versions?.at(-1);
  const pieces = [...spec.kinds.map((k) => ({ icon: tile(k.is === "place" ? "thing" : "job"), name: k.def.plural ?? k.def.name, says: k.id === spec.of && rows != null && !made ? n$(rows) : k.new ? "New" : "On your map", state: "in" })),
    { icon: tile("list"), name: spec.screens.map((s) => s.name).join(", "), says: `${spec.screens.length} ${spec.screens.length === 1 ? "screen" : "screens"}`, state: "in" }];
  const line = !draft ? "It's on. Say what to change and look at it before it is kept." : made ? `Here it is, working. The ${esc(spec.many)} in it are made up to try it with, and go when you turn it on.` : "Here it is, working. Nothing is kept until you turn it on.";
  const left = !may ? "" : `${headLeft}<div class="hb-l"><div class="hb-top"><p class="hb-said">${esc(spec.words)}</p><p class="hb-line">${line}</p>${draft ? took(heard) : ""}${draft && spec.asks.length ? `<div class="hb-asks sw">${asksBox(spec)}</div>` : ""}</div>`
    + `<div class="hb-rest"><ul class="hb-ps">${pieces.map(piece).join("")}</ul>`
    + `<div class="hb-talk" aria-live="polite">${talk.map((c) => `<p class="hb-said">${esc(c.words)}</p><p class="hb-line${c.say ? " hb-missed" : ""}">${esc(c.say ?? (c.does ?? []).join(" "))}</p>`).join("")}</div>`
    + (spec.cannot.length ? `<details class="hb-not" open><summary>What it doesn't do</summary>${spec.cannot.map((x) => `<p class="hb-line hb-missed">${esc(x.what)} ${esc(x.does)}</p>`).join("")}</details>` : "")
    + (draft ? "" : `<div class="hb-before"><p>${last ? `<b>The version before</b>${esc(last.said)}` : "<b>Take it out</b>What is in it is kept."}</p>${last ? `<button type="button" class="ws-btn"${ask({ do: "earlier" })}>Put it back</button>` : ""}<button type="button" class="ws-btn"${ask({ do: "off" })}>Turn it off</button></div>`)
    + `</div></div><form class="hb-say" data-sw-change><label class="sr-only" for="sw-change">Say what to change</label><textarea id="sw-change" name="words" rows="3" maxlength="200" placeholder="Say what to change"></textarea><div class="hb-look" data-sw-look role="status" aria-live="polite"></div><div class="hb-say-f"><button class="ow-yes" type="submit">${draft ? "Change it" : "Show me"}</button></div></form>`;
  const right = draft ? '<button type="button" class="hb-on" data-sw-on>Turn it on</button>' : may ? '<button type="button" class="ws-btn" data-bs-unfold aria-expanded="false">Change it</button>' : "";
  const head = `<header class="tp-h hb-soft-h">${listTile(name)}<h2>${esc(name)}</h2><span class="hb-tag is-${draft ? "try" : "on"}">${draft ? "Trying it" : "On"}</span><div class="hb-do">${right}</div></header>`;
  return `<section class="hb is-soft${draft ? "" : " is-on"}" data-room-body="business" data-software="${esc(app?.id ?? "")}" data-view="${esc(viewQuery(view))}"${draft ? " data-sw-draft" : ""}>`
    + threePart({ name: "build", left, middle: `${head}<div class="hb-sw sw">${html}</div>` }) + `<div class="sw-said" role="status" aria-live="polite" data-sw-said>${esc(said)}</div></section>`;
}
