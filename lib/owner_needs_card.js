/**
 * Today's "Waiting for your yes" card, from lib/owner_needs.js's view: each thing that waits, with its answer beside it.
 * A change their AI proposed comes drawn and escaped from the server (lib/owner_proposals.js), as Your business shows it.
 * It says what a tap does before it is tapped, and no tap here sends anything.
 *
 *   needsCard(needs) -> the card's HTML, or "" when nothing waits
 *
 * Loaded by the browser with lib/owner_page.js, so it imports only the icons.
 */
import { listTile, tile } from "./icons.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const draftItem = (d) => `<li class="ob-offer is-row nd-draft" data-need="draft">${tile(/order/i.test(d.what) ? "purchase_order" : /price/i.test(d.what) ? "price" : "words")}<p class="ws-label">${esc(d.what)}</p><p class="ob-pair"><b>${esc(d.to)}</b></p>`
  + `<p class="nd-text">${esc(d.text)}</p>`
  + `<p class="ob-why">Your AI kept this${d.when ? ` on ${esc(d.when)}` : ""}${d.asked ? `. You asked: “${esc(d.asked)}”` : "."}</p>`
  + `<div class="ws-actions"><button type="button" class="ws-btn ws-btn-1" data-draft-copy="${esc(d.text)}">Copy it</button>`
  + `<button type="button" class="ws-btn" data-draft="${esc(d.id)}" data-draft-do="sent">I sent it</button>`
  + `<button type="button" class="ws-btn" data-draft="${esc(d.id)}" data-draft-do="dropped">Drop it</button></div></li>`;

const joinItem = (j) => `<li class="ob-offer is-row" data-need="join">${tile("join")}<p class="ws-label">${esc(j.what)}</p><p class="ob-pair"><b>${esc(j.from)}</b> <span aria-hidden="true">→</span> <b>${esc(j.to)}</b></p><p class="ob-why">${esc(j.why)}</p>`
  + `<div class="ws-actions"><button type="button" class="ws-btn ws-btn-1" data-join="${esc(j.key)}" data-join-yes="1">The same</button><button type="button" class="ws-btn" data-join="${esc(j.key)}" data-join-yes="0">Not the same</button></div></li>`;

const readyItem = (r) => `<li class="ob-offer is-row" data-need="list">${listTile(r.name)}<p class="ws-label">A list from your words</p><p class="ob-pair"><b>${esc(r.name)}</b></p>`
  + `<p class="ob-why">You said: “${esc(r.asked)}”</p><div class="ws-actions"><a class="ws-btn" href="#built">See it in Built</a></div></li>`;

/** Several lists ready at once are one row, each by name: they are looked at and kept in Built, not here. */
const readyRows = (list) => (list.length < 3 ? list.map(readyItem).join("")
  : `<li class="ob-offer is-row" data-need="list">${tile("list")}<p class="ws-label">Lists from your words</p><p class="ob-pair"><b>${list.length} lists are ready to look at</b></p>`
    + `<p class="ob-why">${list.map((r) => esc(r.name)).join(" · ")}</p><div class="ws-actions"><a class="ws-btn" href="#built">See them in Built</a></div></li>`);

export function needsCard(n) {
  if (!n?.total) return "";
  const lead = n.drafts.length ? "Hubricon sends none of these. Copy a draft and send it as you, then say so here and it leaves the list." + (n.changes.length ? " A change your AI app proposed stays out until you keep it." : "")
    : n.changes.length ? "Your AI app proposed these changes. Your business stays as it is until you say yes."
    : n.joins.length ? "Hubris joins what is plainly one thing by itself. These are close calls, so they wait for you."
    : "Keeping a list sends nothing.";
  return `<section class="ws-card ob-offers nd" data-needs aria-labelledby="nd-h"><header class="ws-card-h"><h2 class="ws-label" id="nd-h">Waiting for your yes · ${Number(n.total)}</h2></header>`
    + `<p class="ws-tool-w">${esc(lead)}</p><ul class="ob-list">${n.changes.join("")}${n.drafts.map(draftItem).join("")}${readyRows(n.ready)}${n.joins.map(joinItem).join("")}</ul>`
    + (n.moreChanges ? `<p class="ow-note"><a href="#business">${Number(n.moreChanges)} more change${n.moreChanges === 1 ? "" : "s"} your AI app proposed</a></p>` : "")
    + (n.moreDrafts ? `<p class="ow-note">${Number(n.moreDrafts)} older draft${n.moreDrafts === 1 ? "" : "s"} after these. Answer one and the next comes up.</p>` : "")
    + (n.moreJoins ? `<p class="ow-note"><a href="#business">${Number(n.moreJoins)} more pair${n.moreJoins === 1 ? "" : "s"} of names on your map</a></p>` : "")
    + `<p class="nd-said" role="status" aria-live="polite" data-needs-said></p></section>`;
}
