/**
 * Built's one table (docs/build/BUILD.md): every piece of the owner's software on a row of its own, the ones their AI built
 * that wait for their yes (y.drafts, lib/owner_needs.js), the ones running, then the ones ready
 * to turn on, the ones waiting on a file, and what they asked for that nothing is built from yet. Each row says its name
 * with their own words under it, what it found today, when it shows and the state it is in, and opens its own screen.
 *
 *   builtTable(yours)      the table, with a box to look through it and the groups the owner named once there are many
 *   buildHref(name)        the address of a piece's own screen (lib/build_screen.js)
 *
 * Pure: strings in, a string out. The browser loads it, so it imports no server module.
 */
import { stateLine } from "./build_page.js";
import { lastHeard, needAction, nextFor } from "./built_page.js";
import { listTile, tile } from "./icons.js";
import { MARK } from "./software_card.js";
import { MANY, groupsOf, plain, same } from "./shelf_page.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n$ = (n) => Number(n).toLocaleString("en-US");
export const buildHref = (name) => `#business?${new URLSearchParams({ build: name })}`;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** What waits on a file has the button that sends it; one that can't be worked out says so on its own screen. */
const waitsOn = (w) => w.needs && !/\.$/.test(w.needs);
const stateOf = (w, kept) => (w.held || (w.needs && !waitsOn(w)) ? "stuck" : w.needs ? "waits" : kept ? "on" : "ready");
const foundOf = (w, state) => (state === "waits" ? needAction(w.needs, { main: false }) || `Needs ${esc(w.needs)}` : state === "stuck" ? "" : w.left === 0 && w.total ? `All ${n$(w.total)} handled` : w.total ? `<b>${n$(w.left ?? w.total)}</b><span class="bt-first">${esc(short(w.next ?? w.rows?.[0]?.who))}${(w.left ?? w.total) > 1 ? ` and ${n$((w.left ?? w.total) - 1)} more` : ""}</span>` : "Nothing today");

/** The first one on it, short: who it is with, or the item without its sizes. The whole of it is one press in. */
const short = (who) => String(who ?? "").split(" · ")[0].split(", ")[0];

const row = ({ name, href, icon, words, state, found = "", when = "", more = "", says = [] }) => `<tr data-built-row="${esc(name)}" data-state="${state}" data-shelf-says="${esc(plain([name, words, ...says].filter(Boolean).join(" ")))}">`
  + `<th scope="row"><div class="bt-n">${icon}<div>${href ? `<a href="${esc(href)}">${esc(name)}</a>` : `<span class="bt-t">${esc(name)}</span>`}${words ? `<p class="bt-w">${esc(words)}</p>` : ""}${more}</div></div></th>`
  + `<td data-l="Today">${found}</td><td data-l="Shows">${esc(when)}</td><td data-l="State">${stateLine(state)}</td></tr>`;

