// The visual system's gallery, lab/visuals.html: every piece of scripts/visuals.mjs, baked as its
// still frame between <!-- build:NAME --> markers by the same build() the site uses.
//
//   node scripts/visuals-lab.mjs           rewrite lab/visuals.html
//   node scripts/visuals-lab.mjs --check   exit 1 if it is out of date (scripts/visuals.test.mjs runs this)
//
// The gallery is never deployed (.vercelignore: lab) and asks not to be indexed. Its sample content
// is honest as it stands: figures come from the public store study (data/store-study.json, Online
// Retail II, UCI, CC BY 4.0), the price from data/offer.json, and everything else is neutral sample
// content labelled "An invented example", because what Hubricon sells is being decided in parallel.
import { readFileSync, writeFileSync } from "node:fs";
import * as V from "./visuals.mjs";
import { build } from "./build-pages.mjs";
import { siteBlocks, CALL } from "./site-blocks.mjs";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const json = (p) => JSON.parse(read(p));

export const LAB = "lab/visuals.html";
const PUBLIC = "Modeled from public data";
const INVENTED = "An invented example";
const TOL = 0.10;                                       // the home page's line: a call landed within 10% of it
const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const n = (v) => Math.round(v).toLocaleString("en-US");
const gbp = (v) => `£${n(v)}`;
const sign = (g) => (g > 0 ? "+" : g < 0 ? "−" : "");
// measured over called, rounded down to a tenth of a percent, the way the home page and /case-study say it
const gapPct = (called, measured) => Math.floor(Math.abs(measured / called - 1) * 1000) / 10 * Math.sign(measured / called - 1);
const gap = (called, measured) => { const g = gapPct(called, measured); return `${sign(g)}${Math.abs(g).toFixed(1)}%`; };
const hit = (called, measured) => Math.abs(measured / called - 1) <= TOL;
const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const word = (k) => WORDS[k] ?? String(k);
const monthOf = (ym) => MON[Number(ym.slice(5, 7)) - 1];

