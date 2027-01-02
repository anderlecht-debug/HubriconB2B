/**
 * Built's one table (docs/build/BUILD.md): every piece of the owner's software on a row of its own, the ones their AI built
 * that wait for their yes (y.drafts, lib/owner_needs.js), the ones running and the ones waiting on a file. What they
 * asked for that nothing is built for yet is over it. Each row says its name
 * with their own words under it, what it found today, when it shows and the state it is in, and opens its own screen.
 *
 *   builtTable(yours)      the table, with a box to look through it and the groups the owner named once there are many
 *   buildHref(name)        the address of a piece's own screen (lib/build_screen.js)
 *
 * Pure: strings in, a string out. The browser loads it, so it imports no server module.
 */
import { stateLine } from "./build_page.js";
import { needAction, pieceAt } from "./built_page.js";
import { wordsIn } from "./onboarding_page.js";
import { BY_AI, listTile, tile } from "./icons.js";
import { MARK } from "./software_card.js";
import { MANY, groupsOf, plain, same } from "./shelf_page.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n$ = (n) => Number(n).toLocaleString("en-US");
export const buildHref = (name) => `#business?${new URLSearchParams({ build: name })}`;

/** What waits on a file has the button that sends it; one that can't be worked out says so on its own screen. */
const waitsOn = (w) => w.needs && !/\.$/.test(w.needs);
const stateOf = (w, kept) => (w.held || (w.needs && !waitsOn(w)) ? "stuck" : w.needs ? "waits" : kept ? "on" : "ready");
const foundOf = (w, state) => (state === "waits" ? needAction(w.needs, { main: false }) || `Needs ${esc(w.needs)}` : state === "stuck" ? "" : w.left === 0 && w.total ? `All ${n$(w.total)} handled` : w.total ? `<b>${n$(w.left ?? w.total)}</b><span class="bt-first">${esc(short(w.next ?? w.rows?.[0]?.who))}${(w.left ?? w.total) > 1 ? ` and ${n$((w.left ?? w.total) - 1)} more` : ""}</span>` : "Nothing today");

/** The first one on it, short: who it is with, or the item without its sizes. The whole of it is one press in. */
const short = (who) => String(who ?? "").split(" · ")[0].split(", ")[0];

const row = ({ name, ai = false, href, icon, words, state, found = "", when = "", more = "", says = [] }) => `<tr data-built-row="${esc(name)}" data-state="${state}" data-shelf-says="${esc(plain([name, words, ...says].filter(Boolean).join(" ")))}">`
  + `<th scope="row"><div class="bt-n">${icon}<div>${href ? `<a href="${esc(href)}">${esc(name)}</a>` : `<span class="bt-t">${esc(name)}</span>`}${ai ? BY_AI : ""}${words ? `<p class="bt-w">${esc(words)}</p>` : ""}${more}</div></div></th>`
  + `<td data-l="Today">${found}</td><td data-l="Shows">${esc(when)}</td><td data-l="State">${stateLine(state)}</td></tr>`;

/** What a piece reads that is gone, each with the press that puts it back (lib/gone.js). */
export const goneLines = (gone) => (gone ?? []).slice(0, 3).map((g) => `<p class="bt-w">${esc(g.says)}${g.back ? ` <button class="yr-gap-x" type="button" ${g.back.kind ? `data-list-back="${esc(g.back.kind)}"` : g.back.piece ? `data-piece-back="${esc(g.back.piece)}"` : `data-files-back="${esc(g.back.files)}"`}>${gone.length > 1 ? `Put ${esc(g.what)} back` : "Put it back"}</button>` : ""}</p>`).join("");

