/**
 * Changes the owner's own assistant proposed, waiting for the owner's yes (docs/build/SYSTEMS.md, Hermes;
 * lib/mcp/proposals.js): drawn at the top of Your business, each in plain words with what it would change, the
 * assistant's reason and two buttons. The yes or no is lib/owner_business.js proposalAnswer.
 *
 *   checkProposed(change, ont) the change checked against the map today: { action } or { say }
 *   proposalItem(ont, p)       one of them, drawn: Today's "Waiting for your yes" holds it too (lib/owner_needs.js)
 *   proposalsCard(ont, list)   the card's HTML, or "" when nothing waits
 *
 * list: [{ id, change: { action, target, args, why }, created_at }], waiting ones only. Pure: no clock, no storage.
 */
import { tile } from "./icons.js";
import { ACTIONS, checkAction, fold, propertiesOf } from "./ontology.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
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

/** What the change would put on the map, one line each: { label, to, now } (now: what stands there today, where something does). */
function linesOf(ont, a) {
  const thing = ont.get(a.target.kind, a.target.key), def = ACTIONS[a.name];
  if (def.edits) {
    const p = a.args.property;
    return [{ label: label(p), to: value(p, a.args.value), now: value(p, thing?.[p]) }];
  }
  // what it always sets, where that is a change: put back to open, and the day it was done taken off
  const always = Object.entries(def.fixed ?? {}).map(([k, v]) => ({ label: label(k), to: v == null ? "none" : value(k, v), now: value(k, thing?.[k]) })).filter((l) => (l.to === "none" ? l.now : l.now !== l.to));
  return [...always, ...Object.entries(a.args).map(([k, v]) => {
    let now = def.sets && k in propertiesOf(a.target.kind) ? value(k, thing?.[k]) : "";
    // an agreed price is judged beside what the customer pays today
    if (a.name === "set_agreed_price" && k === "unit_price_usd") {
      const pays = ont.linked(thing, "pays").find((p) => p.current && p.item === a.args.item);
      if (pays) now = value(k, pays.unit_price_usd);
    }
    return { label: label(k), to: value(k, v), now };
  })];
}

/** One waiting change with its yes and no, as Your business and Today's card (lib/owner_needs_card.js) both draw it. */
export function proposalItem(ont, p) {
  const c = p.change ?? {}, id = esc(p.id);
  const got = checkProposed(c, ont);
  const mark = tile({ set_agreed_price: "agreed_price", log_quote: "quote", log_job: "job", add_note: "words" }[c.action] ?? "edit");
  const head = `<p class="ws-label">${esc(label(c.action ?? "Change"))}</p><p class="ob-pair"><b>${esc(got.action?.target.title ?? c.target?.title ?? "")}</b></p>`;
  // the files moved on since it was proposed (the quote is already won): it says why, and can only be cleared
  if (got.say) {
    return `<li class="ob-offer is-row">${mark}${head}<p class="ob-why">This can't be kept any more. ${esc(got.say)}</p>`
      + `<div class="ws-actions"><button type="button" class="ws-btn" data-proposal="${id}" data-proposal-yes="0">Clear it</button></div></li>`;
  }
  const lines = linesOf(ont, got.action).map((l) => `<dt>${esc(l.label)}</dt><dd>${esc(l.to)}${l.now && l.now !== l.to ? ` <span class="ob-now">now ${esc(l.now)}</span>` : ""}</dd>`).join("");
  return `<li class="ob-offer is-row">${mark}${head}<dl class="ob-change">${lines}</dl>${c.why ? `<p class="ob-why">Your AI's reason: ${esc(c.why)}</p>` : ""}`
    + `<div class="ws-actions"><button type="button" class="ws-btn ws-btn-1" data-proposal="${id}" data-proposal-yes="1">Keep it</button><button type="button" class="ws-btn" data-proposal="${id}" data-proposal-yes="0">No</button></div></li>`;
}

export function proposalsCard(ont, list = []) {
  if (!list.length) return "";
  return `<section class="ws-card ob-offers" aria-labelledby="ob-prop-h"><header class="ws-card-h"><h2 class="ws-label" id="ob-prop-h">Waiting for your yes · ${list.length}</h2></header>`
    + `<p class="ws-tool-w">Your AI app proposed ${list.length === 1 ? "this change" : "these changes"}. Your business stays as it is until you say yes.</p>`
    + `<ul class="ob-list">${list.map((p) => proposalItem(ont, p)).join("")}</ul></section>`;
}
