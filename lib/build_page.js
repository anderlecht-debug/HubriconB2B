/**
 * One piece of built software, seen whole (docs/build/BUILD.md): the owner's words, the drawing of what it is wired into, what it
 * says today, and one of its lines followed back to the file it came from. The same drawing shows a bigger ask nothing is
 * built from yet, with what is missing left open.
 *
 *   wiring(w, { href })                       the drawing (lib/build_map.js wiringOf, planWiring)
 *   buildScreen({ w, words, said, rows, trace, acts, href })     a list, kept or ready
 *   planScreen({ w, words, plan, href })      a bigger ask
 *
 * The drawing is four columns of plain links with the lines between them, so it reads in order by keyboard and by a screen
 * reader; on a phone the columns stand one under another. Pure: strings in, a string out. The browser loads it, so it
 * imports nothing but the icons and the day words.
 */
import { glyph, listTile, tile } from "./icons.js";
import { dayShort } from "./ontology_page.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n$ = (n) => Number(n).toLocaleString("en-US");
const ROW = 56, GAP = 12;
export const STATE = { on: "Running", ready: "Ready to turn on", waits: "Waiting on you", plan: "Not built yet" };

const tall = (k) => k * ROW + Math.max(0, k - 1) * GAP;
/** The lines between two columns: each end at the middle of its box, both columns centred on the same height. */
function lines(from, to, wires, high) {
  const y = (list, id) => { const i = list.indexOf(id); return (high - tall(list.length)) / 2 + i * (ROW + GAP) + ROW / 2; };
  const paths = wires.filter(([a, b]) => from.includes(a) && to.includes(b)).map(([a, b, on, moved]) => { const p = y(from, a), q = y(to, b); return `<path class="bw-w${on ? " is-on" : ""}${moved === false ? " is-still" : ""}" d="M0 ${p}C50 ${p} 50 ${q} 100 ${q}"/>`; });
  return `<svg class="bw-l" viewBox="0 0 100 ${high}" height="${high}" preserveAspectRatio="none" aria-hidden="true">${paths.join("")}</svg>`;
}
const box = ({ href, icon, name, says, on = true, main = false, moved }) => { const t = href ? "a" : "div"; return `<li><${t} class="bw-n${on ? "" : " is-open"}${main ? " is-main" : ""}${moved ? " is-moved" : moved === false ? " is-still" : ""}"${href ? ` href="${esc(href)}"` : ""}>${icon}<span class="bw-t"><b>${esc(name)}</b><span>${esc(says)}</span></span></${t}></li>`; };

/** Everything one business runs on, in one drawing (lib/build_map.js wholeWiring): its files, its map, and each piece built on it. */
export function wholeDrawing(w, { href = () => "#" } = {}) { return wiring({ ...w, shows: [] }, { href }); }

/** Four columns where it shows somewhere, or where the whole way is drawn while a file is still on it (w.whole). */
const shows4 = (w) => Boolean(w.shows.length || w.whole);
export function wiring(w, { href = () => "#" } = {}) {
  const all = w.builds ?? [w.built], ids = w.builds ? w.builds.map((_, i) => `b:${i}`) : ["b"];
  const col = [w.files.map((f) => `f:${f.id}`), w.kinds.map((k) => `k:${k.kind}`), ids, w.shows.map((_, i) => `s:${i}`)];
  const high = Math.max(...col.map((c) => tall(c.length)));
  // moved, says and href: what lib/passage_page.js draws on it, the whole business with what one file moved
  const files = w.files.map((f) => box({ href: f.href, moved: f.moved, icon: tile(f.icon), name: f.name, says: f.says ?? (f.have ? (f.n == null ? "Kept in Hubris" : `${n$(f.n)} lines${f.file ? ` · ${f.file}` : ""}`) : f.n == null ? "Nothing entered yet" : "Not in yet"), on: f.have }));
  const kinds = w.kinds.map((k) => box({ href: k.href ?? href({ thing: k.kind }), moved: k.moved, icon: tile(k.kind), name: k.name, says: k.says ?? (k.have ? `${n$(k.n)} on your map` : "Add them to your map"), on: k.have }));
  const b = all[0] ?? {}, four = shows4(w), saysOf = (x) => (x.state === "on" || x.state === "ready" ? (x.today == null ? STATE[x.state] : `${n$(x.today)} found today`) : STATE[x.state]);
  const built = all.map((x) => box({ moved: x.moved, href: x.href ?? (x.state === "plan" ? null : href(w.builds ? { build: x.name } : { tool: x.name })), icon: x.icon ? tile(x.icon) : x.state === "plan" ? tile("thing") : listTile(x.name), name: x.name, says: x.says ?? saysOf(x), on: x.state !== "plan", main: !w.builds }));
  const shows = w.shows.map((s) => box({ href: s.href, moved: s.moved, icon: tile(s.icon), name: s.name, says: s.says, on: s.on !== false }));
  const part = (label, items, foot = "") => `<section class="bw-c"><h3>${esc(label)}${w.by?.[label] ?? ""}</h3><ul style="--bw-h:${high}px">${items.join("")}</ul>${foot}</section>`;
  return `<div class="bw${four ? "" : " is-three"}" data-wiring>${part("Your files", files)}${lines(col[0], col[1], w.wires, high)}`
    + `${part("Your business", kinds)}${lines(col[1], col[2], w.wires, high)}${part(b.state === "plan" ? "What we would build" : "What we built", built)}`
    + (four ? `${lines(col[2], col[3], w.wires, high)}${part(b.state === "plan" ? "Until then" : "Where you see it", shows)}` : "") + `</div>`;
}

