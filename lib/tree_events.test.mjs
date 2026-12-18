// The tree's events (docs/history/SPEC.md section 10.2's motion table, task 16b): what changed since the owner last
// saw Home, read from two views as a pure function; each plays once, a refresh plays nothing, the first visit plays
// nothing; the drawing carries a hook for each, and at rest it carries no mark of any.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EVENT_CLASS, EVENT_MS, NOT_SENT_BY_HUBRIS, SEEN_V, actedLine, actsOf, eventsBetween, seenOf, stepsOf, treeBefore } from "./tree_events.js";
import { OWNER_DOES } from "./agent.js";
import { drawTapestry } from "./tree.js";
import { hendersonTree } from "../scripts/tapestry-still.mjs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const golden = JSON.parse(read("scripts/fixtures/henderson/golden.json"));

// a made-up business, before and after one week
const acc = (name, state, whens, yearCents = 100000) => ({ name, state, orders: whens.map((when) => ({ when, cents: 50000 })), yearCents, missed: state === "slipping" ? 1 : 0 });
const call = (id, kind, account, at, state = "out") => ({ id, kind, state, issued_at: at, evidence: { account } });
const viewOf = (accounts, roots, calls) => ({ business: "Made-up Supply", tree: { accounts, roots }, calls: { acts: actsOf(calls) } });
const BEFORE = viewOf(
  [acc("Acme Foods", "healthy", ["2026-11-02", "2026-11-09"], 900000), acc("Beta Bistro", "healthy", ["2026-10-01"]),
    acc("Gamma Grill", "slipping", ["2026-08-01"], 300000), acc("Delta Deli", "lost", ["2026-05-01"]), acc("Echo Eats", "healthy", ["2026-11-09"])],
  [{ key: "invoices", label: "INVOICE EXPORT" }],
  [call("c1", "slipping", "Beta Bistro", "2026-11-20T15:00:00Z")],
);
const AFTER = viewOf(
  [acc("Acme Foods", "healthy", ["2026-11-02", "2026-11-09", "2026-11-16"], 950000), acc("Beta Bistro", "slipping", ["2026-10-01"]),
    acc("Gamma Grill", "lost", ["2026-08-01"], 300000), acc("Delta Deli", "won_back", ["2026-05-01", "2026-11-15"]),
    acc("Echo Eats", "healthy", ["2026-11-09", "2026-11-09"]), acc("Foxtrot Farm", "healthy", ["2026-11-14"])],
  [{ key: "invoices", label: "INVOICE EXPORT" }, { key: "tool:Dunwell", label: "DUNWELL", plaque: { name: "DUNWELL", on: "NOV 2026", monthly: 79 } }],
  [call("c1", "slipping", "Beta Bistro", "2026-11-20T15:00:00Z"), call("c2", "slipping", "Acme Foods", "2026-11-27T15:00:00Z"),
    call("c3", "rebate", "Sysco", "2026-11-27T16:00:00Z"), call("c4", "cross_sell", "Echo Eats", "2026-11-26T15:00:00Z", "coming_up")],
);

test("the first visit plays nothing, and a refresh plays nothing again", () => {
  assert.deepEqual(eventsBetween(null, AFTER), [], "no snapshot: the tree is simply the tree");
  assert.deepEqual(eventsBetween(seenOf(AFTER), AFTER), []);
  // the snapshot as the device keeps it (JSON in local storage) reads the same
  assert.deepEqual(eventsBetween(JSON.parse(JSON.stringify(seenOf(AFTER))), AFTER), []);
  assert.deepEqual(eventsBetween({ ...seenOf(BEFORE), v: SEEN_V + 1 }, AFTER), [], "a snapshot of another shape is none");
});