export function builtTable(y) {
  const gaps = y.gaps?.list ?? [], asked = lastHeard(y.gaps), gapOf = (name) => gaps.find((g) => g.name && same(g.name, name) && g.state !== "heard" && !g.guess && !g.check);
  const setUp = (m) => `<p class="bt-w">${esc(cap(m.many))} aren't on your map yet. <a href="#business?${esc(new URLSearchParams({ define: "1", name: m.one }))}">Set up ${esc(m.many)} first</a></p>`;
  // the last one said is asked about beside the box, so its question is not asked twice
  const quote = (w) => (w ? `“${w}”` : "");
  // the words they said it in, where they said it; else the question it answers
  const kept = (w) => row({ name: w.name, href: buildHref(w.name), icon: listTile(w.name), words: quote(gapOf(w.name)?.words ?? w.asked), state: stateOf(w, true), found: foundOf(w, stateOf(w, true)), when: w.when, says: [w.said, w.group], more: w.recalled ? `<p class="bt-w">Shown from the version before its last change.</p>` : "" });
  const ready = (p) => { const g = gaps.find((x) => p.gap && x.id === p.gap) ?? gapOf(p.name), theirs = ["gap", "discovery"].includes(p.from); return row({ name: p.name, href: buildHref(p.name), icon: listTile(p.name), words: g || theirs ? quote(g?.words ?? p.asked) : String(p.why ?? p.asked ?? "").replace(/^Found in your files\. /, ""), state: stateOf(p, false), found: foundOf(p, stateOf(p, false)), when: p.when ? cap(p.when) : "", says: [p.said], more: (g?.missing ? setUp(g.missing) : "") + (g?.left?.length ? `<p class="bt-w">It doesn't cover: ${esc(g.left.map((x) => `“${x}”`).join(", "))}</p>` : "") }); };
  // what they said that nothing is built from: a bigger one opens what it takes, any other says here what would move it
  const heard = (g) => row({ name: g.words, href: g.plan || g.check ? `#business?${new URLSearchParams({ build: `gap:${g.id}` })}` : null, icon: tile("words"), words: g.when ? `You said it ${g.when === "On the call" ? "on the call" : `on ${g.when}`}` : "", state: g.waits ? "waits" : "plan", found: g.plan ? "See what it takes" : g.check ? "Waiting for you to say it's what you meant" : "",
    more: g.plan || (g.check && g !== asked) ? "" : (g.missing ? setUp(g.missing) : g === asked ? "" : nextFor(g, { door: y.door !== false })) + (g.mine ? `<button class="yr-gap-x" type="button" data-gap-drop="${esc(g.id)}">Take it out</button>` : "") });
  // what their own AI built with them: over the rest, since it waits for their yes and nothing else on this page does
  const theirs = (y.drafts ?? []).map((d) => row({ name: d.name, href: buildHref(d.build), icon: listTile(d.name), words: d.asked ? `Your AI says you asked: “${d.asked}”` : "Your AI built this one", state: "draft", when: d.when, more: d.again ? `<p class="bt-w">A new version of the one you have.</p>` : "",
    found: d.stuck ? "It can't be worked out on your files" : d.needs ? `Needs ${esc(d.needs)}` : d.total ? `<b>${n$(d.total)}</b><span class="bt-first">${esc(short(d.first))}${d.total > 1 ? ` and ${n$(d.total - 1)} more` : ""}</span>` : "Nothing today" }));
  const lists = y.lists ?? [], proposed = y.proposed ?? [], open = gaps.filter((g) => g.state === "heard" || g.guess || g.check).reverse(), order = { on: 0, stuck: 1, waits: 2, ready: 0 };
  const mine = [...lists].sort((a, b) => order[stateOf(a, true)] - order[stateOf(b, true)]), offered = proposed.filter((p) => !p.check).sort((a, b) => order[stateOf(a, false)] - order[stateOf(b, false)]);
  // turned off by them: it waits here as it was left, and opens to be turned back on
  const offs = (y.off ?? []).filter((w) => !lists.some((l) => same(l.name, w.name))).map((w) => row({ name: w.name, href: buildHref(w.name), icon: listTile(w.name), words: quote(w.asked), state: "off", when: "" }));
  // the whole pieces of software: at work, being tried, or taken out
  const soft = [...(y.apps?.on ?? []).map((a) => row({ name: a.name, href: a.href, icon: tile(MARK[a.sort] ?? "list"), words: a.words ? quote(a.words) : "", state: "on", found: `<b>${n$(a.has)}</b><span class="bt-first">${esc(a.many)}${a.needs ? `, ${n$(a.needs)} ${a.needs === 1 ? "needs" : "need"} somebody` : ""}</span>`, when: "Every morning" })),
    ...(y.software ?? []).map((d) => row({ name: d.name, href: `#business?${new URLSearchParams({ app: "new", words: d.words, gap: d.id })}`, icon: tile("list"), words: quote(d.words), state: d.check ? "plan" : "ready", found: d.check ? "Waiting for you to say it's what you meant" : "", more: `<button class="yr-gap-x" type="button" data-gap-drop="${esc(d.id)}">Take it out</button>` })),
    ...(y.apps?.out ?? []).map((a) => row({ name: a.name, href: null, icon: tile("list"), words: "What was in it is kept.", state: "off", more: `<button type="button" class="ws-btn" data-sw-now="${esc(JSON.stringify({ do: "back", id: a.id }))}">Put it back</button>` }))];
  const total = soft.length + lists.length + offered.length + open.length + theirs.length + offs.length, many = lists.length > MANY, groups = many ? groupsOf(lists) : [];
  if (!total) return "";
  const body = (title, rows) => (rows.length ? `<tbody data-shelf-group>${title ? `<tr class="bt-g"><th colspan="4" scope="rowgroup">${esc(title)}</th></tr>` : ""}${rows.join("")}</tbody>` : "");
  const shelves = groups.length ? groups.map((g) => body(g, mine.filter((w) => same(w.group, g)).map(kept))).join("") + body("In no group", mine.filter((w) => !w.group).map(kept)) : body("", mine.map(kept));
  return `<section class="ws-card bt-all" data-shelf aria-labelledby="bt-h"><header class="ws-card-h"><h2 class="ws-label" id="bt-h">Your software</h2>${many ? `<label class="bt-find"><span class="sr-only">Look through your ${total}</span><input type="search" data-shelf-find autocomplete="off" placeholder="Look through your ${total}"></label>` : ""}</header>`
    + (many ? `<p class="ow-note bt-none" role="status" data-shelf-none></p>` : "")
    + `<table class="bt-tb"><thead><tr><th scope="col">Name</th><th scope="col">What it found today</th><th scope="col">When it shows</th><th scope="col">State</th></tr></thead>${body("", soft)}${body(groups.length && theirs.length ? "Waiting for your yes" : "", theirs)}${shelves}${body(groups.length ? "Not turned on" : "", [...offered.filter((p) => !(y.off ?? []).some((w) => same(w.name, p.name))).map(ready), ...open.map(heard), ...offs])}</table></section>`;
}
