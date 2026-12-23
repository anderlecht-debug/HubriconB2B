/**
 * One piece of built software, seen whole (docs/build/BUILD.md): the owner's words, the drawing of what it is wired into, what it
 * says today, and one of its lines followed back to the file it came from. The same drawing shows a bigger ask nothing is
 * built from yet, with what is missing left open.
 *
 *   wiring(w, { href })                       the drawing (lib/build_map.js wiringOf, planWiring)
 *   wholeDrawing(w, { href })                 everything they run on, in one (wholeWiring): Build opens on it
 *   buildScreen({ w, asked, said, note, rows, total, trace, acts, href })   a list, kept or ready (lib/build_screen.js puts it together)
 *        argo: Argo's card (lib/argo_page.js), over what it found while it is a draft and under it once it is on
 *   planScreen({ w, words, plan, id, href })  a bigger ask
 *   STATE                                     each state in words, the same here and in Build's table
 *
 * The drawing is four columns of plain links with the lines between them, so it reads in order by keyboard and by a screen
 * reader; on a phone the columns stand one under another. Pure: strings in, a string out. The browser loads it, so it
 * imports nothing but the icons and the day words.
 */
import { aiText } from "./ai_words.js";
import { glyph, listTile, tile } from "./icons.js";
import { dayShort } from "./ontology_page.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n$ = (n) => Number(n).toLocaleString("en-US");
const ROW = 64, GAP = 12;
export const STATE = { on: "Running", ready: "Ready to turn on", waits: "Waiting on you", stuck: "Nothing to show today", plan: "Not built yet", draft: "Waiting for your yes", off: "Turned off" };

const tall = (k) => k * ROW + Math.max(0, k - 1) * GAP;
/** The lines between two columns: each end at the middle of its box, both columns centred on the same height. */
function lines(from, to, wires, high) {
  const y = (list, id) => { const i = list.indexOf(id); return (high - tall(list.length)) / 2 + i * (ROW + GAP) + ROW / 2; };
  const paths = wires.filter(([a, b]) => from.includes(a) && to.includes(b)).map(([a, b, on, moved]) => { const p = y(from, a), q = y(to, b); return `<path class="bw-w${on ? " is-on" : ""}${moved === false ? " is-still" : ""}" d="M0 ${p}C50 ${p} 50 ${q} 100 ${q}"/>`; });
  return `<svg class="bw-l" viewBox="0 0 100 ${high}" height="${high}" preserveAspectRatio="none" aria-hidden="true">${paths.join("")}</svg>`;
}
/**
 * One box. A long name wraps, and what still does not fit is on it whole, for a pointer and for a screen reader. moved: whether the
 * file being followed changed it, where one is (lib/passage_page.js).
 */
const box = ({ href, icon, name, says, on = true, main = false, moved, here = false }) => { const t = href ? "a" : "div"; return `<li><${t} class="bw-n${on ? "" : " is-open"}${main ? " is-main" : ""}${moved ? " is-moved" : moved === false ? " is-still" : ""}${here ? " is-here" : ""}"${href ? ` href="${esc(href)}"` : ""}${here ? ' aria-current="true"' : ""} title="${esc(`${name}. ${says}`)}">${icon}<span class="bw-t"><b>${esc(name)}</b><span>${esc(says)}</span></span></${t}></li>`; };

/** Everything one business runs on, in one drawing (lib/build_map.js wholeWiring): its files, its map, and each piece built on it. */
export function wholeDrawing(w, { href = () => "#" } = {}) { return wiring({ ...w, shows: [] }, { href, foot: w.left ? `<p class="bw-left">${n$(w.left)} more in the table under this</p>` : "" }); }

