/**
 * Your business, in the owner app (docs/build/ONTOLOGY.md, "In the owner app"): the map of the owner's business
 * (lib/ontology.js), opened from the top of Build. It is the field guide's ontology shown to the customer (part 2:
 * the things of their business, keyed and titled the way they say them, and how each connects) on the Workshop's
 * object screens (part 3: one kind's page, one thing's page with a details panel and where it comes from), and the
 * pipeline's join kept with a person (part 1: every source joined into one master list; part 4: a person approves,
 * and it is logged).
 *
 * And each built list, opened (lib/owner_tool.js): "tool=Late+invoices", its filters ("f.kind=Shop") and its chosen row.
 *
 *   businessParams(text)              the screen asked for, read from "thing=customer&key=...&q=..." and nothing else
 *                                     (price=5&cost=3 on a thing: a change tried on it, lib/what_if.js)
 *                                     file=1 asks for the screen as a spreadsheet, print=1 for a built list as a page to
 *                                     print, report=1 for the weekly report (lib/get_out.js, lib/weekly_report.js)
 *   businessScreen(inputs, params, ctx)   the screen's HTML: the map (with the joins offered), one kind, one thing, search,
 *                                     a document filled from it (doc=quote, lib/document.js), the owner's papers
 *                                     (lib/owner_papers.js), or every one of a kind to fill in at once (sheet=1,
 *                                     lib/bulk_edit.js), or paperwork for a whole list (batch=purchase_order,
 *                                     lib/owner_paperwork.js), or, on a customer, the form a quote
 *                                     is written on (doc=write_quote, lib/quote.js), as this person may see it (lib/access.js; the owner's when
 *                                     no seat is given), each with what the owner told Hubris (lib/memory.js), quoted
 *                                     with its source. ctx: { setup, reads (papers can be read here), said, business,
 *                                     discovery, seat, waiting, day }
 *   businessFile(inputs, params, { business, seat })   that screen, whole, as a spreadsheet
 *   quoteAnswer(inputs, asked, { day, seat })   that form as sent, its prices filled or the quote kept
 *   actAnswer(inputs, asked, { day, at, seat })   an action on one thing (lib/ontology.js ACTIONS), or, on a kind of the
 *                                     business's own, "add" one, "change" everything on it at once (its name too), "take_out"
 *                                     and "put_back" (what is taken out waits whole in setup.taken_out): { setup, log, shown, said, added } or { say }
 *   memoryAnswer(inputs, asked, { at })  a note or a document kept, or one taken out: { setup, log, said } or { say }
 *   proposalAnswer(inputs, p, yes)    the owner's yes or no to a change their own assistant proposed (lib/owner_proposals.js)
 *   sheetAnswer(inputs, asked, { day, seat })   the sheet's changes, kept all together or not at all
 *   moveAnswer(inputs, asked, { day, at, seat, me })   a card moved on a board or a calendar (lib/move.js), as the action it is
 *   makeAnswer(inputs, asked, { day, seat })   paperwork for a whole list, made, or a purchase order taken back (lib/owner_paperwork.js)
 *   ownSheetAnswer(inputs, asked, { day, at, seat })   a kind of the business's own filled from a spreadsheet (lib/own_sheet.js)
 *   joinAnswer(inputs, answer)        the owner's yes or no to one offered join, or one group of a kind (lib/sort_text.js):
 *                                     { setup } to save, { log } and the screen to show after (shown), or { say }
 *
 * A join is taken only when the map offers it today: the request names the offer and the server finds it again in the
 * owner's own files, so no name comes from the request alone. Pure: no clock, no storage, no network.
 */
import { lateSaid } from "./past_due.js";
import { missingCard } from "./onboarding_page.js";
import { appParams, appScreen } from "./software_door.js";
import { madeParams, madeScreen } from "./built/page.js";
import { ACTIONS, addOne, apartKey, applyAction, article, checkAction, checkEntry, fold, heldRows, isDay, MAX_ALIASES, maxEntered, mayTake, ontologyOf, ownValue, roomOf, takenOut, THINGS, wasTakenOut } from "./ontology.js";
import { askedOnce, noneOf } from "./resolve.js";
import { cameOf } from "./came.js";
import { NOT_YOURS, blind, seatOf, veil } from "./access.js";
import { listFor } from "./access_lists.js";
import { standsOn } from "./build_map.js";
import { lettered, spelled } from "./spelled.js";
import { isStamp, timeSaid } from "./day_time.js";
import { changesOn, keyMoved, lineChanged, rowAt, stands } from "./line_changes.js";
import { dayShort, mapScreen, objectScreen, thingScreen } from "./ontology_page.js";
import { OFF_PAPERS } from "./off_screen.js";
import { handleGap, isGapKey } from "./map_gaps.js";
import { isOddKey, rightAnswer } from "./odd.js";
import { thingTop } from "./thing_top.js";
import { markLines } from "./order_marks.js";
import { keptSaid, LOOKS, PROPERTY, readArgs, readDay } from "./act_words.js";
import { searchAll, searchScreen, softCard, unseenIn } from "./ontology_search.js";
import { ask, askList, examples } from "./ask.js";
import { countsCard } from "./counts_said.js";
import { withLive } from "./built/live_lists.js";
import { answerCard, askChips } from "./ask_page.js";
import { papersCard, papersScreen } from "./owner_papers.js";
import { ROWS, builtScreen, listNamed, toolParams } from "./owner_tool.js";
import { answerDraft, answered, asksList, draftLists, draftsOf, olderOf } from "./ai_draft.js";
import { withNo } from "./said_no.js";
import { withoutDone } from "./ai_yes.js";
import { aiText, ownerSay } from "./ai_words.js";
import { buildParams, buildScreenOf } from "./build_screen.js";
import { doubtNotes, namesLine, namesScreen, notesHtml, readsIn } from "./line_names.js";
import { namedLists, sameList, toolOf } from "./own.js";
import { changesAnswer, keepEdits, NO_ROOM, sheetParams, sheetScreen, SHEETS } from "./bulk_edit.js";
import { CHANGED_SINCE, checkProposed, proposalsCard, standsNow } from "./owner_proposals.js";
import { aboutThing, forget, held, keepDocument, keepNote, MAX_NAME, MAX_NOTE, passagesOf, recall } from "./memory.js";
import { DOCUMENTS, documentsOf, fillDocument } from "./document.js";
import { documentScreen } from "./document_page.js";
import { freeFields, freeWords } from "./ai_gate.js";
import { aiSaid } from "./worked_out.js";
import { ON_KIND, fileOf, kindOut, lastDay, listAt, listOut, outRow, paperOf } from "./get_out.js";
import { REPORT, reportOuts, reportScreen } from "./report_page.js";
import { boxCard, listRows, paperLinks, paperParams, paperScreen, paperworkAnswer } from "./owner_paperwork.js";
import { letterheadOf } from "./paperwork.js";
import { keepQuote, quoteScreen, readQuote } from "./quote.js";
import { kindScreen } from "./own_kind.js";
import { shapeParams, shapeScreen } from "./shape.js";
import { onMap } from "./pile_keep.js";
import { NOT_YOUR_FILE, addSent, filesIn, heldOf, mayTakeOut, outsOf } from "./files_sent.js";
import { TAKES_OUT, lineBack, lineOut, linesOutOf, nextId } from "./lines_out.js";
import { dropPanel, dropShows, outPanel, sendButton } from "./pile_page.js";
import { filesScreen, sideFiles } from "./files_page.js";
import { fileMap } from "./build_map.js";
import { ownersAlone, readBy, warned } from "./stands_on.js";
import { bestSheet, keepSheet, readSheet, renameInSheet, sealOf, sheetView, takeOutSheet } from "./own_sheet.js";
import { pageParams, seenPage } from "./pages.js";
import { editScreen, pageScreen } from "./pages_page.js";
import { ruleParams, ruleScreen } from "./rule_page.js";
import { kindsOf, ruleReads } from "./rule_book.js";
import { boardOf, picksOf } from "./work.js";
import { answeredOf, groupsOf, sharesOf, SORTED } from "./sort_text.js";
import { tile } from "./icons.js";
import { moveOf, moverOf } from "./move.js";
import { viewKey, viewParams, viewProposals, viewTool, viewsOf } from "./board_views.js";
import { propSaid, runTool } from "./tool.js";
import { waitsSaid } from "./waiting.js";
import { pairsHtml } from "./one_bill.js";
import { toolScreen } from "./tool_page.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
/** The owner app's address for a screen of the map: Built stays marked while one is open. */
export const businessHref = (p = {}) => { const q = new URLSearchParams(Object.entries(p).filter(([, v]) => v != null && v !== "")).toString(); return q ? `#business?${q}` : "#business"; };

/** The form a quote is written on, opened from a customer. */
export const WRITE = "write_quote";

