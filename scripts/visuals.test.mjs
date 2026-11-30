// The visual system v3 (BRAND.md, "Amended by the founder, 2026-11-29"): every generator returns its
// finished still frame; the motion runs only where the script runs and the visitor has not asked for
// less of it; a piece that shows figures carries the label that says what they are; the lab is built,
// current and never deployed; and /assets/hubricon.css adds no colour outside its tokens.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as V from "./visuals.mjs";
import { build, PAGES } from "./build-pages.mjs";
import { labBlocks, LAB } from "./visuals-lab.mjs";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const css = read("assets/hubricon.css");
const js = read("assets/visuals.js");
const LABEL = "Modeled from public data";
const count = (s, rx) => (s.match(rx) || []).length;

// a small, complete sample of every screen kind
const SCREENS = [
  { kind: "table", step: "Called vs measured", url: "example.com/a", head: ["The call", "Called", "Measured", "Landed?"],
    rows: [{ what: "Repeat orders", sub: "26 weeks", a: "7,671", b: "7,865", mark: "hit", gap: "+2.5%" }, { what: "October", a: "184,451", b: "158,807", mark: "miss", gap: "−13.9%" }],
    total: { what: "Summed", a: "1", b: "1", mark: "hit", gap: "0.0%" }, legend: "✓ within 10%", caption: ["One of two landed.", "The miss stays."] },
  { kind: "flow", step: "Read", url: "example.com/b", cols: ["Read", "Called", "Graded"], source: { title: "Orders", sub: "one store" },
    targets: [{ title: "A", sub: "a", chip: "26 weeks", spark: [1, 2, 3] }, { title: "B", sub: "b" }], caption: ["Read first.", "Graded after."] },
  { kind: "ledger", step: "Ledger", url: "example.com/c", head: ["Line", "Effect"], figure: { value: "£318,525", from: 494622, money: true, k: "spend" },
    lines: [{ what: "Named", eff: "498" }], total: { what: "Gone", value: "£318,525", money: true }, caption: ["Named.", "Gone."] },
  { kind: "log", step: "Log", url: "example.com/d", loading: { title: "Reading", steps: ["1 line"] }, cmd: "uv run python x.py",
    lines: [{ p: "✓", tone: "ok", t: "called 7,671" }], caption: ["Public data.", "In the file."] },
  { kind: "chain", step: "Found", url: "example.com/e", links: [{ glyph: "file", title: "orders.csv", sub: "12 months" }, { title: "Postage", sub: "$9 → $12" }],
    figure: { value: "+$3", from: 0, money: true, k: "an order" }, caption: ["From the file:", "postage crept up $3."] },
];