test("each kind of change is read from two snapshots: order, slip, lost, won back, takeover and a call Hubris sent", () => {
  const ev = eventsBetween(seenOf(BEFORE), AFTER);
  const has = (kind, who) => ev.filter((e) => e.kind === kind && (e.account ?? e.root) === who);
  assert.equal(has("order", "Acme Foods")[0]?.when, "2026-11-16", "a new order engraves its leaf");
  assert.equal(has("order", "Echo Eats").length, 1, "a second order on the same day is new too");
  assert.equal(has("order", "Foxtrot Farm").length, 1, "an account new to the tree engraves its first leaf");
  assert.deepEqual(has("slip", "Beta Bistro").map((e) => e.from), ["healthy"]);
  assert.deepEqual(has("lost", "Gamma Grill").map((e) => e.from), ["slipping"]);
  assert.deepEqual(has("won_back", "Delta Deli").map((e) => e.from), ["lost"]);
  assert.equal(has("order", "Gamma Grill").length, 0, "a lost account grows no leaf");
  assert.equal(has("takeover", "tool:Dunwell").length, 1);
  const acted = ev.filter((e) => e.kind === "acted");
  assert.deepEqual(acted.map((e) => e.id), ["c2"], "only the call Hubris sent since: not one already seen, one the owner sends, or one still coming");
  assert.equal(actedLine(acted), "Reminded Acme Foods");
  assert.equal(actedLine([...acted, { kind: "acted", act: "lapsed", account: "Delta Deli", at: "2026-11-01T00:00:00Z" }]), "Reminded Acme Foods, and 1 more");
  // once seen, the same view plays nothing more
  assert.deepEqual(eventsBetween(seenOf(AFTER), AFTER), []);
});

test("they play in a calm order: the root, then each account that changed state, then the new orders together", () => {
  const steps = stepsOf(eventsBetween(seenOf(BEFORE), AFTER));
  assert.deepEqual(steps.map((s) => s.map((e) => e.kind).join("+")), ["takeover", "won_back", "slip", "lost", "order+order+order+order"]);
  assert.equal(steps.at(-1)[0].account, "Acme Foods", "the largest account's leaf first");
  assert.ok(!steps.flat().some((e) => e.kind === "acted"), "the ring beside the pulse is the top bar's, not a step on the tree");
});

test("the calls Hubris sends are its own: a rebate or a supplier's rise is the owner's to send, a takeover is the root's", () => {
  for (const k of OWNER_DOES) assert.ok(NOT_SENT_BY_HUBRIS.includes(k), k);
  assert.ok(NOT_SENT_BY_HUBRIS.includes("tool"));
});

test("each event's class and length: the motion table's seconds", () => {
  assert.deepEqual(EVENT_MS, { order: 1000, slip: 2000, lost: 3000, won_back: 1500, takeover: 2000, acted: 1200 });
  assert.deepEqual(EVENT_CLASS, { order: "is-engraving", slip: "is-fraying", lost: "is-sooting", won_back: "is-knitting", takeover: "is-inking", acted: "is-acting" });
});

// Henderson Supply's tree, an invented example: the drawing's hooks for each event
const tree = hendersonTree();
const middle = drawTapestry(tree, { level: "middle" });