/** Four columns where it shows somewhere, or where the whole way is drawn while a file is still on it (w.whole). */
const shows4 = (w) => Boolean(w.shows.length || w.whole);
export function wiring(w, { href = () => "#", foot = "" } = {}) {
  const all = w.builds ?? [w.built], ids = w.builds ? w.builds.map((_, i) => `b:${i}`) : ["b"];
  const col = [w.files.map((f) => `f:${f.id}`), w.kinds.map((k) => `k:${k.kind}`), ids, w.shows.map((_, i) => `s:${i}`)];
  const high = Math.max(...col.map((c) => tall(c.length)));
  // moved, says and href: what lib/passage_page.js draws on it, the whole business with what one file moved
  const files = w.files.map((f) => box({ here: f.here, href: f.href, moved: f.moved, icon: tile(f.icon), name: f.name, says: f.says ?? (f.have ? (f.n == null ? "Kept in Hubris" : `${n$(f.n)} lines${f.file ? ` · ${f.file}` : ""}`) : f.n == null ? "Nothing entered yet" : "Not in yet"), on: f.have }));
  const kinds = w.kinds.map((k) => box({ here: k.here, href: k.href ?? href({ thing: k.kind }), moved: k.moved, icon: tile(k.icon ?? k.kind), name: k.name, says: k.says ?? (k.have ? `${n$(k.n)} on your map` : "None on your map yet"), on: k.have }));
  const b = all[0] ?? {}, saysOf = (x) => (["on", "ready", "draft"].includes(x.state) ? (x.today == null ? STATE[x.state] : `${n$(x.today)} ${x.many ?? "now"}`) : STATE[x.state]);
  const built = all.map((x) => box({ here: x.here, moved: x.moved, href: x.href ?? (x.state === "plan" ? null : href(w.builds ? { build: x.name } : { tool: x.name })), icon: x.icon ? tile(x.icon) : x.state === "plan" ? tile("thing") : listTile(x.name), name: x.ai ? aiText(x.name) : x.name, says: x.says ?? saysOf(x), on: !["plan", "waits", "stuck"].includes(x.state) && !(w.builds && x.state === "ready"), main: !w.builds }));
  const shows = w.shows.map((s) => box({ href: s.href, moved: s.moved, icon: tile(s.icon), name: s.name, says: s.says, on: s.on !== false }));
  const part = (label, items, foot = "") => `<section class="bw-c"><h3>${esc(label)}${w.by?.[label] ?? ""}</h3><ul style="--bw-h:${high}px">${items.join("")}</ul>${foot}</section>`;
  return `<div class="bw${shows4(w) ? "" : " is-three"}" data-wiring>${part("Your files", files)}${lines(col[0], col[1], w.wires, high)}`
    + `${part("Your business", kinds)}${lines(col[1], col[2], w.wires, high)}${part(b.state === "plan" ? "What we would build" : "What we built", built, foot)}`
    + (shows4(w) ? `${lines(col[2], col[3], w.wires, high)}${part(b.state === "plan" ? "Until then" : "Where you see it", shows)}` : "") + `</div>`;
}

/** What one line of a file is, in the owner's words, and what several of them are called. */
const WHAT = { supplier_bill: ["You paid", "bill lines"], order_line: ["You charged", "lines"], order: ["Ordered", "orders"], payment: ["They paid", "payments"], price: ["Price charged", "prices"], purchase_order: ["You ordered", "purchase order lines"], stock: ["On the shelf", "counts"], quote: ["You quoted", "quotes"] };
const short = (iso) => dayShort(iso).replace(/, \d{4}$/, "");
/** One day, or the days a few of them run over, each year said where they are not one. */
const daysOf = (l) => (!l.day ? "" : !l.to || l.to === l.day ? dayShort(l.day) : `${l.day.slice(0, 4) === l.to.slice(0, 4) ? short(l.day) : dayShort(l.day)} to ${l.day.slice(0, 4) === l.to.slice(0, 4) ? short(l.to) : dayShort(l.to)}`);
const howOf = (l) => { if (l.how && l.n == null) return ""; const many = WHAT[l.kind]?.[1] ?? "of them"; return { avg: `Average of ${n$(l.n ?? 0)} ${many}`, median: `Middle of ${n$(l.n ?? 0)} ${many}`, sum: `${n$(l.n ?? 0)} ${many} added up`, count: "Counted", each: `The same on ${n$(l.n ?? 0)} lines` }[l.how] ?? l.who ?? ""; };
function sourceOf(l) {
  if (typeof l.line === "string") return l.line;   // one a connection or a paper brought says its own place
  const at = l.of > 1 ? `${n$(l.of)} lines` : l.line == null ? "" : `line ${n$(l.line)}`, file = l.file === "entered in Hubris" ? "Entered in Hubris" : l.file;
  return [file, file ? at : at.replace(/^l/, "L")].filter(Boolean).join(", ");
}

