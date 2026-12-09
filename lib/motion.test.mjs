// The tree's motion (docs/build/SPEC.md sections 9.2 and 10.2's motion table, task 16a): the pulse at rest every
// 6 s, the camera's glide of about half a second on the --ease-out curve, shared by every page that moves a tree,
// and, for anyone who asked for less motion, no pulse and an instant cut.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GLIDE_MS, PULSE_S, beat, boxOf, breathe, ease, frameAt, glide, viewOf } from "./motion.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const css = read("assets/hubricon.css");

/** An <svg> stand-in and a clock the test turns by hand. */
function rig(box = "0 0 1120 773") {
  const svg = { box, getAttribute: () => svg.box, setAttribute: (k, v) => { assert.equal(k, "viewBox"); svg.box = v; } };
  let t = 1000, queue = [];
  const clock = { now: () => t, raf: (f) => { queue.push(f); return queue.length; }, caf: () => { queue = []; } };
  const tick = (ms) => { t += ms; const q = queue; queue = []; for (const f of q) f(t); };
  return { svg, clock, tick, pending: () => queue.length };
}

test("the glide is about half a second, on the --ease-out curve, with no bounce", () => {
  assert.equal(GLIDE_MS, 500);
  assert.match(css, /--ease-out: cubic-bezier\(0\.16, 1, 0\.3, 1\);/, "the curve lib/motion.js ease() solves");
  assert.equal(ease(0), 0);
  assert.equal(ease(1), 1);
  let last = 0;
  for (let u = 0.01; u <= 1; u += 0.01) { const e = ease(u); assert.ok(e >= last - 1e-9 && e <= 1 + 1e-9, `no overshoot at ${u.toFixed(2)}`); last = e; }
  assert.ok(ease(0.5) > 0.85, "it eases out: most of the way is travelled early");
  assert.deepEqual(frameAt([0, 0, 100, 50], [10, 20, 50, 25], 1), [10, 20, 50, 25]);
  assert.deepEqual(boxOf({ x: 12, y: 30, zoom: 2.4 }, { width: 1120, height: 773 }), [12, 30, 466.7, 322.1]);
  assert.equal(viewOf([12, 30, 560, 386.5], { width: 1120 }).zoom, 2);
});

test("a glide moves the viewBox frame by frame, lands on its mark at 500 ms, and stops", () => {
  const { svg, clock, tick, pending } = rig();
  let landed = 0;
  glide(svg, [100, 50, 466.7, 322.1], { calm: false, done: () => landed++, ...clock });
  assert.equal(svg.box, "0 0 1120 773", "it starts from the picture already on screen");
  tick(125);
  const mid = svg.box.split(" ").map(Number);
  assert.ok(mid[0] > 0 && mid[0] < 100 && mid[2] < 1120 && mid[2] > 466.7, `between: ${svg.box}`);
  tick(125); tick(125);
  assert.equal(landed, 0);
  tick(125);
  assert.equal(svg.box, "100 50 466.7 322.1");
  assert.equal(landed, 1);
  assert.equal(pending(), 0, "no frame is asked for once it lands");
});

test("a new glide takes over from where the camera is, and asked for less motion the camera cuts", () => {
  const { svg, clock, tick } = rig();
  let first = 0;
  glide(svg, [100, 50, 466.7, 322.1], { calm: false, done: () => first++, ...clock });
  tick(100);
  const at = svg.box;
  glide(svg, [0, 0, 1120, 773], { calm: false, ...clock });
  tick(1);
  assert.notEqual(svg.box, "0 0 1120 773");
  assert.ok(Math.abs(Number(svg.box.split(" ")[0]) - Number(at.split(" ")[0])) < 5, "from where it was, not from the start");
  tick(600);
  assert.equal(svg.box, "0 0 1120 773");
  assert.equal(first, 0, "the glide it replaced never lands");
  // calm: one cut, at once, and no frame asked for
  const calm = rig();
  let done = 0;
  glide(calm.svg, [100, 50, 466.7, 322.1], { calm: true, done: () => done++, ...calm.clock });
  assert.equal(calm.svg.box, "100 50 466.7 322.1");
  assert.equal(done, 1);
  assert.equal(calm.pending(), 0);
});