test("the drawing carries a hook for each event, and at rest no mark of any", () => {
  for (const a of tree.accounts.filter((x) => x.state !== "lost" && x.orders.length)) {
    const newest = a.orders.reduce((m, o) => (o.when > m ? o.when : m), "");
    // the name as the drawing writes it in an attribute (&, <, > and " escaped)
    const attr = a.name.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const at = middle.indexOf(`<g class="tp-leafs" data-account="${attr}">`);
    const g = at < 0 ? "" : middle.slice(at, middle.indexOf("</g>", at));
    assert.equal((g.match(/class="tp-leaf-new"/g) ?? []).length, 1, `${a.name}: its newest order's leaf is a path of its own`);
    assert.match(g, new RegExp(`data-when="${newest}"`));
  }
  const lost = middle.match(new RegExp(`data-account="${golden.lost.account}" data-state="lost">(.*?)</g>`))[1];
  assert.match(lost, /class="tp-soot"/, "a lost branch's soot is its own path");
  const stitch = middle.match(/<path class="tp-stitch" [^>]*>/g) ?? [];
  assert.equal(stitch.length, 1, "the won-back account's stitch");
  assert.match(stitch[0], new RegExp(`data-account="${golden.won_back.account}"`));
  assert.doesNotMatch(stitch[0], /stroke-dasharray/, "its stitches are strokes, so they can be sewn in one by one");
  const taken = middle.match(new RegExp(`<g class="tp-root" data-root="tool:${golden.taken_over.name}"[^>]*>(.*?)</g>`))[1];
  assert.ok((taken.match(/<path /g) ?? []).length >= 3, "a taken-over root's group holds its outline, its lines and its split");
  // at rest: no event's mark, no old drawing, and pathLength only on the at-rest pulse
  assert.doesNotMatch(middle, /data-ev=|tp-was|is-(engraving|fraying|sooting|knitting|inking)/);
  assert.equal((middle.match(/pathLength=/g) ?? []).length, (middle.match(/class="tp-rise-(root|trunk)"/g) ?? []).length);
});

test("the old drawing an account gives way from is the same pure drawing with that one account in its old state", () => {
  const e = { kind: "slip", account: golden.slipping.account, from: "healthy" };
  const was = drawTapestry(treeBefore(tree, e), { level: "middle" });
  assert.equal(was, drawTapestry(treeBefore(tree, e), { level: "middle" }), "the same every time");
  assert.match(was, new RegExp(`data-account="${golden.slipping.account}" data-state="healthy"`));
  assert.match(middle, new RegExp(`data-account="${golden.slipping.account}" data-state="slipping"`));
  assert.equal(treeBefore(tree, { kind: "order", account: "Acme Foods" }), tree, "an order changes no state");
});

