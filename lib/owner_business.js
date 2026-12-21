/**
 * Your business, in the owner app (docs/build/ONTOLOGY.md, "In the owner app"): the map of the owner's business
 * (lib/ontology.js), opened from the top of Built. It is the field guide's ontology shown to the customer (part 2:
 * the things of their business, keyed and titled the way they say them, and how each connects) on the Workshop's
 * object screens (part 3: one kind's page, one thing's page with a details panel and where it comes from), and the
 * pipeline's join kept with a person (part 1: every source joined into one master list; part 4: a person approves,
 * and it is logged).
 *
 *   businessParams(text)              the screen asked for, read from "thing=customer&key=...&q=..." and nothing else
 *   businessScreen(inputs, params)    the screen's HTML: the map (with the joins offered), one kind, one thing, or search
 *                                     or a document filled from it (doc=quote, lib/document.js)
 *                                     or, on a customer, the form a quote is written on (doc=write_quote, lib/quote.js)
 *   quoteAnswer(inputs, asked, { day })   that form as sent, its prices filled or the quote kept
 *   joinAnswer(inputs, answer)        the owner's yes or no to one offered join: { setup } to save and { log }, or { say }
 *
 * A join is taken only when the map offers it today: the request names the offer and the server finds it again in the
 * owner's own files, so no name comes from the request alone. Pure: no clock, no storage, no network.
 */
import { ACTIONS, apartKey, applyAction, checkAction, checkEntry, fold, MAX_EDITS, maxEntered, ontologyOf, THINGS } from "./ontology.js";
import { mapScreen, objectScreen, thingScreen } from "./ontology_page.js";
import { searchAll, searchScreen } from "./ontology_search.js";
import { DOCUMENTS, documentsOf, fillDocument } from "./document.js";
import { documentScreen } from "./document_page.js";
import { keepQuote, quoteScreen, readQuote } from "./quote.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
/** The owner app's address for a screen of the map: Built stays marked while one is open. */
export const businessHref = (p = {}) => { const q = new URLSearchParams(Object.entries(p).filter(([, v]) => v != null && v !== "")).toString(); return q ? `#business?${q}` : "#business"; };

/** The form a quote is written on, opened from a customer. */
const WRITE = "write_quote";

