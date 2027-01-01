/**
 * A new client's first look at their own business, drawn (lib/onboarding.js pathOf): the map lib/ontology_page.js drew, and in the
 * places it left, what their files say is missing and what they have sent. What a list says of itself is here too, for every screen
 * that shows one.
 *
 *   GAPS, FILES                    where on the map screen each goes
 *   mapStage(path, { seat, sitting, answers, files })   the whole screen: files is what lib/owner_page.js draws of what they have sent
 *   missingRows(missing, answers)  what is missing as rows, in order: what they said, then the lists they keep by hand. Today and the map draw these
 *   gapRows(gaps, how), sayForm    each thing missing with Build it, and the box one is said in
 *   listShows, needSaid, openAt, opens, named, noneSaid   a list's rows, what it needs first, and the way to its whole screen (lib/owner_tool.js)
 *
 * In a setup sitting (lib/sitting.js) Build it waits for the owner's own sign-in, so it is one button that opens it. Only the owner
 * has something built, so someone they added sees what is missing and no button. Pure: strings in, a string out.
 */
import { KEPT, buildButton, pieceAt } from "./built_page.js";
import { tile } from "./icons.js";
import { MOST_SAID } from "./said_most.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const GAPS = "<!--gaps-->";
export const FILES = "<!--files-->";

/** What a list needs before it can show anything, and where it comes from: a file to send, or something kept in the app. */
export const needSaid = (needs) => /\.$/.test(needs) ? needs : `It needs ${needs} first.${/\b(?:log|mark|keep|enter|add)\w*\b/i.test(needs) ? "" : " Send one like any file."}`;

/** A list's name as the way to its whole screen (lib/owner_tool.js). */
export const openAt = (name) => esc(`#business?${new URLSearchParams({ tool: name })}`);
export const opens = (name) => `<a href="${openAt(name)}">${esc(name)}</a>`;

/** What an empty list says: of customers, or of a kind of thing only this business has ("machines"). */
export const noneSaid = (things) => (things ? `None of your ${things} today. The list fills the day one belongs on it.` : "Nobody on your latest files. It shows names the day somebody is.");
/** The same of items, invoices and prices, which are nobody. */
const nothingSaid = (w) => (!w.things && w.noun && !["account", "customer", "supplier"].includes(w.noun) ? `No ${w.noun} belongs on it today. It fills the day one does.` : noneSaid(w.things));
/** A name on a list, opening its own page on the map where it has one (lib/own_pages.js). */
export const named = (r) => (r.page ? `<a class="ow-named" href="${esc(r.page)}"><b>${esc(r.who)}</b></a>` : `<b>${esc(r.who)}</b>`);
/** What a list shows on the owner's latest files: the first three names, or what it needs first, or nothing. */
export function listShows(w, tag) {
  // a sentence that opens on the name carries on from it, so the name is said once
  const line = (r) => (String(r.says).startsWith(`${r.who} `) ? `${named(r)}${esc(String(r.says).slice(String(r.who).length))}` : `${named(r)}: ${esc(r.says)}`);
  const rows = w.rows.slice(0, 3).map((r) => `<li>${line(r)}</li>`).join("");
  return w.held ? `<p class="ow-note">${esc(w.held)}</p>`
    : w.recalled ? `<p class="ow-note">${esc(w.recalled)}</p>${listShows({ ...w, recalled: null }, tag)}`
    : w.needs ? `<p class="ow-note">${esc(needSaid(w.needs))}</p>`
    : w.total ? `<p class="ow-tag">${tag} · ${w.total}</p><ul class="ow-stock-l">${rows}</ul>${w.total > 3 ? `<p class="ow-note">And ${w.total - 3} more.</p>` : ""}`
    : `<p class="ow-note">${esc(nothingSaid(w))}</p>`;
}

/** The box a gap is said in (lib/owner_gaps.js): what they say goes where a press on Build it does. */
export const sayForm = ({ label = "What do you still do by hand, or wish your software did?", main = true } = {}) =>
  `<form class="yr-say" data-gap-form><label class="yr-say-l" for="yr-say-t">${esc(label)}</label>`
  + `<textarea class="yr-say-t" id="yr-say-t" name="words" rows="3" data-most="${MOST_SAID}" data-gap-words placeholder="Say it the way you would say it to us."></textarea>`
  + `<div class="ow-row"><button class="${main ? "ow-yes" : "ow-save"}" type="submit">Build it</button></div>`
  + `<p class="ow-said" role="status" aria-live="polite" data-gap-said></p></form>`;

const signIn = (label, main = true) => `<button class="${main ? "ow-yes" : "ow-save"}" type="button" data-path-signin>${esc(label)}</button>`;
const SHOWN = 4;
/**
 * Each thing missing: what it is by name, what the sheet says and Build it. answers: what their LLM wrote for one already
 * brief: a list kept by hand is its count and what its sheet proves, where the column is narrow (the map); Hubris has the room for all of it.
 * ([{ gap, id, name, on }], by the id its words are kept under), which is opened in its place. main: the first one's button is the page's filled one.
 */
