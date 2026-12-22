/**
 * Your business, in the owner app (docs/build/ONTOLOGY.md, "In the owner app"): the map of the owner's business
 * (lib/ontology.js), opened from the top of Built. It is the field guide's ontology shown to the customer (part 2:
 * the things of their business, keyed and titled the way they say them, and how each connects) on the Workshop's
 * object screens (part 3: one kind's page, one thing's page with a details panel and where it comes from), and the
 * pipeline's join kept with a person (part 1: every source joined into one master list; part 4: a person approves,
 * and it is logged).
 *
 *   businessParams(text)              the screen asked for, read from "thing=customer&key=...&q=..." and nothing else
 *                                     (price=5&cost=3 on a thing: a change tried on it, lib/what_if.js)
 *   businessScreen(inputs, params)    the screen's HTML: the map (with the joins offered), one kind, one thing, or search
 *                                     or a document filled from it (doc=quote, lib/document.js)
 *                                     each with what the owner told Hubris (lib/memory.js), quoted with its source
 *   memoryAnswer(inputs, asked, { at })  a note or a document kept, or one taken out: { setup, log, said } or { say }
 *   proposalAnswer(inputs, p, yes)    the owner's yes or no to a change their own assistant proposed (lib/owner_proposals.js)
 *   joinAnswer(inputs, answer)        the owner's yes or no to one offered join, or one group of a kind (lib/sort_text.js):
 *                                     { setup } to save, { log } and the screen to show after (shown), or { say }
 *
 * A join is taken only when the map offers it today: the request names the offer and the server finds it again in the
 * owner's own files, so no name comes from the request alone. Pure: no clock, no storage, no network.
 */
import { ACTIONS, actionsOf, apartKey, applyAction, checkAction, EDITABLE, fold, MAX_ALIASES, MAX_EDITS, MAX_ENTERED, ontologyOf, THINGS } from "./ontology.js";
import { mapScreen, objectScreen, thingScreen } from "./ontology_page.js";
import { TRY_ON, tryCard, tryForm } from "./what_if.js";
import { trendCard } from "./trend.js";
import { searchAll, searchScreen } from "./ontology_search.js";
import { checkProposed, proposalsCard } from "./owner_proposals.js";
import { aboutThing, forget, held, keepDocument, keepNote, MAX_NAME, MAX_NOTE, passagesOf, recall } from "./memory.js";
import { DOCUMENTS, documentsOf, fillDocument } from "./document.js";
import { documentScreen } from "./document_page.js";
import { answeredOf, groupsOf, sharesOf, SORTED } from "./sort_text.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
/** The owner app's address for a screen of the map: Built stays marked while one is open. */
export const businessHref = (p = {}) => { const q = new URLSearchParams(Object.entries(p).filter(([, v]) => v != null && v !== "")).toString(); return q ? `#business?${q}` : "#business"; };

