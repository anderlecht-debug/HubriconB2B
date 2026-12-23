/**
 * Changes the owner's own assistant proposed, waiting for the owner's yes (docs/build/SYSTEMS.md, Hermes;
 * lib/mcp/proposals.js): drawn at the top of Your business, each in plain words with what it would change, the
 * assistant's reason and two buttons. The yes or no is lib/owner_business.js proposalAnswer.
 *
 *   checkProposed(change, ont) the change checked against the map today: { action } or { say }
 *   proposalItem(ont, p, drafts)   one of them, drawn: Today's "Waiting for your yes" holds it too (lib/owner_needs.js)
 *   standsNow(ont, action)     what stands today where it would write, as one short word, so an old yes never overwrites newer work
 *   proposalsCard(ont, list, drafts)   the card's HTML, or "" when nothing waits
 *
 * list: [{ id, change: { action, target, args, why }, created_at }], waiting ones only. Pure: no clock, no storage.
 */
import { createHash } from "node:crypto";
import { listTile, tile } from "./icons.js";
import { asksList } from "./ai_draft.js";
import { leftOut, ownerSay, toOwner, wrongReason } from "./ai_words.js";
import { ACTIONS, checkAction, fold, propertiesOf } from "./ontology.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n$ = (n) => Number(n).toLocaleString("en-US");
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const label = (k) => cap(String(k).replace(/_usd$/, "").replace(/_/g, " "));

/** Every figure as it would be kept, to its last decimal: the owner says yes to what they read. */
const EXACT = { maximumFractionDigits: 20 };
function value(k, v) {
  if (v == null || v === "") return "";
  if (typeof v === "number") return /_usd$/.test(k) ? `$${v.toLocaleString("en-US", { ...EXACT, minimumFractionDigits: 2 })}` : v.toLocaleString("en-US", EXACT);
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return d ? `${MONTH[+d[2] - 1]} ${+d[3]}, ${d[1]}` : String(v);
}

/**
 * A proposed change checked against the map as it stands: lib/ontology.js checkAction, and one thing more. An action
 * keeps an item by its name, so a name two items share can't say which one the owner would be saying yes to.
 */
export function checkProposed(change, ont) {
  const got = checkAction(change?.action, change?.target, change?.args, ont);
  if (got.say) return got;
  for (const [k, spec] of Object.entries(ACTIONS[got.action.name].inputs)) {
    const name = got.action.args[k];
    if (spec.thing !== "item" || name == null) continue;
    if (ont.things("item").filter((x) => fold(x.item) === fold(name)).length > 1) return { say: `More than one of your items is called "${name}", so this can't say which one.` };
  }
  return got;
}

/** What the owner calls their customers, suppliers and items: never read as their AI's own words. */
const namesOf = (ont) => ["customer", "supplier", "item"].flatMap((k) => ont.things(k).flatMap((x) => [x._title, x.account, x.supplier, x.item, x.code]));

/** What the change would put on the map, one line each: { label, to, now } (now: what stands there today, where something does). */
function linesOf(ont, a) {
  const thing = ont.get(a.target.kind, a.target.key), def = ACTIONS[a.name];
  if (def.edits) {
    const p = a.args.property;
    return [{ label: label(p), to: value(p, a.args.value), now: value(p, thing?.[p]) }];
  }
  // what it always sets, where that is a change: put back to open, and the day it was done taken off
  const always = Object.entries(def.fixed ?? {}).map(([k, v]) => ({ label: label(k), to: v == null ? "none" : value(k, v), now: value(k, thing?.[k]) })).filter((l) => (l.to === "none" ? l.now : l.now !== l.to));
  const same = (link) => ont.linked(thing, link).filter((x) => fold(x.item) === fold(a.args.item));
  return [...always, ...Object.entries(a.args).map(([k, v]) => {
    let now = def.sets && k in propertiesOf(a.target.kind) ? value(k, thing?.[k]) : "";
    // an agreed price is judged beside what the customer pays today
    if (a.name === "set_agreed_price" && k === "unit_price_usd") {
      const pays = ont.linked(thing, "pays").find((p) => p.current && p.item === a.args.item);
      const agreed = same("agreed").at(-1);
      now = [pays ? value(k, pays.unit_price_usd) : "", agreed ? `${value(k, agreed.unit_price_usd)} agreed` : ""].filter(Boolean).join(", ");
    }
    if (a.name === "add_material" && k !== "item") now = value(k, same("made_of").at(-1)?.[k]);
    return { label: label(k), to: value(k, v), now };
  })];
}

/**
 * What stands today where a change would write, as one short word: the card's yes carries the one it was drawn beside, and
 * a change is kept with the one it was proposed beside (was). A yes to a card that no longer shows what is there does nothing.
 */
export function standsNow(ont, action) {
  const now = linesOf(ont, action).map((l) => l.now ?? "");
  return now.some(Boolean) ? createHash("sha1").update(JSON.stringify(now)).digest("hex").slice(0, 12) : "none";
}
export const CHANGED_SINCE = "What this would change was changed after this was shown to you, so nothing was done. This is how it is now. Look at it, then press again.";