/** One row of it, followed from the owner's file lines to what it says (lib/build_trace.js). */
export function traced(t, href) {
  const rows = t.lines.map((l) => `<tr${l.how === "sum" ? ' class="is-sum"' : ""}><td>${tile(l.kind, "s")}${esc(l.how === "sum" && t.lines.some((x) => x.part) ? "Comes to" : l.called ?? WHAT[l.kind]?.[0] ?? "")}</td><td>${esc(daysOf(l)).replace(/(, \d{4}) to /, "$1 to<br>")}</td><td>${esc(howOf(l))}</td><td class="is-n">${esc(l.figure ?? "")}</td><td class="bw-src" title="${esc(sourceOf(l))}">${esc(sourceOf(l))}</td></tr>`).join("");
  return `<section class="ws-card bw-trace" data-trace><header class="ws-card-h"><h2 class="ws-label">One of them, followed back to your files</h2></header>`
    + `<p class="bw-on">${tile(t.on.kind)}<a href="${esc(href({ thing: t.on.kind, key: t.on.key }))}">${esc(String(t.on.title ?? "").replace(/\b\d{4}-\d{2}-\d{2}\b/g, dayShort))}</a></p><table class="bw-tb"><tbody>${rows}</tbody></table><p class="bw-so">${esc(t.says)}</p></section>`;
}

/** A button, a link, or one drawn elsewhere (the file a build waits on, lib/built_page.js needAction). */
const act = (a) => a.html ?? (a.href ? `<a class="ws-btn" href="${esc(a.href)}">${esc(a.label)}</a>`
  : `<button class="${a.main ? "ow-yes" : "ws-btn"}" type="button" ${a.keep ? `data-own-keep="${esc(a.keep)}"` : a.drop ? `data-own-drop="${esc(a.drop)}"` : a.back ? `data-own-back="${esc(a.back)}" data-own-ver="${esc(a.ver ?? "")}"` : a.again ? `data-gap-again="${esc(a.again)}" data-words="${esc(a.words)}"` : `data-gap-drop="${esc(a.dropGap)}"`}>${esc(a.label)}</button>`);
/** The buttons that matter now, and the rest a press further in, with the group it stands in on a long shelf (lib/shelf.js). */
function actions(a) {
  if (!a) return "";
  const g = a.group, group = g ? `<form class="bw-group" data-shelf-put="${esc(g.name)}"><label for="bw-g">Its group in Build</label><div><input id="bw-g" name="group" list="bw-groups" value="${esc(g.now)}" maxlength="40" autocomplete="off" placeholder="Money, buying, the shop floor"><button class="ws-btn" type="submit">Put it there</button></div><datalist id="bw-groups">${g.all.map((x) => `<option value="${esc(x)}"></option>`).join("")}</datalist></form>` : "";
  const more = a.more.map(act).join("") + group;
  return `<div class="bw-acts">${a.main.map(act).join("")}${more ? `<details class="bw-more"><summary class="ws-btn">More</summary><div class="bw-more-b">${more}</div></details>` : ""}</div>`;
}
const GLYPH = { on: "check", ready: "build", waits: "clock", stuck: "alert", plan: "edit", draft: "words", off: "clock" };
export const stateLine = (state, more = "") => `<span class="bw-st is-${state}">${glyph(GLYPH[state])}${esc(STATE[state])}${more}</span>`;
const head = ({ asked, name, state, since = null, acts = null, says = "", note = "", jump = "" }) => `<header class="bw-h"><div>${stateLine(state, since && state === "on" ? ` since ${esc(short(since))}` : "")}<h1>${esc(name)}</h1>${asked ? `<p class="bw-w-said">${esc(asked.by)}: “${esc(asked.words)}”</p>` : ""}${says ? `<p class="bw-says">${esc(says)}</p>` : ""}${note ? `<p class="bw-note">${esc(note)}</p>` : ""}${jump}</div>${actions(acts)}</header>`;
const page = (body, theirs = false) => `<section class="ob ob-build" data-room-body="business"><p class="om-back">${theirs ? `<a href="#home" data-back>← Back to Today</a>` : `<a href="#built" data-back>← Back to Build</a>`}</p><p class="ow-said" role="status" aria-live="polite" data-yours-said></p>${body}</section>`;