export function businessParams(text) {
  const sp = new URLSearchParams(String(text ?? "").replace(/^[#?]?(business)?\??/, "").slice(0, 600));
  const thing = sp.get("thing"), doc = sp.get("doc");
  // a shared kind, or the shape of one of the business's own (setup.kinds), checked against its map in businessScreen
  const ok = thing && (Object.hasOwn(THINGS, thing) || /^[a-z][a-z0-9_]{0,39}$/.test(thing));
  return { thing: ok ? thing : null, key: ok ? (sp.get("key") ?? "").slice(0, 300) || null : null, q: (sp.get("q") ?? "").slice(0, 200) || null, ...(doc && (doc === WRITE || Object.hasOwn(DOCUMENTS, doc)) ? { doc } : {}) };
}

/** What the owner is asked about one offered join, in words. */
function offerSaid(ont, p) {
  if (p.kind === "item") {
    const it = ont.things("item").find((x) => x.code === p.to);
    return { what: "A supplier's line and one of your items", from: p.from, to: it ? `${it.item} (${p.to})` : p.to };
  }
  return { what: p.kind === "customer" ? "One customer, typed two ways" : "One supplier, typed two ways", from: p.from, to: p.to };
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
    + `<p class="ws-tool-w">Hubris joins what is plainly one thing by itself. These are close calls, so they wait for you. A yes makes them one on your map and in your lists; you can see each one under its customer, item or supplier.</p>`
    + `<ul class="ob-list">${items}</ul><p class="ow-note" role="status" aria-live="polite" data-join-said></p></section>`;
}

const SEARCH = (q = "") => `<form class="os-box ob-search" role="search" data-business-search><input type="search" name="q" value="${esc(q)}" placeholder="Search customers, items, suppliers, orders..." aria-label="Search your business"><button type="submit" class="ws-btn ws-btn-1">Search</button></form>`;

/** The documents a thing (or, with none, the whole business) can be printed as, each a link to it filled. */
const docLinks = (kind = null, x = null) => documentsOf(kind).map((d) => `<a class="ws-btn" href="${esc(businessHref({ ...(x ? { thing: kind, key: x._key } : {}), doc: d.id }))}">Print ${esc(d.name.toLowerCase())}</a>`).join("")
  + (kind === "customer" ? `<a class="ws-btn" href="${esc(businessHref({ thing: kind, key: x._key, doc: WRITE }))}">Write a quote</a>` : "");

/** One document, filled from the map, with where it comes from beside it. */
function docScreen(ont, { doc, thing, key }, business, day) {
  if (doc === WRITE) {
    const c = thing === "customer" ? ont.get("customer", key) : null;
    return c ? quoteScreen(ont, c, null, { date: day, back: businessHref({ thing, key: c._key }) }) : `<p class="ws-empty">A quote is written from a customer's page.</p>`;
  }
  const d = DOCUMENTS[doc], filled = d.of && d.of !== thing ? { say: `A ${d.name.toLowerCase()} opens from ${THINGS[d.of].name.toLowerCase()} pages.` } : fillDocument(d, ont, { key, business });
  if (filled.say) return `<p class="ws-empty">${esc(filled.say)}</p>`;
  return documentScreen(filled, { back: businessHref(d.of ? { thing, key } : {}), source: filled.thing ? ont.source(filled.thing) : null });
}

export function businessScreen(inputs, params = {}, { business = "", day = "" } = {}) {
  if (!inputs?.rows?.length && !inputs?.bills?.length) return `<section class="ob"><h1 class="ow-greeting">Your business</h1><p class="ow-line">Your map fills from your first file: send your invoices and every customer, order and item is on it.</p></section>`;
  const ont = ontologyOf(inputs);
  const { q, doc } = params, thing = params.thing && Object.hasOwn(ont.kinds, params.thing) ? params.thing : null, key = thing ? params.key : null;
  if (doc) return `<section class="ob" data-room-body="business">${docScreen(ont, params, inputs.setup?.business || business, day)}</section>`;
  let body;
  if (q) body = searchScreen(searchAll(ont, q), { href: businessHref });
  else if (thing && key) body = objectScreen(ont, thing, key, { href: businessHref, actions: (kind, x, map) => docLinks(kind, x) + actionForms(kind, x, map) });
  else if (thing) body = thingScreen(ont, thing, { href: businessHref, list: 50, add: addForm });
  else body = `${offersCard(ont)}<p class="ws-actions ob-docs">${docLinks()}</p>${mapScreen(ont, { href: businessHref })}`;
  return `<section class="ob" data-room-body="business">${q ? "" : SEARCH()}${body}</section>`;
}

const MAX_APART = 500;

export function joinAnswer(inputs, answer) {
  const key = String(answer?.key ?? "").slice(0, 600), yes = answer?.yes === true;
  if (!inputs?.rows?.length) return { say: "Send your invoices first." };
  const ont = ontologyOf(inputs);
  const p = ont.proposals.find((x) => apartKey(x) === key);
  if (!p) return { say: "That one isn't waiting for you any more. Open Your business again to see what is." };
  const setup = inputs.setup ?? {};
  if (yes) {
    const aliases = { ...(setup.aliases ?? {}) };
    aliases[p.kind] = { ...(aliases[p.kind] ?? {}), [p.from]: p.to };
    return { setup: { ...setup, aliases }, log: { what: "join_kept", detail: { kind: p.kind, from: p.from, to: p.to, why: p.why } }, said: `Joined: ${p.from} is ${offerSaid(ont, p).to} on your map and in your lists now.` };
  }
  const apart = [...new Set([...(Array.isArray(setup.apart) ? setup.apart : []), key])].slice(-MAX_APART);
  return { setup: { ...setup, apart }, log: { what: "join_refused", detail: { kind: p.kind, from: p.from, to: p.to } }, said: "Kept apart. Hubris won't ask about those two again." };
}

// ── actions on one thing: the owner fills a form, Hubris checks it against the map and keeps it (Part 4) ──
/**
 * The actions an owner takes from a thing's page today: the ones Hubris keeps itself (a value set, a quote or a job
 * logged, a price agreed, a material added). A draft, a watch and a note wait for the parts that keep them, so they
 * are not offered here, rather than shown as a button that does nothing.
 */
const KEPT_HERE = (name) => { const a = ACTIONS[name]; return Boolean(a.fills || a.sets || a.edits); };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const said = (name) => cap(name.replace(/_/g, " "));

function field(kind, name, k, spec, ont) {
  const label = `<span class="ob-in-l">${esc(cap(spec.means))}${spec.required ? "" : " <i>(if you have it)</i>"}</span>`;
  const req = spec.required ? " required" : "";
  // what an edit sets: one of the few things a file cannot say, or anything on a thing of the business's own
  const choices = name === "edit" && k === "property" ? ont.editable(kind) : spec.choices;
  if (choices) return `<label class="ob-in">${label}<select name="${esc(k)}"${req}>${spec.required ? "" : '<option value="">Not said</option>'}${choices.map((c) => `<option value="${esc(c)}">${esc(cap(c.replace(/_/g, " ")))}</option>`).join("")}</select></label>`;
  const type = spec.type === "number" ? `number" step="any" min="0` : spec.type === "date" ? "date" : "text";
  const max = spec.type === "text" ? ` maxlength="${spec.max ?? 120}"` : "";
  return `<label class="ob-in">${label}<input type="${type}" name="${esc(k)}"${max}${req}></label>`;
}

export function actionForms(kind, x, ont) {
  return ont.actionsOf(kind).filter((a) => KEPT_HERE(a.action)).map((a) => {
    const def = ACTIONS[a.action], refused = def.guard?.(x) ?? null;
    if (refused) return `<button type="button" class="ws-btn" disabled title="${esc(refused)}">${esc(said(a.action))}</button>`;
    const inputs = Object.entries(def.inputs).map(([k, spec]) => field(kind, a.action, k, spec, ont)).join("");
    return `<details class="ob-act"><summary class="ws-btn">${esc(said(a.action))}</summary>`
      + `<form class="ob-act-f" data-act="${esc(a.action)}" data-kind="${esc(kind)}" data-key="${esc(x._key)}"><p class="ob-why">${esc(def.edits && ont.kinds[kind].own ? "Change anything about it but its name." : def.means)}</p>${inputs}`
      + `<div class="ws-actions"><button type="submit" class="ws-btn ws-btn-1">Keep</button></div><p class="ow-note" role="status" aria-live="polite" data-act-said></p></form></details>`;
  }).join("");
}

/** The form that enters one thing of a kind of the business's own (lib/ontology.js checkEntry), from the kind's page. */
export function addForm(kind, ont) {
  const def = ont.kinds[kind];
  const inputs = Object.entries(def.fields).map(([p, f]) => field(kind, "add", p, { type: f.type, means: p.replace(/_/g, " "), max: 300, required: def.required.includes(p), choices: f.type === "yes/no" ? ["yes", "no"] : def.choices?.[p] })).join("");
  return `<div class="ws-actions om-obj-acts"><details class="ob-act"><summary class="ws-btn">Add ${esc(aThing(def))}</summary>`
    + `<form class="ob-act-f" data-act="add" data-kind="${esc(kind)}" data-key=""><p class="ob-why">${esc(def.means)}</p>${inputs}`
    + `<div class="ws-actions"><button type="submit" class="ws-btn ws-btn-1">Keep</button></div><p class="ow-note" role="status" aria-live="polite" data-act-said></p></form></details></div>`;
}
const aThing = (def) => `${/^[aeiou]/i.test(def.name) ? "an" : "a"} ${def.name.toLowerCase()}`;

const PREFIX = { quote: "Q-", quote_line: "L-", job: "J-", agreed_price: "A-", material: "M-" };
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
export function actAnswer(inputs, asked, { day = null } = {}) {
  if (!inputs?.rows?.length && !inputs?.bills?.length) return { say: "Send your invoices first." };
  const name = String(asked?.name ?? ""), kind = String(asked?.kind ?? ""), key = String(asked?.key ?? "").slice(0, 300);
  const adds = name === "add";
  if (!adds && !(Object.hasOwn(ACTIONS, name) && KEPT_HERE(name))) return { say: "That isn't something you can do from here yet." };
  const ont = ontologyOf(inputs);
  // a blank box is not an answer: left out, so a box the owner skipped reads as not given
  const args = Object.fromEntries(Object.entries(asked?.args && typeof asked.args === "object" ? asked.args : {}).filter(([, v]) => v != null && String(v).trim() !== "").map(([k, v]) => [k, String(v).slice(0, 1000)]));
  const setup = inputs.setup ?? {}, entered = { ...(setup.entered ?? {}) };
  if (adds) {
    const c = checkEntry(kind, args, ont, { day });
    if (c.say) return { say: c.say };
    const list = Array.isArray(entered[kind]) ? entered[kind] : [], def = ont.kinds[kind], names = c.entry.row[def.keyProp];
    return { setup: { ...setup, entered: { ...entered, [kind]: [...list, c.entry.row] } }, log: { what: "action_taken", detail: { action: "add", kind, key: fold(names), args: c.entry.row, who: "owner", day } },
      shown: { thing: kind, key: fold(names) }, said: `Kept: ${names} is on your map.` };
  }
  const c = checkAction(name, { kind, key }, args, ont);
  if (c.say) return { say: c.say };
  const fills = ACTIONS[name].fills;
  const id = fills ? nextId(fills, Array.isArray(entered[fills]) ? entered[fills] : []) : undefined;
  const w = applyAction(c.action, { id, day });
  let next;
  if (w.entry) {
    const list = Array.isArray(entered[w.entry.kind]) ? entered[w.entry.kind] : [];
    if (list.length >= maxEntered(w.entry.kind)) return { say: `You have ${maxEntered(w.entry.kind)} ${THINGS[w.entry.kind].plural.toLowerCase()} kept already. Write to us to keep more.` };
    next = { ...setup, entered: { ...entered, [w.entry.kind]: [...list, w.entry.row] } };
  } else if (w.set) {
    const def = ont.kinds[w.set.kind], keyField = def.keyProp ?? Object.keys(def.fields)[0], thing = ont.get(w.set.kind, w.set.key);
    const list = Array.isArray(entered[w.set.kind]) ? entered[w.set.kind] : [];
    const at = list.findIndex((r) => String(r?.[keyField]) === String(thing?.[keyField]));
    if (at < 0) return { say: "That one came from a file, so it can't be changed here." };
    next = { ...setup, entered: { ...entered, [w.set.kind]: list.map((r, i) => (i === at ? { ...r, ...w.set.values } : r)) } };
  } else if (w.edit) {
    next = { ...setup, edits: [...(Array.isArray(setup.edits) ? setup.edits : []), w.edit].slice(-MAX_EDITS) };
  } else return { say: "That isn't something you can do from here yet." };
  // back on the page it was done from, where a new quote, job or price shows among what is linked
  const shown = { thing: kind, key: c.action.target.key };
  return { setup: next, log: { what: "action_taken", detail: w.log }, shown, said: `Kept: ${said(name).toLowerCase()} on ${c.action.target.title}.` };
}

/**
 * The quote form as sent (lib/quote.js): do "price" fills what is empty and gives the form back; do "keep" keeps it once
 * every price has been in front of the owner. { html, said } alone, or with { setup, log, go } when it is kept.
 */
export function quoteAnswer(inputs, asked, { day = null } = {}) {
  if (!inputs?.rows?.length && !inputs?.bills?.length) return { say: "Send your invoices first." };
  const ont = ontologyOf(inputs), q = readQuote(ont, asked);
  if (!q.customer) return { say: q.say };
  const k = asked?.do === "keep" ? keepQuote(inputs, q, { on: day, nextId }) : { say: q.say ?? "Every line has a price. Look them over, then keep it." };
  if (k.setup) return { setup: k.setup, log: k.log, said: `Kept as ${k.quote}.`, go: businessHref({ thing: "quote", key: k.quote, doc: "quote" }) };
  const html = `<section class="ob" data-room-body="business">${quoteScreen(ont, q.customer, q, { back: businessHref({ thing: "customer", key: q.customer._key }), said: k.say })}</section>`;
  return { html, said: k.say };
}

export { fold };