export function labBlocks() {
  const ss = json("data/store-study.json"), offer = json("data/offer.json");
  const c = ss.customers, d = ss.demand, q = d.quarter, sl = ss.slipping, st = ss.store;
  const weeks = Math.floor(c.holdout_weeks);
  const src = { text: `${ss.source.name} · UCI · ${ss.source.licence}`, href: "/case-study" };

  // the five calls, as the home page's mock lists them
  const calls = [
    { what: "Repeat orders", short: "Repeat orders", sub: `all customers · ${weeks} weeks`, called: c.called, measured: c.measured },
    ...d.calls.map((x) => ({ what: `${monthOf(x.month)} units`, short: monthOf(x.month).slice(0, 3), sub: `top ${d.top_n} · called ${monthOf(x.called_on).slice(0, 3)} ${Number(x.called_on.slice(8))}`, called: x.called, measured: x.measured })),
  ];
  const total = { what: `${monthOf(d.calls[0].month).slice(0, 3)}–${monthOf(d.calls.at(-1).month).slice(0, 3)} units`, short: "Summed", sub: "three months, summed", called: q.called, measured: q.measured };
  const all = [...calls, total];
  const hits = all.filter((r) => hit(r.called, r.measured)).length, misses = all.length - hits;
  const row = (r) => ({ what: r.what, sub: r.sub, a: n(r.called), b: n(r.measured), mark: hit(r.called, r.measured) ? "hit" : "miss", gap: gap(r.called, r.measured) });
  const verdictHtml = (r) => (hit(r.called, r.measured)
    ? `<span class="verdict hit"><i aria-hidden="true">✓</i>${gap(r.called, r.measured)}</span>`
    : `<span class="verdict miss"><i aria-hidden="true">✗</i>${gap(r.called, r.measured)}</span>`);
  const histUnits = d.history.map((h) => h.units);
  const cameBackSpend = sl.named_spend_year_before - sl.lost_spend_year_before;
  // the script's own print lines (engine/scripts/store_case_study.py), from the file it wrote
  const runLog = [
    { p: "›", t: `store: £${n(st.sales_2010)} in 2010, ${n(st.customers)} customers, ${n(st.products)} products` },
    { p: hit(c.called, c.measured) ? "✓" : "✗", tone: hit(c.called, c.measured) ? "ok" : "miss", t: `customers: cut ${c.cut}, ${c.holdout_weeks} weeks; called ${n(c.called)}, measured ${n(c.measured)}` },
    ...d.calls.map((x) => ({ p: hit(x.called, x.measured) ? "✓" : "✗", tone: hit(x.called, x.measured) ? "ok" : "miss", t: `demand ${x.month}: called ${n(x.called)}, measured ${n(x.measured)}; inside band ${x.inside_band}/${x.products}` })),
    { p: hit(q.called, q.measured) ? "✓" : "✗", tone: hit(q.called, q.measured) ? "ok" : "miss", t: `quarter: called ${n(q.called)}, measured ${n(q.measured)}` },
    { p: "›", tone: "quiet", t: "wrote data/store-study.json" },
  ];

  /* 01 · the hero sequence, four screens of the store study, and the headline word bound to it */
  const reel = V.reel({
    id: "reel-lab", label: PUBLIC, source: src, fig: "Fig. 01",
    screens: [
      { kind: "table", step: "Called vs measured", url: "hubricon.com/case-study", head: ["The call", "Called before", "Measured after", "Landed?"],
        rows: calls.map(row), total: row(total), legend: `✓ within ${Math.round(TOL * 100)}% of the call · ✗ missed by more`,
        caption: [`${word(hits)[0].toUpperCase()}${word(hits).slice(1)} of ${word(all.length)} calls landed within ${Math.round(TOL * 100)}%.`, `The ${word(misses)} misses stay on the record.`] },
      { kind: "flow", step: "Read, called, graded", url: "hubricon.com/case-study#demand", cols: ["Read", "Called", "Graded"],
        source: { glyph: "receipt", title: `${n(st.order_lines)} order lines`, sub: "one store's orders, read up to each cut" },
        targets: [
          { title: "Repeat orders", sub: `${n(c.called)} called · ${n(c.measured)} measured`, chip: `${weeks} weeks`, flag: { text: gap(c.called, c.measured), kind: hit(c.called, c.measured) ? "hit" : "miss" }, spark: c.path.measured },
          { title: "Best-seller units", sub: `${n(q.called)} called · ${n(q.measured)} measured`, chip: "Sep–Nov", flag: { text: gap(q.called, q.measured), kind: hit(q.called, q.measured) ? "hit" : "miss" }, spark: histUnits },
          { title: "Slipping regulars", sub: `${n(sl.named)} named · ${n(sl.named_did_not)} never came back`, chip: "at the cut" },
        ],
        caption: ["Read from the orders before each cut.", "Graded on the orders after it."] },
      { kind: "ledger", step: "Slipping regulars", url: "hubricon.com/case-study#slipping", head: ["Line", "Effect"],
        figure: { value: gbp(sl.lost_spend_year_before), from: sl.named_spend_year_before, money: true, k: `The year-before spend of the ${n(sl.named_did_not)}` },
        lines: [
          { glyph: "users", what: "Regulars named as slipping", eff: n(sl.named) },
          { glyph: "receipt", what: "Their spend the year before", eff: gbp(sl.named_spend_year_before), money: true },
          { glyph: "check", what: `${n(sl.named_came_back)} came back anyway`, eff: `−${gbp(cameBackSpend)}`, money: true },
        ],
        total: { what: `${n(sl.named_did_not)} never ordered again`, value: gbp(sl.lost_spend_year_before), money: true },
        caption: [`The engine named ${n(sl.named)} regulars as slipping.`, `${n(sl.named_did_not)} never ordered again.`] },
      { kind: "log", step: "The run itself", url: "hubricon.com/case-study#method",
        loading: { title: `Reading ${ss.source.name}`, done: "✓ read", steps: [`${n(st.order_lines)} order lines`, `${n(st.customers)} customers`, `${st.countries} countries`] },
        cmd: "uv run python scripts/store_case_study.py", lines: runLog,
        caption: ["Public data, the engine's own script.", "Every figure here is in the file it wrote."] },
    ],
  });
  const rotor = V.rotor(["repeat orders.", "best sellers.", "slipping regulars.", "the run itself."], { for: "reel-lab" });
  const prompt = V.promptCard({ prompt: "Start from the file you already have", button: { label: CALL.label, href: CALL.href, cta: "lab-hero" }, ghost: { label: "See the pieces ↓", href: "#v-meters" } });

  /* 02 · name chips: neutral sample */
  const chips = V.chips(["Sales records", "Invoices", "Bank statements", "Payroll", "Stock counts", "Ad spend"], { more: "+ yours" });

  /* 03 · stat cards with gauges: the five calls' gaps on one ruler */
  const pct = (v) => (v === 0 ? "0" : `${v > 0 ? "+" : "−"}${Math.abs(v)}%`);
  const card = (r, extra = {}) => {
    const g = gapPct(r.called, r.measured);
    return { k: r.what, value: gap(r.called, r.measured), from: 0, dir: g >= 0 ? "up" : "down", note: extra.note,
      gauge: { min: -20, max: 20, step: 2.5, major: 10, zone: [-TOL * 100, TOL * 100], value: g, fmt: pct, title: `Measured ${Math.abs(g).toFixed(1)}% ${g >= 0 ? "above" : "below"} the call` }, lead: extra.lead };
  };
  const meters = V.meters({
    head: ["Measured over called, on one ruler", `${ss.source.name} · 2011`],
    items: [card(calls[0], { note: `repeat orders, ${weeks} weeks` }), card(calls[1], { note: `September units, top ${d.top_n}` }), card(calls[2], { note: `October units, top ${d.top_n}` }), card(total, { note: "the three months, summed", lead: true })],
    foot: `The shaded band is ${Math.round(TOL * 100)}% either side of the call. A filled marker landed in it; a hollow one missed.`,
    label: PUBLIC,
  });

  /* 04 · the layer stack: neutral sample */
  const iso = V.isoStack({
    layers: [{ label: "Your own records" }, { label: "Read and joined" }, { label: "The engine's models" }, { label: "Each call written down", strong: true }, { label: "Graded on what happened" }],
    tiles: [{ label: "Sales", glyph: "receipt" }, { label: "Invoices", glyph: "file" }, { label: "Bank", glyph: "card" }, { label: "Payroll", glyph: "users" }, { label: "Stock", glyph: "box" }, { label: "Ads", glyph: "ad" }, { label: "Bookings", glyph: "calendar" }],
    callout: { k: "All read by", title: "The Hubricon engine", sub: "one model of the business, every call written down" },
    notes: { k: "Up next · slots in", items: ["Supplier dates", "Price changes"] },
    scale: "Five layers · record to call", label: INVENTED,
  });

  /* 05 · giant rows: how the record works (the mechanism, true today) */
  const giants = V.giants({ kicker: "The record", rows: [
    { w: "Before", line: "you act, the call is written down with its dollars.", tag: "Sealed", tone: true },
    { w: "After", line: "your own later numbers grade it. Misses stay.", tag: "Measured", tone: true },
    { w: "Anyone", html: 'you show it to can check it\'s unedited, at <a href="/verify">hubricon.com/verify</a>.', tag: "Checkable" },
  ] });

  /* 06 · the full-bleed band: neutral sample routes */
  const band = V.fullbleed({ id: "v-band", eyebrow: "Where you start", title: "Start from what you already keep.", quiet: "Any of these works.",
    lead: { glyph: "chart", title: "See a worked example", flag: "Public data", sub: "One real store's orders, every call and every miss.", go: "Show me ↓", href: "#v-dashboard" },
    cards: [
      { glyph: "receipt", title: "Sales records", sub: "What sold, when, and for how much.", href: CALL.href },
      { glyph: "box", title: "Costs", sub: "What each thing costs you to make or buy.", href: CALL.href },
      { glyph: "clock", title: "Time", sub: "Hours booked, hours billed.", href: CALL.href },
    ] });

  /* 07 · the blueprint sheet: the repeat-order call, week by week, and the five calls as a worklist */
  const pathOpts = (w, h) => ({ w, h, title: "Repeat orders, called and measured, week by week",
    series: [{ values: c.path.called, style: "dash", end: `${n(c.called)} called`, endDy: 14 }, { values: c.path.measured, style: "line", end: `${n(c.measured)} measured`, endDy: -6 }],
    xTicks: [0, 5, 10, 15, 20, 25].map((i) => ({ i, t: `wk ${i}` })), yFmt: (v) => n(v) });
  const pathNarrow = { series: [{ values: c.path.called, style: "dash", end: n(c.called), endDy: 14 }, { values: c.path.measured, style: "line", end: n(c.measured), endDy: -6 }],
    xTicks: [0, 9, 18, 27].map((i) => ({ i, t: `wk ${i}` })) };
  const pathChart = V.lineChart(pathOpts(640, 250), pathNarrow);
  const consoleHtml = `<div class="console night"><p class="console-h">${V.gtile("mark", { tone: "ink", size: "s" })}<b>Hubricon engine</b><span>store study</span>${V.flag("done", { kind: "live" })}</p>
<ol>
  <li style="--i:0"><span>cut</span><span>${c.cut} · ${n(c.customers_at_cut)} customers</span></li>
  <li style="--i:1"><span>fit</span><span>the engine's own calibration, its rule for the cut</span></li>
  <li style="--i:2" class="c-ok"><span>✓ called</span><span>${n(c.called)} repeat orders · measured ${n(c.measured)} · ${gap(c.called, c.measured)}</span></li>
</ol></div>`;
  const app = V.appFrame({ url: "hubricon.com/case-study#customers", tabs: ["Week by week", "Customers", "Slipping"], status: `${c.holdout_weeks} weeks`,
    marks: ["wk 0", "5", "10", "15", "20", "25"], body: `<div data-v-play>${pathChart}${consoleHtml}</div>` });
  const worklist = V.worklist({ head: ["No.", "The calls", "Status"], active: 0, label: PUBLIC,
    rows: all.map((r) => ({ title: r.what, short: r.short, text: `${n(r.called)} called · ${n(r.measured)} measured · ${gap(r.called, r.measured)}`, flag: hit(r.called, r.measured) ? { text: "Landed", kind: "hit" } : { text: "Missed", kind: "miss" } })) });
  const blueprint = V.blueprint({ cols: 6, rows: 4, divider: "Sheet 2 · The dashboard",
    block: { Project: "Store study", "Fig.": "03 · Repeat orders", Data: ss.source.name, Sheet: "1 of 2" },
    inner: `
    ${V.eyebrowRule("Sheet 1 · The repeat-order call")}
    <h2 class="lab-h">Called in June, ${V.chip("graded by December.")}</h2>
    <p class="lede lab-lede">The engine's call for ${n(c.customers_at_cut)} customers, drawn week by week against what they did.</p>
    <p class="lab-cta">${V.btnSplit({ label: CALL.label, href: CALL.href, cta: "lab-blueprint" })}</p>
    <div class="bp-grid"><div>${app}</div>${worklist}</div>` });

  /* 08 · the dashboard, with the reader's own toggle */
  const monthTicks = (every) => d.history.map((h, i) => ({ i, t: `${monthOf(h.month).slice(0, 3)} ${h.month.slice(2, 4)}` })).filter((_, i) => i % every === 0);
  const unitsChart = V.lineChart({ w: 1100, h: 300, title: `Units a month, the ${d.top_n} best sellers`, series: [{ values: histUnits, style: "line", end: n(histUnits.at(-1)), endDy: 4 }],
    xTicks: monthTicks(3), shade: { from: histUnits.length - 3, to: histUnits.length - 1, label: "Called" }, yFmt: (v) => `${Math.round(v / 1000)}k` },
  { xTicks: monthTicks(8) });
  const dashPath = V.lineChart(pathOpts(1100, 300), pathNarrow);
  const dashboard = V.dashboard({ id: "v-dash", url: "hubricon.com/case-study · the store", tabs: ["Overview", "Customers", "Best sellers"], status: "Dec 2009 – Dec 2011",
    kpis: [
      { k: "Order lines", value: n(st.order_lines), from: 0, delta: `${st.countries} countries` },
      { k: "Repeat orders", value: n(c.measured), from: 0, delta: `${gap(c.called, c.measured)} on the call`, spark: c.path.measured },
      { k: `Units, ${monthOf(d.history.at(-1).month).slice(0, 3)}`, value: n(histUnits.at(-1)), from: 0, delta: `top ${d.top_n}`, spark: histUnits },
      { k: "Named slipping", value: n(sl.named), from: 0, delta: `${n(sl.named_did_not)} never came back` },
    ],
    chart: { title: "Called and measured", views: [
      { name: "Repeat orders", svg: dashPath, legend: [{ style: "line", t: "Measured" }, { style: "dash", t: "Called" }] },
      { name: "Units a month", svg: unitsChart, legend: [{ style: "line", t: `Units, top ${d.top_n}` }, { style: "shade", t: "Months called" }] },
    ] },
    table: { head: ["Month", "Called", "Measured", "Inside its band", "Gap"], rows: d.calls.map((x) => [`${monthOf(x.month)} ${x.month.slice(0, 4)}`, n(x.called), n(x.measured), `${x.inside_band} of ${x.products}`, { html: verdictHtml(x) }]) },
    label: PUBLIC, source: src });

  /* 09 · the terminal: the store study's own run */
  const terminal = V.terminal({ bar: ["hubricon-engine", "store study", "done"], about: "engine/scripts/store_case_study.py",
    title: "Called before. Measured after.",
    body: "Given a real online retailer's order history, the engine calls what comes next; the store's own later orders measure every call.",
    cmd: "cd engine && uv run --with openpyxl python scripts/store_case_study.py", link: { label: "Read the case study", href: "/case-study" },
    list: { k: "what-it-calls", items: [
      { t: "Repeat customers", s: "models/clv.py, fit on the first three quarters; the last quarter's repeat orders called, then counted." },
      { t: "Slipping customers", s: "Regulars the model expected to order less than once more, named at the cut; then who came back." },
      { t: "Peak demand", s: `models/forecast.py at each month-end, August to October 2011: next month's units for the ${d.top_n} best sellers.` },
    ] },
    log: { k: "run.log", n: `${runLog.length} lines`, lines: runLog }, status: ["DONE", "data/store-study.json"], label: PUBLIC });

  /* 10 · counters, from the store study */
  const worst = d.calls.reduce((w, x) => (Math.abs(x.measured / x.called - 1) > Math.abs(w.measured / w.called - 1) ? x : w));
  const counters = V.counters([
    { fig: n(st.order_lines), what: "order lines from one real store" },
    { fig: n(c.customers_at_cut), what: `customers' repeat orders, called ${weeks} weeks ahead` },
    { fig: n(d.top_n * d.calls.length), what: "best-seller months called ahead" },
    { fig: gap(worst.called, worst.measured).slice(1), what: "its worst monthly miss, shown" },
  ], { label: PUBLIC });

  /* 11 · the close, and the dock */
  const fee = `$${n(offer.monthly_fee_usd)}`;
  const close = V.closeCard({ eyebrow: "The Profit Record", title: `Write the number down ${V.chip("first.")}`, sub: "Every move, with its dollars, before it goes live.",
    button: { label: CALL.label, href: CALL.href, cta: "lab-close" }, ghost: { label: "Check a Record", href: "/verify" }, note: `${fee} a month. Pay on the page. Cancel any time, online.` });
  const dock = V.dock({ label: CALL.label, href: CALL.href });

  /* 12 · the small parts */
  const glyphs = `<div class="lab-glyphs">${V.GLYPHS.map((g) => `<figure>${V.gtile(g, { tone: "paper", size: "m" })}<figcaption>${g}</figcaption></figure>`).join("")}</div>`;
  const tones = `<p class="lab-row">${V.gtile("seal", { tone: "ink", size: "l" })}${V.gtile("seal", { tone: "paper", size: "l" })}${V.gtile("seal", { tone: "line", size: "l" })}${V.gtile("chart", { tone: "ink", size: "m" })}${V.gtile("chart", { tone: "paper", size: "s" })}</p>`;
  const flags = `<p class="lab-row">${V.flag("New", { kind: "new" })}${V.flag("Live", { kind: "live" })}${V.flag("Landed", { kind: "hit" })}${V.flag("Missed", { kind: "miss" })}${V.flag("Queued", { kind: "quiet" })}</p>`;
  const parts = `
<div class="lab-parts">
  <div class="lab-part"><p class="lab-k">glyph() · gtile()</p>${glyphs}${tones}</div>
  <div class="lab-part"><p class="lab-k">flag() · stepper() · btnSplit()</p>${flags}${V.stepper(["Read", "Call", "Seal", "Grade"], { active: 1 })}<p class="lab-row">${V.btnSplit({ label: CALL.label, href: CALL.href, cta: "lab-parts" })}</p></div>
  <div class="lab-part"><p class="lab-k">eyebrowRule() · chip()</p>${V.eyebrowRule("hubricon.com/case-study · 2009–2011")}<p class="lab-chips"><span class="lab-serif">An ink chip for ${V.chip("any word")}, the blue for ${V.chip("money", { money: true })}.</span></p></div>
  <div class="lab-part"><p class="lab-k">callout() · brackets() · sparkSVG() · gaugeSVG()</p>${V.callout({ k: "Read by", title: "The Hubricon engine", sub: INVENTED })}
    <div class="lab-spark">${V.brackets(`<div class="lab-box">${V.sparkSVG(c.path.measured, { w: 240, h: 48 })}<p class="mono">Repeat orders, measured, ${weeks} weeks · ${PUBLIC}</p>${V.gaugeSVG({ min: -20, max: 20, step: 2.5, major: 10, zone: [-10, 10], value: gapPct(c.called, c.measured), fmt: pct, title: "Repeat orders: measured over called" })}</div>`)}</div></div>
  <div class="lab-part lab-wave"><p class="lab-k">wavesSVG()</p><div class="lab-wavebox">${V.wavesSVG({ w: 720, h: 260, bands: 7, seed: 3 })}</div></div>
</div>`;

  return {
    blocks: { ...pick(siteBlocks(), ["nav", "foot"]), "v-reel": reel, "v-rotor": rotor, "v-prompt": prompt, "v-chips": chips, "v-meters": meters, "v-iso": iso,
      "v-giants": giants, "v-band": band, "v-blueprint": blueprint, "v-dashboard": dashboard, "v-terminal": terminal, "v-counters": counters,
      "v-close": close, "v-dock": dock, "v-parts": parts },
    fill: {},
  };
}
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));

if (import.meta.url === `file://${process.argv[1]}`) {
  const before = read(LAB);
  const after = build(before, labBlocks(), { name: LAB });
  if (process.argv.includes("--check")) {
    if (before !== after) { console.error(`${LAB} is out of date: run node scripts/visuals-lab.mjs`); process.exit(1); }
    console.log(`${LAB} is current`);
  } else {
    writeFileSync(new URL(LAB, root), after);
    console.log(`${LAB} ${before === after ? "unchanged" : "rebuilt"}`);
  }
}