test("the browser plays each step once, puts every path back as drawn, and plays nothing for less motion", () => {
  const cam = read("assets/owner-tree.js");
  assert.match(cam, /if \(calm \|\| !steps\.length\) return;/, "less motion: nothing plays, the tree shows the new state");
  // a path that moves is stood in for by its strokes, and goes back exactly as drawn
  assert.match(cam, /q\.replaceWith\(g\);/);
  assert.match(cam, /for \(const x of sets\) if \(x\.g\.isConnected\) x\.g\.replaceWith\(x\.q\);/);
  assert.match(cam, /for \(const was of old\) was\.remove\(\);/, "the old drawing comes off");
  assert.match(cam, /s\.classList\.remove\("tp-ev", EVENT_CLASS\[kind\]\);/);
  assert.match(cam, /if \(q\.hasAttribute\("stroke-dasharray"\)\) return null;/, "a dotted line keeps its own pattern");
  assert.match(cam, /filter\(\(a\) => \/\^tp-ev-\/\.test\(a\.animationName/, "it waits for its own animations, not the pulse at rest");
  assert.match(cam, /if \(back\) await flown\(back\);/, "a branch brought into view, then the camera goes back");
  // where each event comes from: a leaf from its stalk, soot and a root from the tip, the rest from the limb
  assert.match(cam, /add\(leaf, "in", leaf\.getPointAtLength\(0\)\)/);
  assert.match(cam, /for \(const q of paths\(r\)\) add\(q, "in", w\?\.tip\)/);
  assert.match(cam, /add\(q, "in", q\.classList\.contains\("tp-soot"\) \? w\?\.tip : w\?\.base\)/);
  assert.match(cam, /add\(q, "out", kind === "lost" && group === "tp-thread" \? w\?\.tip : w\?\.base\)/, "a lost account's blue thread draws back from the tip");
  const app = read("assets/owner-app.js");
  // remembered at once, before anything plays, so a refresh never plays it again
  assert.match(app, /const events = eventsBetween\(seenLoad\(view\), view\);\s*seenSave\(view\);/);
  assert.match(app, /if \(acted\.length && !calmNow\(\)\) beat\(\$\("\.ow-pulse"\), "is-acting", EVENT_MS\.acted\);/);
  assert.match(app, /camera\?\.play\(stepsOf\(events\)\);/);
  for (const js of [cam, app, read("lib/tree_events.js")]) assert.doesNotMatch(js, /from "[^"]*scripts\//, "deployed code never imports scripts/");
});

test("the stylesheet plays each event for its length, only under the script's state, and ends on the whole path", () => {
  const css = read("assets/hubricon.css");
  const block = css.slice(css.indexOf("/* The tree's events"), css.indexOf("/* what Hubris just sent"));
  const media = block.match(/@media \(prefers-reduced-motion: no-preference\) \{([\s\S]*?)\n\}/)[1];
  const secs = (ms) => `${ms / 1000}s`;
  for (const kind of ["order", "slip", "lost", "won_back", "takeover"]) {
    const d = secs(EVENT_MS[kind]);
    const rule = media.split("\n").find((l) => l.startsWith(`  .is-live .${EVENT_CLASS[kind]} [data-ev] {`)) ?? "";
    assert.ok(rule.includes(`stroke-dasharray: 100 100; animation: tp-ev-ink ${d} `) && rule.endsWith(` both; animation-duration: calc(${d} * var(--ev-len, 1)); animation-delay: calc(${d} * var(--ev-at, 0)); }`), `${kind}: ${rule}`);
  }
  assert.match(media, /\.is-live \.is-engraving \.tp-ev-piece \{ animation: tp-ev-glint 1s ease-out both; \}/, "the new leaf's small blue glint");
  assert.match(media, /\.is-live \.tp-ev \[data-ev="back"\] \{ animation-name: tp-ev-inkback; \}/);
  assert.match(media, /\.is-live \.tp-ev \[data-ev="out"\] \{ animation-name: tp-ev-unink; \}/);
  assert.match(media, /\.is-live \.tp-ev \[data-ev="drain"\] \{ animation-name: tp-ev-drain; \}/);
  const ring = media.slice(media.indexOf(".ow-pulse.is-live.is-acting::before {"));
  assert.ok(ring.includes(`animation: ow-act ${secs(EVENT_MS.acted)} var(--ease-out) both;`), "the brighter ring when Hubris acts");
  // a stroke drawn in ends whole, as the still frame draws it; the glint is blue and ends with no filter
  assert.match(block, /@keyframes tp-ev-ink \{ from \{ stroke-dashoffset: 100; \} to \{ stroke-dashoffset: 0; \} \}/);
  assert.match(block, /@keyframes tp-ev-inkback \{ from \{ stroke-dashoffset: -100; \} to \{ stroke-dashoffset: 0; \} \}/);
  assert.match(block, /@keyframes tp-ev-glint \{ from, to \{ filter: none; \} 55% \{ filter: drop-shadow\(0 0 1\.5px var\(--blue\)\) drop-shadow\(0 0 4px var\(--blue\)\); \} \}/);
  assert.doesNotMatch(block.replace(media, "").replace(/@keyframes[^{]+\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, ""), /animation:/, "nothing animates outside the no-preference rule");
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\*, \*::before, \*::after \{ animation: none !important; transition: none !important; \}/);
});

test("the line beside the pulse is in the top bar, empty until Hubris has sent something new", async () => {
  const { topBar } = await import("./owner_page.js");
  const bar = topBar({ business: "Henderson Supply", state: "live" });
  // since 2026-12-18 it stands in place of Hubris's state, under the company's name, beside the ring
  assert.match(bar, /<span class="ow-pulse ow-ring is-quiet"[^>]*>[\s\S]*?<\/span><div class="ow-hub-w"><p class="ow-business">Henderson Supply<span class="ow-hub-n"> · Hubris<\/span><\/p><span class="ow-acted" role="status" aria-live="polite" data-acted><\/span><p class="ow-state" data-state-said>/);
});