/** A list their own AI built with them (d: lib/ai_draft.js draftsOf): what it is, whose words, what it shows, whether Argo passed it, and its own screen. */
function listItem(p, d) {
  const id = esc(p.id), no = (label) => `<button type="button" class="ws-btn" data-proposal="${id}" data-proposal-yes="0">${label}</button>`, yes = (label) => `<button type="button" class="ws-btn ws-btn-1" data-proposal="${id}" data-proposal-yes="1" data-over="${d.over}">${label}</button>`;
  const what = d.does === "drop" ? "Take a list out" : d.replaces ? "A new version of a list you have" : "A new list", name = esc(d.name);
  const says = d.why ? `This can't go on now. ${d.why}` : d.does === "drop" ? "It leaves Today and Built. What it showed stays in your files." : `${d.needs ? `It waits for ${d.needs}.` : `${n$(d.today ?? 0)} on it today.`} ${d.looks?.length ? `Argo found ${d.looks.length === 1 ? "one thing" : `${n$(d.looks.length)} things`} to look at first: ${d.looks.join(". ")}.` : `Argo checked it: ${d.replaces ? "the version you have can be put back." : "it sends nothing and changes nothing in your files."}`}`;
  return `<li class="ob-offer is-row" data-ai-draft="${id}">${listTile(d.name)}<p class="ws-label">${what}</p><p class="ob-pair"><b>${name}</b></p>${d.asked ? `<p class="ob-why">Your AI says you asked: “${esc(d.asked)}”</p>` : ""}<p class="ob-why">${esc(says)}</p>`
    + `<div class="ws-actions">${d.why ? no("Clear it") : d.does === "drop" ? `${yes("Take it out")}${no("Leave it on")}` : `<a class="ws-btn ws-btn-1" href="#business?${esc(new URLSearchParams({ build: d.key }))}">Look at it</a><button type="button" class="ws-btn" data-proposal="${id}" data-proposal-yes="1" data-over="${d.over}">Turn it on</button>${no("No")}`}</div></li>`;
}

/** One waiting change with its yes and no, as Your business and Today's card (lib/owner_needs_card.js) both draw it. drafts: the lists among them (lib/ai_draft.js). */
export function proposalItem(ont, p, drafts = []) {
  const c = p.change ?? {}, id = esc(p.id);
  if (asksList(p)) { const d = drafts.find((x) => x.id === p.id); return d ? listItem(p, d) : ""; }
  const got = checkProposed(c, ont);
  const mark = tile({ set_agreed_price: "agreed_price", log_quote: "quote", log_job: "job", add_note: "words" }[c.action] ?? "edit");
  const head = `<p class="ws-label">${esc(label(c.action ?? "Change"))}</p><p class="ob-pair"><b>${esc(got.action?.target.title ?? c.target?.title ?? "")}</b></p>`;
  const wrong = got.say ? null : wrongReason({ action: c.action, args: c.args, why: c.why }, { names: () => namesOf(ont) });
  // the files moved on since it was proposed (the quote is already won): it says why, and can only be cleared
  if (got.say || wrong?.is === "words") {
    return `<li class="ob-offer is-row">${mark}${head}<p class="ob-why">This can't be kept any more. ${esc(got.say ? ownerSay(got.say) : toOwner(wrong))}</p>`
      + `<div class="ws-actions"><button type="button" class="ws-btn" data-proposal="${id}" data-proposal-yes="0">Clear it</button></div></li>`;
  }
  const lines = linesOf(ont, got.action).map((l) => `<dt>${esc(l.label)}</dt><dd>${esc(l.to)}${l.now && l.now !== l.to ? ` <span class="ob-now">now ${esc(l.now)}</span>` : ""}</dd>`).join("");
  return `<li class="ob-offer is-row">${mark}${head}<dl class="ob-change">${lines}</dl>${wrong ? `<p class="ob-why">${esc(leftOut(wrong))}</p>` : c.why ? `<p class="ob-why">Your AI's reason: ${esc(c.why)}</p>` : ""}`
    + `<div class="ws-actions"><button type="button" class="ws-btn ws-btn-1" data-proposal="${id}" data-proposal-yes="1" data-over="${standsNow(ont, got.action)}">Keep it</button><button type="button" class="ws-btn" data-proposal="${id}" data-proposal-yes="0">No</button></div></li>`;
}

export function proposalsCard(ont, list = [], drafts = []) {
  if (!list.length) return "";
  return `<section class="ws-card ob-offers" aria-labelledby="ob-prop-h"><header class="ws-card-h"><h2 class="ws-label" id="ob-prop-h">Waiting for your yes · ${list.length}</h2></header>`
    + `<p class="ws-tool-w">Your AI app proposed ${list.length === 1 ? "this" : "these"}. Your business stays as it is until you say yes.</p>`
    + `<ul class="ob-list">${list.map((p) => proposalItem(ont, p, drafts)).join("")}</ul></section>`;
}