export function businessParams(text) {
  const sp = new URLSearchParams(String(text ?? "").replace(/^[#?]?(business)?\??/, "").slice(0, 4000));
  const thing = sp.get("thing"), doc = sp.get("doc");
  // a shared kind, or the shape of one of the business's own (setup.kinds), checked against its map in businessScreen
  const ok = thing && (Object.hasOwn(THINGS, thing) || /^[a-z][a-z0-9_]{0,39}$/.test(thing));
  return { thing: ok ? thing : null, key: ok ? (sp.get("key") ?? "").slice(0, 300) || null : null, q: (sp.get("q") ?? "").slice(0, 200) || null, ...(doc && (doc === WRITE || Object.hasOwn(DOCUMENTS, doc)) ? { doc } : {}), ...(ok && /^[a-z0-9_]{1,100}$/.test(sp.get("all") ?? "") ? { all: sp.get("all") } : {}), ...(sp.get("told") ? { told: true } : {}), ...(sp.get("papers") ? { papers: true } : {}), ...(sp.get("moved") ? { moved: sp.get("moved").slice(0, 40) } : {}), ...(ok && sp.get("key") && sp.get("trail") ? { trail: true } : {}), ...(sp.get("files") ? { files: true, ...(sp.get("at") ? { at: sp.get("at").slice(0, 300) } : {}) } : {}), ...(sp.get("list") ? { list: true } : {}), ...(ok && /^[a-z][a-z0-9_]{0,59}$/.test(sp.get("sort") ?? "") ? { sort: sp.get("sort"), ...(sp.get("down") ? { down: true } : {}) } : {}), ...(sp.get("define") ? { define: true, called: (sp.get("name") ?? "").replace(/\s+/g, " ").trim().slice(0, 40) } : {}), ...appParams(sp), ...madeParams(sp), ...viewParams(sp), ...toolParams(sp), ...buildParams(sp), ...shapeParams(sp), ...pageParams(sp), ...ruleParams(sp), ...sheetParams(sp, thing), ...paperParams(sp),
    ...(sp.get("report") ? { report: true } : {}), ...(sp.get("names") ? { names: sp.get("names") === "1" ? true : sp.get("names").slice(0, 200) } : {}), ...(sp.get("print") && sp.get("tool") ? { print: true } : {}), ...(/^[1-9]\d{0,2}$/.test(sp.get("file") ?? "") ? { file: Number(sp.get("file")) } : {}) };
}

/** What the owner is asked about one offered join, in words. */
export function offerSaid(ont, p) {
  if (p.kind === "item") {
    const it = ont.things("item").find((x) => x.code === p.to);
    return { what: "Maybe one item under two names", from: p.said ? `${p.said} (${p.from})` : p.from, to: it ? `${it.item} (${p.to})` : p.to };
  }
  return { what: p.short ? `Maybe short for one of your ${p.kind}s` : p.kind === "customer" ? "Maybe one customer, typed two ways" : "Maybe one supplier, typed two ways", from: p.from, to: p.to };
}
/** One short name that could be several, as it is asked. */
export const whoIs = (p) => `Which ${p.kind} is this on your sheets?`;
/** Its presses: each name it could be, and none of them. */
const pressEach = (ont, p, cls) => `${p.tos.map((t) => `<button type="button" class="${cls}" data-join="${esc(t.key)}" data-join-yes="1">${esc(offerSaid(ont, { ...p, to: t.to }).to)}</button>`).join("")}<button type="button" class="${cls}" data-join="${esc(p.key)}" data-join-yes="0">None of these</button>`;

/** So many close calls stand at once, beside every short name on their sheets, which are all asked on the one screen. */
const OFFERS = 12, SHORTS = 60;
/** The joins the map offers, each with a yes and a no, and the short names on their sheets it joined by itself, each with a way back. A yes joins it everywhere; a no is kept so it is not asked again. */
function offersCard(ont) {
  const all = askedOnce(ont.proposals), shorts = all.filter((p) => p.short), ps = [...shorts.slice(0, SHORTS), ...all.filter((p) => !p.short).slice(0, OFFERS)], did = ont.joined.filter((j) => j.short);
  if (!ps.length && !did.length) return "";
  const joined = did.length ? `<details class="ob-rest"${ps.length ? "" : " data-joined"}><summary>${did.length.toLocaleString("en-US")} short name${did.length === 1 ? "" : "s"} on your sheets joined by ${did.length === 1 ? "itself" : "themselves"}</summary><ul class="ob-list">${did.slice(0, SHORTS * 2).map((j) => `<li class="ob-offer is-row"><p class="ob-pair"><b>${esc(j.from)}</b> <span aria-hidden="true">→</span> <b>${esc(j.to)}</b></p><div class="ws-actions"><button type="button" class="ws-btn" data-join="${esc(apartKey(j))}" data-join-yes="0">Not the same</button></div></li>`).join("")}</ul></details>` : "";
  if (!ps.length) return `<section class="ws-card ob-offers" aria-labelledby="ob-offers-h"><header class="ws-card-h"><h2 class="ws-label" id="ob-offers-h">Names on your sheets</h2></header>${joined}<p class="ow-note" role="status" aria-live="polite" data-join-said></p></section>`;
  const items = ps.map((p) => {
    const o = offerSaid(ont, p), key = esc(p.key);
    if (p.tos.length > 1) return `<li class="ob-offer"><p class="ws-label">${esc(whoIs(p))}</p><p class="ob-pair"><b>${esc(o.from)}</b></p><p class="ob-why">${esc(p.why)}</p><div class="ws-actions">${pressEach(ont, p, "ws-btn")}</div></li>`;
    return `<li class="ob-offer is-row">${tile("join")}<p class="ws-label">${esc(o.what)}</p><p class="ob-pair"><b>${esc(o.from)}</b> <span aria-hidden="true">→</span> <b>${esc(o.to)}</b></p><p class="ob-why">${esc(p.why)}</p>`
      + `<div class="ws-actions"><button type="button" class="ws-btn ws-btn-1" data-join="${key}" data-join-yes="1">The same</button><button type="button" class="ws-btn" data-join="${key}" data-join-yes="0">Not the same</button></div></li>`;
  }).join("");
  return `<section class="ws-card ob-offers" aria-labelledby="ob-offers-h"><header class="ws-card-h"><h2 class="ws-label" id="ob-offers-h">Are these the same? · ${all.length}</h2></header>`
    + `<p class="ws-tool-w">Hubris joins two names by itself only when they say the same thing, or when a short name on your sheets can be only one of yours. These are close calls, so they wait for you. A yes makes them one on your map and in your lists.</p>`
    + `<ul class="ob-list">${items}</ul>${all.length > ps.length ? `<p class="ow-note">${all.length - ps.length} more after these. Answer one and the next comes up.</p>` : ""}${joined}<p class="ow-note" role="status" aria-live="polite" data-join-said></p></section>`;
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
  const [dollars] = DOLLARS[kind], one = THINGS[kind].name.toLowerCase(), many = THINGS[kind].plural.toLowerCase(), wait = groups.filter((g) => g.state === "waiting");
  const count = (n) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
  const link = (x) => `<a href="${esc(businessHref({ thing: kind, key: x._key }))}">${esc(x._title)}</a>`;
  const names = (xs) => { const list = [...xs].sort((a, b) => (b[dollars] ?? 0) - (a[dollars] ?? 0)), rest = list.slice(NAMED); return list.slice(0, NAMED).map(link).join(" · ") + (rest.length ? `<details class="ob-rest"><summary>and ${rest.length.toLocaleString("en-US")} more</summary>${rest.slice(0, SEE_ALL).map(link).join(" · ")}</details>` : ""); };
  const button = (group, yes, words, main) => `<button type="button" class="ws-btn${main ? " ws-btn-1" : ""}" data-join="${esc(`group|${kind}|${group}`)}" data-join-yes="${yes}">${esc(words)}</button>`;
  const items = groups.map((g) => {
    return `<li class="ob-offer is-row"><p class="ob-pair"><b>${esc(g.group)}</b> · ${count(g.things.length)}</p><div class="ob-why">${names(g.things)}</div>`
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
  if (!hit.length) return { say: "That group isn't waiting for you any more. Open Poneglyph again to see what is." };
  const had = answeredOf(kind, setup), names = hit.map((g) => g.group), off = !yes && hit.some((g) => g.undo);
  const next = { yes: yes ? [...new Set([...had.yes, ...names])] : had.yes.filter((g) => !names.includes(g)), no: yes || off ? had.no.filter((g) => !names.includes(g)) : [...new Set([...had.no, ...names])] };
  // how the list stood at the first yes: read by it ever after, so what is kept stays where the owner saw it
  if (next.yes.length) next.shares = had.shares ?? sharesOf(kind, ont.things(kind).map((x) => x._title));
  return { setup: { ...setup, groups: { ...(setup.groups ?? {}), [kind]: next } }, shown: { thing: kind }, log: { what: yes ? "group_kept" : off ? "group_taken_off" : "group_refused", detail: { kind, groups: names } },
    said: yes ? `Kept: ${names.length === 1 ? `${names[0]} is` : `${names.length} groups are`} on your map.` : off ? `${names[0]} is off your map.` : `Left out: ${names[0]}. You can still keep it from this page.` };
}

/** One kind's results in full, from "See all". */
const SEE_ALL = 200;
/** A place to go from the map: its icon, its name and what is there. */
const place = (to, icon, name, says) => `<a class="ws-card ob-open" href="${esc(businessHref(to))}">${tile(icon)}<span class="ws-label">${esc(name)}</span><span class="ob-open-t">${esc(says)}</span><span class="ob-open-go" aria-hidden="true">→</span></a>`;

// ── what the owner told Hubris (lib/memory.js; docs/build/MEMORY.md): quoted as said, each with where it came from ──
const quoted = (p, { out = false } = {}) => `<li class="ob-told"><blockquote>${p.under ? `<b>${esc(p.under)}</b>` : ""}${esc(p.words)}</blockquote><p class="ob-why">${esc(p.source)}</p>`
  + (out ? `<button class="yr-gap-x" type="button" data-memory-forget="${esc(p.id)}" aria-label="Take this note out">Take it out</button>` : "") + "</li>";
const toldCard = (title, ps, total = ps.length) => `<section class="ws-card ob-told-c"><header class="ws-card-h"><h2 class="ws-label">${esc(title)} <span class="om-count">${total}</span></h2>${total > ps.length ? `<p class="ws-label ws-count">${ps.length} of ${total}</p>` : ""}</header><ul class="ob-told-l">${ps.map((p) => quoted(p)).join("")}</ul></section>`;
const toldLink = place({ told: 1 }, "words", "What you've told Hubris", "Notes and documents, kept in your words. Search finds them and says where each came from.");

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
  if (!onMap(inputs)) return { say: "Send your invoices first." };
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

/** A customer's phone and email, where the owner's setup carries them. */
/** The linked tables that the top of the page (lib/thing_top.js) already says better, left out under it. */
const SAID_ON_TOP = { order: ["has_line"], customer: ["pays", "told_you", "invoice_wrong"], supplier: ["bill_wrong"], item: ["line_item", "price_item"] };
const contactOf = (setup, x) => (x?._kind === "customer" ? (Array.isArray(setup?.accounts) ? setup.accounts : []).find((a) => fold(a?.name) === x._key) ?? null : null);

const OWNER = seatOf({ role: "owner" });
/** From a kind's page, its boards and calendars (lib/board_views.js), once there is something to put on one. */
/** The kinds whose pages say what they buy: a file of supplier bills that waits is said on them. */
const BOUGHT = ["supplier", "supplier_bill", "item", "material", "purchase_order"];
const viewLinks = (ont, thing, here = null) => { const views = ont.things(thing).length ? viewsOf(ont, thing) : []; return views.length ? `<nav class="ws-actions ob-docs" aria-label="Ways to see them">${views.map((v) => `<a class="ws-btn" href="${esc(businessHref({ thing, view: v.view, by: v.by }))}"${here === viewKey(thing, v) ? ' aria-current="true"' : ""}>${esc(v.name)}</a>`).join("")}</nav>` : ""; };

/** One of them, open. A full seat may keep it as a list, in Hubris and on Today, as it keeps any that is ready. */
function viewScreen(inputs, ont, thing, { view, by, at, span }, { seat, day }) {
  const many = ont.kinds[thing].plural, back = `<p class="om-back"><a href="${esc(businessHref({ thing }))}">← Back to ${esc(many.toLowerCase())}</a></p>`;
  const tool = viewTool(ont, thing, { view, by }, seat, inputs);
  if (!tool) return `${back}<p class="ws-empty">${esc(ont.hides?.(thing) || ont.hides?.(thing, by) ? HIDDEN(`That view of ${many.toLowerCase()} is`) : "That view isn't here any more.")}</p>`;
  // the same view kept from the owner's own words carries the key of what they said, so it is known by what it shows
  const key = viewKey(thing, { view, by }), lists = namedLists(inputs.own), own = lists.length ? viewProposals(inputs).find((p) => p.key === key)?.own : null;
  const kept = lists.find((o) => o.proposed === key) ?? (own && lists.find((o) => sameList(o, own)));
  const keep = !seat.full || !inputs.rows?.length ? "" : kept ? `<p class="ow-note">You have this one on: <a href="${esc(businessHref({ tool: kept.name }))}">${esc(kept.name)}</a>, in Hubris and on Today.</p>`
    : `<div class="ws-actions"><button class="ow-yes" type="button" data-own-keep="${esc(key)}">Turn it on</button><p class="ow-note">Turning it on puts it in Hubris and shows what is on it on Today every morning. It sends nothing.</p></div>`;
  const r = runTool(tool, ont, { view: { at, span, today: day } });
  return `${back}${viewLinks(ont, thing, key)}<p class="ow-said" role="status" aria-live="polite" data-yours-said></p>`
    + toolScreen(r, { all: businessHref({ thing }), open: (k) => businessHref({ thing, key: k }), turn: (t) => businessHref({ thing, view, by, ...t }) }) + keep;
}

/** This person's map: the business's own, with what their seat may not see taken out, and whose it is. */
export const mapFor = (whole, seat) => {
  const ont = veil(whole, seat);
  // the whole map is shared by all that ask for it in one request, so whose it is is laid over it, never written on it
  return ont === whole ? Object.create(whole, { seat: { value: seat, enumerable: true } }) : Object.assign(ont, { seat });
};

/** May this person print it? Only when nothing it prints is hidden from them; one that works out lists reads everything. */
export const mayPrint = (ont, d) => ont.seat.full || (d.of != null && !ont.hides?.(d.of) && d.blocks.every((b) => b.block === "blank"
  || (b.block === "total" ? [b.property, b.late].every((p) => !p || !ont.hides?.(b.kind ?? d.of, p)) : b.block !== "list" && b.show.every((s) => !ont.hides?.(b.kind ?? d.of, s.property)))));

/** The documents a thing (or, with none, the whole business) can be printed as, each a link to it filled. */
const docLinks = (ont, kind = null, x = null) => documentsOf(kind).filter((d) => mayPrint(ont, DOCUMENTS[d.id])).map((d) => `<a class="ws-btn" href="${esc(businessHref({ ...(x ? { thing: kind, key: x._key } : {}), doc: d.id }))}">Print ${esc(d.name.toLowerCase())}</a>`).join("")
  // one supplier's, from its own page;

/** May this person write a quote? One who may log one, and may see every price it is filled from. */
const mayQuote = (ont) => mayTake(ont.seat.role, "log_quote") && ont.seat.prices;

/** Bills of one supplier that may be counted twice, asked on its page (lib/one_bill.js). */
function mayBeOne(inputs, ont, thing, x, day) {
  if (!x || thing !== "supplier" || !ont.seat.costs) return "";
  return pairsHtml(inputs, { day, quiet: true, may: ont.seat.full, of: (who) => ont.get("supplier", who)?._key === x._key });
}

/**
 * One document, filled from the map, with where it comes from beside it. One this person may print holds nothing hidden
 * from them, so it is filled from the whole map: which lines are credits is read from their dollars.
 */
function docScreen(ont, whole, { doc, thing, key }, { business, from }, day) {
  if (doc === WRITE) {
    if (!mayQuote(ont)) return `<p class="ws-empty">${esc(HIDDEN("Writing a quote is"))}</p>`;
    const c = thing === "customer" ? ont.get("customer", key) : null;
    return c ? quoteScreen(ont, c, null, { date: day, back: businessHref({ thing, key: c._key }) }) : `<p class="ws-empty">A quote is written from a customer's page.</p>`;
  }
  const d = DOCUMENTS[doc];
  if (OFF_PAPERS.has(doc)) return `<p class="ws-empty">That page isn't made here any more.</p>`;
  if (!mayPrint(ont, d)) return `<p class="ws-empty">${esc(HIDDEN(`A ${d.name.toLowerCase()} is`))}</p>`;
  const filled = d.of && d.of !== thing ? { say: `A ${d.name.toLowerCase()} opens from ${THINGS[d.of].name.toLowerCase()} pages.` } : { ...fillDocument(d, whole, { key, business }), from };
  if (filled.say) return `<p class="ws-empty">${esc(filled.say)}</p>`;
  return documentScreen(filled, { back: businessHref(d.of ? { thing, key } : {}), source: filled.thing ? whole.source(filled.thing) : null });
}

const inCard = (html) => (html ? `<div class="ws-card os-c">${html}</div>` : "");
const HIDDEN = (what) => `${what} hidden for your role. The owner can change that in Settings, under Your people.`;

/** The owner's own lists that hold every word of a search in their name or the words they were asked in. */
const listsNamed = (inputs, q) => {
  const words = fold(q).split(" ").filter(Boolean), seen = new Set();
  return !words.length ? [] : namedLists(inputs.own ?? []).filter((o) => {
    const name = fold(o.name), all = `${name} ${fold(o.asked ?? "")}`;
    return !seen.has(name) && words.every((w) => all.includes(w)) && seen.add(name);
  }).map((o) => ({ name: o.name, asked: o.asked ?? "", ai: aiSaid(o) }));
};

/** The box for how many are in one, on an item whose bills can't be read without it or where it is already set. */
function boxOn(whole, ont, x) {
  const open = whole.get("item", x._key)?.cost_open;
  // an order far under their usual one, with no bill of it yet, may be in boxes
  const small = open || x.box_of != null ? null : cameOf(ont.read, ont.asOf, ont.day).doubts.get(x.code ?? x.item)?.find((d) => d.id === "boxes");
  if ((!open && !small && x.box_of == null) || !ont.editable("item").includes("box_of")) return "";
  if (small) return boxCard(ont, x, `${small.says} If it is in boxes, type how many are in one. Type 1 if it is not.`);
  return boxCard(ont, x, !open ? "" : x.box_of != null ? `You said ${Number(x.box_of).toLocaleString("en-US")}, and your files say otherwise. Type it again to keep it, or type the right number.` : "Their bills may count it by the box, and your files don't say how many are in one. Type 1 if you and they count it the same way.");
}

const sameName = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
/** A list's screen, with what its rows rest on that nobody has said for sure over it. */
function withNotes(inputs, ont, seat, lists, html) {
  if (!ont.doubts?.names.length) return html;
  const own = lists.map((x) => (typeof x === "function" ? null : x)).find(Boolean) ?? lists.find((x) => typeof x === "function")?.(), on = own ? doubtNotes(ont, readsIn({ ...own, tool: toolOf(own, inputs) })) : [];
  const late = own ? lateSaid(ont, { ...own, tool: toolOf(own, inputs) }, (d) => dayShort(d, ont.asOf)) : null;
  return on.length || late ? html.replace(/<p class="om-back">.*?<\/p>/s, (back) => back + (late ? `<p class="ow-note" data-counted-to>${esc(late)}</p>` : "") + notesHtml(on, { may: seat.full })) : html;
}
/** What a saved list or a rule stands on where software of theirs keeps that list now: said under the way back, with the way there, and nothing where a newer file of it is the newest. kinds: what it reads. */
function onOlder(ont, soft, kinds, does, html) {
  const own = [...new Set(kinds)].filter((k) => ont.kinds[k] && !ont.hides?.(k)), name = (k) => esc(ont.kinds[k].plural);
  const said = [...(soft?.copies ?? []).filter((c) => !c.newer && own.includes(c.kind)).map((c) => `${does} ${name(c.kind)} as they came in, which is the older list. ${esc(c.name)} keeps these now, so a change made there doesn't show here. <a href="${esc(businessHref({ piece: c.piece }))}">Open ${esc(c.name)}</a>`),
    ...(soft?.away ?? []).filter((c) => !c.newer && own.includes(c.kind)).map((c) => `${does} ${name(c.kind)} as they came in, which is the older list. The newest is in the owner's software.`)];
  return said.length ? html.replace(/<p class="om-back">.*?<\/p>/s, (back) => back + said.map((t) => `<p class="ow-reach" data-on-older>${t}</p>`).join("")) : html;
}
/** A piece of their own software that is on, as the map draws it: what it reads and what it keeps are lit with it. */
export const softOf = (p) => ({ name: p.name, href: businessHref({ piece: p.id }), reads: [...p.reads, ...p.keeps] });
/** on: what their own software adds to the map (lib/built/on_map.js). missing: the gaps (lib/onboarding.js missingOf), under the map; answers: what their LLM wrote for one. me, people: who is looking and who work can be given to (lib/work.js). waiting: the changes the owner's own assistant proposed (lib/owner_proposals.js), shown first on the map. history: the log lines of what was done to their lists (lib/build_history.js). onList: told when a list is shown to someone who may not see all. */
/** How much of a list a newer file changed that the software keeping it doesn't have yet (lib/built/newer_file.js): "2 new lines and 1 changed one". */
const newerCount = ({ fresh, moved }) => [fresh ? `${fresh.toLocaleString("en-US")} new ${fresh === 1 ? "line" : "lines"}` : "", moved ? `${moved.toLocaleString("en-US")} changed ${fresh ? (moved === 1 ? "one" : "ones") : moved === 1 ? "line" : "lines"}` : ""].filter(Boolean).join(" and ");
const newerSaid = (c) => `${esc(c.newer.file)} came in ${esc(dayShort(String(c.newer.at).slice(0, 10)))}${c.newer.by ? ` from ${esc(c.newer.by)}` : ""}. ${[c.newer.unsure ? `What is new in it isn't in ${esc(c.name)} yet.` : c.newer.fresh || c.newer.moved ? `${newerCount(c.newer)} ${c.newer.fresh + c.newer.moved === 1 ? "isn't" : "aren't"} in ${esc(c.name)} yet.` : "", c.newer.gone ? `${c.newer.gone.toLocaleString("en-US")} ${c.newer.gone === 1 ? "line" : "lines"} in ${esc(c.name)} ${c.newer.gone === 1 ? "is" : "are"} no longer in the file.` : ""].filter(Boolean).join(" ")}`;
/** The press that shows it line by line in the software, where Add keeps it: nothing is kept by opening it. */
const bringIn = (c, words = "See it and bring it in") => `<a href="${esc(businessHref({ piece: c.piece, bring: `${c.live}/${c.kind}` }))}">${esc(words)}</a>`;
/** Over the map: one line for everything kept in software, however much of it is on, and one more only where a newer file waits. What there is no room for is counted. */
const WIDE = 110;
function overMap(ont, copies, away, { link, line }) {
  const room = (xs) => { let long = 0; const fit = xs.filter(([words], i) => (long += words.length + 2) <= WIDE || !i), rest = xs.length - fit.length; return fit.map(([, html]) => html).join(", ") + (rest ? ` and ${link({ piece: "all" }, `${rest.toLocaleString("en-US")} more`)}` : ""); }, called = (c) => ont.kinds[c.kind].plural;
  const kept = [copies.length ? `Kept in your software now: ${room(copies.map((c) => [`${called(c)} in ${c.name}`, `${esc(called(c))} in ${link({ piece: c.piece }, c.name)}`]))}.` : "", away.length ? `Kept in the owner's software now: ${esc(away.slice(0, 4).map(called).join(", "))}${away.length > 4 ? ` and ${(away.length - 4).toLocaleString("en-US")} more` : ""}.` : ""].filter(Boolean);
  const late = copies.filter((c) => c.newer?.file);
  return [...(kept.length ? [line(kept.join(" "))] : []), ...(late.length === 1 ? [line(`${newerSaid(late[0])} ${bringIn(late[0])}`)] : late.length ? [line(`Newer files that aren't in your software yet: ${room(late.map((c) => [`${c.newer.file} for ${c.name}`, `${bringIn(c, c.newer.file)} for ${esc(c.name)}`]))}.`)] : [])];
}
/**
 * Which of two lists of the same things is kept up to date, on both of them and on the map: a list of theirs that software of theirs keeps now
 * (copies, lib/built/on_map.js), or a newer file of it that the software doesn't have (c.newer), and what is logged here beside a sheet of the same name (`gave`, lib/ontology.js). Text and links, or "".
 */
function keptNow(ont, soft, thing) {
  const link = (at, words) => `<a href="${esc(businessHref(at))}">${esc(words)}</a>`, line = (html) => `<p class="ow-reach">${html}</p>`, low = (k) => ont.kinds[k].plural.toLowerCase();
  const copies = soft?.copies ?? [], away = soft?.away ?? [], said = thing ? [] : overMap(ont, copies, away, { link, line });
  for (const c of copies) if (c.kind === thing) {
    const left = c.more ? ` ${c.more === 1 ? "1 of these isn't" : `${c.more.toLocaleString("en-US")} of these aren't`} in it.` : "", open = link({ piece: c.piece }, `Open ${c.name}`);
    said.push(line(c.newer ? `${c.newer.file ? newerSaid(c) : `A newer file of these came in, and isn't in ${esc(c.name)} yet. Only the owner can bring it in.`} ${c.newer.file ? bringIn(c) : open}` : `This is the older list. ${esc(c.name)} keeps these now, so a change made there shows there and not here.${left} ${open}`));
  }
  for (const c of away) if (c.kind === thing) said.push(line(`${c.newer ? "These are kept in the owner's software now" : "This is the older list. The newest is in the owner's software"}, so a change made here doesn't show there.`));
  if (thing) for (const [id, d] of Object.entries(ont.kinds)) {
    if (!d.gave || ont.hides?.(id) || !ont.things(id).length) continue;
    const theirs = Object.keys(ont.kinds).find((k) => ont.kinds[k].own && [ont.kinds[k].name, ont.kinds[k].plural].some((w) => `${w} logged here`.toLowerCase() === d.plural.toLowerCase() || `${w} logged here`.toLowerCase() === d.name.toLowerCase()));
    if (!theirs || ont.hides?.(theirs) || !ont.things(theirs).length) continue;
    const n = ont.things(id).length, count = n.toLocaleString("en-US");
    if (thing === theirs) said.push(line(`This is your own list. ${count} more ${n === 1 ? "is" : "are"} logged in Hubris. ${link({ thing: id }, `See ${low(id)}`)}`));
    if (thing === id) said.push(line(`These were logged in Hubris. Your own list is kept apart. ${link({ thing: theirs }, `See ${low(theirs)}`)}`));
  }
  return said.join("");
}

/** The first kind down the side that holds something this person may see. */
const firstKind = (ont) => ["customer", "order", "item", "supplier", "supplier_bill", "stock", "purchase_order", ...Object.keys(ont.kinds)].find((k) => ont.kinds[k] && !ont.hides?.(k) && !ont.kinds[k].piece && ont.things(k).length) ?? null;
/**
 * The lists on one thing's page that are older than what software of theirs keeps now: { [kind]: { html, now } }. html: said on the list itself, where its
 * figures are read; newer: a newer file of it waits, so it isn't called the older; now: that software has this thing too, and shows it on the same page (softCard), so the older list is folded under its name.
 */
function olderOn(soft, about) {
  const out = {}; for (const c of soft?.away ?? []) out[c.kind] = c.newer ? { html: "These are kept in the owner's software now.", now: false, newer: true } : { html: "This is the older list. The newest is in the owner's software.", now: false };
  for (const c of soft?.copies ?? []) { const now = about.some((k) => k.kind === c.live && k.piece === c.piece), name = soft.pieces?.find((p) => p.id === c.piece)?.name ?? c.name; out[c.kind] = c.newer ? { html: c.newer.file ? `${newerSaid(c)} ${bringIn(c)}` : `A newer file of these came in, and isn't in ${esc(name)} yet.`, now: false, newer: true } : { html: `${esc(name)} keeps these now, so what stands here is how the sheet had it. <a href="${esc(businessHref({ piece: c.piece }))}">Open ${esc(name)}</a>`, now }; }
  return out;
}
export function businessScreen(inputs, params = {}, { setup = inputs?.setup ?? {}, reads = false, said = "", discovery = null, business = "", seat = OWNER, waiting = [], history = [], day = "", onList = () => {}, me = { id: seat.role === "owner" ? "owner" : null, name: null }, people = null, onPage = () => {}, builder = false, claude = null, on: soft = null, missing = null, answers = [], readers = [], opens = false } = {}) {
  // what someone may not see is not in what their screens are worked out from
  inputs = blind(inputs, seat);
  // a paper is costs or prices from its first line to its last
  if (params.papers) return seat.full ? papersScreen({ inputs, setup, reads, said }) : `<section class="ob" data-room-body="business"><p class="ws-empty">${esc(HIDDEN("Papers are"))}</p></section>`;
  // a piece of software of their own, on or being tried (lib/software_door.js): it needs none of their files to work
  if (params.piece) return madeScreen(params);
  if (params.app) return appScreen(inputs ?? {}, params.app, { seat, today: day || (inputs?.today ?? ""), me });
  const outs = outsOf(setup, { seat, me: me.id, day, zone: setup?.time_zone ?? setup?.timezone });
  if (!onMap(inputs)) return `<section class="ob">${outs.length ? '<header class="ow-head">' : ""}<h1 class="ow-greeting">Poneglyph</h1><p class="ow-line">Your map fills from your files: send everything you keep in spreadsheets, and it is all on it.</p>${outs.length ? "</header>" : ""}${outPanel(outs)}${seat.full ? sendButton() : ""}${seat.full ? papersCard(setup, reads) : ""}</section>`;
  if (params.report) return `<section class="ob ob-built" data-room-body="business">${seat.full ? reportScreen(inputs, { business: inputs.setup?.business || business, seat, day }) : `<p class="ws-empty">${esc(HIDDEN("The weekly report is"))}</p>`}</section>`;
  // the screen where a tool is built or changed by hand (lib/shape.js): it changes what everyone keeps
  if (params.shape) return seat.full ? shapeScreen(inputs, params, { href: businessHref, proposals: () => draftLists(waiting, inputs) }) : `<section class="ob" data-room-body="business"><p class="ws-empty">${esc(NOT_YOURS)}</p></section>`;
  // several kept lists on one screen (lib/pages.js): opened by whoever it was given to, made and changed by a full seat
  if (params.page) {
    const page = seenPage(inputs, params.page, { seat, me, ont: mapFor(ontologyOf(inputs), seat) });
    if (page) onPage(page.name);
    return pageScreen(page, { href: businessHref, wall: params.wall });
  }
  if (params.pages) return seat.full ? editScreen(inputs, params, { href: businessHref, seat, me, people }) : `<section class="ob" data-room-body="business"><p class="ws-empty">${esc(NOT_YOURS)}</p></section>`;
  // a rule they set, or a new one (lib/rule_book.js)
  if (params.rule) return seat.full ? onOlder(ontologyOf(inputs), soft, params.rule.id === "new" || params.rule.edit ? [] : ruleReads(inputs, params.rule.id), "This watches", ruleScreen(inputs, params.rule, { me, seat, people, day, href: businessHref, soft })) : `<section class="ob" data-room-body="business"><p class="ws-empty">${esc(NOT_YOURS)}</p></section>`;
  const staffList = (ont) => (o, asOf) => { const list = listFor(o, inputs, asOf, { ont, seat, max: ROWS }); if (list) onList(); return list; };
  // paperwork for the rows of a list or a kind of thing, looked over and made on one screen
  if (params.batch) {
    const whole = ontologyOf(inputs), ont = mapFor(whole, seat);
    return paperScreen(inputs, params, { ont, whole, business: inputs.setup?.business || business, mayPrint, listed: () => { const l = listNamed(inputs, params.tool, { mine: seat.full ? null : { ont, listFor: staffList(ont) } }); return l && listRows(l, ont, params.filter); } });
  }
  // one piece of their software seen whole: what it is wired into, where it shows, and one of its rows followed back
  if (params.build) {
    const ont = mapFor(ontologyOf(inputs), seat), files = (o, asOf) => { const list = listFor(o, inputs, asOf, { ont, seat, max: ROWS, files: true }); if (list) onList(); return list; };
    return withNotes(inputs, ont, seat, [namedLists(inputs.own).find((o) => sameName(o.name, params.build)), draftsOf(waiting, inputs).find((d) => d.key === params.build)?.own], buildScreenOf(inputs, params, { builder, claude, drafts: () => draftsOf(waiting, inputs), history, zone: inputs.setup?.time_zone ?? inputs.setup?.timezone ?? null, discovery, href: businessHref, ont, asked: withLive(ont, { lists: soft?.lists?.(), away: soft?.away }), seat, me, board: (name) => (day ? boardOf(inputs, name, { me, seat, people, today: day, ont }) : null), listFor: seat.full ? null : files, onList, picks: (o) => (seat.full ? picksOf(o, inputs, { me, people }) : []) }));
  }
  // a kept list opens for whoever may see what decides who is on it, worked out on the map as they see it
  if (params.tool) {
    const ont = mapFor(ontologyOf(inputs), seat);
    const paper = params.print ? listPaper(inputs, params, { seat, ont }, inputs.setup?.business || business) : null;
    if (paper) { onList(); return paper; }
    const own = namedLists(inputs.own).find((o) => sameName(o.name, params.tool)), open = own && (seat.full || listFor(own, inputs, ont.asOf, { ont, seat, max: 1 }));
    return onOlder(ont, soft, open ? kindsOf(toolOf(own, inputs)) : [], "This reads", withNotes(inputs, ont, seat, [own], builtScreen(inputs, params, { day, href: businessHref, board: (name) => (day ? boardOf(inputs, name, { me, seat, people, today: day, ont }) : null), forms: (kind, x) => actionForms(kind, x, ont), papers: (l) => { const from = listRows(l, ont, params.filter), links = from?.keys.length ? paperLinks(ont, from.kind, params, mayPrint) : ""; return links; }, mine: seat.full ? null : { ont, listFor: staffList(ont) } })));
  }
  const whole = ontologyOf(inputs), ont = mapFor(whole, seat);
  // the list of a kind, where none was named: the first down the side with anything in it
  const first = params.list && !params.thing ? firstKind(ont) : null;
  const { q, told, doc } = params, thing = first ?? (params.thing && Object.hasOwn(ont.kinds, params.thing) ? params.thing : null), key = thing ? params.key : null;
  // every file that is in and what it fills: down the side of each of Poneglyph's screens, and a screen of its own
  const map = fileMap({ inputs, ont, seat }), files = sideFiles(map, { href: businessHref });
  if (params.files) return `<section class="ob ob-full" data-room-body="business" data-place="files"${seat.full ? " data-drop" : ""}><p class="ow-note" role="status" aria-live="polite" data-business-said></p>${filesScreen(ont, map, { href: businessHref, at: params.at, inputs, may: Boolean(seat.full) })}</section>`;
  if (doc) return `<section class="ob" data-room-body="business">${docScreen(ont, whole, { doc, thing, key }, { business: inputs.setup?.business || business, from: letterheadOf(inputs.setup) }, day)}</section>`;
  // the owner's own words can say any price or cost, and a change tried is worked out from both: a full seat's alone
  // a note names what it was kept on by its key that day: an order by its number alone once, a customer by a name since
  // joined to another. Read by what the map calls that thing now, it stays on its page
  // what the owner typed in Hubris is between them and their LLM: somebody else reads there only what they typed themselves
  const owns = !seat.role || seat.role === "owner", mineToo = new Set((inputs.setup?.gaps ?? []).filter((g) => owns || (g?.by?.id != null && String(g.by.id) === String(me.id))).map((g) => `gap:${g?.id}`));
  const passages = (seat.full ? passagesOf({ setup: inputs.setup, discovery }) : []).filter((p) => p.kind !== "gap" || mineToo.has(p.id)).map((p) => {
    const x = p.about && Object.hasOwn(ont.kinds, p.about.kind) ? ont.get(p.about.kind, p.about.key) : null;
    return x && x._key !== p.about.key ? { ...p, about: { ...p.about, key: x._key, title: x._title } } : p;
  });
  // the screen where a kind of the business's own is set up or changed: it changes the map for everyone
  if (params.define) return `<section class="ob" data-room-body="business"${seat.full && !Object.keys(params).length ? " data-drop" : ""}><p class="ow-note" role="status" aria-live="polite" data-business-said></p>${seat.full ? kindScreen(inputs, ont, { thing, draft: params.draft ?? null, called: params.called ?? "", href: businessHref, seat, me: me.id, readers }) : `<p class="ws-empty">${esc(NOT_YOURS)}</p>`}</section>`;
  // what the names on their invoices are (lib/line_names.js): it changes every figure, so it waits for the owner or a manager
  if (params.names) return `<section class="ob" data-room-body="business"><p class="om-back"><a href="#business" data-back>← Back to Poneglyph</a></p>${seat.full ? namesScreen(whole, params.names, { said }) : `<p class="ws-empty">${esc(NOT_YOURS)}</p>`}</section>`;
  const { sheet } = params, fills = Boolean(SHEETS[thing]) && mayTake(seat.role, "edit");
  if (sheet && fills) return `<section class="ob" data-room-body="business">${sheetScreen(ont, thing, sheet, businessHref, outRow({ thing, sheet: sheet.blank ?? 1 }))}</section>`;
  // what a question is counted on: a list that software of theirs keeps now is read there, and never from its older copy here
  const asked = () => withLive(ont, { lists: soft?.lists?.(), away: soft?.away });
  let body;
  if (thing && !key && params.view) return `<section class="ob ob-built" data-room-body="business">${viewScreen(inputs, ont, thing, params, { seat, day })}</section>`;
  if (thing && ont.hides?.(thing)) body = `<p class="ws-empty">${esc(HIDDEN(`${ont.kinds[thing].plural} are`))}</p>`;
  else if (q) {
    // what the owner said comes first: the answer to a question asked in words, where the map finds names
    // a search for a kind itself ("orders") lists that kind; a customer or supplier named in full brings only their own
    const kind = Object.values(ont.kinds).some((t) => [t.name, t.plural].some((w) => fold(w) === fold(q).trim()));
    const said = kind || !passages.length ? [] : recall(passages, q, { names: [...ont.things("customer"), ...ont.things("supplier")].map((x) => x._title) });
    // one kind in full, from "See all", is that kind alone
    // a question asked in words is answered above the names it finds (lib/ask.js)
    const known = { inputs, ont: asked(), seat, day }, found = searchAll(ont, q, thing ? { only: thing, per: SEE_ALL } : {}), inSoft = thing ? [] : soft?.find?.(q) ?? [], got = thing || kind ? { state: "none" } : ask(q, known), a = got.quiet && (found.total || inSoft.length) ? { state: "none" } : got;
    const list = a.keep ? askList(q, known).own : null, same = list && (inputs.own ?? []).find((o) => sameList(o, list));
    // the answer is of cylinders, all of them that fit: "1 found" over the one cylinder with every word on it, right under it, would say another number
    const told_ = a.state === "answer" ? new Set(a.rows.map((r) => r.kind)) : new Set(), rest = found.kinds.filter((k) => !told_.has(k.kind)), names = { ...found, kinds: rest, total: rest.reduce((t, k) => t + k.total, 0) };
    body = searchScreen(names, { href: businessHref, soft: inSoft, older: new Set([...(soft?.copies ?? []), ...(soft?.away ?? [])].filter((c) => !c.newer).map((c) => c.kind)), lists: seat.full && !thing ? listsNamed(inputs, q) : [], told: said.length && !thing ? toldCard(owns ? "What you told Hubris" : "What Hubris was told", said) : "", answered: a.state === "answer", unseen: found.total || inSoft.length || a.state === "hidden" ? null : unseenIn(whole, ont, Boolean(soft?.shut)), answer: answerCard(a, { may: seat.full, href: businessHref, words: q, kept: same?.name ?? null }),
      chips: a.state === "none" && !found.total ? askChips(examples(known.ont, known), { href: businessHref, say: "You can ask, in your own words" }) : "" });
  } else if (told) body = seat.full ? toldScreen(inputs.setup, passages) : `<p class="ws-empty">${esc(HIDDEN("What the owner told Hubris is"))}</p>`;
  // one linked table in full ("See all" on a thing's page), and nothing beside it
  else if (thing && key && params.all && ont.linksOf(thing).some((l) => l.link === params.all)) body = objectScreen(ont, thing, key, { href: businessHref, all: params.all, files, older: olderOn(soft, []) });
  else if (thing && key) {
    const x = ont.get(thing, key), theirs = x ? soft?.about?.(thing, x) ?? [] : [], said = x ? aboutThing(passages, { kind: thing, key: x._key, title: x._title }) : [];
    body = inCard(mayBeOne(inputs, ont, thing, x, day)) + objectScreen(ont, thing, key, { href: businessHref, files, actions: (kind, y) => (params.added ? entryForm(kind, ont, { another: true }) : "") + docLinks(ont, kind, y) + actionForms(kind, y, ont, { setup: inputs.setup, me: me.id, readers }), older: olderOn(soft, theirs), under: softCard(theirs, { href: businessHref }) + (x ? changesCard(ont, thing, x._key, inputs.setup, me) : ""), instead: SAID_ON_TOP[thing] ?? [], top: thingTop(whole, ont, thing, key, { may: seat.full, href: businessHref, contact: seat.full ? contactOf(inputs.setup, x) : null, told: said.length ? toldCard(`What Hubris was told about ${x._title}`, said.slice(0, 8), said.length) : "" }) + (thing === "item" && x && fills ? boxOn(whole, ont, x) : "") });
  }
  else if (thing) body = thingScreen(ont, thing, { href: businessHref, all: Boolean(params.all), sort: params.sort ? { by: params.sort, down: Boolean(params.down) } : null, files, list: 50, add: (k, o) => (owns && o.kinds[k].own ? countsCard(o, k) : "") + (o.kinds[k].own ? addForm(k, o, inputs.setup, me.id) : linesOutCard(inputs.setup, { seat, me: me.id, day, kinds: [k] })),
    acts: ont.things(thing).length ? outRow({ thing }, { row: false, before: (fills ? `<a class="ws-btn" href="${esc(businessHref({ thing, sheet: 1 }))}">Fill in many at once</a>` : "") + paperLinks(ont, thing, { thing }, mayPrint) + viewLinks(ont, thing) }) : viewLinks(ont, thing),
    top: (ON_KIND[thing] ? notesHtml(doubtNotes(ont, ON_KIND[thing]), { may: seat.full }) : "") + (seat.full && Object.hasOwn(SORTED, thing) ? groupsCard(ont, thing, inputs.setup) : "") });
  // a join or a group changes the map for everyone, so it waits for the owner or a manager
  else {
    // what waits for a word on the map itself
    const look = (seat.full ? namesLine(whole.doubts.names.length) : "") + proposalsCard(ont, waiting, draftsOf(waiting, inputs)) + (seat.full ? offersCard(ont) + groupsWaiting(ont, inputs.setup) : "");
    const places = (seat.full ? papersCard(setup, reads) + toldLink : "");
    const lists = namedLists(inputs.own).filter((o) => seat.full || listFor(o, inputs, lastDay(inputs.rows, inputs.today), { ont, seat, max: 1 })).map((o) => ({ name: o.name, href: businessHref({ build: o.name }), reads: standsOn(o, inputs, ont) }));
    body = mapScreen(ont, { href: businessHref, files, software: [...(soft?.pieces ?? []).map(softOf), ...lists], built: soft?.kinds ?? [], older: (soft?.copies ?? []).filter((c) => (soft.kinds ?? []).some((k) => k.kind === c.live)).map((c) => c.kind), gaps: missing?.gaps ?? [], next: missing ? missingCard(missing, { seat, answers }) : "", build: seat.full ? "#built" : null, mine: !seat.role || seat.role === "owner", opens,
      acts: `<a class="ws-btn" href="${esc(businessHref({ moved: 1 }))}">What came in</a>` + (seat.full ? `<a class="ws-btn" href="${esc(businessHref({ define: 1 }))}">Add a kind of your own</a>` : ""),
      top: outPanel(outs.filter((o) => o.lately)) + (seat.role === "owner" ? linesOutCard(inputs.setup, { seat, me: me.id, day, news: true }) : "") + (seat.full && dropShows(inputs.setup?.drop, day) ? dropPanel(inputs.setup.drop, { href: businessHref, files: filesIn(inputs.setup), held: heldOf(inputs), may: mayTakeOut(inputs.setup.drop.by, seat, me.id), owns: seat.role === "owner" }) : ""),
      more: look + (places ? `<div class="ob-places">${places}</div>` : "") + askChips(examples(asked(), { inputs, seat, day, many: 4 }), { href: businessHref, say: "Try asking" }) });
  }
  // the map, a list and one thing's page have the whole window, with the kinds down the side
  const place = q || told ? "" : thing ? "list" : "map";
  return `<section class="ob${place ? " ob-full" : ""}" data-room-body="business"${place ? ` data-place="${place}"` : ""}${seat.full && !Object.keys(params).length ? " data-drop" : ""}><p class="ow-note" role="status" aria-live="polite" data-business-said></p>${BOUGHT.includes(thing) && ont.waitsBills ? `<p class="ow-reach">${esc(ont.waitsBills)}</p>` : ""}${!Object.values(params).some(Boolean) || (thing && !q) ? keptNow(ont, soft, thing) : ""}${body}</section>`;
}

/**
 * What a screen shows, whole, as a spreadsheet (lib/get_out.js): a built list, every one of a kind, a view of its
 * fill-in sheet, or the weekly report, as this person may see it: { name, bytes, parts }, { say } where there is
 * nothing to put in one, or null for a screen that has no file or is not theirs.
 */
export function businessFile(inputs, params, { business = "", seat = OWNER, words = [] } = {}) {
  inputs = blind(inputs, seat);
  if (!onMap(inputs)) return null;
  const to = { business: inputs.setup?.business || business, part: params.file, words };
  // a file leaves the screen that says what isn't in yet, so it says so itself
  const waits = waitsSaid(inputs, Boolean(seat.costs ?? seat.full)), more = waits ? [waits] : [];
  if (params.report) {
    const outs = seat.full ? reportOuts(inputs, { seat }) : [];
    return outs.length ? fileOf({ name: REPORT, said: outs.map((o) => o.name).join(", "), asOf: lastDay(inputs), notes: outs.flatMap((o) => [...(o.say ? [o.say] : []), ...(o.notes ?? [])].map((x) => `${o.name}: ${x}`)).concat(more), tables: outs.flatMap((o) => (o.tables ?? []).map((t) => ({ ...t, name: o.name }))) }, to) : null;
  }
  const ont = mapFor(ontologyOf(inputs), seat), { thing, sheet } = params;
  const out = params.tool ? listOut(inputs, params, { seat, ont }) : thing && Object.hasOwn(ont.kinds, thing) && !params.key && !params.q ? kindOut(ont, thing, { sheet: mayTake(seat.role, "edit") ? sheet : null }) : null;
  return !out || out.say ? out : fileOf({ ...out, notes: [...(out.notes ?? []), ...more] }, to);
}

/** A built list as the page that prints: the business's name on it, every row, and the files' last day. */
function listPaper(inputs, params, ctx, business) {
  const o = listOut(inputs, params, ctx);
  if (!o || o.say) return null;
  return `<section class="ob" data-room-body="business">${documentScreen(paperOf([o], { title: o.name, business, asOf: o.asOf, alone: true }), { back: businessHref(listAt(o.name, params.filter)), backSaid: o.name, more: outRow(listAt(o.name, params.filter), { row: false }) })}</section>`;
}

const MAX_APART = 2000;
const FULL = (n) => ({ say: `You have answered ${n.toLocaleString("en-US")} of these, as many as Hubris keeps. Write to us to keep more.` });

export function joinAnswer(inputs, answer, today = null, seat = OWNER) {
  const key = String(answer?.key ?? "").slice(0, 600), yes = answer?.yes === true;
  // either takes it off the owner's own list, so only the owner's answer does
  if (seat.role !== "owner" && (isOddKey(key) || isGapKey(key))) return { say: "Only the owner can settle that one. Answer it on Today, and the owner reads your answer." };
  if (isOddKey(key) && (inputs?.rows?.length || inputs?.bills?.length)) return rightAnswer(ontologyOf(inputs), inputs.setup ?? {}, key);
  if (!inputs?.rows?.length && !inputs?.bills?.length) return { say: "Send your invoices first." };
  if (isGapKey(key)) return handleGap(inputs, key, today);
  if (key.startsWith("group|")) return groupAnswer(inputs, key, yes);
  const ont = ontologyOf(inputs);
  // a no may also be to a name joined by itself, or to every name one short name could be
  const none = !yes && key.endsWith("|*") ? ont.proposals.filter((x) => x.short && noneOf(x) === key) : [];
  const p = none[0] ?? ont.proposals.find((x) => apartKey(x) === key) ?? (yes ? null : ont.joined.find((x) => x.short && apartKey(x) === key));
  if (!p) return { say: "That one isn't waiting for you any more. Open Poneglyph again to see what is." };
  const setup = inputs.setup ?? {};
  if (yes) {
    const aliases = { ...(setup.aliases ?? {}) };
    // past what the map reads, a yes would be said and do nothing
    if (Object.keys(aliases[p.kind] ?? {}).length >= MAX_ALIASES) return FULL(MAX_ALIASES);
    aliases[p.kind] = { ...(aliases[p.kind] ?? {}), [p.from]: p.to };
    // what the owner set on the other name goes with it, before what is set on the one kept, which wins
    const moved = (e) => e?.kind === p.kind && fold(e.key) === fold(p.from), edits = Array.isArray(setup.edits) ? setup.edits : [];
    const carried = edits.some(moved) ? { edits: [...edits.filter(moved).map((e) => ({ ...e, key: fold(p.to) })), ...edits.filter((e) => !moved(e))] } : {};
    return { setup: { ...setup, aliases, ...carried }, log: { what: "join_kept", detail: { kind: p.kind, from: p.from, to: p.to, why: p.why } }, said: `Joined: ${p.said ?? p.from} is ${offerSaid(ont, p).to} on your map and in your lists now.` };
  }
  const refused = Array.isArray(setup.apart) ? setup.apart : [];
  if (refused.length >= MAX_APART) return FULL(MAX_APART);
  const apart = [...new Set([...refused, ...(none.length ? none.map(apartKey) : [key])])];
  return { setup: { ...setup, apart }, log: { what: "join_refused", detail: { kind: p.kind, from: p.from, to: none.length ? none.map((x) => x.to).join(", ") : p.to } }, said: none.length ? `Kept as you wrote it: ${p.from}. Hubris won't ask about it again.` : "Kept apart. Hubris won't ask about those two again." };
}

// ── actions on one thing: the owner fills a form, Hubris checks it against the map and keeps it (Part 4) ──
/**
 * The actions an owner takes from a thing's page today: the ones Hubris keeps itself (a value set, a quote or a job
 * logged, a price agreed, a material added) and a note, kept in lib/memory.js. A draft and a watch wait for the parts
 * that keep them, so they are not offered here, rather than shown as a button that does nothing.
 */
/** The actions that change the map, and so the ones an owner's own assistant may propose. A note is the owner's own
 *  words (lib/memory.js quotes it back as theirs), so an assistant never writes one. */
export const CHANGES_MAP = (name) => { const a = ACTIONS[name]; return Boolean(a.fills || a.sets || a.edits || a.lays || a.marks); };
const KEPT_HERE = (name) => CHANGES_MAP(name) || ACTIONS[name].hands === "notes";
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** Each action as the owner would say it. */
const SAID = { add_note: "Add a note", set_agreed_price: "Set an agreed price", log_quote: "Log a quote you gave", log_job: "Log a job", mark_quote: "Mark it won or lost", finish_job: "Mark it done", add_material: "Add a material", heard_from: "Keep what they said", dispute_bill: "Say a bill is wrong", fix_invoice: "Say an invoice is wrong", mark_fixed: "Mark it put right", set_price: "Set a new price", mark_order: "Say what became of it" };
const said = (name) => SAID[name] ?? cap(name.replace(/_/g, " "));
/** The items an item box offers, this customer's own first. Any other can still be typed. */
const OFFERED = 300;
function itemsOffered(kind, x, ont) {
  const best = (xs) => [...xs].sort((a, b) => String(a.item).localeCompare(String(b.item))), all = ont.things("item");
  const own = kind === "customer" ? [...new Set(ont.linked(x, "places").flatMap((o) => ont.linked(o, "has_line")).map((l) => ont.linked(l, "line_item")[0]).filter(Boolean))] : [];
  const list = [...best(own), ...best(all.filter((i) => !own.includes(i)))].slice(0, OFFERED), names = new Map();
  for (const i of all) names.set(fold(i.item), (names.get(fold(i.item)) ?? 0) + 1);
  return `<datalist id="ob-items">${list.map((i) => (i.code && names.get(fold(i.item)) > 1 ? `<option value="${esc(i.code)}">${esc(i.item)}</option>` : `<option value="${esc(i.item)}">${esc(i.code ?? "")}</option>`)).join("")}</datalist>`;
}

function field(kind, name, k, spec, ont, x = null) {
  const label = `<span class="ob-in-l">${esc(cap(spec.means))}${spec.required || name === "change" ? "" : " <i>(if you have it)</i>"}</span>`;
  const req = spec.required ? " required" : "", now = spec.value ?? "";
  // what an edit sets: one of the few things a file cannot say, or anything on a thing of the business's own
  const edits = name === "edit" && k === "property", choices = edits ? ont.editable(kind) : spec.choices;
  // what is kept now is on the list, even where the list has been shortened since
  if (choices) return `<label class="ob-in">${label}<select name="${esc(k)}"${req}>${spec.required ? "" : '<option value="">Not said</option>'}${[...choices, ...(now && !choices.includes(now) ? [now] : [])].map((c) => `<option value="${esc(c)}"${c === now ? " selected" : ""}>${esc(edits && !ont.kinds[kind].own && PROPERTY[c] ? PROPERTY[c] : cap(c.replace(/_/g, " ")))}${edits && x?.[c] != null && x[c] !== "" ? esc(` (now ${x[c]})`) : ""}</option>`).join("")}</select></label>`;
  // words long enough to be a paragraph get room for one
  if (spec.type === "text" && spec.max >= 500) return `<label class="ob-in">${label}<textarea class="yr-say-t" name="${esc(k)}" rows="3" maxlength="${spec.max}"${req}></textarea></label>`;
  // numbers and days are typed as the owner writes them ("$149.9", "next friday") and read by lib/act_words.js; a
  // browser's own number and date boxes drop what they can't read without a word
  if (spec.type === "date" && !spec.own) return `<label class="ob-in">${label}<span class="ob-day"><input type="text" name="${esc(k)}" maxlength="40" autocomplete="off" placeholder="3/14 or next Friday"${LOOKS[k] === false || k === "from" ? ' value="today"' : ""}${req}><input type="date" data-day-pick aria-label="Pick it from a calendar"></span></label>`;
  if (spec.type === "number" && !spec.own) return `<label class="ob-in">${label}<input type="text" inputmode="decimal" name="${esc(k)}" maxlength="30" autocomplete="off"${req}></label>`;
  const type = spec.type === "number" ? `number" step="any" inputmode="text` : spec.type === "date" ? "date" : "text";
  const max = spec.type === "text" ? ` maxlength="${spec.max ?? 120}"${spec.thing ? ` autocomplete="off" autocorrect="off" spellcheck="false"${spec.thing === "item" ? ' list="ob-items"' : ""}` : ""}` : "";
  const names = spec.names?.length ? ` list="${esc(spec.id)}" autocomplete="off"` : "";
  return `<label class="ob-in">${label}<input type="${type}" name="${esc(k)}"${now === "" ? "" : ` value="${esc(now)}"`}${max}${names}${req}></label>${names ? `<datalist id="${esc(spec.id)}">${spec.names.map((x) => `<option value="${esc(x)}"></option>`).join("")}</datalist>` : ""}`;
}

/** One value as a form's box holds it. */
const boxed = (v) => (v == null ? "" : v === true ? "yes" : v === false ? "no" : String(v));
/** More names than this in one box's list is a page nobody reads: typed instead, and checked when it is kept. */
const NAMES_LISTED = 500;
/** What this person may see and set on a thing of one of the business's own kinds. */
const mineOf = (ont, kind) => Object.keys(ont.kinds[kind].fields).filter((p) => !ont.hides?.(kind, p));
/** Every property of one of the business's own things as a box: empty to add one, filled with what is kept (x) to change it. */
function ownFields(kind, ont, x = null) {
  const def = ont.kinds[kind], shown = mineOf(ont, kind);
  const boxes = shown.map((p) => {
    const f = def.fields[p], l = ont.links[`${kind}__${p}`], words = lettered(spelled(p)), unit = f.unit && !words.includes(f.unit.toLowerCase()) ? ` (${f.unit})` : "";
    const names = l && !ont.hides?.(l.to) && ont.things(l.to).length <= NAMES_LISTED ? ont.things(l.to).map((y) => (l.to === "item" ? y.item : y[ont.kinds[l.to].keyProp] ?? y._title)) : null;
    return field(kind, x ? "change" : "add", p, { type: f.type, means: words + unit, max: 300, own: true, required: def.required.includes(p), choices: f.type === "yes/no" ? ["yes", "no"] : l ? null : def.choices?.[p], value: x ? boxed(x[p]) : "", names, id: `ob-${x ? "change" : "add"}-${kind}-${p}` });
  }).join("");
  const lists = shown.filter((p) => def.choices?.[p] && !ont.links[`${kind}__${p}`]);
  const seat = ont.seat ?? OWNER, where = seat.full ? `add it under <a href="${esc(businessHref({ thing: kind, define: 1 }))}">Change what you keep</a>` : "the owner can add it";
  return boxes + (lists.length ? `<p class="ob-why">Not on the list for ${esc(orList(lists.map((p) => lettered(spelled(p)))))}? ${cap(where)}.</p>` : "");
}
const orList = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} or ${xs.at(-1)}`);
const andList = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
/** A short mark of what the form showed, so a save never writes over what someone else has changed since. */
const seenOf = (ont, kind, x) => sealOf(mineOf(ont, kind).map((p) => [p, x[p] ?? null]));
/** The own things that name this one, counted by kind: "3 molds and 1 route". */
function namedBy(ont, kind, x) {
  const by = Object.entries(ont.links).filter(([, l]) => l.own && l.to === kind).map(([name, l]) => [ont.kinds[l.from], ont.linked(x, name).length]).filter(([, k]) => k);
  return { many: by.reduce((t, [, k]) => t + k, 0), said: andList(by.map(([d, k]) => `${k.toLocaleString("en-US")} ${(k === 1 ? d.name : d.plural).toLowerCase()}`)) };
}

/** On a thing of the business's own: everything kept on it to change in one go. */
function changeForm(kind, x, ont) {
  return `<details class="ob-act"><summary class="ws-btn">Edit</summary><form class="ob-act-f" data-act="change" data-kind="${esc(kind)}" data-key="${esc(x._key)}"><input type="hidden" name="-seen" value="${esc(seenOf(ont, kind, x))}">${ownFields(kind, ont, x)}`
    + `<div class="ws-actions"><button type="submit" class="ws-btn ws-btn-1">Keep these changes</button></div><p class="ow-note" role="status" aria-live="polite" data-act-said></p></form></details>`;
}
/** Taking one out may take what this person can't see with it, so it waits for someone who sees everything. */
const mayOut = (seat, name) => seat.full && mayTake(seat.role, name);
/** Whether this one thing was entered by hand: no file the owner sent holds it. */
const byHand = (setup, kind, x) => ["typed", "proposal"].includes((setup?.entered?.[kind] ?? []).findLast((r) => fold(r?.[setup.kinds?.[kind]?.key]) === x?._key)?.by);
function takeOutForm(kind, x, ont, { setup = null, me = null, readers = [] } = {}) {
  const seat = ont.seat ?? OWNER;
  if (!mayOut(seat, "take_out") || ownersAlone({ setup, kind, seat, me, readers, typed: byHand(setup, kind, x) })) return "";
  const on = readBy(readers, kind);
  const def = ont.kinds[kind], by = namedBy(ont, kind, x);
  return `<details class="ob-act"><summary class="ws-btn">Take it out</summary><form class="ob-act-f" data-act="take_out" data-kind="${esc(kind)}" data-key="${esc(x._key)}"><p class="ob-why">${esc(`${x._title} comes off your map and out of your lists.${on.length ? ` ${warned(on, "one fewer to show")}.` : ""}${by.many ? ` ${cap(by.said)} ${by.many === 1 ? "names" : "name"} it, and ${by.many === 1 ? "stays" : "stay"} as ${by.many === 1 ? "it is" : "they are"}.` : ""} Everything kept on it waits on the page of your ${def.plural.toLowerCase()}, where you can put it back.`)}</p>`
    + `<div class="ws-actions"><button type="submit" class="ws-btn ws-btn-1">Take it out</button></div><p class="ow-note" role="status" aria-live="polite" data-act-said></p></form></details>`;
}
/** Those taken out of one kind, the newest first, each with its way back. */
function outList(kind, ont, setup) {
  const def = ont.kinds[kind], outs = takenOut(setup, kind).filter((o) => o.row[def.keyProp] != null).reverse();
  if (!outs.length || !mayOut(ont.seat ?? OWNER, "put_back")) return "";
  const one = (o) => `<form class="ob-why" data-act="put_back" data-kind="${esc(kind)}" data-key="${esc(fold(o.row[def.keyProp]))}"><input type="hidden" name="-at" value="${esc(o.at)}">${esc(o.row[def.titleProp] ?? o.row[def.keyProp])} ${o.file ? `isn't in ${esc(o.file)} any more, so it came off` : "was taken out"}${o.at ? ` on ${esc(dayShort(o.at))}` : ""}${o.file ? "" : o.by?.name ? ` by ${esc(o.by.name)}` : ""}. <button type="submit" class="yr-gap-x">Put it back</button> <span role="status" aria-live="polite" data-act-said></span></form>`;
  const rest = outs.slice(OUT_SHOWN);
  return `<section class="ws-card fs"><header class="ws-card-h"><h2 class="ws-label">Taken out <span class="om-count">${outs.length.toLocaleString("en-US")}</span></h2></header><div class="fs-b">${outs.slice(0, OUT_SHOWN).map(one).join("")}${rest.length ? `<details class="fs-rest"><summary>${rest.length.toLocaleString("en-US")} more taken out</summary>${rest.map(one).join("")}</details>` : ""}</div></section>`;
}
const OUT_SHOWN = 5;

/** May this person take it from a page? A note is kept in the owner's words, which only a full seat reads back. */
const mayHere = (seat, name) => mayTake(seat.role, name) && (seat.full || ACTIONS[name].hands !== "notes");

export function actionForms(kind, x, ont, more = {}) {
  const own = ont.kinds[kind].own, first = ["add_note", "mark_quote", "finish_job"], place = (a) => (first.includes(a.action) ? 0 : a.action === "edit" ? 2 : 1);
  const acts = ont.actionsOf(kind).filter((a) => KEPT_HERE(a.action) && mayHere(ont.seat ?? OWNER, a.action)).sort((a, b) => place(a) - place(b));
  const items = acts.some((a) => Object.values(ACTIONS[a.action].inputs).some((i) => i.thing === "item")) ? itemsOffered(kind, x, ont) : "";
  return acts.map((a) => {
    if (own && ACTIONS[a.action].edits) return changeForm(kind, x, ont);
    const def = ACTIONS[a.action], refused = def.guard?.(x) ?? null;
    // putting back what was never closed has nothing to say: left out, where a refusal with a reason is shown
    if (refused && !Object.keys(def.inputs).length) return "";
    if (refused) return `<button type="button" class="ws-btn" disabled title="${esc(refused)}">${esc(said(a.action))}</button>`;
    const inputs = Object.entries(def.inputs).map(([k, spec]) => field(kind, a.action, k, spec, ont, x)).join("");
    return `<details class="ob-act"><summary class="ws-btn">${esc(said(a.action))}</summary>`
      + `<form class="ob-act-f" data-act="${esc(a.action)}" data-kind="${esc(kind)}" data-key="${esc(x._key)}"><p class="ob-why">${esc(def.edits && ont.kinds[kind].entered ? "Change what was logged about it." : def.means)}</p>${inputs}`
      + `<div class="ws-actions"><button type="submit" class="ws-btn ws-btn-1">Keep</button></div><p class="ow-note" role="status" aria-live="polite" data-act-said></p></form></details>`;
  }).join("") + (own ? takeOutForm(kind, x, ont, more) : takeBackForm(kind, x, ont)) + items;
}

// ── something entered by mistake, taken back out ──
const mayTakeBack = (ont, kind) => Object.hasOwn(TAKES_OUT, kind) && mayTake((ont.seat ?? OWNER).role, TAKES_OUT[kind]);
function takeBackForm(kind, x, ont) {
  if (!mayTakeBack(ont, kind)) return "";
  const one = ont.kinds[kind].name.toLowerCase();
  return `<details class="ob-act"><summary class="ws-btn">Take it out</summary><form class="ob-act-f" data-act="take_out" data-kind="${esc(kind)}" data-key="${esc(x._key)}">`
    + `<p class="ob-why">For one entered by mistake. This ${esc(one)}${kind === "quote" ? " and its lines go" : " goes"} from your map and from every list. Your files are not touched, and it can be put back.</p>`
    + `<div class="ws-actions"><button type="submit" class="ws-btn ws-btn-1">Take this ${esc(one)} out</button></div><p class="ow-note" role="status" aria-live="polite" data-act-said></p></form></details>`;
}
/** Those taken back out, each with who did it, when, and its way back: on the page of their kind, and for a week on the owner's map where somebody else did it. */
function linesOutCard(setup, { seat, me, day = "", kinds, news = false }) {
  const outs = linesOutOf(setup, { role: seat.role, me: me ?? (seat.role === "owner" ? "owner" : null), day, kinds }).filter((o) => !news || (o.lately && !o.mine)); if (!outs.length) return "";
  const one = (o) => `<form class="ob-why" data-act="put_back" data-kind="${esc(o.kind)}" data-key="${esc(o.key)}"><input type="hidden" name="-at" value="${esc(o.at ?? "")}">${esc(`${o.who} took out ${o.said}${o.at ? ` on ${dayShort(String(o.at).slice(0, 10))}` : ""}.`)} <button type="submit" class="yr-gap-x">Put it back</button> <span role="status" aria-live="polite" data-act-said></span></form>`, rest = outs.slice(OUT_SHOWN);
  return `<section class="ws-card fs" data-lines-out><header class="ws-card-h"><h2 class="ws-label">Taken out <span class="om-count">${outs.length.toLocaleString("en-US")}</span></h2></header><div class="fs-b">${outs.slice(0, OUT_SHOWN).map(one).join("")}${rest.length ? `<details class="fs-rest"><summary>${rest.length.toLocaleString("en-US")} more taken out</summary>${rest.map(one).join("")}</details>` : ""}</div></section>`;
}
function takeBack(setup, kind, key, ont, { seat, day, at: when, me }) {
  if (!mayTakeBack(ont, kind)) return { say: Object.hasOwn(TAKES_OUT, kind) ? NOT_YOURS : "Only what was entered in Hubris can be taken out here." };
  const x = ont.get(kind, key), idField = Object.keys(THINGS[kind].fields)[0], entered = setup.entered ?? {}, list = Array.isArray(entered[kind]) ? entered[kind] : [];
  const at = x ? list.findIndex((r) => String(r?.[idField]) === String(x[idField])) : -1;
  if (at < 0) return { say: "That one is already out." };
  const back = kind === "material" ? { thing: "item", key: ont.itemByName(x.made) } : { thing: "customer", key: ont.same("customer", x.account) };
  return { setup: lineOut(setup, kind, at, { at: when ?? day, by: me ?? { id: seat.role === "owner" ? "owner" : null, name: null, role: seat.role } }), log: { what: "action_taken", detail: { action: "take_out", kind, key: x._key, args: list[at], who: seat.role, day } }, did: `took ${x._title} out of ${ont.kinds[kind].plural}`,
    shown: ont.get(back.thing, back.key) ? back : { thing: kind }, said: `Taken out: ${x._title}. It waits on the page of your ${ont.kinds[kind].plural.toLowerCase()}, where you can put it back.` };
}
/** One of those back as it was: the owner any, anybody else only what they took out themselves. */
function lineAgain(setup, kind, key, args, ont, { seat, day, me }) {
  if (!mayTakeBack(ont, kind)) return { say: NOT_YOURS };
  const at = word(args?.["-at"], 60), mine = linesOutOf(setup, { role: seat.role, me: me?.id ?? (seat.role === "owner" ? "owner" : null), kinds: [kind] }).some((o) => o.key === key && String(o.at ?? "") === at);
  const got = mine ? lineBack(setup, { kind, key, at }) : null;
  if (!got) return { say: "That one isn't waiting to be put back any more." };
  if (got.setup.entered[kind].length > maxEntered(kind)) return { say: `You have ${maxEntered(kind)} ${THINGS[kind].plural.toLowerCase()} kept already. Write to us to keep more.` };
  return { setup: got.setup, log: { what: "action_taken", detail: { action: "put_back", kind, key, args: {}, who: seat.role, day } }, did: `put ${got.said} back in ${ont.kinds[kind].plural}`, shown: { thing: kind, key }, said: `${got.said} is back on your map.` };
}

/** The form that enters one thing of a kind of the business's own (lib/ontology.js checkEntry), behind its button: on the kind's page, and beside one just added (another). */
function entryForm(kind, ont, { another = false } = {}) {
  const def = ont.kinds[kind];
  if (!def.own || !mayTake((ont.seat ?? OWNER).role, "add")) return "";
  return `<details class="ob-act"><summary class="ws-btn">Add ${esc(another ? (def.name === def.plural ? "another line" : `another ${def.name.toLowerCase()}`) : addOne(def.name, def.plural))}</summary>`
    + `<form class="ob-act-f" data-act="add" data-kind="${esc(kind)}" data-key=""><p class="ob-why">${esc(def.means)}</p>${ownFields(kind, ont)}`
    + `<div class="ws-actions"><button type="submit" class="ws-btn ws-btn-1">Keep</button></div><p class="ow-note" role="status" aria-live="polite" data-act-said></p></form></details>`;
}
/** On a kind's page: add one, fill many from a sheet, change what is kept, and what was taken out waiting to go back. */
export function addForm(kind, ont, setup = null, me = null) {
  if (!mayTake((ont.seat ?? OWNER).role, "add")) return "";
  // a sheet shows what is here already beside what it would change, so it is a full seat's
  const seat = ont.seat ?? OWNER, last = seat.full ? setup?.own_sheets?.[kind] : null;
  const sheet = seat.full ? `<label class="ws-btn"><input type="file" accept=".xlsx,.xlsm,.csv,.tsv,.txt,.xls,.json,.xml" data-own-sheet="${esc(kind)}" hidden><span>Fill from a spreadsheet</span></label>` : "";
  const out = last ? `<p class="ob-why fs-last">Last filled from ${esc(last.name)}.${mayTakeOut(last.by, seat, me) ? ` <button type="button" class="yr-gap-x" data-own-sheet-out="${esc(kind)}" data-at="${esc(last.at)}">Take it back out</button>` : ""}</p>` : "";
  return `<div class="ws-actions om-obj-acts">${entryForm(kind, ont)}${sheet}${seat.full ? `<a class="ws-btn" href="${esc(businessHref({ thing: kind, define: 1 }))}">Change what you keep</a>` : ""}</div>${out}${changesCard(ont, kind, null, setup, { id: me })}${outList(kind, ont, setup)}`;
}

export { nextId };

/**
 * The owner's action on one thing, as the form sent it: checked against the map (lib/ontology.js checkAction), what
 * it writes worked out (applyAction), and kept in the setup, where the map reads it on every screen after. Pure: the
 * caller keeps { setup } and logs { log }. Or { say }: what to fix, in plain words.
 */
/** Who put an entry in: someone here in the form, or their AI with a yes to it. One kept before 2026-12-23 says "action" for either. */
const TYPED = "typed", PROPOSED = "proposal";
/** by_ai: said yes to for their AI, so what it filled in words of its own is said back as the AI's. */
export function actAnswer(inputs, asked, { day = null, at = null, seat = OWNER, by_ai = false, me = null, readers = [] } = {}) {
  if (!onMap(inputs)) return { say: "Send your invoices first." };
  // the form sends words and numbers; anything else in a hand-made request reads as not given
  const str = (v, max) => (["string", "number", "boolean"].includes(typeof v) ? String(v).slice(0, max) : "");
  const name = str(asked?.name, 60), kind = str(asked?.kind, 60), key = str(asked?.key, 300);
  if (name === "take_out" && !(Object.hasOwn(inputs.setup?.kinds ?? {}, kind))) return takeBack(inputs.setup ?? {}, kind, key, mapFor(ontologyOf(inputs), seat), { seat, day, at, me });
  if (name === "put_back" && Object.hasOwn(TAKES_OUT, kind)) return lineAgain(inputs.setup ?? {}, kind, key, asked?.args, mapFor(ontologyOf(inputs), seat), { seat, day, me });
  if (Object.hasOwn(ON_OWN, name)) return ON_OWN[name](inputs, { kind, key, args: asked?.args && typeof asked.args === "object" ? asked.args : {} }, { day, at, seat, me, readers });
  const adds = name === "add";
  if (!adds && !(Object.hasOwn(ACTIONS, name) && KEPT_HERE(name))) return { say: "That isn't something you can do from here yet." };
  if (adds ? !mayTake(seat.role, name) : !mayHere(seat, name)) return { say: NOT_YOURS };
  const ont = mapFor(ontologyOf(inputs), seat);
  // a blank box is not an answer: left out, so a box the owner skipped reads as not given
  const args = Object.fromEntries(Object.entries(asked?.args && typeof asked.args === "object" ? asked.args : {}).map(([k, v]) => [k.slice(0, 60), str(v, 1000)]).filter(([, v]) => v.trim() !== ""));
  const setup = inputs.setup ?? {}, entered = { ...(setup.entered ?? {}) };
  if (adds) {
    for (const [k, f] of Object.entries(Object.hasOwn(ont.kinds, kind) && ont.kinds[kind].own ? ont.kinds[kind].fields : {})) if (f.type === "date" && args[k]) { const d = readDay(args[k], day); if (d.v) args[k] = d.v; }   // what it can't read, checkEntry asks about
    const c = checkEntry(kind, args, ont, { day });
    if (c.entry) c.entry.row.by = TYPED;
    // a thing taken out still has its name: a second one would mix what names them
    const held = c.entry ? takenOut(inputs.setup, kind).find((o) => fold(o.row[ont.kinds[kind].keyProp]) === fold(c.entry.row[ont.kinds[kind].keyProp])) : null;
    if (held) return { say: wasTakenOut(ont.kinds[kind], held.row[ont.kinds[kind].keyProp]) };
    if (c.say) return { say: cap(c.say) };
    const list = Array.isArray(entered[kind]) ? entered[kind] : [], def = ont.kinds[kind], names = c.entry.row[def.keyProp];
    return { setup: { ...setup, entered: { ...entered, [kind]: [...list, c.entry.row] } }, log: { what: "action_taken", detail: { action: "add", kind, key: fold(names), args: c.entry.row, who: seat.role, day } },
      shown: { thing: kind, key: fold(names) }, added: true, said: `Kept: ${names} is on your map.` };
  }
  // the boxes as the owner wrote them, read; then checked against the map as any action is
  const on = Object.hasOwn(ont.kinds, kind) ? ont.get(kind, key) : null, may = on && ont.actionsOf(kind).some((a) => a.action === name) && !ACTIONS[name].guard?.(on);
  const typed = may ? readArgs(ont, kind, name, args, { day, thing: on }) : { args };
  if (typed.say) return { say: typed.say, field: typed.field };
  const c = checkAction(name, { kind, key }, typed.args, ont, { who: seat.role });
  if (c.say) return { say: ont.kinds[kind]?.own ? cap(c.say) : c.say };
  const fills = ACTIONS[name].fills;
  const id = fills ? nextId(fills, Array.isArray(entered[fills]) ? entered[fills] : [], setup) : undefined;
  const w = applyAction(c.action, { id, day });
  let next;
  if (w.entry) {
    w.entry.row.by = TYPED;
    const list = Array.isArray(entered[w.entry.kind]) ? entered[w.entry.kind] : [];
    if (list.length >= maxEntered(w.entry.kind)) return { say: `You have ${maxEntered(w.entry.kind)} ${THINGS[w.entry.kind].plural.toLowerCase()} kept already. Write to us to keep more.` };
    next = { ...setup, entered: { ...entered, [w.entry.kind]: [...list, w.entry.row] } };
  } else if (w.set) {
    const def = ont.kinds[w.set.kind], keyField = def.keyProp ?? Object.keys(def.fields)[0], thing = ont.get(w.set.kind, w.set.key);
    const list = Array.isArray(entered[w.set.kind]) ? entered[w.set.kind] : [];
    const i0 = list.findIndex((r) => String(r?.[keyField]) === String(thing?.[keyField]));
    if (i0 < 0) return { say: "That one came from a file, so it can't be changed here." };
    next = { ...setup, entered: { ...entered, [w.set.kind]: list.map((r, i) => (i === i0 ? { ...r, ...w.set.values } : r)) } };
  } else if (w.edit) {
    const edits = keepEdits(setup.edits, [w.edit]);
    if (!edits) return { say: NO_ROOM };
    next = { ...setup, edits };
  } else if (w.mark) {
    const did = { "it came": "came", "still coming": "coming", canceled: "canceled", "as your files have it": "open" }[w.mark.did];
    if (did === "coming" && !w.mark.day) return { say: "Which day is it coming? Pick one.", field: "day" };
    next = { ...setup, order_marks: markLines(inputs, on._cite?.lines ?? [], { did, day: did === "coming" ? w.mark.day : day, on: day }).marks };
  } else if (w.hand?.to === "notes") {
    const r = keepNote(setup.memory, { words: args.words, about: c.action.target, at: at ?? day });
    if (r.say) return { say: r.say };
    next = { ...setup, memory: r.memory };
    // the log says a note was kept and on what, never its words, so a note taken out is gone
    w.log = { ...w.log, args: {}, id: r.note.id };
  } else return { say: "That isn't something you can do from here yet." };
  // back on the page it was done from, where a new quote, job or price shows among what is linked
  const shown = { thing: kind, key: c.action.target.key }, free = by_ai ? freeFields(name, c.action.args) : [], say = Object.fromEntries(Object.entries(c.action.args).map(([k, v]) => [k, free.includes(k) ? aiText(v) : v])), kept = on && keptSaid(name, on, say, ont);
  if (w.set && ont.kinds[w.set.kind]?.own) next = lineChanged(setup, next, { kind: w.set.kind, key: fold(w.set.key), by: me ?? { role: seat.role }, at: at ?? day });
  return { setup: next, log: { what: "action_taken", detail: w.log }, shown, said: w.hand ? `Your note on ${c.action.target.title} is kept.` : kept ? kept : name === "edit" ? `Kept for ${c.action.target.title}: ${ont.kinds[kind].own ? c.action.args.property.replace(/_/g, " ") : (PROPERTY[c.action.args.property] ?? c.action.args.property).replace(/^./, (x) => x.toLowerCase())}, now ${say.value}.` : `Kept: ${said(name).toLowerCase()} on ${c.action.target.title}.` };
}

// ── one of the business's own things: changed in one go, taken out, and put back ──
const listOf = (setup, kind) => (Array.isArray(setup?.entered?.[kind]) ? setup.entered[kind] : []);
const word = (v, max) => (["string", "number", "boolean"].includes(typeof v) ? String(v).slice(0, max) : "");
/** The thing asked about on this person's map, or { say }. */
function ownThing(inputs, { kind, key }, seat) {
  const ont = mapFor(ontologyOf(inputs), seat), def = Object.hasOwn(ont.kinds, kind) ? ont.kinds[kind] : null;
  if (!def?.own || ont.hides?.(kind)) return { say: "Only a thing of your own can be changed here." };
  return { ont, def, x: ont.get(kind, key), setup: inputs.setup ?? {} };
}
const gone = (def, key) => ({ say: `There is no ${def.name.toLowerCase()} called ${key} on your map any more. Open your ${def.plural.toLowerCase()} again to see them as they are now.` });

/** The lists the owner keeps that pick this thing out by its name: under a new one they would stop finding it. */
function listsNaming(inputs, ont, kind, key) {
  // a list of this kind, or of one that names it (the molds on Press 1)
  const on = [kind, ...Object.values(ont.links).filter((l) => l.own && l.to === kind).map((l) => l.from)];
  const names = (v, k = null) => (typeof v === "string" ? k === "value" && fold(v) === key : v && typeof v === "object" ? Object.entries(v).some(([q, y]) => names(y, Array.isArray(v) ? k : q)) : false);
  return (Array.isArray(inputs.own) ? inputs.own : []).filter((o) => { const text = o?.tool ? JSON.stringify(o.tool) : ""; return on.some((k) => text.includes(`"${k}"`) || text.includes(`"${k}__`)) && names(o.tool); }).map((o) => o.name);
}

/**
 * A thing's new name, everywhere it is written: on the things of the business's own that name it (those taken out and
 * those of a kind off the map too), on a list to choose from that holds it, on the notes kept on it, and in what the last
 * sheet of each kind put here, so that still comes back out.
 */
function renamed(setup, kind, def, x, name) {
  const from = x._key, to = fold(name), says = (v) => (typeof v === "string" && fold(v) === from ? name : v);
  let next = setup;
  const specs = [...Object.entries(setup.kinds ?? {}), ...Object.entries(setup.kinds_off ?? {}).filter(([k]) => !Object.hasOwn(setup.kinds ?? {}, k)).map(([k, o]) => [k, o.spec])];
  for (const [k, spec] of specs) for (const { by } of (spec?.links ?? []).filter((l) => l.to === kind)) {
    const re = (r) => (r && says(r[by]) !== r[by] ? { ...r, [by]: name } : r), list = listOf(next, k), outs = takenOut(next, k), now = list.map(re), nowOut = outs.map((o) => ({ ...o, row: re(o.row) }));
    const last = next.own_sheets?.[k], resealed = last ? renameInSheet(last, [...list, ...outs.map((o) => o.row)], [...now, ...nowOut.map((o) => o.row)], {}, spec.key) : null;
    next = { ...next, ...(list.length ? { entered: { ...next.entered, [k]: now } } : {}), ...(outs.length ? { taken_out: { ...next.taken_out, [k]: nowOut } } : {}),
      ...(resealed ? { own_sheets: { ...next.own_sheets, [k]: { ...resealed, changed: resealed.changed.map((c) => ({ ...c, values: c.values.map((v) => (v.p === by ? { ...v, was: says(v.was), now: says(v.now) } : v)) })) } } } : {}) };
    const f = next.kinds?.[k]?.properties?.[by];
    if (f?.choices) next = { ...next, kinds: { ...next.kinds, [k]: { ...next.kinds[k], properties: { ...next.kinds[k].properties, [by]: { ...f, choices: f.choices.map(says) } } } } };
  }
  const last = next.own_sheets?.[kind], notes = next.memory?.notes; next = keyMoved(next, kind, from, to);
  return { ...next,
    ...(last ? { own_sheets: { ...next.own_sheets, [kind]: { ...last, added: last.added.map(([k, seal]) => [k === from ? to : k, seal]), changed: last.changed.map((c) => (c.key === from ? { ...c, key: to } : c)) } } } : {}),
    ...(Array.isArray(notes) ? { memory: { ...next.memory, notes: notes.map((m) => (m?.about?.kind === kind && fold(m.about.key) === from ? { ...m, about: { ...m.about, key: to, ...(def.titleProp === def.keyProp ? { title: name } : {}) } } : m)) } } : {}) };
}

/** Everything on one thing as its form sent it: only what differs is checked, kept and logged, all together or not at all. */
function changeOwn(inputs, { kind, key, args }, { day, at, seat, me = null, readers = [], back = false }) {
  if (!mayTake(seat.role, "edit")) return { say: NOT_YOURS };
  const got = ownThing(inputs, { kind, key }, seat);
  if (got.say) return got;
  const { ont, def, x, setup } = got;
  if (!x) return gone(def, key);
  if (args["-seen"] !== seenOf(ont, kind, x)) return { say: `Someone changed ${x._title} since you opened this. Open it again to see it as it is now.` };
  const values = {}, was = {}, wrong = [];
  for (const p of mineOf(ont, kind)) {
    if (!Object.hasOwn(args, p)) continue;
    const given = word(args[p], 1000).trim(), now = x[p] ?? null;
    if (given === boxed(now).trim()) continue;
    if (!given) { if (def.required.includes(p)) wrong.push(`${cap(lettered(spelled(p)))} is what names it, so it can't be left empty.`); else { values[p] = null; was[p] = now; } continue; }
    const r = ownValue(kind, p, given, ont);
    if (r.say) { wrong.push(cap(r.say)); continue; }
    if (r.v === now) continue;
    values[p] = r.v; was[p] = now;
  }
  const name = values[def.keyProp], anew = name != null && fold(name) !== x._key, i0 = listOf(setup, kind).findLastIndex((r) => fold(r?.[def.keyProp]) === x._key);
  if (anew && !fold(name)) wrong.push(`"${name}" can't be a name here: use letters or numbers.`);
  else if (anew && ont.get(kind, name)) wrong.push(`You already have ${article(def.name.toLowerCase())} called ${ont.get(kind, name)[def.keyProp]}, so this one can't take that name.`);
  const outNow = anew ? takenOut(setup, kind).find((o) => fold(o.row[def.keyProp]) === fold(name)) : null;
  if (outNow) wrong.push(wasTakenOut(def, outNow.row[def.keyProp]));
  // a kind whose things are named by this one (a log a press) would have two of one name, or lose its notes
  const namedOn = anew ? Object.entries(setup.kinds ?? {}).find(([k, s]) => (s.links ?? []).some((l) => l.to === kind && l.by === s.key) && heldRows(setup, k).some((r) => fold(r?.[s.key]) === x._key)) : null;
  if (namedOn) wrong.push(`Your ${namedOn[1].plural.toLowerCase()} are called by this name too, so it can't change here.`);
  if (wrong.length) return { say: `${wrong.slice(0, 4).join(" ")}${wrong.length > 1 ? " Nothing is kept yet." : ""}` };
  if (!Object.keys(values).length) return { say: "Nothing here is different yet." };
  if (i0 < 0) return gone(def, key);
  // the owner's software ties what it keeps to this one by its name
  if (anew && seat.role !== "owner" && readBy(readers, kind).length) return { say: `The owner's own software finds ${x[def.keyProp]} by its name, so only the owner can change the name. Nothing was changed.`, status: 403 };
  if (anew) {
    const lists = listsNaming(inputs, ont, kind, x._key);
    if (lists.length && !seat.full) return { say: `A list the owner keeps picks out ${x[def.keyProp]} by name and would stop finding it, so nothing was changed. Ask the owner to change the name.` };
    if (lists.length) return { say: `Your ${lists.length === 1 ? "list" : "lists"} ${andList(lists.slice(0, 5))} ${lists.length === 1 ? "picks" : "pick"} out ${x[def.keyProp]} by name and would stop finding it, so nothing was changed. Take ${lists.length === 1 ? "that list" : "those lists"} off Built first, or keep the name.` };
  }
  const by = anew ? namedBy(ont, kind, x) : null, then = name != null ? renamed(setup, kind, def, x, name) : setup;
  // so a change proposed before the new name is not kept on another thing that takes the old one (proposalAnswer)
  const from = anew ? { ...then, renames: [...(setup.renames ?? []), { kind, from: x._key, name, at: at ?? day }].slice(-100) } : then;
  const row = (r) => Object.fromEntries(Object.entries({ ...r, ...values }).filter(([, v]) => v !== null));
  const next = { ...from, entered: { ...(from.entered ?? {}), [kind]: listOf(from, kind).map((r, i) => (i === i0 ? row(r) : r)) } };
  const rest = Object.keys(values).filter((p) => p !== def.keyProp).map((p) => p.replace(/_/g, " ")), to = anew ? fold(name) : x._key;
  const said = [name != null ? `${x[def.keyProp]} is called ${name} now${by?.many ? `, and so it is on the ${by.said} that ${by.many === 1 ? "names" : "name"} it` : ""}.` : "", rest.length ? `${cap(andList(rest))} changed${name != null ? "" : ` on ${x._title}`}.` : ""].filter(Boolean).join(" ");
  return { setup: lineChanged(setup, next, { kind, key: x._key, to, by: me ?? { role: seat.role }, at: at ?? day, back }), log: { what: "action_taken", detail: { action: "edit", kind, key: to, args: values, was, who: seat.role, day } }, shown: { thing: kind, key: to }, said: `Kept: ${said}` };
}

/** One thing off the map, kept whole in setup.taken_out until it is put back. */
function takeOut(inputs, { kind, key }, { day, at, seat, me = null, readers = [] }) {
  if (!mayOut(seat, "take_out")) return { say: NOT_YOURS };
  const got = ownThing(inputs, { kind, key }, seat);
  if (got.say) return got;
  const { ont, def, x, setup } = got;
  if (!x) return gone(def, key);
  const only = ownersAlone({ setup, kind, seat, me: me?.id, readers, typed: byHand(setup, kind, x) });
  if (only) return { say: only, status: 403 };
  const list = listOf(setup, kind), i0 = list.findLastIndex((r) => fold(r?.[def.keyProp]) === x._key), by = namedBy(ont, kind, x);
  if (i0 < 0) return gone(def, key);
  const next = { ...setup, entered: { ...setup.entered, [kind]: list.filter((_, i) => i !== i0) }, taken_out: { ...(setup.taken_out ?? {}), [kind]: [...takenOut(setup, kind), { row: list[i0], at: at ?? day, ...(me ? { by: me } : {}) }] } };
  return { setup: next, log: { what: "action_taken", detail: { action: "take_out", kind, key: x._key, args: {}, was: list[i0], who: seat.role, day } }, did: `took ${x._title} out of ${def.plural}`, shown: { thing: kind },
    said: `${x._title} is taken out.${by.many ? ` ${cap(by.said)} still ${by.many === 1 ? "names" : "name"} it.` : ""} Everything kept on it waits here, and Put it back brings it back.` };
}

function putBack(inputs, { kind, key, args }, { day, seat }) {
  if (!mayOut(seat, "put_back")) return { say: NOT_YOURS };
  const got = ownThing(inputs, { kind, key }, seat);
  if (got.say) return got;
  const { ont, def, x, setup } = got, outs = takenOut(setup, kind), i0 = outs.findLastIndex((o) => fold(o.row[def.keyProp]) === fold(key) && word(args["-at"], 60) === String(o.at ?? ""));
  if (i0 < 0) return { say: "That one isn't waiting to be put back any more." };
  const { row } = outs[i0], name = row[def.keyProp];
  if (x) return { say: `You have ${article(def.name.toLowerCase())} called ${x[def.keyProp]} on your map again, so this one can't go back beside it. Change that one's name first.` };
  if (!roomOf(ont)) return { say: "You have as many things of your own as Hubris keeps. Write to us to keep more." };
  const next = { ...setup, entered: { ...(setup.entered ?? {}), [kind]: [...listOf(setup, kind), outs[i0].file ? { ...row, _put: 1 } : row] }, taken_out: { ...setup.taken_out, [kind]: outs.filter((_, i) => i !== i0) } };   // a sheet took it off, and they say it stays
  return { setup: next, log: { what: "action_taken", detail: { action: "put_back", kind, key: fold(name), args: {}, who: seat.role, day } }, did: `put ${row[def.titleProp] ?? name} back in ${def.plural}`, shown: { thing: kind, key: fold(name) }, said: `${row[def.titleProp] ?? name} is back on your map, with everything kept on it.` };
}
/** What a form on one of the business's own things sends beside the shared actions. */
const ON_OWN = { change: changeOwn, change_back: changeBack, take_out: takeOut, put_back: putBack };

/** What somebody changed on a line, back as it was: the same change the other way, checked like any other, and only where the line still says what they left on it. */
function changeBack(inputs, { kind, key, args }, how) {
  if (how.seat.role !== "owner") return { say: "Only the owner can put a change back.", status: 403 };
  const got = ownThing(inputs, { kind, key }, how.seat);
  if (got.say) return got;
  const { ont, def, x, setup } = got;
  if (!x) return gone(def, key);
  const c = changesOn(setup, kind, x._key).find((y) => String(y.at ?? "") === word(args["-at"], 60));
  if (!c || !stands(c, rowAt(setup, kind, x._key)) || Object.keys(c.was).some((p) => !Object.hasOwn(def.fields, p))) return { say: `${x._title} was changed again since, so nothing was put back.` };
  const done = changeOwn(inputs, { kind, key, args: { "-seen": seenOf(ont, kind, x), ...Object.fromEntries(Object.entries(c.was).map(([p, v]) => [p, isStamp(v) ? v.slice(0, 10) : boxed(v)])) } }, { ...how, back: true }), at = Object.entries(c.was).filter(([, v]) => isStamp(v));
  // and the time each day had with it
  return done.say || !at.length ? done : { ...done, setup: { ...done.setup, entered: { ...done.setup.entered, [kind]: listOf(done.setup, kind).map((r) => (fold(r?.[def.keyProp]) === done.shown.key ? { ...r, _wrote: { ...r._wrote, ...Object.fromEntries(at) } } : r)) } } };
}
const CHANGES_SHOWN = 5, bareDay = (v) => (isStamp(v) ? v.slice(0, 10) : v);   // another time on the same day is put back by taking the file out: no form here sets a time
/**
 * One change on a line, typed or brought by a file: who, from what, when, and for the owner the press that puts it back, where the line still says it. named: with the line's
 * own name before it. What this person may not see of it is left out, and "" where that is all of it.
 */
export function changeSaid(ont, setup, c, { me = null, named = false, filed = true } = {}) {
  const def = ont.kinds[c.kind]; if (!def?.own || ont.hides?.(c.kind)) return "";
  if (c.gone) {
    const o = mayOut(ont.seat ?? OWNER, "put_back") && !ont.get(c.kind, c.key) ? takenOut(setup, c.kind).find((y) => y.file && y.at === c.at && fold(y.row[def.keyProp]) === c.key) : null;
    return `<form class="ob-why ob-changed" data-act="put_back" data-kind="${esc(c.kind)}" data-key="${esc(c.key)}"><input type="hidden" name="-at" value="${esc(c.at)}">${esc(`${c.gone} isn't in ${filed ? c.file : "this file"} any more, so it came off your list${filed && c.at ? ` on ${dayShort(String(c.at))}` : ""}.`)}${o ? ' <button type="submit" class="yr-gap-x">Put it back</button>' : ""} <span role="status" aria-live="polite" data-act-said></span></form>`;
  }
  const x = ont.get(c.kind, c.key), ps = Object.keys(c.now).filter((p) => !ont.hides?.(c.kind, p, x)); if (!ps.length) return "";
  const mine = c.by?.role === "owner", told = (p, v) => { const f = def.fields[p]; return `“${f?.type === "date" ? `${dayText(String(v).slice(0, isStamp(v) ? 10 : undefined))}${isStamp(v) ? `, ${timeSaid(v)}` : ""}` : boxed(v)}”`; }, name = (p) => cap(spelled(p));
  const did = ps.map((p) => (c.now[p] == null ? `emptied ${name(p)}, which said ${told(p, c.was[p])}` : c.was[p] == null ? `filled in ${name(p)}: ${told(p, c.now[p])}` : `changed ${name(p)} from ${told(p, c.was[p])} to ${told(p, c.now[p])}`));
  const who = c.by?.id != null && String(c.by.id) === String(me?.id) ? "You" : c.by?.name ?? (c.by?.role ? `Your ${c.by.role}` : "Somebody"), day = c.at ? ` on ${dayShort(String(c.at))}` : "", link = named && x ? `<a href="${esc(businessHref({ thing: c.kind, key: c.key }))}">${esc(x._title)}</a>: ` : "";
  const back = (ont.seat ?? OWNER).role === "owner" && x && !mine && stands(c, rowAt(setup, c.kind, c.key)) && ps.some((p) => bareDay(c.was[p]) !== bareDay(c.now[p])) && Object.keys(c.was).every((p) => Object.hasOwn(def.fields, p));
  return `<form class="ob-why ob-changed" data-act="change_back" data-kind="${esc(c.kind)}" data-key="${esc(c.key)}"><input type="hidden" name="-at" value="${esc(c.at)}">${link}${esc(filed ? `${who} ${c.back ? "put it back, and " : ""}${andList(did)}${c.file ? `, with ${c.file},` : ""}${day}.` : `${cap(andList(did))}.`)}${back ? ' <button type="submit" class="yr-gap-x">Put it back</button>' : ""} <span role="status" aria-live="polite" data-act-said></span></form>`;
}
/** So many of them, the rest behind one press. */
export const changesShown = (all, most = CHANGES_SHOWN) => `${all.slice(0, most).join("")}${all.length > most ? `<details class="fs-rest"><summary>${(all.length - most).toLocaleString("en-US")} more</summary>${all.slice(most).join("")}</details>` : ""}`;
/** What was changed on one line, or on the lines of one list by anybody but the owner, for the owner to read and put back: "" for everybody else, and where nothing was. */
export function changesCard(ont, kind, key, setup, me = null) {
  const def = ont.kinds[kind]; if ((ont.seat ?? OWNER).role !== "owner" || !def?.own) return "";
  const all = changesOn(setup, kind, key).filter((c) => key != null || c.by?.role !== "owner").map((c) => changeSaid(ont, setup, c, { me, named: key == null })).filter(Boolean); if (!all.length) return "";
  return `<section class="ws-card fs" data-line-changes><header class="ws-card-h"><h2 class="ws-label">${key == null ? "Changed by your team" : "What was changed here"} <span class="om-count">${all.length.toLocaleString("en-US")}</span></h2></header><div class="fs-b">${changesShown(all)}</div></section>`;
}


const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayText = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${MONTHS[+v.slice(5, 7) - 1]} ${+v.slice(8, 10)}, ${v.slice(0, 4)}` : v);
/**
 * A card moved to another column or another day: { kind, key, property, to, was }. was is what the page said it was: one
 * somebody else has moved since is never moved over unseen (stale). It is kept as the action it is (lib/move.js), through
 * the same door as that action's own form (actAnswer), and logged with what it was. An empty `to` leaves it with no
 * value. undo is the same kind of move, the other way: over a file's own value it takes the owner's off again, and kept
 * holds the days and the order a job or a quote had.
 */
const CLOSED = ["done", "decided", "order"];
export function moveAnswer(inputs, asked, { day = null, at = null, seat = OWNER, me = null } = {}) {
  if (!onMap(inputs)) return { say: "Send your invoices first." };
  const str = (k, max = 300) => (typeof asked?.[k] === "string" ? asked[k].slice(0, max) : ""), kind = str("kind", 60), property = str("property", 60), to = str("to").trim(), was = str("was");
  const whole = ontologyOf(inputs), ont = mapFor(whole, seat);
  if (!Object.hasOwn(ont.kinds, kind) || !Object.hasOwn(ont.propertiesOf(kind), property)) return { say: "That can't be moved here." };
  const def = ont.kinds[kind], x = ont.get(kind, str("key"));
  if (ont.hides?.(kind) || ont.hides?.(kind, property, x)) return { say: NOT_YOURS };
  if (!x) return { stale: true, say: `That ${def.name.toLowerCase()} isn't in your business any more.` };
  const text = (v) => (v == null ? "" : v === true ? "Yes" : v === false ? "No" : String(v)), now = text(x[property]), named = (v) => cap(dayText(v)), none = `no ${propSaid(property)}`;
  // what is entered is kept by its name: with two of one name, a move could land on the other
  const rows = Array.isArray(inputs.setup?.entered?.[kind]) ? inputs.setup.entered[kind] : [], keyField = def.keyProp ?? Object.keys(def.fields ?? {})[0], same = (row) => fold(row?.[keyField]) === fold(x[keyField]);
  if (def.entered && rows.filter(same).length > 1) return { say: `Two of your ${def.plural.toLowerCase()} are called ${x[keyField]}, so this can't say which one to move. Give one of them another name first.` };
  if (fold(now) !== fold(was)) return { stale: true, say: `Someone moved ${x._title} since this was drawn: it is ${now ? named(now) : `down with ${none}`}. Nothing was changed.` };
  if (fold(now) === fold(to)) return { say: `${x._title} is there already.` };
  const mover = moverOf(ont, kind, property);
  if (!mover.can) return { say: mover.why };
  const stage = !def.own && property === "status";
  let r;
  if (to) {
    const m = moveOf(ont, kind, property, to, { day: str("on", 10) || day });
    if (m.say) return m;
    r = actAnswer(inputs, { ...m, kind, key: x._key }, { day, at, seat, me });
    // put back: the stage's own days and order as they were, one that was never there taken off again
    if (!r.say && stage && asked.undo === true) {
      const was = asked.kept && typeof asked.kept === "object" ? asked.kept : {}, kept = Object.fromEntries(CLOSED.filter((k) => typeof was[k] === "string" && (k === "order" || isDay(was[k]))).map((k) => [k, was[k].slice(0, 80)]));
      r.setup.entered = { ...r.setup.entered, [kind]: r.setup.entered[kind].map((row) => (same(row) ? { ...Object.fromEntries(Object.entries(row).filter(([k]) => !CLOSED.includes(k))), ...kept } : row)) };
    }
  } else if (mover.clear) {
    const setup = inputs.setup, { [property]: _gone, ...left } = rows.find(same) ?? {};
    const next = { ...setup, entered: { ...setup.entered, [kind]: rows.map((row) => (same(row) ? left : row)) } };
    r = { setup: def.own ? lineChanged(setup, next, { kind, key: x._key, by: me ?? { role: seat.role }, at: at ?? day }) : next, log: { what: "action_taken", detail: { action: "edit", kind, key: x._key, args: { property, value: null }, who: seat.role, day } } };
  // a value the owner set over what the files say, or where they say nothing, taken back: theirs shows again, as an emptied box does
  } else if (Object.hasOwn(SHEETS, kind)) r = sheetAnswer(inputs, { kind, changes: [{ key: x._key, property, value: "", was: now }] }, { day, seat });
  else return { say: `Every ${def.name.toLowerCase()} needs a ${propSaid(property)}.` };
  if (r.say) return { say: r.say };
  // what is said and put back is what was kept, which may be spelled as the owner's others are
  const set = whole.get(kind, x._key)?._edited;
  const is = text(mapFor(ontologyOf({ ...inputs, setup: r.setup }), seat).get(kind, x._key)?.[property]), files = Object.hasOwn(SHEETS, kind) && !(set && property in set);
  const before = rows.find(same) ?? {}, kept = Object.fromEntries(CLOSED.filter((k) => before[k]).map((k) => [k, String(before[k])]));
  return { setup: r.setup, log: { ...r.log, detail: { ...r.log.detail, moved: { property, from: now || null, to: is || null } } },
    said: !is ? `${x._title} has ${none} now.` : to ? `Moved ${x._title} to ${named(is)}.` : `${x._title} is back to ${named(is)}, as it was before you moved it.`,
    undo: { kind, key: x._key, property, to: files ? "" : now, was: is, ...(stage ? { undo: true, kept } : {}) } };
}

/**
 * A sheet for one of the business's own kinds (lib/own_sheet.js): do "look" reads it and keeps nothing; "keep" reads it
 * again and keeps what the look showed, by its seal; "out" takes the last one of that kind back out. Pure:
 * { sheet }, what the owner reads, or { setup, log, shown, said } for the caller to keep, or { say }.
 */
export function ownSheetAnswer(inputs, asked, { day = null, at = null, seat = OWNER, me = null } = {}) {
  if (!onMap(inputs)) return { say: "Send your invoices first." };
  if (!seat.full || !mayTake(seat.role, "add")) return { say: NOT_YOURS };
  const kind = typeof asked?.kind === "string" ? asked.kind : "", ont = mapFor(ontologyOf(inputs), seat);
  const def = Object.hasOwn(ont.kinds, kind) ? ont.kinds[kind] : null, setup = inputs.setup ?? {};
  if (!def?.own) return { say: "Only a kind of your own fills from a sheet here." };
  const things = (x) => `${x.toLocaleString("en-US")} ${(x === 1 ? def.name : def.plural).toLowerCase()}`;
  if (asked.do === "out") {
    const r = takeOutSheet(setup, kind, ont);
    if (!r) return { say: "There is no sheet here to take back out." };
    // the button names the sheet it was drawn for: another one kept since, on another screen, is not taken out unseen
    if (asked.at !== setup.own_sheets[kind].at) return { say: `${r.name} was kept since you opened this page. Open it again to see what is last.` };
    if (!mayTakeOut(setup.own_sheets[kind].by, seat, me?.id)) return { say: NOT_YOUR_FILE };
    const did = [r.gone ? `${things(r.gone)} taken out` : "", r.back ? `${things(r.back)} put back as before` : "", r.stayed ? `${things(r.stayed)} changed by hand since, where your change stays` : ""].filter(Boolean);
    return { setup: r.setup, out: kind, log: { what: "sheet_out", detail: { kind, name: r.name, gone: r.gone, back: r.back, stayed: r.stayed, who: seat.role, day } }, shown: { thing: kind }, said: `${r.name}: ${did.join(", ") || "nothing left of it to take out"}.` };
  }
  const name = (typeof asked.name === "string" ? asked.name : "").replace(/\s+/g, " ").trim().slice(0, 200) || "Your sheet";
  const picks = asked.picks && typeof asked.picks === "object" && !Array.isArray(asked.picks) ? asked.picks : null;
  const sheets = (Array.isArray(asked.sheets) ? asked.sheets : []).slice(0, 200).map((x) => ({ name: typeof x?.name === "string" ? x.name.slice(0, 60) : "", text: typeof x?.text === "string" ? x.text : "" }));
  if (!sheets.length) return { say: "That file is empty." };
  const which = Number.isInteger(asked.which) && sheets[asked.which] ? asked.which : bestSheet(sheets, kind, ont);
  const got = readSheet(sheets[which].text, kind, ont, { picks, head: Number.isInteger(asked.head) ? asked.head : null, grow: asked.grow === true }), change = asked.change !== false, maybe = asked.maybe === true;
  // one taken out by hand that the sheet still lists would be added again: said before it is
  const outs = got.say ? [] : takenOut(setup, kind).map((o) => o.row[def.keyProp]).filter((k) => k != null && [...got.add, ...got.maybe].some(({ row }) => fold(row[def.keyProp]) === fold(k)));
  if (outs.length) got.notes.push(`${andList([...new Set(outs)].slice(0, 5))}${new Set(outs).size > 5 ? ` and ${new Set(outs).size - 5} more` : ""} ${new Set(outs).size === 1 ? "is" : "are"} in this sheet and ${new Set(outs).size === 1 ? "was" : "were"} taken out here before.`);
  const view = () => sheetView(got, kind, ont, { name, sheets, which, change, maybe });
  // one sheet of several that can't be read still shows the others to choose from
  if (got.say) return sheets.length > 1 && asked.do !== "keep" ? { sheet: view() } : { say: got.say };
  if (asked.do !== "keep") return { sheet: view() };
  // the map moved while the owner was reading: they see it again as it would be kept now
  if (got.asks || got.seal !== asked.seal) return { sheet: view(), say: "Something changed since you opened this sheet. Here it is again, as it would be kept now." };
  if (!got.add.length && !(maybe && got.maybe.length) && !(change && got.change.length)) return { say: "There is nothing here to keep." };
  const from = sheets.length > 1 && sheets[which].name ? `${name}, ${sheets[which].name}` : name;
  const r = keepSheet(setup, kind, got, { name: from, change, maybe, day, at, by: me, keyProp: def.keyProp });
  const did = [r.added ? `${things(r.added)} added` : "", r.changed ? `${things(r.changed)} changed` : ""].filter(Boolean).join(", ");
  const listed = Object.entries(r.listed).map(([p, xs]) => ` ${andList(xs.map((x) => `"${x}"`))} ${xs.length === 1 ? "is" : "are"} on the list for ${p.replace(/_/g, " ")} now.`).join("");
  // an empty box clears nothing, and that is said where they would otherwise think it did
  const empty = change ? got.stays : [], boxes = empty.reduce((t, x) => t + x.ps.length, 0), stays = !boxes ? "" : ` ${boxes === 1 ? "One box was" : `${boxes.toLocaleString("en-US")} boxes were`} empty in the sheet, so what ${andList([...new Set(empty.map((x) => x.title))].slice(0, 3))}${new Set(empty.map((x) => x.title)).size > 3 ? ` and ${new Set(empty.map((x) => x.title)).size - 3} more` : ""} said there stays. Clear ${boxes === 1 ? "it" : "one"} on its own page.`;
  return { setup: addSent(r.setup, [{ name: from, kind, rows: [{ lines: r.added + r.changed, kind, name: def.plural, says: "" }] }], { at, by: me }), log: { what: "sheet_kept", detail: { kind, name: from, added: r.added, changed: (change ? got.change : []).slice(0, 200).map((c) => ({ key: c.key, values: c.values })), changes: r.changed, ...(Object.keys(r.listed).length ? { listed: r.listed } : {}), who: seat.role, day } }, shown: { thing: kind }, said: `Kept from ${from}: ${did}.${listed}${stays}` };
}

/** What the paperwork screen sends (lib/owner_paperwork.js): pages made and kept as made, or a purchase order taken back. */
export const makeAnswer = (inputs, asked, { day = null, seat = OWNER } = {}) => paperworkAnswer(inputs, asked, { day, seat, mayPrint });

const MAX_KEPT_IDS = 200;
/** The proposals still waiting: none on a business with no file to check them on, none its setup says was answered, and of the lists asked for under one name the newest alone (lib/ai_draft.js). */
export function stillWaiting(list, inputs) {
  if (!onMap(inputs)) return [];
  const done = new Set([...(inputs.setup?.proposals_kept ?? []), ...(inputs.setup?.ai_answers ?? []).map((a) => a?.id)]), left = list.filter((p) => !done.has(p.id));
  const open = withoutDone(left, inputs.own ?? []);
  const before = new Map(open.map((p, i) => [p.id, olderOf(p, open.slice(0, i)).map((x) => x.id)])), older = new Set([...before.values()].flat());
  return open.filter((p) => !older.has(p.id)).map((p) => (before.get(p.id).length ? { ...p, older: before.get(p.id) } : p));   // an address of an older one opens the newest
}
/**
 * The owner's yes or no to a change their own assistant proposed (lib/mcp/proposals.js), as it was kept: { id, change }.
 * A yes goes through the same door as the owner's own form (actAnswer), so it is checked again on the files as they
 * stand now. A list is answered by lib/ai_draft.js, and comes back as own, the lists as they then are. Whatever the answer, the setup
 * holds it, so their AI is told which. seen: what its card showed standing there (lib/owner_proposals.js standsNow), null where the request
 * doesn't say: what stood there when it was proposed is taken then. Pure: { status, setup, own?, log, said } for the caller to keep, or { say }, what is wrong.
 */
export function proposalAnswer(inputs, proposal, yes, { day = null, at = null, over = null, seen } = {}) {
  const c = proposal?.change ?? {};
  if (asksList(proposal)) {
    const r = answerDraft(inputs, proposal, yes, { at, over });
    const told = r.say ? null : answered(inputs?.setup, r.answer);
    return r.say ? r : { ...r, setup: r.refused ? withNo(told, r.refused, at) : told };
  }
  const told = (setup, said) => answered(setup, { id: proposal?.id, what: c.action, name: c.target?.title ?? c.target?.key ?? "", said, at });
  const about = { proposal: proposal?.id ?? null, action: c.action ?? null, kind: c.target?.kind ?? null, key: c.target?.key ?? null, args: c.args ?? {} };
  if (!yes) return { status: "refused", setup: told(inputs?.setup, "no"), log: { what: "proposal_refused", detail: { ...about, who: "owner", day } }, said: "Not kept. Your AI app can't propose that same change again for 30 days." };
  const since = String(proposal?.created_at ?? ""), says = [c.target?.key, ...Object.values(c.args ?? {})].filter((v) => typeof v === "string").map(fold);
  const moved = (inputs?.setup?.renames ?? []).find((r) => says.includes(r.from) && (!since || new Date(r.at) >= new Date(since)));
  if (moved) return { say: `This was proposed before ${moved.name} got its new name, so it can't be kept as it is. Say no to it, and ask your AI app again.` };
  if (onMap(inputs)) {
    const ont = ontologyOf(inputs), got = checkProposed(c, ont);
    if (got.say) return { say: ownerSay(got.say) };
    const now = seen === undefined ? null : standsNow(ont, got.action), showed = seen ?? c.was ?? "none";
    if (now && now !== showed) return { say: CHANGED_SINCE };
  }
  const r = actAnswer(inputs, { name: c.action, kind: c.target?.kind, key: c.target?.key, args: c.args }, { day, by_ai: true });
  if (r.say) return { say: ownerSay(r.say) };
  // the log says both: who proposed it and whose yes kept it
  // the setup carries the ids it has taken, so one kept is never kept again whatever happens to its row's own mark
  const setup = { ...told(byAi(r.setup, c, inputs.setup), "yes"), proposals_kept: [...(r.setup.proposals_kept ?? []), proposal.id].slice(-MAX_KEPT_IDS) };
  return { status: "kept", setup, log: { what: r.log.what, detail: { ...r.log.detail, proposed_by: "assistant", proposal: proposal.id } }, said: r.said };
}

/**
 * What their AI put in a change they kept: each field it filled and what it gave there, set down beside the entry (ai), an amount
 * or a day as much as words. Whoever changes a field later makes it theirs, since it no longer holds what the AI gave
 * (lib/ai_words.js aiFields). before: the setup without this change.
 */
function byAi(setup, c, before) {
  const a = ACTIONS[c.action], { kind, key } = c.target ?? {};
  const last = (list, is, gave, more = {}) => { const i = list.findLastIndex(is), r = list[i]; if (i < 0) return list; const own = Object.fromEntries(Object.entries(gave(r)).filter(([, v]) => v != null)); return list.with(i, { ...r, ...more, ai: { ...(typeof r.ai === "object" ? r.ai : {}), ...own } }); };
  const filled = (r) => Object.fromEntries(Object.keys({ ...c.args, ...(a.fixed ?? {}) }).map((k) => [k, r[k]]));
  if (a.fills) return { ...setup, entered: { ...setup.entered, [a.fills]: last(setup.entered[a.fills], () => true, filled, { by: PROPOSED }) } };
  if (setup.order_marks !== before?.order_marks) return setup;
  const own = setup.entered?.[kind];
  if (own && own !== before?.entered?.[kind]) { const i = own.findIndex((r, j) => r !== before?.entered?.[kind]?.[j]); return { ...setup, entered: { ...setup.entered, [kind]: last(own, (r) => r === own[i], (r) => (a.edits ? { [c.args.property]: r[c.args.property] } : filled(r))) } }; }
  return Array.isArray(setup.edits) && setup.edits !== before?.edits ? { ...setup, edits: last(setup.edits, (e) => e.kind === kind && fold(e.key) === fold(key), (e) => ({ value: e.value })) } : setup;
}

/**
 * The quote form as sent (lib/quote.js): do "price" fills what is empty and gives the form back; do "keep" keeps it once
 * every price has been in front of the owner. { html, said } alone, or with { setup, log, go } when it is kept.
 */
export function quoteAnswer(inputs, asked, { day = null, seat = OWNER } = {}) {
  if (!onMap(inputs)) return { say: "Send your invoices first." };
  // read on this person's own map: one who may not see costs is not told a price is below one
  const ont = mapFor(ontologyOf(inputs), seat);
  if (!mayQuote(ont)) return { say: NOT_YOURS };
  const q = readQuote(ont, asked, { today: day, right: inputs.setup?.right });
  if (!q.customer) return { say: q.say };
  const k = asked?.do === "keep" ? keepQuote(inputs, q, { on: day, nextId, who: seat.role }) : { say: q.say ?? "Every line has a price. Look them over, then keep it." };
  if (k.setup) return { setup: k.setup, log: k.log, said: `Kept as ${k.quote}.`, go: businessHref({ thing: "quote", key: k.quote, doc: "quote" }) };
  const html = `<section class="ob" data-room-body="business">${quoteScreen(ont, q.customer, q, { back: businessHref({ thing: "customer", key: q.customer._key }), said: k.say })}</section>`;
  return { html, said: k.say };
}

/** Many edits at once, from the sheet (lib/bulk_edit.js). */
export const sheetAnswer = (inputs, asked, { day = null, seat = OWNER } = {}) => (mayTake(seat.role, "edit") ? changesAnswer(inputs, asked, { day, who: seat.role, ontology: (i) => mapFor(ontologyOf(i), seat) }) : { say: NOT_YOURS });

export { fold };