const money = (v, unit) => (unit === "$" ? `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `${n$(v)}${unit && unit !== "count" ? ` ${unit}` : ""}`);
const WHAT = { supplier_bill: "You paid", order_line: "You charged", order: "Ordered", payment: "They paid", price: "Their price", purchase_order: "You ordered", stock: "On the shelf" };

const short = (iso) => dayShort(iso).replace(/, \d{4}$/, "");

/** One line of it, followed from the file to what it says. */
function traced(t, href) {
  if (!t?.lines.length) return "";
  const rows = t.lines.map((l) => `<tr><td>${tile(l.kind, "s")}${esc(WHAT[l.kind] ?? "")}</td><td>${l.day ? esc(l.of > 1 ? `${short(l.day)} to ${short(l.to)}` : dayShort(l.day)) : ""}</td><td>${esc(l.of > 1 ? `${l.how === "avg" ? "Average" : "Middle"} of ${n$(l.of)}` : l.who ?? "")}</td><td class="is-n">${esc(money(l.value, l.unit))}</td><td class="bw-src">${esc(l.file)}${l.of > 1 ? `, ${n$(l.of)} lines` : l.line == null ? "" : `, line ${typeof l.line === "number" ? n$(l.line) : esc(l.line)}`}</td></tr>`).join("");
  return `<section class="ws-card bw-trace"><header class="ws-card-h"><h2 class="ws-label">One of them, followed back to your files</h2></header>`
    + `<p class="bw-on">${tile(t.on.kind)}<a href="${esc(href({ thing: t.on.kind, key: t.on.key }))}">${esc(t.on.title)}</a></p><table class="bw-tb"><tbody>${rows}</tbody></table><p class="bw-so">${esc(t.says)}</p></section>`;
}

const back = `<p class="om-back"><a href="#built" data-back>← Back to Built</a></p>`;
const head = ({ words, name, state, acts = "", says = "" }) => `<header class="bw-h"><div><p class="bw-st is-${state}">${glyph(state === "on" ? "check" : state === "plan" ? "edit" : "build")}${esc(STATE[state])}</p><h1>${esc(name)}</h1>${words ? `<p class="bw-w-said">You asked: “${esc(words)}”</p>` : ""}${says ? `<p class="bw-says">${esc(says)}</p>` : ""}</div>${acts ? `<div class="bw-acts">${acts}</div>` : ""}</header>`;
const page = (body) => `<section class="ob ob-build" data-room-body="business">${back}<p class="ow-said" role="status" aria-live="polite" data-yours-said></p>${body}</section>`;

export function buildScreen({ w, words = "", said = "", rows = [], total = 0, trace = null, acts = "", href = () => "#" }) {
  const list = rows.map((r) => `<li>${r.at ? `<a href="${esc(href({ tool: w.built.name, selected: r.at.key }))}">${esc(r.who)}</a>` : `<b>${esc(r.who)}</b>`}<span>${esc(r.says)}</span></li>`).join("");
  return page(`<div class="ws-card bw-top">${head({ words, name: w.built.name, state: w.built.state, acts, says: said })}${wiring(w, { href })}`
    + `<p class="bw-foot">${w.more.length ? `Everything Hubris builds stands on this same map. It also holds your ${esc(w.more.slice(0, 4).join(", ").toLowerCase())}${w.more.length > 4 ? ` and ${w.more.length - 4} more` : ""}, ready for the next one.` : "Everything Hubris builds stands on this same map."}</p></div>`
    + `<div class="bw-two"><section class="ws-card bw-now"><header class="ws-card-h"><h2 class="ws-label">What it found today</h2><p class="ws-label ws-count">${rows.length < total ? `${rows.length} of ${n$(total)}` : n$(total)}</p></header>${list ? `<ul>${list}</ul>` : `<p class="ws-empty">Nothing today. It looks again at every file you send.</p>`}`
    + `<p class="bw-all"><a href="${esc(href({ tool: w.built.name }))}">Work through them</a></p></section>${traced(trace, href)}</div>`);
}

export function planScreen({ w, words = "", plan, href = () => "#" }) {
  const mine = plan.yours.map((y) => `<li${y.have ? ' class="is-in"' : ""}><span>${esc(y.what)}</span><span class="bw-in">${y.have ? "Already in" : "Needed"}</span></li>`).join(""), ours = plan.ours.map((o) => `<li><span>${esc(o)}</span></li>`).join("");
  const start = plan.start ? `<a class="ws-btn ws-btn-1" href="${esc(plan.start.href)}">${esc(plan.start.say)}</a>` : "";
  return page(`<div class="ws-card bw-top">${head({ words, name: w.built.name, state: "plan", says: plan.would, acts: "" })}${wiring(w, { href })}</div>`
    + `<div class="bw-two"><section class="ws-card bw-need"><header class="ws-card-h"><h2 class="ws-label">What it takes from you</h2><p class="ws-label ws-count">${plan.yours.filter((y) => y.have).length} of ${plan.yours.length} in</p></header><ul>${mine}</ul>${start ? `<p class="bw-all">${start}</p>` : ""}</section>`
    + `<section class="ws-card bw-need"><header class="ws-card-h"><h2 class="ws-label">What it takes from us</h2></header><ul>${ours}</ul></section></div>`);
}