/**
 * rows: { who, says, page, key, traced, here }: page is where its name opens; traced, whether it can be followed back; here, the one
 * that is, in the card beside. Where none can be, the rows have the whole width.
 */
export function buildScreen({ w, asked = null, said = "", note = "", since = null, theirs = false, rows = [], total = 0, trace = null, acts = null, argo = "", href = () => "#" }) {
  const { state, name } = w.built, shows = ["on", "ready", "draft"].includes(state);
  const follow = (r) => (!r.traced || r.here ? "" : `<a class="bw-follow" href="${esc(href({ build: w.built.at ?? name, row: r.key }))}">Follow it back</a>`);
  const list = rows.map((r) => `<li${r.here ? ' class="is-here"' : ""}><p class="bw-who">${r.page ? `<a href="${esc(r.page)}">${esc(r.who)}</a>` : esc(r.who)}</p>${follow(r)}<p class="bw-r">${esc(r.says)}</p></li>`).join("");
  const found = !shows ? "" : `<div class="bw-two${trace ? "" : " is-one"}" data-found><section class="ws-card bw-now"><header class="ws-card-h"><h2 class="ws-label">${state === "draft" ? "What it would show today" : "What it found today"}</h2><p class="ws-label ws-count">${rows.length < total ? `${rows.length} of ${n$(total)}` : n$(total)}</p></header>${list ? `<ul>${list}</ul>` : `<p class="ws-empty">Nothing today. It looks again at every file you send.</p>`}`
    + `<p class="bw-all">${state === "draft" ? "Nothing of it is on until you say so." : `<a href="${esc(href({ tool: name }))}">${total ? "Work through them" : "Open the whole list"}</a>`}</p></section>${trace ? traced(trace, href) : ""}</div>`;
  // on a phone the drawing is long, so what it found is one press away from the top
  const jump = shows && total ? `<button class="bw-jump" type="button" data-jump="[data-found]">See the ${n$(total)} it found today</button>` : "";
  const more = w.more ?? [], foot = theirs ? "" : `<p class="bw-foot">${more.length ? `Everything Hubris builds stands on this same map. It also holds your ${esc(more.slice(0, 4).join(", ").toLowerCase())}${more.length > 4 ? ` and ${more.length - 4} more` : ""}, ready for the next one.` : "Everything Hubris builds stands on this same map."}</p>`;
  return page(`<div class="ws-card bw-top" data-build="${esc(name)}" data-build-state="${state}">${head({ asked, name, state, since, acts, says: said + (state === "ready" ? " Turning it on sends nothing." : ""), note, jump })}${wiring(w, { href })}${foot}</div>${state === "draft" ? argo + found : found + argo}`, theirs);
}

/** Something bigger than a list: what it would do, what is open, and what each side brings. id: the gap it was said in. */
export function planScreen({ w, words = "", plan, id = null, href = () => "#" }) {
  const mine = plan.yours.map((y) => `<li${y.have ? ' class="is-in"' : ""}><span>${esc(y.what)}</span><span class="bw-in">${y.have ? "Already in" : "Needed"}</span></li>`).join(""), ours = plan.ours.map((o) => `<li><span>${esc(o)}</span></li>`).join("");
  const start = plan.start ? `<a class="ws-btn ws-btn-1" href="${esc(plan.start.href)}">${esc(plan.start.say)}</a>` : "";
  const acts = id ? { main: [{ label: "Say it another way", again: id, words }, { label: "Take it out", dropGap: id }], more: [] } : null;
  return page(`<div class="ws-card bw-top" data-plan="${esc(plan.id)}">${head({ asked: words ? { by: "You said", words } : null, name: w.built.name, state: "plan", says: plan.would, acts })}${wiring(w, { href })}</div>`
    + `<div class="bw-two"><section class="ws-card bw-need"><header class="ws-card-h"><h2 class="ws-label">What it takes from you</h2><p class="ws-label ws-count">${plan.yours.filter((y) => y.have).length} of ${plan.yours.length} in</p></header><ul>${mine}</ul>${start ? `<p class="bw-all">${start}</p>` : ""}</section>`
    + `<section class="ws-card bw-need"><header class="ws-card-h"><h2 class="ws-label">What it takes from us</h2></header><ul>${ours}</ul></section></div>`);
}