export function gapRows(gaps, { sitting = false, can = true, answers = [], main = true, brief = false } = {}) {
  let first = main;
  return gaps.map((g) => {
    const done = answers.find((a) => a.gap === (g.asked ?? g.id));
    const way = done ? `<a class="ow-save" href="${esc(pieceAt(done.id, done.newer))}">${done.on ? "Open it" : "Try it"}</a>` : !can ? "" : sitting ? signIn("Sign in to build it", first) : buildButton(g, { main: first });
    if (!done) first = false;
    return `<li class="op-un" data-gap-row="${esc(g.id)}">${tile(g.icon ?? "words")}<div><h3>${esc(g.title)}</h3>${g.says ? `<p>${esc((brief && g.brief) || g.says)}</p>` : ""}${g.all ? `<details class="op-all"><summary>All of it</summary><p>${esc(g.all)}</p></details>` : ""}${!done && (g.again || g.may) ? `<p class="op-un-x">${g.again ? `<a class="yr-gap-x" href="${esc(g.again)}">Say it another way</a>` : ""}${g.may ? `<button class="yr-gap-x" type="button" data-gap-drop="${esc(g.id)}">Take it out</button>` : ""}</p>` : ""}</div><div class="op-un-b">${way}</div></li>`;
  });
}
const rowsCard = (label, rows) => `<ul class="op-uns">${rows.slice(0, SHOWN).join("")}</ul>${rows.length > SHOWN ? `<details class="op-more"><summary>Show ${rows.length - SHOWN} more</summary><ul class="op-uns">${rows.slice(SHOWN).join("")}</ul></details>` : ""}`;

/** Something they said, as the line of a row: all of it, or its first words and the whole of it a press away. What their LLM gets is always the whole. */
const LINE = 150;
export const wordsIn = (words) => (words.length <= LINE + 30 ? { title: words } : { title: `${words.slice(0, LINE).replace(/\s+\S*$/, "")}\u2026`, all: words });

const ASK = "What do you still do outside your books? The spreadsheet, the whiteboard, the thing only you know.";
/** Whose words they are, and when they were said (lib/owner_gaps.js whose). */
const saidBy = (g) => (g.when ? `${g.mine ? "You" : g.by ?? "The owner"} said it ${g.when === "On the call" ? "on the call" : `on ${g.when}`}.` : "");
/** What is missing, as the rows that say it: what they said first, always, then each list they keep by hand. One whose software is on and that their sheet still shows goes last. */
export function missingRows(p, { answers = [], seat = null, sitting = false } = {}) {
  // what they asked for and is on is not missing any more: it stands under Your software. One waiting to be tried stays where it was asked for
  const wrote = (g) => answers.find((a) => a.gap === (g.asked ?? g.id)), can = !seat || seat.role === "owner", gaps = p?.gaps ?? [];
  return [...(p?.said ?? []).filter((g) => !wrote(g)?.on).map((g) => ({ id: g.id, icon: "words", ...wordsIn(g.words), says: saidBy(g), may: g.may && !sitting, again: can && !sitting ? `#business?${new URLSearchParams({ build: `gap:${g.id}` })}` : "" })),
    ...gaps.filter((g) => !wrote(g)?.on), ...gaps.filter((g) => wrote(g)?.on)];
}
/** Said while nothing is: it asks, and claims nothing. */
export const NONE_YET = "Nothing here yet. Send a spreadsheet you keep, or say what you still do by hand.";
/** What is missing, and the box to say one: one card straight under the map, in setup and after it. box: false where the screen has its own (Build). */
export function missingCard(p, { sitting = false, seat = null, answers = [], box: boxed = true } = {}) {
  const can = !seat || seat.role === "owner", rows = gapRows(missingRows(p, { answers, seat, sitting }), { sitting, can, answers, brief: boxed }), box = sitting ? `<div class="yr-say"><p class="yr-say-l">${ASK}</p><div class="ow-row">${signIn("Sign in to say it", !rows.length)}</div></div>` : can ? sayForm({ label: ASK, main: !rows.length }) : p.said.length ? `<p class="ow-note op-b">${KEPT}</p>` : "";
  return `<section class="ws-card op-card" data-missing><header class="ws-card-h"><h2 class="ws-label">What's missing</h2></header>${rows.length ? rowsCard("", rows) : `<p class="om-soft-e">${NONE_YET}</p>`}${boxed ? box : ""}</section>`;
}

export const mapStage = (path, { sitting = false, seat = null, answers = [], files = "" } = {}) =>
  // a function each, so a name with a dollar sign in it is put in as it stands
  `<div class="op-stage" data-stage="map">${path.map.replace(GAPS, () => missingCard(path, { sitting, seat, answers })).replace(FILES, () => files)}<p class="ow-said" role="status" aria-live="polite" data-yours-said></p></div>`;