export function businessParams(text) {
  const sp = new URLSearchParams(String(text ?? "").replace(/^[#?]?(business)?\??/, "").slice(0, 600));
  const thing = sp.get("thing"), doc = sp.get("doc");
  // a change tried on one thing: only on the kinds it can be tried on, and read as text until lib/what_if.js checks it
  const asked = thing && Object.hasOwn(TRY_ON, thing) && sp.get("key") && (sp.has("price") || sp.has("cost")) ? { price: (sp.get("price") ?? "").slice(0, 12), cost: (sp.get("cost") ?? "").slice(0, 12) } : null;
  return { thing: thing && Object.hasOwn(THINGS, thing) ? thing : null, key: thing && Object.hasOwn(THINGS, thing) ? (sp.get("key") ?? "").slice(0, 300) || null : null, q: (sp.get("q") ?? "").slice(0, 200) || null, ...(doc && Object.hasOwn(DOCUMENTS, doc) ? { doc } : {}), ...(asked ? { asked } : {}), ...(sp.get("told") ? { told: true } : {}) };
}

/** What the owner is asked about one offered join, in words. */
function offerSaid(ont, p) {
  if (p.kind === "item") {
    const it = ont.things("item").find((x) => x.code === p.to);
    return { what: "Maybe one item under two names", from: p.said ? `${p.said} (${p.from})` : p.from, to: it ? `${it.item} (${p.to})` : p.to };
  }
  return { what: p.kind === "customer" ? "Maybe one customer, typed two ways" : "Maybe one supplier, typed two ways", from: p.from, to: p.to };
}

/** The joins the map offers, each with a yes and a no. A yes joins it everywhere; a no is kept so it is not asked again. */
function offersCard(ont) {
  const ps = ont.proposals.slice(0, 12);
  if (!ps.length) return "";
  const items = ps.map((p) => {
    const o = offerSaid(ont, p), key = esc(apartKey(p));
    return `<li class="ob-offer"><p class="ws-label">${esc(o.what)}</p><p class="ob-pair"><b>${esc(o.from)}</b> <span aria-hidden="true">→</span> <b>${esc(o.to)}</b></p><p class="ob-why">${esc(p.why)}</p>`
      + `<div class="ws-actions"><button type="button" class="ws-btn ws-btn-1" data-join="${key}" data-join-yes="1">The same</button><button type="button" class="ws-btn" data-join="${key}" data-join-yes="0">Not the same</button></div></li>`;
  }).join("");
  return `<section class="ws-card ob-offers" aria-labelledby="ob-offers-h"><header class="ws-card-h"><h2 class="ws-label" id="ob-offers-h">Are these the same? · ${ps.length}</h2></header>`
    + `<p class="ws-tool-w">Hubris joins two names by itself only when they say exactly the same thing. These are close calls, so they wait for you. A yes joins them on every screen and every list.</p>`
    + `<ul class="ob-list">${items}</ul><p class="ow-note" role="status" aria-live="polite" data-join-said></p></section>`;
}

const money = (x) => `$${Math.round(x).toLocaleString("en-US")}`;
const DOLLARS = { item: ["sales_usd", "sold"], customer: ["spend_usd", "bought"] };
/** How many of a group are named before "all": enough to see what is in it. */
const NAMED = 6;
/**
 * One kind sorted into groups by what its names say (lib/sort_text.js): each with how many, what they come to and what
 * is in it, the ones on the map first. A group goes on the map only with the owner's yes, and each name opens its page,
 * where one thing's group is set by hand.
 */
function groupsCard(ont, kind, setup) {
  const { called, property } = SORTED[kind], things = ont.things(kind), { groups, none } = groupsOf(kind, things, setup);
  if (!groups.length) return "";
  const [dollars, verb] = DOLLARS[kind], one = THINGS[kind].name.toLowerCase(), many = THINGS[kind].plural.toLowerCase(), wait = groups.filter((g) => g.state === "waiting");
  const count = (n) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
  const link = (x) => `<a href="${esc(businessHref({ thing: kind, key: x._key }))}">${esc(x._title)}</a>`;
  const names = (xs) => { const list = [...xs].sort((a, b) => (b[dollars] ?? 0) - (a[dollars] ?? 0)), rest = list.slice(NAMED); return list.slice(0, NAMED).map(link).join(" · ") + (rest.length ? `<details class="ob-rest"><summary>and ${rest.length.toLocaleString("en-US")} more</summary>${rest.slice(0, SEE_ALL).map(link).join(" · ")}</details>` : ""); };
  const button = (group, yes, words, main) => `<button type="button" class="ws-btn${main ? " ws-btn-1" : ""}" data-join="${esc(`group|${kind}|${group}`)}" data-join-yes="${yes}">${esc(words)}</button>`;
  const items = groups.map((g) => {
    const total = g.things.reduce((s, x) => s + (x[dollars] ?? 0), 0);
    return `<li class="ob-offer"><p class="ob-pair"><b>${esc(g.group)}</b> · ${count(g.things.length)}${total ? `, ${money(total)} ${verb}` : ""}</p><div class="ob-why">${names(g.things)}</div>`
      + (g.state === "kept" ? `<div class="ws-actions"><span class="ws-label">On your map</span>${g.undo ? button(g.group, 0, "Take it off") : ""}</div>` : g.state === "left" ? `<div class="ws-actions"><span class="ws-label">Left out</span>${button(g.group, 1, "Keep it after all")}</div>` : `<div class="ws-actions">${button(g.group, 1, "Keep", true)}${button(g.group, 0, "Leave out")}</div>`) + "</li>";
  }).join("");
  return `<section class="ws-card ob-offers" aria-labelledby="ob-groups-h"><header class="ws-card-h"><h2 class="ws-label" id="ob-groups-h">Your ${esc(many)} by ${esc(called)}</h2></header>`
    + `<p class="ws-tool-w">${wait.length ? `Hubris sorted these by their names. Look them over: a group you keep goes on your map, so a list can be made by ${esc(called)}, and a new ${esc(one)} joins its group by itself. If one is in the wrong place, open it and set its ${esc(property.replace(/_/g, " "))}.` : `Each ${esc(one)}'s ${esc(called)}, as you kept it. To move one, open it and set its ${esc(property.replace(/_/g, " "))}.`}</p>`
    + (wait.length > 1 ? `<div class="ws-actions ob-every">${button("*", 1, `Keep all ${wait.length}`, true)}</div>` : "")
    + `<ul class="ob-list">${items}</ul>`
    + (none.length ? `<div class="ob-why ob-none">${count(none.length)} in none of these: ${names(none)}</div>` : "")
    + `<p class="ow-note" role="status" aria-live="polite" data-join-said></p></section>`;
}

/** On the map: the kinds with groups waiting, each opening its page. */
function groupsWaiting(ont, setup) {
  const lines = Object.entries(SORTED).map(([kind, { called }]) => {
    const wait = groupsOf(kind, ont.things(kind), setup).groups.filter((g) => g.state === "waiting"), n = wait.reduce((s, g) => s + g.things.length, 0);
    return wait.length ? `<li>${n.toLocaleString("en-US")} ${esc(THINGS[kind].plural.toLowerCase())} sorted into ${wait.length} ${esc(wait.length === 1 ? called : called === "product line" ? "product lines" : "kinds of business")}. <a href="${esc(businessHref({ thing: kind }))}">Look them over</a></li>` : "";
  }).join("");
  return lines && `<section class="ws-card ob-offers"><header class="ws-card-h"><h2 class="ws-label">Sorted, waiting for your yes</h2></header><ul class="ob-wait">${lines}</ul></section>`;
}

/** The owner's yes or no to one group, or to every one waiting ("*"). A no to a kept group takes it
 * off, to be asked again; one left out can still be kept. */
function groupAnswer(inputs, key, yes) {
  const [, kind, group] = key.split("|"), sorted = Object.hasOwn(SORTED, kind ?? "");
  const setup = inputs.setup ?? {}, ont = sorted ? ontologyOf(inputs) : null, now = sorted ? groupsOf(kind, ont.things(kind), setup).groups : [];
  const hit = group === "*" && yes ? now.filter((g) => g.state === "waiting") : now.filter((g) => g.group === group && (yes ? g.state !== "kept" : g.state === "waiting" || g.undo));
  if (!hit.length) return { say: "That group isn't waiting for you any more. Open Your business again to see what is." };
  const had = answeredOf(kind, setup), names = hit.map((g) => g.group), off = !yes && hit.some((g) => g.undo);
  const next = { yes: yes ? [...new Set([...had.yes, ...names])] : had.yes.filter((g) => !names.includes(g)), no: yes || off ? had.no.filter((g) => !names.includes(g)) : [...new Set([...had.no, ...names])] };
  // how the list stood at the first yes: read by it ever after, so what is kept stays where the owner saw it
  if (next.yes.length) next.shares = had.shares ?? sharesOf(kind, ont.things(kind).map((x) => x._title));
  return { setup: { ...setup, groups: { ...(setup.groups ?? {}), [kind]: next } }, shown: { thing: kind }, log: { what: yes ? "group_kept" : off ? "group_taken_off" : "group_refused", detail: { kind, groups: names } },
    said: yes ? `Kept: ${names.length === 1 ? `${names[0]} is` : `${names.length} groups are`} on your map.` : off ? `${names[0]} is off your map.` : `Left out: ${names[0]}. You can still keep it from this page.` };
}

/** One kind's results in full, from "See all". */
const SEE_ALL = 200;
const SEARCH = (q = "") => `<form class="os-box ob-search" role="search" data-business-search><input type="search" name="q" value="${esc(q)}" placeholder="Search customers, items, orders, or what you've told Hubris" aria-label="Search your business"><button type="submit" class="ws-btn ws-btn-1">Search</button></form>`;

// ── what the owner told Hubris (lib/memory.js; docs/build/MEMORY.md): quoted as said, each with where it came from ──
const quoted = (p, { out = false } = {}) => `<li class="ob-told"><blockquote>${p.under ? `<b>${esc(p.under)}</b>` : ""}${esc(p.words)}</blockquote><p class="ob-why">${esc(p.source)}</p>`
  + (out ? `<button class="yr-gap-x" type="button" data-memory-forget="${esc(p.id)}" aria-label="Take this note out">Take it out</button>` : "") + "</li>";
const toldCard = (title, ps, total = ps.length) => `<section class="ws-card ob-told-c"><header class="ws-card-h"><h2 class="ws-label">${esc(title)} <span class="om-count">${total}</span></h2>${total > ps.length ? `<p class="ws-label ws-count">${ps.length} of ${total}</p>` : ""}</header><ul class="ob-told-l">${ps.map((p) => quoted(p)).join("")}</ul></section>`;
const toldLink = `<a class="ws-card ob-open" href="${businessHref({ told: 1 })}"><span class="ws-label">What you've told Hubris</span><span class="ob-open-t">Notes and documents, kept in your words. Search finds them and says where each came from.</span><span class="ob-open-go" aria-hidden="true">→</span></a>`;

function toldScreen(setup, passages) {
  const { documents } = held(setup?.memory), notes = passages.filter((p) => p.kind === "note").reverse(), rest = passages.filter((p) => !["note", "document"].includes(p.kind));
  const docs = [...documents].reverse().map((d) => `<li class="ob-told"><p class="ob-pair"><b>${esc(d.name)}</b></p><p class="ob-why">${d.text.split("\n").length.toLocaleString("en-US")} lines, kept ${esc(passages.find((p) => p.id === d.id)?.source.split(", kept ").at(-1) ?? "")}</p>`
    + `<button class="yr-gap-x" type="button" data-memory-forget="${esc(d.id)}" aria-label="Take ${esc(d.name)} out">Take it out</button></li>`).join("");
  const card = (title, count, items) => (items ? `<section class="ws-card ob-told-c"><header class="ws-card-h"><h2 class="ws-label">${esc(title)} <span class="om-count">${count}</span></h2></header><ul class="ob-told-l">${items}</ul></section>` : "");
  return `<h1 class="ow-greeting">What you've told Hubris</h1><p class="ow-line">Kept in your own words. Search your business and what fits comes back quoted, with where it came from.</p>`
    + `<p class="ow-said" role="status" aria-live="polite" data-memory-said></p><div class="ob-told-forms">`
    + `<form class="ob-act-f" data-memory-form="note"><label class="ob-in"><span class="ob-in-l">Something to remember</span><textarea class="yr-say-t" name="words" rows="4" maxlength="${MAX_NOTE}" required placeholder="A customer's terms, who to call, how you do it."></textarea></label><div class="ws-actions"><button type="submit" class="ws-btn ws-btn-1">Keep the note</button></div></form>`
    + `<form class="ob-act-f" data-memory-form="document"><label class="ob-in"><span class="ob-in-l">A document's name</span><input type="text" name="name" maxlength="${MAX_NAME}" required></label>`
    + `<label class="ob-in"><span class="ob-in-l">Its words, pasted in</span><textarea class="yr-say-t" name="text" rows="4" required></textarea></label>`
    + `<div class="ws-actions"><button type="submit" class="ws-btn ws-btn-1">Keep the document</button><label class="ws-btn"><input type="file" accept=".txt,.md,text/plain,text/markdown" data-memory-file hidden><span>Choose a text file</span></label></div></form></div>`
    + card("Notes", notes.length, notes.map((p) => quoted(p, { out: true })).join("")) + card("Documents", documents.length, docs) + card("From the call, your gaps and your quotes", rest.length, rest.map((p) => quoted(p)).join(""));
}

/** What the told screen sends: a note, a document, or one taken out. The log names what was kept, never its words, so what is taken out is gone. */
export function memoryAnswer(inputs, asked, { at }) {
  if (!inputs?.rows?.length && !inputs?.bills?.length) return { say: "Send your invoices first." };
  const setup = inputs.setup ?? {}, str = (v) => (typeof v === "string" ? v : "");
  if (asked?.do === "note") {
    const r = keepNote(setup.memory, { words: str(asked.words), at });
    return r.say ? r : { setup: { ...setup, memory: r.memory }, log: { what: "memory_kept", detail: { kind: "note", id: r.note.id } }, said: "Kept. Search for it any time." };
  }
  if (asked?.do === "document") {
    const r = keepDocument(setup.memory, { name: str(asked.name), text: str(asked.text), at });
    return r.say ? r : { setup: { ...setup, memory: r.memory }, log: { what: "memory_kept", detail: { kind: "document", id: r.document.id, name: r.document.name, replaced: r.replaced } },
      said: r.replaced ? `Kept: ${r.document.name}, in place of the one with that name.` : `Kept: ${r.document.name}. Search for anything in it.` };
  }
  if (asked?.do === "forget") {
    const r = forget(setup.memory, str(asked.id));
    return r.say ? r : { setup: { ...setup, memory: r.memory }, log: { what: "memory_forgotten", detail: { id: r.gone.id } }, said: "Taken out. It won't come up again." };
  }
  return { say: "Not here." };
}

/** The documents a thing (or, with none, the whole business) can be printed as, each a link to it filled. */
const docLinks = (kind = null, x = null) => documentsOf(kind).map((d) => `<a class="ws-btn" href="${esc(businessHref({ ...(x ? { thing: kind, key: x._key } : {}), doc: d.id }))}">Print ${esc(d.name.toLowerCase())}</a>`).join("");

/** One document, filled from the map, with where it comes from beside it. */
function docScreen(ont, { doc, thing, key }, business) {
  const d = DOCUMENTS[doc], filled = d.of && d.of !== thing ? { say: `A ${d.name.toLowerCase()} opens from ${THINGS[d.of].name.toLowerCase()} pages.` } : fillDocument(d, ont, { key, business });
  if (filled.say) return `<p class="ws-empty">${esc(filled.say)}</p>`;
  return documentScreen(filled, { back: businessHref(d.of ? { thing, key } : {}), source: filled.thing ? ont.source(filled.thing) : null });
}

/** waiting: the changes the owner's own assistant proposed (lib/owner_proposals.js), shown first on the map. */
export function businessScreen(inputs, params = {}, { discovery = null, business = "", waiting = [] } = {}) {
  if (!inputs?.rows?.length && !inputs?.bills?.length) return `<section class="ob"><h1 class="ow-greeting">Your business</h1><p class="ow-line">Your map fills from your first file: send your invoices and every customer, order and item is on it.</p></section>`;
  const ont = ontologyOf(inputs);
  const { thing, key, q, told, doc, asked } = params;
  if (doc) return `<section class="ob" data-room-body="business">${docScreen(ont, params, inputs.setup?.business || business)}</section>`;
  const passages = passagesOf({ setup: inputs.setup, discovery });
  let body;
  if (q) {
    // what the owner said comes first: the answer to a question asked in words, where the map finds names
    // a search for a kind itself ("orders") lists that kind; a customer or supplier named in full brings only their own
    const kind = Object.values(THINGS).some((t) => [t.name, t.plural].some((w) => fold(w) === fold(q).trim()));
    const said = kind ? [] : recall(passages, q, { names: [...ont.things("customer"), ...ont.things("supplier")].map((x) => x._title) });
    // one kind in full, from "See all", is that kind alone
    body = searchScreen(searchAll(ont, q, thing ? { only: thing, per: SEE_ALL } : {}), { href: businessHref, told: said.length && !thing ? toldCard("What you told Hubris", said) : "" });
  } else if (told) body = toldScreen(inputs.setup, passages);
  else if (thing && key) {
    const x = ont.get(thing, key), said = x ? aboutThing(passages, { kind: thing, key: x._key, title: x._title }) : [];
    body = (asked ? tryCard(ont, thing, key, asked, { href: businessHref }) : "") + (said.length ? toldCard(`What you told Hubris about ${x._title}`, said.slice(0, 8), said.length) : "")
      + objectScreen(ont, thing, key, { href: businessHref, actions: (kind, y) => docLinks(kind, y) + (asked ? "" : tryForm(kind, y)) + actionForms(kind, y), top: trendCard(ont, thing, key) });
  }
  else if (thing) body = (SORTED[thing] ? groupsCard(ont, thing, inputs.setup) : "") + thingScreen(ont, thing, { href: businessHref, list: 50 });
  else body = `${proposalsCard(ont, waiting)}${offersCard(ont)}${groupsWaiting(ont, inputs.setup)}${toldLink}<p class="ws-actions ob-docs">${docLinks()}</p>${mapScreen(ont, { href: businessHref })}`;
  return `<section class="ob" data-room-body="business"><p class="ow-note" role="status" aria-live="polite" data-business-said></p>${q ? "" : SEARCH()}${body}</section>`;
}

const MAX_APART = 2000;
const FULL = (n) => ({ say: `You have answered ${n.toLocaleString("en-US")} of these, as many as Hubris keeps. Write to us to keep more.` });

export function joinAnswer(inputs, answer) {
  const key = String(answer?.key ?? "").slice(0, 600), yes = answer?.yes === true;
  if (!inputs?.rows?.length) return { say: "Send your invoices first." };
  if (key.startsWith("group|")) return groupAnswer(inputs, key, yes);
  const ont = ontologyOf(inputs);
  const p = ont.proposals.find((x) => apartKey(x) === key);
  if (!p) return { say: "That one isn't waiting for you any more. Open Your business again to see what is." };
  const setup = inputs.setup ?? {};
  if (yes) {
    const aliases = { ...(setup.aliases ?? {}) };
    // past what the map reads, a yes would be said and do nothing
    if (Object.keys(aliases[p.kind] ?? {}).length >= MAX_ALIASES) return FULL(MAX_ALIASES);
    aliases[p.kind] = { ...(aliases[p.kind] ?? {}), [p.from]: p.to };
    return { setup: { ...setup, aliases }, log: { what: "join_kept", detail: { kind: p.kind, from: p.from, to: p.to, why: p.why } }, said: `Joined: ${p.said ?? p.from} is ${offerSaid(ont, p).to} on every screen now.` };
  }
  const refused = Array.isArray(setup.apart) ? setup.apart : [];
  if (refused.length >= MAX_APART) return FULL(MAX_APART);
  const apart = [...new Set([...refused, key])];
  return { setup: { ...setup, apart }, log: { what: "join_refused", detail: { kind: p.kind, from: p.from, to: p.to } }, said: "Kept apart. Hubris won't ask about those two again." };
}

// ── actions on one thing: the owner fills a form, Hubris checks it against the map and keeps it (Part 4) ──
/**
 * The actions an owner takes from a thing's page today: the ones Hubris keeps itself (a value set, a quote or a job
 * logged, a price agreed, a material added) and a note, kept in lib/memory.js. A draft and a watch wait for the parts
 * that keep them, so they are not offered here, rather than shown as a button that does nothing.
 */
/** The actions that change the map, and so the ones an owner's own assistant may propose. A note is the owner's own
 *  words (lib/memory.js quotes it back as theirs), so an assistant never writes one. */
export const CHANGES_MAP = (name) => { const a = ACTIONS[name]; return Boolean(a.fills || a.sets || a.edits); };
const KEPT_HERE = (name) => CHANGES_MAP(name) || ACTIONS[name].hands === "notes";
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const said = (name) => cap(name.replace(/_/g, " "));

function field(kind, name, k, spec) {
  const label = `<span class="ob-in-l">${esc(cap(spec.means))}${spec.required ? "" : " <i>(if you have it)</i>"}</span>`;
  const req = spec.required ? " required" : "";
  // the one thing an edit sets is one of the few a file cannot say (lib/ontology.js EDITABLE)
  const choices = name === "edit" && k === "property" ? EDITABLE[kind] : spec.choices;
  if (choices) return `<label class="ob-in">${label}<select name="${esc(k)}"${req}>${choices.map((c) => `<option value="${esc(c)}">${esc(cap(c.replace(/_/g, " ")))}</option>`).join("")}</select></label>`;
  // words long enough to be a paragraph get room for one
  if (spec.type === "text" && spec.max >= 500) return `<label class="ob-in">${label}<textarea class="yr-say-t" name="${esc(k)}" rows="3" maxlength="${spec.max}"${req}></textarea></label>`;
  const type = spec.type === "number" ? `number" step="any" min="0` : spec.type === "date" ? "date" : "text";
  const max = spec.type === "text" ? ` maxlength="${spec.max ?? 120}"` : "";
  return `<label class="ob-in">${label}<input type="${type}" name="${esc(k)}"${max}${req}></label>`;
}

export function actionForms(kind, x) {
  return actionsOf(kind).filter((a) => KEPT_HERE(a.action)).map((a) => {
    const def = ACTIONS[a.action], refused = def.guard?.(x) ?? null;
    if (refused) return `<button type="button" class="ws-btn" disabled title="${esc(refused)}">${esc(said(a.action))}</button>`;
    const inputs = Object.entries(def.inputs).map(([k, spec]) => field(kind, a.action, k, spec)).join("");
    return `<details class="ob-act"><summary class="ws-btn">${esc(said(a.action))}</summary>`
      + `<form class="ob-act-f" data-act="${esc(a.action)}" data-kind="${esc(kind)}" data-key="${esc(x._key)}"><p class="ob-why">${esc(def.means)}</p>${inputs}`
      + `<div class="ws-actions"><button type="submit" class="ws-btn ws-btn-1">Keep</button></div><p class="ow-note" role="status" aria-live="polite" data-act-said></p></form></details>`;
  }).join("");
}

const PREFIX = { quote: "Q-", job: "J-", agreed_price: "A-", material: "M-" };
/** A new entered thing's number: the next free one of its kind, Q-1, Q-2 and on. */
function nextId(kind, list) {
  const keyField = Object.keys(THINGS[kind].fields)[0], taken = new Set(list.map((r) => String(r?.[keyField] ?? "")));
  let i = list.length + 1;
  while (taken.has(`${PREFIX[kind] ?? ""}${i}`)) i++;
  return `${PREFIX[kind] ?? ""}${i}`;
}

/**
 * The owner's action on one thing, as the form sent it: checked against the map (lib/ontology.js checkAction), what
 * it writes worked out (applyAction), and kept in the setup, where the map reads it on every screen after. Pure: the
 * caller keeps { setup } and logs { log }. Or { say }: what to fix, in plain words.
 */
export function actAnswer(inputs, asked, { day = null, at = null } = {}) {
  if (!inputs?.rows?.length && !inputs?.bills?.length) return { say: "Send your invoices first." };
  const name = String(asked?.name ?? ""), kind = String(asked?.kind ?? ""), key = String(asked?.key ?? "").slice(0, 300);
  if (!ACTIONS[name] || !KEPT_HERE(name)) return { say: "That isn't something you can do from here yet." };
  const ont = ontologyOf(inputs);
  // a blank box is not an answer: left out, so a box the owner skipped reads as not given
  const args = Object.fromEntries(Object.entries(asked?.args && typeof asked.args === "object" ? asked.args : {}).filter(([, v]) => v != null && String(v).trim() !== "").map(([k, v]) => [k, String(v).slice(0, 1000)]));
  const c = checkAction(name, { kind, key }, args, ont);
  if (c.say) return { say: c.say };
  const setup = inputs.setup ?? {}, entered = { ...(setup.entered ?? {}) };
  const fills = ACTIONS[name].fills;
  const id = fills ? nextId(fills, Array.isArray(entered[fills]) ? entered[fills] : []) : undefined;
  const w = applyAction(c.action, { id, day });
  let next;
  if (w.entry) {
    const list = Array.isArray(entered[w.entry.kind]) ? entered[w.entry.kind] : [];
    if (list.length >= MAX_ENTERED) return { say: `You have ${MAX_ENTERED} ${THINGS[w.entry.kind].plural.toLowerCase()} kept already. Write to us to keep more.` };
    next = { ...setup, entered: { ...entered, [w.entry.kind]: [...list, w.entry.row] } };
  } else if (w.set) {
    const keyField = Object.keys(THINGS[w.set.kind].fields)[0], thing = ont.get(w.set.kind, w.set.key);
    const list = Array.isArray(entered[w.set.kind]) ? entered[w.set.kind] : [];
    const i0 = list.findIndex((r) => String(r?.[keyField]) === String(thing?.[keyField]));
    if (i0 < 0) return { say: "That one came from a file, so it can't be changed here." };
    next = { ...setup, entered: { ...entered, [w.set.kind]: list.map((r, i) => (i === i0 ? { ...r, ...w.set.values } : r)) } };
  } else if (w.edit) {
    next = { ...setup, edits: [...(Array.isArray(setup.edits) ? setup.edits : []), w.edit].slice(-MAX_EDITS) };
  } else if (w.hand?.to === "notes") {
    const r = keepNote(setup.memory, { words: args.words, about: c.action.target, at: at ?? day });
    if (r.say) return { say: r.say };
    next = { ...setup, memory: r.memory };
    // the log says a note was kept and on what, never its words, so a note taken out is gone
    w.log = { ...w.log, args: {}, id: r.note.id };
  } else return { say: "That isn't something you can do from here yet." };
  // back on the page it was done from, where a new quote, job or price shows among what is linked
  const shown = { thing: kind, key: c.action.target.key };
  return { setup: next, log: { what: "action_taken", detail: w.log }, shown, said: w.hand ? `Your note on ${c.action.target.title} is kept.` : `Kept: ${said(name).toLowerCase()} on ${c.action.target.title}.` };
}

const MAX_KEPT_IDS = 200;
/** The proposals still waiting: none on a business with no file to check them on, and none its setup already holds. */
export const stillWaiting = (list, inputs) => (inputs?.rows?.length || inputs?.bills?.length ? list.filter((p) => !(inputs.setup?.proposals_kept ?? []).includes(p.id)) : []);
/**
 * The owner's yes or no to a change their own assistant proposed (lib/mcp/proposals.js), as it was kept: { id, change }.
 * A yes goes through the same door as the owner's own form (actAnswer), so it is checked again on the files as they
 * stand now. Pure: { status, setup?, log, said } for the caller to keep, or { say }, what is wrong.
 */
export function proposalAnswer(inputs, proposal, yes, { day = null } = {}) {
  const c = proposal?.change ?? {};
  const about = { proposal: proposal?.id ?? null, action: c.action ?? null, kind: c.target?.kind ?? null, key: c.target?.key ?? null, args: c.args ?? {} };
  if (!yes) return { status: "refused", log: { what: "proposal_refused", detail: { ...about, who: "owner", day } }, said: "Not kept. Your AI app can't propose that same change again for 30 days." };
  if (inputs?.rows?.length || inputs?.bills?.length) { const got = checkProposed(c, ontologyOf(inputs)); if (got.say) return { say: got.say }; }
  const r = actAnswer(inputs, { name: c.action, kind: c.target?.kind, key: c.target?.key, args: c.args }, { day });
  if (r.say) return { say: r.say };
  // the log says both: who proposed it and whose yes kept it
  // the setup carries the ids it has taken, so one kept is never kept again whatever happens to its row's own mark
  const setup = { ...r.setup, proposals_kept: [...(r.setup.proposals_kept ?? []), proposal.id].slice(-MAX_KEPT_IDS) };
  return { status: "kept", setup, log: { what: r.log.what, detail: { ...r.log.detail, proposed_by: "assistant", proposal: proposal.id } }, said: r.said };
}

export { fold };