export function builtTable(y) {
  const gaps = y.gaps?.list ?? [], gapOf = (name) => gaps.find((g) => g.name && same(g.name, name));
  const quote = (w) => (w ? `“${w}”` : "");
  // the words they said it in, where they said it; else the question it answers
  const kept = (w) => row({ name: w.name, ai: w.ai, href: buildHref(w.name), icon: listTile(w.name), words: w.ai_asked && !gapOf(w.name) ? `${y.mine ? "Your AI says you" : "The owner's AI says they"} asked: ${quote(w.asked)}` : quote(gapOf(w.name)?.words ?? w.asked), state: stateOf(w, true), found: foundOf(w, stateOf(w, true)), when: w.when, says: [w.said, w.group], more: w.recalled ? `<p class="bt-w">Shown from the version before its last change.</p>` : "" });
  // the software their LLM wrote (lib/built/door.js), a row each, on or waiting for them to try it, with their words where it answers some of theirs
  // (lib/built/requests.js) and what it holds today, the count Today shows. What nothing is built for yet stands over the table (lib/onboarding_page.js missingCard)
  const asked = new Map(gaps.filter((g) => !g.change).map((g) => [g.id, g.words])), answers = new Map((y.answers ?? []).filter((a) => asked.has(a.gap)).map((a) => [a.id, asked.get(a.gap)])), says = new Map((y.reminders?.today ?? []).map((t) => [t.app, t]));
  const written = (p) => { const now = says.get(`made-${p.id}`); return row({ name: p.name, href: pieceAt(p.id), icon: tile("edit"), words: answers.has(p.id) ? quote(wordsIn(answers.get(p.id)).title) : p.does, state: p.gone ? "lacks" : p.on ? "on" : "draft", more: goneLines(p.gone), when: now?.n ? "Today" : "",
    found: p.gone ? "" : !p.on ? `<a href="${esc(pieceAt(p.id))}">Try it</a>` : !y.reminders && !y.bare ? "" : now?.n ? `<b>${n$(now.n)}</b><span class="bt-first">${esc(short(now.rows[0]?.title))}${now.n > 1 ? ` and ${n$(now.n - 1)} more` : ""}</span>` : y.bare ? "No invoices to read" : "Nothing today" }); };
  // what their own AI built with them: over the rest, since it waits for their yes and nothing else on this page does
  const theirs = (y.drafts ?? []).map((d) => row({ name: d.name, ai: true, href: buildHref(d.build), icon: listTile(d.name), words: d.asked ? `Your AI says you asked: “${d.asked}”` : "Your AI built this one", state: "draft", when: d.when, more: d.again ? `<p class="bt-w">A new version of the one you have.</p>` : "",
    found: d.stuck ? "It can't be worked out on your files" : d.needs ? `Needs ${esc(d.needs)}` : d.total ? `<b>${n$(d.total)}</b><span class="bt-first">${esc(short(d.first))}${d.total > 1 ? ` and ${n$(d.total - 1)} more` : ""}</span>` : "Nothing today" }));
  const lists = y.lists ?? [], theirsToo = (y.pieces ?? []).map(written), order = { on: 0, stuck: 1, waits: 2, ready: 0 };
  const mine = [...lists].sort((a, b) => order[stateOf(a, true)] - order[stateOf(b, true)]);
  // turned off by them: it waits here as it was left, and opens to be turned back on
  const offs = (y.off ?? []).filter((w) => !lists.some((l) => same(l.name, w.name))).map((w) => row({ name: w.name, ai: w.ai, href: buildHref(w.name), icon: listTile(w.name), words: quote(w.asked), state: "off", when: "" }));
  // a request they took out, as long ago as it was: one press puts it back where it stood, with whatever was written for it (lib/owner_gaps.js)
  const gone = (y.taken_out ?? []).map((g) => row({ name: g.words, href: null, icon: tile("words"), words: `You took it out on ${g.when}.`, state: "gone", more: `<button class="yr-gap-x" type="button" data-gap-back="${esc(g.id)}">Put it back</button>` }));
  // the whole pieces of software: at work, being tried, or taken out
  const soft = [...(y.apps?.on ?? []).map((a) => row({ name: a.name, href: a.href, icon: tile(MARK[a.sort] ?? "list"), words: a.words ? quote(a.words) : "", state: "on", found: `<b>${n$(a.has)}</b><span class="bt-first">${esc(a.many)}${a.needs ? `, ${n$(a.needs)} ${a.needs === 1 ? "needs" : "need"} somebody` : ""}</span>`, when: "Every morning" })),
    ...(y.apps?.out ?? []).map((a) => row({ name: a.name, href: null, icon: tile("list"), words: "What was in it is kept.", state: "off", more: `<button type="button" class="ws-btn" data-sw-now="${esc(JSON.stringify({ do: "back", id: a.id }))}">Put it back</button>` }))];
  const total = soft.length + lists.length + theirsToo.length + theirs.length + offs.length + gone.length, many = lists.length > MANY, groups = many ? groupsOf(lists) : [];
  if (!total) return "";
  const body = (title, rows) => (rows.length ? `<tbody data-shelf-group>${title ? `<tr class="bt-g"><th colspan="4" scope="rowgroup">${esc(title)}</th></tr>` : ""}${rows.join("")}</tbody>` : "");
  const shelves = groups.length ? groups.map((g) => body(g, mine.filter((w) => same(w.group, g)).map(kept))).join("") + body("In no group", mine.filter((w) => !w.group).map(kept)) : body("", mine.map(kept));
  return `<section class="ws-card bt-all" data-shelf aria-labelledby="bt-h"><header class="ws-card-h"><h2 class="ws-label" id="bt-h">Your software</h2>${many ? `<label class="bt-find"><span class="sr-only">Look through your ${total}</span><input type="search" data-shelf-find autocomplete="off" placeholder="Look through your ${total}"></label>` : ""}</header>`
    + (many ? `<p class="ow-note bt-none" role="status" data-shelf-none></p>` : "")
    + `<table class="bt-tb"><thead><tr><th scope="col">Name</th><th scope="col">What it found today</th><th scope="col">When it shows</th><th scope="col">State</th></tr></thead>${body("", [...theirsToo, ...soft])}${body(groups.length && theirs.length ? "Waiting for your yes" : "", theirs)}${shelves}${body(groups.length ? "Not turned on" : "", [...offs, ...gone])}</table></section>`;
}