test("the pulse plays only once the script makes the tree live, pauses in a hidden tab, and never for less motion", () => {
  assert.equal(PULSE_S, 6);
  const el = () => { const cls = new Set(), attrs = {}; return { cls, attrs, classList: { add: (c) => cls.add(c), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)), remove: (c) => cls.delete(c) }, setAttribute: (k, v) => { attrs[k] = v; } }; };
  const listeners = {}, live = [];
  const doc = { hidden: false, addEventListener: (k, f) => { listeners[k] = f; }, querySelectorAll: () => live };
  const calmEl = el();
  assert.equal(breathe(calmEl, { calm: true, doc }), false);
  assert.equal(calmEl.cls.size, 0, "asked for less motion: nothing set, so nothing travels");
  const a = el();
  assert.equal(breathe(a, { calm: false, doc }), true);
  live.push(a);
  assert.deepEqual([...a.cls], ["is-live"]);
  doc.hidden = true; listeners.visibilitychange();
  assert.ok(a.cls.has("is-paused"), "paused while the tab is hidden");
  doc.hidden = false; listeners.visibilitychange();
  assert.ok(!a.cls.has("is-paused"));
  assert.equal(breathe(null, { calm: false, doc }), false);
  const b = el();
  beat(b, "is-gliding", 0);
  assert.ok(b.cls.has("is-gliding"));
});

test("the stylesheet plays the pulse every 6 s only under the script's state, and plays nothing for less motion", () => {
  const block = css.slice(css.indexOf("/* The tree at rest"), css.indexOf("/* The camera on Home"));
  const media = block.match(/@media \(prefers-reduced-motion: no-preference\) \{([\s\S]*?)\n\}/)[1];
  assert.match(media, /\.is-live \.tp-rise-root \{ animation: tp-rise-root var\(--tp-rise, 6s\) linear infinite; \}/);
  assert.match(media, /\.is-live \.tp-rise-trunk \{ animation: tp-rise-trunk var\(--tp-rise, 6s\) linear infinite; \}/);
  assert.match(media, /\.is-live\.is-paused \.tp-rise path \{ animation-play-state: paused; \}/);
  assert.match(media, /\.ow-pulse\.is-live::after \{[^}]*animation: ow-breathe 4s var\(--ease-out\) infinite;/, "the Hubris pulse's ring breathes every few seconds");
  // the roots' dash travels first, then the trunk's; each starts where the drawing rests (offset 18, just before its
  // path) and ends just past it (-102), so no round cap sits on either end of a path at rest
  assert.match(block, /@keyframes tp-rise-root \{ 0% \{ stroke-dashoffset: 18; \} 40%, 100% \{ stroke-dashoffset: -102; \} \}/);
  assert.match(block, /@keyframes tp-rise-trunk \{ 0%, 38% \{ stroke-dashoffset: 18; \} 92%, 100% \{ stroke-dashoffset: -102; \} \}/);
  // outside the media rule nothing in the block animates, and the site-wide rule stops every animation for less motion
  assert.doesNotMatch(block.replace(media, "").replace(/@keyframes[^{]+\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, ""), /animation:/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\*, \*::before, \*::after \{ animation: none !important; transition: none !important; \}/);
});

test("one glide, shared: the owner app's camera and the home page's tour use lib/motion.js, and the demo its pulse", () => {
  const files = { "assets/owner-tree.js": read("assets/owner-tree.js"), "assets/home-tree.js": read("assets/home-tree.js"), "assets/demo-app.js": read("assets/demo-app.js") };
  for (const [f, js] of Object.entries(files)) {
    // the demo's win-back screen is an account card (the demo's third grading round), so only the two trees glide
    if (f !== "assets/demo-app.js") assert.match(js, /import \{[^}]*\bglide\b[^}]*\} from "\/lib\/motion\.js";/, `${f} imports the glide`);
    assert.match(js, /import \{[^}]*\bbreathe\b[^}]*\} from "\/lib\/motion\.js";/, `${f} lets the pulse play`);
    assert.match(js, /calmNow\(\)/, `${f} asks whether less motion was asked for`);
    assert.doesNotMatch(js, /requestAnimationFrame\(step\)|\bMS = \d/, `${f} keeps no glide of its own`);
  }
  const app = read("assets/owner-app.js");
  assert.doesNotMatch(app, /requestAnimationFrame\(step\)/);
  assert.match(app, /import \{ treeCamera \} from "\/assets\/owner-tree\.js";/);
  // the owner's camera: every move is the glide, passed the calm answer, and none reads scripts/
  const cam = files["assets/owner-tree.js"];
  assert.match(cam, /stop = glide\(svg\(\), boxOf\(to, size\), \{ calm, done:/);
  assert.match(cam, /breathe\(fig, \{ calm \}\);/);
  for (const js of [...Object.values(files), app, read("lib/motion.js")]) assert.doesNotMatch(js, /from "[^"]*scripts\//, "deployed code never imports scripts/");
  // the demo's glide takes no time of its own: every zoom is the motion table's half second
  assert.doesNotMatch(files["assets/demo-app.js"], /1400|\bms: \d/);
});