test("the hero sequence's still frame is its first screen, finished, with the others out of reach", () => {
  const h = V.reel({ id: "r", label: LABEL, screens: SCREENS });
  assert.equal(count(h, /class="reel-screen [^"]*is-on/g), 1, "one screen is on");
  assert.match(h, /<section class="reel-screen rs-k-table is-on"[^>]*data-url="example.com\/a"(?![^>]*aria-hidden)/);
  // a screen's own class never shares a name with the layout inside it
  for (const k of ["table", "flow", "ledger", "log", "chain"]) assert.doesNotMatch(h, new RegExp(`class="reel-screen rs-${k}\\b`));
  assert.equal(count(h, /aria-hidden="true" inert>/g), SCREENS.length - 1, "every other screen is hidden from readers and out of the tab order");
  assert.match(h, /<span class="wbar-url">example\.com\/a<\/span>/, "the bar shows the still frame's address");
  assert.equal(count(h, /data-reel-go="/g), SCREENS.length, "a step a reader can pick for every screen");
  assert.match(h, /<p class="reel-cap">One of two landed\. <b>The miss stays\.<\/b><\/p>/, "the caption's second half is the point");
  assert.match(h, /class="reel-pause" type="button" aria-label="Pause the sequence" hidden/, "the pause button waits for the script");
  assert.match(h, /<span class="label label-box">Modeled from public data<\/span>/);
  // the still frame is finished: every row, figure and log line is in the HTML, at its final value
  for (const s of ["7,865", "158,807", "£318,525", "called 7,671", "uv run python x.py", "orders.csv", "$9 → $12", ">+$3<"]) assert.ok(h.includes(s), s);
  // a point that names money is set in the money chip; any other point in ink
  assert.match(h, /<p class="reel-cap">From the file: <b class="money">postage crept up \$3\.<\/b><\/p>/);
  assert.match(h, /<p class="reel-cap">Public data\. <b>In the file\.<\/b><\/p>/);
  assert.doesNotMatch(h, /opacity:\s*0|display:\s*none|visibility:\s*hidden/, "nothing in the markup hides itself");
  assert.throws(() => V.reel({ id: "r", screens: SCREENS }), /needs the label/);
  assert.throws(() => V.reel({ id: "r", label: LABEL, screens: [{ ...SCREENS[0], caption: ["only one half"] }] }), /second half/);
  assert.throws(() => V.reel({ id: "r", label: LABEL, screens: [{ ...SCREENS[0], kind: "video" }] }), /no screen kind/);
});

test("the headline word's still frame is its first word; the others are not read aloud", () => {
  const h = V.rotor(["keeps.", "earns."], { for: "r" });
  assert.match(h, /^<span class="rotor chip-ink" data-rotor-for="r"><span class="rotor-w is-on">keeps\.<\/span><span class="rotor-w" aria-hidden="true">earns\.<\/span><\/span>$/);
  assert.match(V.rotor(["kept."], { money: true }), /class="rotor chip-money"/, "the blue only when the word is money");
});

test("every other generator returns its finished still frame", () => {
  const gauge = { min: -20, max: 20, step: 2.5, major: 10, zone: [-10, 10], value: 2.5, fmt: (v) => `${v}%` };
  const cases = {
    meters: V.meters({ head: ["a", "b"], items: [{ k: "Repeat", value: "+2.5%", from: 0, dir: "up", note: "n", gauge }, { k: "Oct", value: "−13.9%", note: "n", gauge: { ...gauge, value: -13.9 }, lead: true }], foot: "f", label: LABEL }),
    isoStack: V.isoStack({ layers: [{ label: "Base" }, { label: "Top", strong: true }], tiles: [{ label: "Sales", glyph: "receipt" }], callout: { k: "k", title: "t" }, scale: "Two layers", label: "An invented example" }),
    giants: V.giants({ kicker: "k", rows: [{ w: "Before", line: "l", tag: "t", tone: true }] }),
    counters: V.counters([{ fig: "1,037,081", what: "order lines" }], { label: LABEL }),
    fullbleed: V.fullbleed({ eyebrow: "e", title: "t", quiet: "q", lead: { title: "L", sub: "s", href: "#", go: "Show me ↓" }, cards: [{ title: "A", sub: "a", href: "/start" }] }),
    blueprint: V.blueprint({ cols: 6, rows: 4, inner: "<p>in</p>", block: { Project: "p", Sheet: "1 of 2" }, divider: "Sheet 2" }),
    worklist: V.worklist({ head: ["No.", "Calls", "Status"], rows: [{ title: "A", text: "7,671 called", flag: { text: "Landed", kind: "hit" } }], label: LABEL }),
    dashboard: V.dashboard({ id: "d", url: "u", tabs: ["Overview"], kpis: [{ k: "Orders", value: "39,516", from: 0, spark: [1, 2, 3] }],
      chart: { title: "c", views: [{ name: "One", svg: "<svg></svg>", legend: [{ style: "line", t: "x" }] }, { name: "Two", svg: "<svg></svg>", legend: [] }] },
      table: { head: ["Month", "Called"], rows: [["Sep", "144,190"]] }, label: LABEL }),
    terminal: V.terminal({ bar: ["a", "b", "done"], about: "x", title: "T", body: "b", cmd: "c", list: { k: "l", items: [{ t: "a", s: "b" }] }, log: { k: "run.log", lines: [{ t: "called 7,671" }, { t: "wrote data/x.json" }] }, status: ["DONE", "x"], label: LABEL }),
    closeCard: V.closeCard({ eyebrow: "e", title: "Write it down", button: { label: "See my numbers", href: "/start" }, ghost: { label: "g", href: "/verify" }, note: "n" }),
    promptCard: V.promptCard({ prompt: "Start from the file you already have", button: { label: "See my numbers", href: "/start" } }),
    dock: V.dock({ label: "See my numbers", href: "/start" }),
  };
  for (const [name, h] of Object.entries(cases)) {
    assert.equal(typeof h, "string", name);
    assert.doesNotMatch(h, /style="[^"]*(opacity:\s*0|display:\s*none|visibility:\s*hidden)/, `${name}: nothing hides itself in the markup`);
  }
  assert.equal(count(cases.meters, /<article class="mcard/g), 2);
  assert.match(cases.meters, /class="mcard mcard-lead night"/, "the lead card in ink");
  assert.match(cases.meters, /g-mark g-hit/); assert.match(cases.meters, /g-mark g-miss/, "a miss is drawn, hollow");
  assert.equal(count(cases.isoStack, /<g class="iso-slab/g), 2); assert.match(cases.isoStack, /iso-tile iso-lead/); assert.match(cases.isoStack, /class="callout"/);
  assert.match(cases.fullbleed, /<section class="fullbleed">/); assert.match(cases.fullbleed, /<svg class="waves/);
  assert.match(cases.fullbleed, /<span class="bc-go-t">Show me<\/span> <span class="arrow" aria-hidden="true">↓<\/span>/, "the arrow stays when the words fold away");
  assert.equal(count(cases.blueprint, /<i class="bp-x /g), 4, "four registration crosshairs");
  assert.match(cases.blueprint, /<div class="bp-top" aria-hidden="true">(<span>\d<\/span>){6}<\/div>/);
  assert.match(cases.blueprint, /<div class="bp-side" aria-hidden="true">(<span>[A-D]<\/span>){4}<\/div>/);
  assert.match(cases.blueprint, /<dl class="titleblock">/);
  assert.match(cases.dashboard, /data-seg-view="0" data-v-play>/, "the first view is the still frame");
  assert.match(cases.dashboard, /data-seg-view="1" hidden/, "the second waits for the reader's toggle");
  assert.match(cases.dashboard, /data-seg="0" aria-pressed="true"/);
  assert.match(cases.terminal, /called 7,671[\s\S]*wrote data\/x\.json/, "the log is printed in full in the still frame");
  assert.match(cases.promptCard, /data-type data-v-play>Start from the file you already have<\/span>/, "the typed line is whole in the HTML");
  assert.match(cases.dock, /^<a class="dock" href="\/start" data-dock data-cta="dock" hidden>/, "the dock repeats a button already on the page, so it waits for the script");
  assert.match(V.chip("graded."), /class="chip-ink wipe" data-v-play/);
  assert.match(V.btnSplit({ label: "See my numbers", href: "/start" }), /class="btn btn-split" href="\/start"/);
  assert.match(V.eyebrowRule("a · b"), /^<p class="eyebrow-rule"><span>a · b<\/span><\/p>$/);
});

test("the drawings: glyphs, waves, sparklines, gauges and charts", () => {
  for (const g of V.GLYPHS) assert.match(V.glyph(g), /^<svg class="glyph" viewBox="0 0 (24 24|64 64)" aria-hidden="true">/, g);
  assert.throws(() => V.glyph("mascot"), /no glyph called mascot/);
  assert.equal(V.wavesSVG({ seed: 5 }), V.wavesSVG({ seed: 5 }), "a seed draws the same field");
  assert.notEqual(V.wavesSVG({ seed: 5 }), V.wavesSVG({ seed: 6 }));
  assert.match(V.sparkSVG([1, 3, 2]), /class="spark-line draw" pathLength="1"/);
  assert.throws(() => V.sparkSVG([1]), /two values/);
  const miss = V.gaugeSVG({ min: -20, max: 20, step: 2.5, major: 10, zone: [-10, 10], value: 25 });
  assert.match(miss, /g-mark g-miss/); assert.match(miss, /▸/, "a value past the scale is pinned to its end and says so");
  const ch = V.lineChartSVG({ series: [{ values: [0, 5, 10], style: "line", end: "10 measured" }, { values: [0, 6, 9], style: "dash" }], xTicks: [{ i: 0, t: "wk 0" }] });
  assert.match(ch, /lc-s-line draw/); assert.match(ch, /lc-s-dash fade/, "a dashed call keeps its dashes: it fades in");
  assert.match(ch, /text-anchor="end">10<\/text>/, "round gridlines, labelled on the left");
  assert.match(V.lineChart({ series: [{ values: [1, 2] }] }), /^<div class="chart-wide">[\s\S]*<div class="chart-narrow">/);
});

test("a piece that shows figures refuses to draw them without its label", () => {
  assert.throws(() => V.meters({ items: [{ k: "a", value: "+2.5%", note: "n" }] }), /needs the label/);
  assert.throws(() => V.counters([{ fig: "600", what: "months" }]), /needs the label/);
  assert.throws(() => V.worklist({ head: ["a", "b", "c"], rows: [{ title: "A", text: "7,671", flag: { text: "x" } }] }), /needs the label/);
  assert.throws(() => V.terminal({ bar: ["a"], list: { k: "l", items: [] }, log: { k: "l", lines: [{ t: "7,671" }] }, status: ["a", "b"] }), /needs the label/);
  assert.throws(() => V.isoStack({ layers: [{ label: "L1" }], tiles: [] }), /needs the label/);
  assert.doesNotThrow(() => V.isoStack({ layers: [{ label: "Base" }], tiles: [{ label: "Sales" }] }), "no figure, no label needed");
});

test("the motion: the script alone sets .v-motion, and not for a visitor who asked for less", () => {
  assert.doesNotMatch(js, /^\s*(import|export)\b|require\(/m, "no dependencies, no module system: one classic script");
  const run = (reduce, io = true) => {
    const classes = new Set();
    const ctx = {
      document: { documentElement: { classList: { add: (c) => classes.add(c) } }, querySelectorAll: () => [], querySelector: () => null, addEventListener() {} },
      matchMedia: () => ({ matches: reduce }), addEventListener() {}, innerHeight: 900, performance: { now: () => 0 }, requestAnimationFrame() {}, setTimeout() {}, navigator: {},
    };
    if (io) ctx.IntersectionObserver = class { observe() {} unobserve() {} };
    vm.runInNewContext(js, { ...ctx, window: ctx });
    return [...classes].sort().join(" ");
  };
  assert.equal(run(false), "v-js v-motion", "motion when it is welcome");
  assert.equal(run(true), "v-js", "asked for less motion: the still frames and the controls, nothing more");
  assert.equal(run(false, false), "v-js", "no IntersectionObserver: nothing armed, nothing played");
  // the sequence never goes live without motion; its steps still work
  const reel = js.slice(js.indexOf("/* -- the hero sequence"), js.indexOf("/* -- the dashboard"));
  assert.ok(reel.indexOf("if (!motion) return;") > 0 && reel.indexOf("if (!motion) return;") < reel.indexOf('reel.classList.add("is-live")'), "no cycling under reduced motion");
  assert.ok(reel.indexOf('steps.forEach(function (b, i) {') < reel.indexOf("if (!motion) return;"), "the steps work for everyone");
  assert.match(reel, /threshold: 0\.3/); assert.match(reel, /visibilitychange/, "it pauses off screen and in a hidden tab");
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\*, \*::before, \*::after \{ animation: none !important; transition: none !important; \}/);
  // the panel eases to each screen's height, never held at the tallest (the run-through of 2026-11-30)
  assert.doesNotMatch(reel, /--reel-h|holdPanel/);
});

test("a figure counts as one: both ends of a range rise together and land on what the page prints", () => {
  // the function the script counts with, run as it is in the browser
  const figureAt = vm.runInNewContext(js.slice(js.indexOf("var NUMS"), js.indexOf("function countTo")) + "; figureAt");
  assert.equal(figureAt("+$903–1,200", 0, 0), "+$0–0", "both ends start together");
  assert.equal(figureAt("+$903–1,200", 0, 0.5), "+$452–600", "and are the same share of the way at every instant");
  assert.equal(figureAt("+$903–1,200", 0, 1), "+$903–1,200");
  assert.equal(figureAt("13.9%", 0, 1), "13.9%", "decimals kept");
  assert.equal(figureAt("£318,525", 494622, 0), "£494,622", "from where the figure starts");
});

// The v3 section of the stylesheet, rule by rule (comments and keyframes out)
const v3 = css.slice(css.indexOf("/* ═══ v3:")).replace(/\/\*[\s\S]*?\*\//g, "");
const rules = [...v3.replace(/@keyframes[^{]+\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, "").matchAll(/([^{}@]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({ sel: sel.trim(), body }));
const SCRIPT_STATE = /\.v-motion|\.armed|\.v-play|\.is-live|\.is-build|\.is-point|\.is-pointing|\.is-sizing|\.is-away|\.is-out|\.is-paused|:not\(\.is-ready\)|:not\(\.v-js\)/;

test("in the stylesheet, only a state the script sets can move or hide a piece", () => {
  assert.ok(rules.length > 200, `rules read: ${rules.length}`);
  for (const { sel, body } of rules) {
    if (/(^|[;\s])animation(-name)?:\s*(?!none)/.test(body)) assert.match(sel, SCRIPT_STATE, `"${sel}" animates without a script state`);
    if (/opacity:\s*0(?![.\d])|visibility:\s*hidden|stroke-dashoffset:\s*1\b|scaleX\(0\)/.test(body)) {
      // what the script has not reached, or an alternate that is not the one shown (a screen, a word), or [hidden]
      assert.match(sel, new RegExp(`${SCRIPT_STATE.source}|:not\\(\\.is-on\\)|\\[hidden\\]`), `"${sel}" hides content without a script state`);
    }
  }
});

test("nothing in /assets/hubricon.css adds a colour outside its tokens", () => {
  // the palette BRAND.md names, day and night: nothing else may appear
  const BRAND = ["#f8f7f3", "#f0eee8", "#ffffff", "#0a0e17", "#3b4250", "#636b7a", "#9aa1ae", "#e6e3db", "#d3cfc4", "#0b5fff",
    "#070a11", "#0d121c", "#f3f5f9", "#a8b0bf", "#7c8596", "#4f5768", "#1d2431", "#5b94ff", "#2c3443"];
  const rgb = (lit) => {
    let m = lit.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (m) { const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1]; return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(","); }
    m = lit.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i);
    if (m) return [m[1], m[2], m[3]].map(Number).join(",");
    throw new Error(`a colour this test cannot read: ${lit} (write it as hex or rgb, from a token)`);
  };
  const allowed = new Set(BRAND.map(rgb));
  // print is paper, not the screen: its own black and greys are out of scope; masks' data URIs draw no colour
  let s = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/url\("data:[^"]*"\)/g, "url()");
  s = s.replace(/@media print\s*\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, "");
  const literals = [...s.matchAll(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/gi)].map((m) => m[0]);
  assert.ok(literals.length > 30, `colours read: ${literals.length}`);
  // the two marks' colours (the founder, 2026-11-30: "you can add colors if they make sense"), each written
  // once, as its token, and nowhere else
  const MARKS = { "--hit": "#1a7f37", "--miss": "#c62828" };
  for (const [token, hex] of Object.entries(MARKS)) {
    assert.equal([...s.matchAll(new RegExp(hex, "gi"))].length, 1, `${hex} is written once`);
    assert.match(s, new RegExp(`:root \\{[^}]*${token}: ${hex};`), `${hex} is the ${token} token, on :root`);
  }
  for (const lit of literals) assert.ok(allowed.has(rgb(lit)) || Object.values(MARKS).includes(lit.toLowerCase()), `${lit} is not a token's colour`);
  // and no colour by name: currentColor and transparent are not colours
  const named = s.replace(/currentColor|transparent/gi, "").match(/:\s*[^;{}]*\b(white|black|red|green|yellow|orange|purple|gray|grey|navy|teal|silver|pink|violet|indigo)\b/gi);
  assert.equal(named, null, `colours by name: ${named}`);
});

test("green and red sit on a landed or missed mark and nowhere else; money stays blue", () => {
  const s = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const uses = [...s.matchAll(/([^{}]+)\{([^{}]*var\(--(?:hit|miss)\)[^{}]*)\}/g)].map(([, sel, body]) => ({ sel: sel.trim(), body }));
  // the reel's and the Record's ✓ and ✗, a call card's mark, and /start's done step (the card saved)
  const MARK = /^(\.verdict\.hit i|\.verdict\.miss i|\.rs-lines td \.glyph\.mark-hit|\.rs-lines td \.glyph\.mark-miss|\.pw-tick|\.pw-rail li\.done \.n)$/;
  assert.ok(uses.length >= 5, `rules read: ${uses.length}`);
  for (const { sel } of uses) assert.match(sel, MARK, `"${sel}" uses a mark's colour, and is not a mark`);
  for (const { sel, body } of uses) {
    if (/var\(--hit\)/.test(body)) assert.doesNotMatch(sel, /miss/, `${sel}: green is for a call that landed`);
    if (/var\(--miss\)/.test(body)) assert.doesNotMatch(sel, /hit|done|pw-tick/, `${sel}: red is for a call that missed`);
  }
  // money is never green or red
  assert.doesNotMatch(s, /\.money[^{}]*\{[^}]*var\(--(?:hit|miss)\)/);
});

test("the lab shows every piece, is current, and is never deployed or indexed", () => {
  const html = read(LAB);
  assert.equal(build(html, labBlocks(), { name: LAB }), html, "lab/visuals.html is out of date: run node scripts/visuals-lab.mjs");
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(read(".vercelignore"), /^\/lab$/m, "lab/ is never deployed");
  assert.ok(!PAGES.some((p) => p.file.startsWith("lab/")), "the lab is not in the sitemap's pages");
  assert.equal(count(html, /<script defer src="\/assets\/visuals\.js"><\/script>/g), 1, "the runtime, loaded once");
  assert.match(html, /<link rel="stylesheet" href="\/assets\/hubricon\.css">/);
  const style = (html.match(/<style>([\s\S]*?)<\/style>/) || [, ""])[1];
  assert.doesNotMatch(style.replace(/\/\*[\s\S]*?\*\//g, ""), /#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i, "the lab keeps layout only; colours are the tokens'");
  for (const piece of ["reel", "rotor", "prompt-card", "chips", "meters", "gauge", "brackets", "iso", "giants", "fullbleed", "blueprint", "titleblock", "worklist", "dashboard", "segmented", "terminal", "counters", "closecard", "dock", "eyebrow-rule", "chip-ink", "btn-split", "callout", "stepper", "gtile", "flag", "waves", "spark"]) {
    assert.match(html, new RegExp(`class="${piece}[" ]|class="[^"]* ${piece}[" ]`), `the lab shows .${piece}`);
  }
  // every label in the lab says what its figure is (scripts/says-what-it-is.test.mjs's kinds)
  const labels = [...html.matchAll(/<span class="label label-box">([^<]*)<\/span>/g)].map((m) => m[1]);
  assert.ok(labels.length >= 6, `labels: ${labels.length}`);
  for (const l of labels) assert.match(l, /^(Modeled from public data|Simulated|An invented example)$/, l);
  assert.doesNotMatch(html, /not a client|not a result|no clients/i, "it says what each thing is, never what it isn't");
});
