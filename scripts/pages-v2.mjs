// The pages, v2 (2026-11-30): the referee's words on the visual system's pieces.
//
// What Hubricon sells, decided by the founder on 29 Nov 2026 (scratchpad/offer/REFEREE.md): the
// referee of an owner's money moves. Each move we call, in dollars before he makes it, and graded on
// his own numbers after. The words are the copy chief's (scratchpad/offer/referee-copy.md); where a
// band needed a word the copy lacked, it keeps that voice and its claim-source rules. The figures are
// data: the invented A/C shop (data/referee-example.json, "An invented example"), the public store
// study (data/store-study.json, "Modeled from public data"), the price (data/offer.json) and what an
// owner can hand over (data/inputs.json). No number is typed into a page; scripts/build-pages.mjs
// bakes these blocks between <!-- build:NAME --> markers.
import { readFileSync } from "node:fs";
import * as V from "./visuals.mjs";
import { CALL, houseVisual } from "./site-blocks.mjs";
import { firstMoves } from "../lib/start.js";
import { drawTapestry, treeList } from "../lib/tree.js";
import { orderScreen } from "../lib/order_page.js";
import { waitingMoves } from "../lib/owner_page.js";
import { GRADE_WORDS } from "../lib/owner_verdict.js";
import { MEASURE_AFTER_DAYS, STOP_WINDOW_HOURS } from "../lib/agent.js";
import { GRADING } from "../lib/calls.js";
import { BUILT, KINDS_OF } from "../lib/demo.js";
import { COVER_FIG, FDE_SOURCE, FDE_STEPS, VERSUS } from "../lib/demo_page.js";
import { importInvoices } from "../lib/importer.js";
import { foundModel } from "../lib/found.js";
import { PREFIX as HENDERSON, build as buildHenderson } from "./fixtures/henderson/make.mjs";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const json = (p) => JSON.parse(read(p));
const esc = V.esc;

export const PUBLIC = "Modeled from public data";
// A call is marked ✓ when what happened landed within this share of it, ✗ when it missed by more.
// Round, stated beside the marks, and not tuned: at this line two of the store study's four calls miss.
export const CALL_TOLERANCE = 0.10;
const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen"];
export const n = (v) => Math.round(v).toLocaleString("en-US");
const usd = (v) => `$${n(v)}`;
const gbp = (v) => `£${n(v)}`;
const word = (k) => WORDS[k] ?? String(k);
const Word = (k) => { const w = word(k); return w[0].toUpperCase() + w.slice(1); };
const monthOf = (ym) => MON[Number(ym.slice(5, 7)) - 1];const arrow = '<span class="arrow" aria-hidden="true">→</span>';

/** The exports the engine reads: the keys of its PARSERS, less the cost template, which is ours, not a platform's. */
export function engineExports() {
  const src = read("engine/src/hubricon_engine/ingest/__init__.py");
  const body = (src.match(/^PARSERS = \{([\s\S]*?)^\}/m) || [])[1];
  if (!body) throw new Error("no PARSERS in engine/src/hubricon_engine/ingest/__init__.py");
  return [...body.matchAll(/^\s*"([a-z_]+)":/gm)].map(([, k]) => k).filter((k) => k !== "cogs");
}
// What an owner calls each engine export, and the parsers that read it (the lab's chips; the home page's
// strip reads data/inputs.json since 2026-11-30).
export const FILE_CHIPS = [
  ["Shopify orders", ["shopify_orders"]],
  ["Shopify products", ["shopify_products"]],
  ["Amazon Business Report", ["business_report"]],
  ["Amazon Ads", ["ppc_campaign", "ppc_search_terms"]],
  ["Meta Ads", ["meta_ads"]],
  ["Google Ads", ["google_ads_campaign", "google_ads_search_terms"]],
];

/* ------------------------------------------------------------- the store study ---- */
/** The store study's four calls (repeat orders, and three months of best-seller units) and the three months
    summed, measured over called, rounded down to a tenth of a percent, the way /case-study says it. The sum is
    a check on the months, not a fifth call: `hits` counts the calls alone (red team N6). Every call is a
    backtest: the engine was given only the orders before each cut, and called what came after. */
export function storeCalls(ss = json("data/store-study.json")) {
  const c = ss.customers, d = ss.demand, q = d.quarter;
  const weeks = Math.floor(c.holdout_weeks);
  const gapPct = (called, measured) => Math.floor(Math.abs(measured / called - 1) * 1000) / 10 * Math.sign(measured / called - 1);
  const gap = (called, measured) => { const g = gapPct(called, measured); return `${g > 0 ? "+" : g < 0 ? "−" : ""}${Math.abs(g).toFixed(1)}%`; };
  const hit = (called, measured) => Math.abs(measured / called - 1) <= CALL_TOLERANCE;
  if (d.calls.reduce((t, x) => t + x.called, 0) !== q.called || d.calls.reduce((t, x) => t + x.measured, 0) !== q.measured) {
    throw new Error("the store study's quarter is not the sum of its months; rerun engine/scripts/store_case_study.py");
  }
  const calls = [
    { what: "Repeat orders", short: "Repeat orders", sub: `all customers · ${weeks} weeks`, called: c.called, measured: c.measured },
    ...d.calls.map((x) => ({ what: `${monthOf(x.month)} units`, short: monthOf(x.month).slice(0, 3), sub: `top ${d.top_n} · orders to ${monthOf(x.called_on).slice(0, 3)} ${Number(x.called_on.slice(8))}`, called: x.called, measured: x.measured })),
  ];
  const total = { what: `${monthOf(d.calls[0].month).slice(0, 3)}–${monthOf(d.calls.at(-1).month).slice(0, 3)} units`, short: "Summed", sub: "three months, summed", called: q.called, measured: q.measured };
  const all = [...calls, total];
  const worst = d.calls.reduce((w, x) => (Math.abs(x.measured / x.called - 1) > Math.abs(w.measured / w.called - 1) ? x : w));
  const hits = calls.filter((r) => hit(r.called, r.measured)).length;
  // "Two of four calls landed within 10%; summed, the three months came 0.8% apart."
  const summedApart = `${Math.abs(gapPct(q.called, q.measured)).toFixed(1)}%`;
  return { ss, c, d, q, weeks, calls, total, all, gap, gapPct, hit, worst, hits, misses: calls.length - hits, summedApart };
}

/** The store study as a hero sequence: four screens of a real store's published orders. The lab shows it;
    /case-study opens on it. */
export function storeStudyReel({ id = "reel-store", ss = json("data/store-study.json") } = {}) {
  const S = storeCalls(ss), { c, d, q, weeks, gap, hit } = S;
  const sl = ss.slipping, st = ss.store;
  const src = { text: `${ss.source.name} · UCI · ${ss.source.licence}`, href: "/case-study" };
  const row = (r) => ({ what: r.what, sub: r.sub, a: n(r.called), b: n(r.measured), mark: hit(r.called, r.measured) ? "hit" : "miss", gap: gap(r.called, r.measured) });
  const histUnits = d.history.map((h) => h.units);
  return V.reel({
    id, label: PUBLIC, source: src, fig: "Fig. 01",
    screens: [
      { kind: "table", step: "Called vs measured", url: "hubricon.com/case-study", head: ["The call", "Called before", "Measured after", "Landed?"],
        rows: S.calls.map(row), total: row(S.total), legend: `✓ within ${Math.round(CALL_TOLERANCE * 100)}% of the call · ✗ missed by more`,
        caption: [`${Word(S.hits)} of ${word(S.calls.length)} calls landed within ${Math.round(CALL_TOLERANCE * 100)}%, and the ${word(S.misses)} miss${S.misses === 1 ? "" : "es"} stay on the record.`, `Summed, the three months came ${S.summedApart} apart.`] },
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
          { glyph: "check", what: `${n(sl.named_came_back)} came back anyway`, eff: `−${gbp(sl.named_spend_year_before - sl.lost_spend_year_before)}`, money: true },
        ],
        total: { what: `${n(sl.named_did_not)} never ordered again`, value: gbp(sl.lost_spend_year_before), money: true },
        caption: [`The engine named ${n(sl.named)} regulars as slipping.`, `${n(sl.named_did_not)} never ordered again.`] },
      { kind: "log", step: "The run itself", url: "hubricon.com/case-study#method",
        loading: { title: `Reading ${ss.source.name}`, done: "✓ read", steps: [`${n(st.order_lines)} order lines`, `${n(st.customers)} customers`, `${st.countries} countries`] },
        cmd: "uv run python scripts/store_case_study.py", lines: storeRunLog(S),
        caption: ["Public data, the engine's own script.", "Every figure here is in the file it wrote."] },
    ],
  });
}
/** The script's own print lines (engine/scripts/store_case_study.py), from the file it wrote. */
export function storeRunLog(S = storeCalls()) {
  const { ss, c, d, q, hit } = S, st = ss.store;
  const mark = (called, measured) => (hit(called, measured) ? { p: "✓", tone: "ok" } : { p: "✗", tone: "miss" });
  return [
    { p: "›", t: `store: £${n(st.sales_2010)} in 2010, ${n(st.customers)} customers, ${n(st.products)} products` },
    { ...mark(c.called, c.measured), t: `customers: cut ${c.cut}, ${c.holdout_weeks} weeks; called ${n(c.called)}, measured ${n(c.measured)}` },
    ...d.calls.map((x) => ({ ...mark(x.called, x.measured), t: `demand ${x.month}: called ${n(x.called)}, measured ${n(x.measured)}; inside band ${x.inside_band}/${x.products}` })),
    { ...mark(q.called, q.measured), t: `quarter: called ${n(q.called)}, measured ${n(q.measured)}` },
    { p: "›", tone: "quiet", t: "wrote data/store-study.json" },
  ];
}

/* ------------------------------------------------------------- the referee, invented ---- */
const rangeText = ([lo, hi]) => (lo === hi ? `+${usd(lo)}` : `+${usd(lo)}–${n(hi)}`);
const landed = (call) => call.graded >= call.range[0] && call.graded <= call.range[1];
// The file every Record export holds, which its own checker reads (engine cli.py, the export's README)
export const RECORD_FILE = "record-seal.json";
// What scripts/verify-record.mjs prints when a Record is intact, word for word (the test reads it there)
export const CHECK_OK = "OK — every entry matches its seal, the chain is unbroken, every measurement answers its promise.";

/**
 * The calls /start would make first on the invented shop's bank file: lib/start.js firstMoves on the
 * example's own figures (the charge that crept up, the card fees), so the count the reel states is
 * the count the page's code makes. Its recurring charges are left out: firstMoves reaches them only
 * when fewer calls come before.
 */
export function exampleFirstCalls(ex = json("data/referee-example.json")) {
  const b = ex.bank, cents = (d) => Math.round(d * 100);
  const analysis = {
    rose: b.crept ? [{ payee: b.crept.vendor, fromCents: cents(b.crept.from), toCents: cents(b.crept.to), every: "every month",
      perMonthCents: cents(b.crept.to - b.crept.from), lines: [] }] : [],
    // the invented shop's processor bills its per-sale fees as lines (a merchant account), so they are
    // per-sale card fees, never a plan (lib/bank.js PLAN_WORDS)
    cardFees: { outCents: b.card_fees ? cents(b.card_fees.monthly * b.months) : 0, perMonthCents: b.card_fees ? cents(b.card_fees.monthly) : 0, lines: [],
      saleCents: b.card_fees ? cents(b.card_fees.monthly * b.months) : 0, salePerMonthCents: b.card_fees ? cents(b.card_fees.monthly) : 0, saleLines: [] },
    recurring: [],
  };
  return firstMoves({ bank: { analysis } });
}

/** The sealed price move, line by line: its count times its raise, less the jobs it assumes are lost at the new price. */
function priceLedger(pm) {
  const most = pm.per_month * (pm.to - pm.from);
  const lost = pm.assumed_lost * pm.to;
  if (most !== pm.range[1]) throw new Error("referee example: the price move's top of range is its count times its raise");
  if (most - lost !== pm.range[0]) throw new Error("referee example: the price move's bottom of range is its top less the jobs it assumes lost, at the new price");
  return [
    { glyph: "receipt", what: `${pm.per_month} ${pm.job.toLowerCase()}s a month`, eff: `${usd(pm.from)} to ${usd(pm.to)}` },
    { glyph: "plus", what: `${usd(pm.to - pm.from)} more on each`, eff: `+${usd(most)} at most`, money: true },
    { glyph: "users", what: `If ${pm.assumed_lost} fewer are booked, at ${usd(pm.to)}`, eff: `−${usd(lost)}`, money: true },
  ];
}

/** The check of the invented shop's Record, as /verify shows it: one called entry and one measured entry a call. */
function checkLines(R) {
  return [
    { p: "›", t: `${n(R.rows.length * 2)} entries: ${n(R.rows.length)} called, ${n(R.rows.length)} measured` },
    { p: "✓", tone: "ok", t: "each entry matches its seal" },
    { p: "✓", tone: "ok", t: "each grade answers the call it claims to" },
    { p: "✓", tone: "ok", t: "in the order sealed, nothing taken out" },
    { p: "✓", tone: "ok", t: "Intact" },
  ];
}
/** The invented A/C shop's calls, graded: what each landed, and how many landed in range. A hit's mark
    speaks for itself (the legend says what ✓ means); a miss prints how far it fell. */
export function refereeCalls(ex = json("data/referee-example.json")) {
  const rows = ex.calls.map((x) => ({ ...x, hit: landed(x),
    gap: landed(x) ? "" : x.graded < x.range[0] ? `short ${usd(x.range[0] - x.graded)}` : `over ${usd(x.graded - x.range[1])}` }));
  return { rows, hits: rows.filter((r) => r.hit).length, misses: rows.filter((r) => !r.hit).length };
}

/* ------------------------------------------------------------------ the home page ---- */
// The master build plan, section 14.1 (2 Dec 2026), as the founder amended it on 7 Dec 2026 ("We don't have
// access to the bank account so lets stop acting like we do and become the FDE instead of the CFO"): the pitch in
// full in plain ink (it names what Hubris builds, not money, and blue is money alone), the promise under it, "See my numbers →" and a quieter "Book a Meet", the
// morning they are buying (Henderson's, an invented example), a live sample tree of Henderson Supply a visitor can
// explore in 30 seconds, and the close on the blue. Every figure on the
// tree is Henderson's made-up files run through scripts/demo-view.mjs on its fixed day
// (assets/demo-henderson.json); the amount in the promise is data/offer.json's.
export const HOME = {
  pitch: "We build the system that takes your orders and keeps your accounts.",
  morningHead: "Your morning, once it's built.",
  morningLine: "Hubris, Hubricon's software, works like an engineer deployed inside your business. It builds the page your customers reorder from, writes to the accounts going quiet, and keeps your prices current, all in your name.",
  book: { label: "Book a Meet", href: "/book" },
  // what the main button does, said under it, so it is never a mystery click
  what: "<b>See my numbers</b> reads your invoice export in your browser and shows, in seconds, which accounts are slipping and what each is worth a year. No file at hand? It runs on a sample too.",
  treeHead: "Every customer, one branch.",
  // the key: what a branch, its blue figure and the roots are, so no figure on the drawing is left to guess
  treeLine: "Each branch is a customer, with what it bought in the last year in blue. The roots are the files and tools the business runs on. Tap a stop.",
  treeCta: "Your own accounts, drawn like this from your invoice export.",
  fdeHead: "Your business isn't a template.",
  fdeThen: "So we don't hand you one.",
  fdeLine: "Hubricon is your forward-deployed engineer. We mold ourselves to how you run, and you get the creative freedom to build what your current systems leave out.",
  fdeFree: "Whatever your current systems leave out, you choose what gets built. Name the gap in your own words, and Hubris builds it on your invoices.",
  mathHead: "Our math, in plain sight.",
  mathLine: "Every move Hubris makes is written down with what it expects to make before it goes out, then graded on your own invoices and statements. Here is one, start to finish.",
  offerHead: "Every problem between you and orders that keep coming.",
  // the offer's name (Hormozi's naming: a reason to look, who it is for, what it is), by best judgment; Hagen's to change
  offerName: "The Same-Day Build, for distributors",
  offerLine: "Orders your customers type themselves. Slipping accounts caught in time. Prices kept current. Late invoices chased.",
  afterHead: "After you say yes.",
  afterLine: "Three steps, from the day you pay.",
};
/** The headline as text (the close and the page's title) and as HTML: plain ink, since it names no money. */
export const pitchText = () => HOME.pitch;
const pitchHtml = () => esc(HOME.pitch);
/** The line under it, the founder's risk reversal (2026-12-12: "after their first $1,000 charge, which is their
 *  initiation. They will never be charged again until that $1,000 is proven every single month"), from data/offer.json. */
export const promise = (offer = json("data/offer.json")) =>
  `Your first ${usd(offer.monthly_fee_usd)} starts it. After that, you only pay in a month we've made you ${usd(offer.proven_to_charge_usd)}.`;

// The tree as the build draws it: the whole of it, at the far level, the size of the page's widest column.
// screen is the frame it is shown in on a 1120px laptop (the page's measure less its gutters and the
// frame's border), so every name and figure is sized for the screen; assets/home-tree.js redraws it for
// the frame it finds
export const TREE = { width: 1200, height: 820, screen: 1054, most: 6 };
const MONTH_DAY = (iso) => `${MON[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}`;
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
// what a tool still paid for does, and what in Hubricon does the same job, in the plain words the stop uses
// (scripts/fixtures/henderson/make.mjs tools)
const DOES = { "buyer ordering": "the app its buyers order through", "payment reminders": "its payment reminders" };
const SAME = { "buyer ordering": "The ordering page Hubricon builds does the same job", "payment reminders": "The reminders Hubris writes do the same job" };
/**
 * The tour's stops, each a sentence read from the tree itself: the whole tree, a slipping branch, a
 * stitched-back one and a grey root (section 14.1, and section 10.2's Henderson rows). Throws if the
 * made-up data stops showing any of them, so the page never names a state the drawing does not show.
 */
export function homeTour(demo = json("assets/demo-henderson.json"), tools = hendersonTools()) {
  const t = demo.tree;
  const acc = (name, state) => {
    const a = t.accounts.find((x) => x.name === name);
    if (!a || a.state !== state) throw new Error(`the home page's tour: ${name} is no longer ${state} in assets/demo-henderson.json`);
    return a;
  };
  const slip = acc("Acme Foods", "slipping"), back = acc("Marigold Café", "won_back");
  const before = back.orders.map((o) => o.when).filter((w) => w < back.back).at(-1);
  const grey = t.grey[0], tool = tools.find((x) => grey && grey.key === `tool:${x.name}`);
  if (!tool || !DOES[tool.does]) throw new Error("the home page's tour: the grey root's tool and what it does");
  return [
    { stop: "", k: "The whole tree", line: `${t.business}: ${t.accounts.length} accounts, read from its invoices.` },
    { stop: slip.name, k: "Slipping", line: `${slip.name} orders every ${slip.gap} days. Its last order came ${daysBetween(slip.last, t.asOf)} days ago.` },
    { stop: back.name, k: "Won back", line: `${back.name} stopped for ${word(Math.round(daysBetween(before, back.back) / 7))} weeks, and has ordered again since ${MONTH_DAY(back.back)}. Its branch is marked in blue.` },
    { stop: "grey", k: "Still paid for", line: `${tool.name}, ${DOES[tool.does]}, costs ${usd(grey.monthly)} a month. ${SAME[tool.does]}, so it is drawn in grey.` },
  ];
}
/** Henderson's tools, from its made-up setup file. */
export function hendersonTools() {
  const { files } = buildHenderson();
  return JSON.parse(files[`${HENDERSON}setup.json`]).tools;
}
/** The live sample tree: drawn whole and finished in the HTML; assets/home-tree.js moves the camera. */
export function homeTree(demo = json("assets/demo-henderson.json")) {
  const t = demo.tree, stops = homeTour(demo);
  return `
<section class="vsec home-tree" id="tree" aria-labelledby="tree-h">
  <div class="wrap">
    <div class="vhead">
      <h2 id="tree-h">${esc(HOME.treeHead)}</h2>
      <p class="lede">${esc(HOME.treeLine)}</p>
    </div>
    <figure class="ht" data-home-tree data-w="${TREE.width}" data-h="${TREE.height}" data-screen="${TREE.screen}" data-most="${TREE.most}">
      <div class="ht-frame">
        <div class="ht-svg" data-ht-svg aria-live="polite">${drawTapestry(t, { level: "far", ...TREE })}</div>
        ${treeList(t)}
        <div class="reel-foot"><span class="label label-box">${esc(t.label)}</span></div>
      </div>
      <ol class="ht-stops">${stops.map((s, i) => `
        <li><button type="button" class="ht-stop" data-stop="${esc(s.stop)}" aria-pressed="${i === 0}"><span class="mono-n" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span>${esc(s.k)}</button><p>${esc(s.line)}</p></li>`).join("")}
      </ol>
    </figure>
    <p class="ht-cta"><a class="btn btn-lg" href="${CALL.href}" data-cta="tree">${esc(CALL.label)} ${arrow}</a><span>${esc(HOME.treeCta)}</span></p>
  </div>
</section>`;
}

/**
 * The morning they are buying, on Henderson's sample (section 14.1 as amended 2026-12-07): what Hubris has done
 * by the time the owner looks, each line naming the account its own made-up file names, so the page never says
 * a thing the sample does not show. Throws if the sample stops having a slipping account or an old price.
 */
export function homeMorning(demo = json("assets/demo-henderson.json")) {
  const finds = demo.demo?.found?.finds ?? [];
  const slip = finds.find((x) => x.kind === "slipping"), price = finds.find((x) => x.kind === "stale_price");
  if (!slip || !price) throw new Error("the home page's morning: assets/demo-henderson.json has no slipping account or no old price");
  const lines = [
    "Orders came in overnight. Your customers typed them, on their phones.",
    `${slip.who} heard from you before it slipped away.`,
    `${price.who}'s next invoice has this year's prices.`,
    "Nobody spent the morning typing orders.",
    "You check one screen with your coffee. Hubris did the rest.",
  ];
  return `
<section class="vsec home-morning" id="morning" aria-labelledby="morning-h">
  <div class="wrap">
    <div class="vhead">
      <h2 id="morning-h">${esc(HOME.morningHead)}</h2>
      <p class="lede">${esc(HOME.morningLine)}</p>
    </div>
    <div class="hm-body">
      ${homeToday(demo)}
      <div class="hm-lines">
        <ol class="hm-day">${lines.map((l) => `
          <li>${esc(l)}</li>`).join("")}
        </ol>
        <p class="hm-foot"><span class="label label-box">An invented example</span> Henderson Supply&#39;s morning, from its made-up files.</p>
      </div>
    </div>
  </div>
</section>`;
}

/**
 * After you say yes: the three steps a client takes, each as /start's card and the terms say them, the days and
 * dollars data/offer.json's, then the button and the price line every close carries.
 */
export function homeAfter(offer = json("data/offer.json")) {
  const usd = (v) => `$${n(v)}`;
  const steps = stepCards([
    { glyph: "card", time: "The day you start", t: "Pay, and add your invoice export.", html: "Your accounts open as a tree, and your customers&#39; ordering page is ready the first time you sign in." },
    { glyph: "users", time: "From then on", t: "Hubris drafts each move.", html: "The note to a slipping account, the price to raise. You approve or skip each one." },
    { glyph: "seal", time: `Graded at ${offer.month_days} days`, t: "Each move is graded on your own numbers.", html: esc(`After the first ${usd(offer.monthly_fee_usd)}, you only pay in a month we've made you ${usd(offer.proven_to_charge_usd)}.`) },
  ]);
  return `
<section class="vsec home-after" id="after" aria-labelledby="after-h">
  <div class="wrap">
    <div class="vhead">
      <h2 id="after-h">${esc(HOME.afterHead)}</h2>
      <p class="lede">${esc(HOME.afterLine)}</p>
    </div>
    ${steps}
    <p class="ha-cta"><a class="btn btn-lg" href="${CALL.href}" data-cta="after">${esc(CALL.label)} <span class="arrow" aria-hidden="true">→</span></a><span class="cta-note">${priceLine(offer)}</span></p>
  </div>
</section>`;
}

/**
 * Your business isn't a template (the founder, 2026-12-12: "concentration on how Hubricon does the FDE part of the
 * business and how we give them creative freedom. We need to make that be shown on our main landing page"). The words
 * are the demo's own (lib/demo_page.js: its cover, its FDE slide and its template slide), so the page and the call say
 * the same thing: Hubricon as the forward-deployed engineer, template software against it, and creative freedom in so
 * many words. Ink and the marker only: nothing here is money.
 */
export function homeFde() {
  const rows = VERSUS.map(([t, u]) => `
        <tr><td>${esc(t)}</td><td>${esc(u)}</td></tr>`).join("");
  return `
<section class="vsec home-fde" id="fde" aria-labelledby="fde-h">
  <div class="wrap">
    <div class="vhead">
      <h2 id="fde-h">${esc(HOME.fdeHead)} <span class="then">${esc(HOME.fdeThen)}</span></h2>
      <p class="lede">${esc(HOME.fdeLine).replace("creative freedom", '<mark class="dm-mark">creative freedom</mark>')}</p>
    </div>
    <div class="hf-body">
      <figure class="hf-fig">${COVER_FIG}</figure>
      <table class="hf-vs">
        <thead><tr><th scope="col">Template software</th><th scope="col">Hubricon</th></tr></thead>
        <tbody>${rows}
        </tbody>
      </table>
    </div>
    <div class="hf-what">
      <p class="hf-k">What a forward-deployed engineer does</p>
      <ol class="hf-steps">${FDE_STEPS.map(([t, w], i) => `
        <li><span class="hf-n" aria-hidden="true">${i + 1}</span><p><b>${esc(t)}</b> ${esc(w)}</p></li>`).join("")}
      </ol>
      <p class="hf-end"><b>Hubricon is your FDE.</b> Hubris, our engine, does the building. <span class="hf-src">${esc(FDE_SOURCE)}</span></p>
    </div>
    <p class="hf-free"><mark class="dm-mark">Creative freedom.</mark> ${esc(HOME.fdeFree)}</p>
  </div>
</section>`;
}

/**
 * Our math, in plain sight (the same message: "showing them, or at least telling them, about our math"): one move on
 * Henderson's sample, from the range written down before it goes out to the month it counts toward, each figure read
 * from the sample (assets/demo-henderson.json), the grading rules (lib/calls.js GRADING, lib/agent.js
 * MEASURE_AFTER_DAYS) and the offer (data/offer.json); then the three ways a move is counted. Throws if the sample stops
 * having a waiting note to an account it can say the rhythm of.
 */
export function homeMath(demo = json("assets/demo-henderson.json"), offer = json("data/offer.json")) {
  const move = (demo.calls?.coming ?? []).find((m) => m.side === "attack" && m.needsYes);
  const find = move && (demo.demo?.found?.finds ?? []).find((x) => x.who === move.who && (x.kind === "slipping" || x.kind === "lapsed"));
  const top = move?.range?.split(" to ")[1];
  if (!move || !find || !top) throw new Error("the home page's math: the sample needs a waiting note, its range, and the rhythm of the account it goes to");
  const days = MEASURE_AFTER_DAYS, floor = usd(GRADING.floorCents / 100);
  const steps = [
    ["Before it goes out", "Written down, then sealed.", `${move.move} Hubris expects \u0000${move.range}\u0001 from it in the next ${days} days. The number is sealed before the note goes, so it can't be moved afterwards without it showing.`],
    ["What would have come anyway", "Your own history sets the bar.", `${find.detail} Some quiet accounts come back with no note at all. Your past invoices say how often, and that share comes off.`],
    [`Graded at ${days} days`, "Only what's above it counts.", `Never more than ${top}, the top of what was written down. Under ${floor} counts nothing.`],
    ["The month", "Your numbers decide it.", `After the first month: the day a month's moves reach ${usd(offer.proven_to_charge_usd)} on your numbers, that month is charged ${usd(offer.monthly_fee_usd)}, once. A month that doesn't reach it costs nothing.`],
  ];
  return `
<section class="vsec home-math" id="math" aria-labelledby="math-h">
  <div class="wrap">
    <div class="vhead">
      <h2 id="math-h">${esc(HOME.mathHead)}</h2>
      <p class="lede">${esc(HOME.mathLine)}</p>
    </div>
    <figure class="hx-move">
      <ol class="hx-steps">${steps.map(([k, t, s], i) => `
        <li><p class="hx-k"><span class="hx-n" aria-hidden="true">${i + 1}</span>${esc(k)}</p><p class="hx-t">${esc(t)}</p><p class="hx-s">${esc(s).replace("\u0000", '<b class="ow-money">').replace("\u0001", "</b>")}</p></li>`).join("")}
      </ol>
      <p class="hx-eq"><b>Counted</b> = orders after the note &minus; what would have come anyway, never above the top of the range.</p>
      <figcaption><span class="label label-box">An invented example</span> One move from Henderson Supply&#39;s made-up files.</figcaption>
    </figure>
    <div class="hx-kinds">
      <p class="hf-k">Every move is counted one of three ways</p>
      ${gradeCards()}
    </div>
    <p class="hx-more">Every rule is in <a href="/terms#how-a-dollar-counts">the terms</a>, and a Record export can be rechecked in your browser on <a href="/verify">/verify</a>.</p>
  </div>
</section>`;
}

/**
 * The offer, as a grand slam (the founder, 2026-12-12: "make sure the Grand Slam offer shows ... beyond a shadow of a
 * doubt. That Alex Hormozi would think it's a great offer"). Hormozi's value equation (*$100M Offers*, 2021): the dream
 * outcome up, the likelihood up, the time and the effort down. So: every problem a distributor has on the way to orders
 * taken and accounts kept, each beside the piece built to end it (lib/demo.js BUILT, the stack /offer shows); then how
 * fast, how little is theirs to do, and whose risk it is, in the terms' own words (data/offer.json, the demo's "We keep
 * working for you no matter what"); then what one account is worth against the price, on Henderson's sample, labelled.
 * No guarantee, refund or invented urgency: the term is the promise.
 */
export function homeOffer(demo = json("assets/demo-henderson.json"), offer = json("data/offer.json")) {
  const fee = usd(offer.monthly_fee_usd), proven = usd(offer.proven_to_charge_usd);
  const found = demo.demo?.found;
  if (!found?.finds?.length || !found.low || !found.high) throw new Error("the home page's offer: the sample needs its finds and their yearly total");
  // a year's worth, rounded down to the hundred as lib/found.js says a range
  const hundreds = (c) => `$${(Math.floor(c / 10000) * 100).toLocaleString("en-US")}`;
  const worthOf = (key) => {
    const xs = found.finds.filter((x) => (KINDS_OF[key] ?? []).includes(x.kind));
    return xs.length ? `${hundreds(xs.reduce((t, x) => t + x.low, 0))} to ${hundreds(xs.reduce((t, x) => t + x.high, 0))} a year` : "";
  };
  const rows = BUILT.map((b) => {
    const s = OFFER_STACK[b.key];
    if (!s?.pain) throw new Error(`the home page's offer: no problem named for ${b.key}`);
    const worth = worthOf(b.key);
    return `
        <li><p class="ho-pain">${esc(s.pain)}</p><p class="ho-fix">${V.gtile(s.glyph, { tone: "paper", size: "s" })}<span><b>${esc(b.title)}.</b> ${esc(s.home ?? b.line)}${worth ? `<span class="ho-val">Henderson Supply: <b class="ow-money">${worth}</b></span>` : ""}</span></p></li>`;
  }).join("");
  const tiles = [
    ["Before you pay", "Your own numbers first.", OFFER_NEXT.replace(/^Next: (\w)/, (_, c) => c.toUpperCase())],
    ["How fast", "Built the same day.", "Hubris builds your system the day you send the file. Your customers' ordering page is ready the first time you sign in."],
    ["Your part", "One file, then a yes.", "Send the invoice export you already have. We set up the rest on the call. Then you approve or skip each move."],
    ["Whose risk", `After the first ${fee}, ours.`, `You only pay in a month we've made you ${proven}, on your own numbers. We keep working for you no matter what. Cancel online any time.`],
  ];
  return `
<section class="vsec home-offer" id="offer" aria-labelledby="offer-h">
  <div class="wrap">
    <div class="vhead">
      <p class="ho-name">${esc(HOME.offerName)}</p>
      <h2 id="offer-h">${esc(HOME.offerHead)} <span class="then">${esc(`All of it, ${fee} a month.`)}</span></h2>
      <p class="lede">${esc(HOME.offerLine)}</p>
    </div>
    <div class="ho-stack">
      <p class="ho-cols" aria-hidden="true"><span>What it costs you now</span><span>What we build to end it</span></p>
      <ol class="ho-rows">${rows}
      </ol>
      <p class="ho-src"><span class="label label-box">An invented example</span> The figures are Henderson Supply&#39;s, from its made-up files.</p>
    </div>
    <div class="ho-tiles">${tiles.map(([k, t, l], i) => `
      <article class="ho-tile${i === tiles.length - 1 ? " is-lead" : ""}"><p class="hf-k">${esc(k)}</p><p class="ho-t">${esc(t)}</p><p class="ho-l">${esc(l)}</p></article>`).join("")}
    </div>
    <p class="ho-worth"><span class="label label-box">An invented example</span> Henderson Supply&#39;s file shows <b class="ow-money">${hundreds(found.low)} to ${hundreds(found.high)}</b> a year to win back. Hubricon is ${fee} a month.</p>
  </div>
</section>`;
}

/**
 * The owner's first screen of the day, on Henderson's sample (assets/demo-henderson.json, as /app draws it with
 * lib/owner_page.js): the greeting, the line, and the first move of each kind that waits for a yes, with its note in
 * the owner's name. Inert, and its headings are plain boxes, so the home page keeps one h1 and no form.
 */
export function homeToday(demo = json("assets/demo-henderson.json")) {
  const waiting = (demo.calls?.coming ?? []).filter((m) => m.needsYes);
  const pick = [waiting.find((m) => m.side === "attack"), waiting.find((m) => m.side === "defense")].filter(Boolean);
  if (pick.length < 2) throw new Error("the home page's morning screen: the sample needs a waiting move of each kind");
  const screen = (`<p class="ow-greeting">${esc(demo.greeting)}</p><p class="ow-line">${esc(demo.line)}</p>` + waitingMoves({ coming: pick }))
    .replace(/<(\/?)section\b/g, "<$1div").replace(/\s(?:id|aria-labelledby)="[^"]*"/g, "");
  return `<figure class="hm-today"><div class="hm-screen" inert><p class="hm-bar"><span class="hm-dot"></span><span class="hm-dot"></span><span class="hm-dot"></span><span>Today · ${esc(demo.business)}</span></p><div class="hm-app">${screen}</div></div>`
    + `<figcaption><span class="label label-box">An invented example</span> The owner&#39;s first screen of the day, with the moves that wait for a yes.</figcaption></figure>`;
}

/**
 * The hero's picture: Henderson Supply's ordering page as its customers see it on a phone (lib/order_page.js on the
 * sample's own last order, assets/demo-henderson.json), the thing Hubricon builds, labelled an invented example. It is
 * inert, and its headings and landmarks are plain boxes here, so the home page keeps one h1 and one main.
 */
export function homePhone(demo = json("assets/demo-henderson.json"), { caption = "Henderson Supply&#39;s ordering page, on a customer&#39;s phone." } = {}) {
  const order = demo.demo?.order;
  if (!order) throw new Error("the home page's phone: assets/demo-henderson.json has no ordering page");
  const page = orderScreen(order, { items: {} }, { rows: 3 })
    .replace(/<(\/?)(h1|h2|main|header|footer|section)\b/g, (_, slash, tag) => `<${slash}${tag === "h1" || tag === "h2" ? "p" : "div"}`)
    .replace(/\s(?:id|aria-labelledby)="[^"]*"/g, "");
  return `<figure class="dm-phone home-phone"><div class="dm-phone-body"><div class="dm-phone-screen"><div class="or" inert>${page}</div></div></div>`
    + `<figcaption><span class="label label-box">An invented example</span>${caption ? ` ${caption}` : ""}</figcaption></figure>`;
}

/** What an owner can hand over, from data/inputs.json: an engine export only if the engine has its parsers. */
export function inputChips(inputs = json("data/inputs.json").inputs) {
  const parsers = engineExports();
  for (const i of inputs) if (i.read_by === "engine") for (const p of i.parsers) if (!parsers.includes(p)) throw new Error(`inputs: ${i.chip} names ${p}, which the engine does not read`);
  return V.chips(inputs.slice(0, -1).map((i) => i.chip), { more: inputs.at(-1).chip });
}
/** The price line every close carries: the fee from data/offer.json and what the checkout does today. */
export function priceLine(offer = json("data/offer.json")) {
  return `<span data-fill="offer_fee">$${n(offer.monthly_fee_usd)}</span> a month. <span data-fill="charge_line">${esc(offer.charge_line)}</span>`;
}
export function homeBlocks() {
  const offer = json("data/offer.json");
  const fee = `$${n(offer.monthly_fee_usd)}`;
  return {
    blocks: {
      "home-hero": `
<div class="wrap home-head">
  <div class="home-copy">
    <h1 id="headline">${pitchHtml()}</h1>
    <p class="lede">${esc(promise(offer))}</p>
    <div class="cta home-cta">
      <a class="btn btn-lg" href="${CALL.href}" data-cta="hero">${esc(CALL.label)} ${arrow}</a>
      <a class="btn-ghost" href="${HOME.book.href}" data-cta="book">${esc(HOME.book.label)}</a>
    </div>
    <p class="home-what">${HOME.what}</p>
    <p class="home-who"><span class="home-face" aria-hidden="true">HS</span><span><b>Hagen Simmons</b>, founder · Dallas, Texas. Your Meet is with him.</span></p>
  </div>
  ${homePhone()}
</div>`,
      "home-fde": homeFde(),
      "home-morning": homeMorning(),
      "home-math": homeMath(undefined, offer),
      "home-offer": homeOffer(undefined, offer),
      "home-after": homeAfter(offer),
      "home-tree": homeTree(),
      "home-close": V.fullbleedClose({ id: "close", title: esc(pitchText()), button: { label: CALL.label, href: CALL.href, cta: "close" }, note: priceLine(offer) }),
      "home-dock": V.dock({ label: CALL.label, href: CALL.href }),
      "home-jsonld": `<script type="application/ld+json">
${JSON.stringify({
        "@context": "https://schema.org", "@type": "ProfessionalService", name: "Hubricon", url: "https://www.hubricon.com/",
        description: `Hubricon builds the system a wholesale distributor's orders and accounts run on: the page its customers reorder from, and a note in its name to every account going quiet. The first ${usd(offer.monthly_fee_usd)} starts it; after that, a month is paid only once Hubris has made the distributor ${usd(offer.proven_to_charge_usd)} in it, on its own numbers.`,
        priceRange: `${fee}/month`, founder: { "@type": "Person", name: "Hagen Simmons", jobTitle: "Founder" }, areaServed: "US",
      }, null, 2)}
</script>`,
    },
    fill: { offer_fee: fee, charge_line: esc(offer.charge_line) },
  };
}

/* ------------------------------------------------------------ shared pieces ---- */
/**
 * The kinds of grade a distributor's moves carry, each saying how its dollars are known: the grades Hubris's finds are
 * sealed with (lib/attack.js, lib/defense.js, lib/firstrun.js), by the names the owner's Scorecard gives them
 * (lib/owner_verdict.js GRADE_WORDS and HOW). A credit or a stopped charge is direct; a new price is read line by line on
 * the invoices; a note's orders count only above what the client's own past invoices say would have come anyway
 * (lib/attack.js creditWins). scripts/build-pages.test.mjs holds the list to the finds' own grades.
 */
export const GRADES = [
  { key: "direct", glyph: "check", t: "The money moved.", s: "On your own statement, bills or invoices: a credit in, a charge stopped, a payment on time. Counted as it stands." },
  { key: "price_realised", glyph: "receipt", t: "What customers paid.", s: "Line by line on your invoices: each item's new price against its old one, times how many sold since." },
  { key: "attributable", glyph: "users", t: "Orders above the usual.", s: "The orders an account placed after its note, less what your own past invoices say would have come anyway." },
].map((g) => ({ ...g, k: GRADE_WORDS[g.key] }));
export function gradeCards(items = GRADES) {
  // three fit the three-column grid; four sit on the stat cards' own four columns
  return `<div class="meters${items.length === 3 ? " kinds" : ""}">${items.map((g, i) => `
  <article class="mcard" data-v-play style="--i:${i}">
    <p class="mcard-k"><span>${esc(g.k)}</span>${V.gtile(g.glyph, { tone: i === 0 ? "ink" : "paper", size: "s" })}</p>
    <p class="mcard-t">${esc(g.t)}</p>
    <p class="mcard-l">${esc(g.s)}</p>
  </article>`).join("")}
</div>`;
}
/** Three steps, each a card with its time and its glyph; a line under the title only where one is given. */
export function stepCards(items) {
  return `<ol class="steps vsteps">${items.map((s, i) => `
  <li data-reveal style="--d: ${i * 120}ms"><span class="vstep-top">${V.gtile(s.glyph, { tone: i === items.length - 1 ? "ink" : "paper", size: "m" })}<span class="step-n" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span></span><span class="step-time">${esc(s.time)}</span><h3>${esc(s.t)}</h3>${s.html ? `<p>${s.html}</p>` : ""}</li>`).join("")}
</ol>`;
}
/* ------------------------------------------------- the pages that open on words ---- */
/** /verify, /call, /lateness, /honesty, /manifesto and /your-data each open on a visual made of that
    page's own facts, beside its head (.vsplit). */
export function textPageBlocks() {
  const ex = json("data/referee-example.json"), R = refereeCalls(ex), pm = ex.price_move;
  return {
    "verify-visual": V.frame({ url: "hubricon.com/verify", label: ex.label, fig: "Fig. 01",
      screen: { kind: "log", loading: { title: `Checking ${RECORD_FILE}`, done: "✓ intact", steps: ["read in this browser", "nothing uploaded"] },
        lines: checkLines(R),
        caption: ["Drop in a Record export.", "This page recomputes all of it."] } }),
    "call-visual": V.frame({ url: "hubricon.com/call",
      screen: { kind: "log", loading: { title: "Reading your reports", done: "✓ priced", steps: ["read in this browser", "nothing uploaded"] },
        lines: [
          { p: "›", t: "Amazon: aged stock heading for the aged-inventory surcharge" },
          { p: "›", t: "Amazon: the low-inventory fee" },
          { p: "›", t: "Amazon: units just past a fee edge" },
          { p: "›", t: "Amazon: ads spending past break-even" },
          { p: "›", t: "Shopify: prices under their own compare-at" },
          { p: "›", t: "Shopify: parcels just past a pound line" },
          { p: "✓", tone: "ok", t: "Shopify: what every variant keeps" },
        ],
        caption: ["Your own reports, read while we talk.", "Closing the tab forgets them."] } }),
    "lateness-visual": houseVisual("queue", "cv-lateness", "The Late Supplier · how busy runs late"),
    "honesty-visual": V.worklist({ head: ["No.", "Every figure, by what it is", "Its label"], active: 3, rows: [
      { title: "Our price", short: "Price", text: "The checkout's own fee, from one data file.", flag: { text: "Our price", kind: "quiet" } },
      { title: "A published fee card", short: "Fee card", text: "Amazon's and the carriers' own schedules.", flag: { text: "Published", kind: "quiet" } },
      { title: "Your own file", short: "Your file", text: "Read from the file you dropped, and said so.", flag: { text: "From your file", kind: "quiet" } },
      { title: "A real store's own orders", short: "Store study", text: "The store study: Online Retail II, public data.", flag: { text: "Modeled from public data", kind: "hit" } },
      { title: "A simulation", short: "Simulation", text: "Drawn from stated assumptions, and labelled.", flag: { text: "Simulated", kind: "quiet" } },
      { title: "An invented example", short: "Example", text: "Made up to show how something works, and labelled.", flag: { text: "An invented example", kind: "quiet" } },
    ] }),
    "manifesto-visual": V.frame({ url: "hubricon.com/app", label: ex.label, fig: "Fig. 01",
      screen: { kind: "ledger", head: ["Line", "Effect"],
        figure: { value: `+${usd(pm.range[0])}–${n(pm.range[1])}`, money: true, k: "a month, written down before the price changed" },
        lines: priceLedger(pm),
        total: { what: "Sealed range", value: `+${usd(pm.range[0])}–${n(pm.range[1])}`, money: true },
        caption: ["Written down with its dollars,", "before the move was made."] } }),
    // the manifesto's method, on one of the invented shop's calls: called, made, measured
    "manifesto-method": (() => {
      const c = ex.calls.find((x) => x.call.startsWith(`${pm.job}, `));
      if (!c || c.call !== `${pm.job}, ${usd(pm.from)} to ${usd(pm.to)}` || c.range.join() !== pm.range.join()) throw new Error("referee example: the price move is not one of its calls");
      const hit = landed(c);
      return V.worklist({ head: ["Step", "One call, start to grade", "State"], active: 2, label: ex.label, rows: [
        { title: `Called: ${c.call}`, short: "Called", text: `${rangeText(c.range)} a month, sealed before the price changed.`, flag: { text: "Sealed", kind: "quiet" } },
        { title: "Made: by the shop", short: "Made", text: "The shop raised its own price. Hubricon changed nothing.", flag: { text: "Owner", kind: "quiet" } },
        { title: `Measured: +${usd(c.graded)} a month`, short: "Measured", text: `${c.kind}, on ${c.basis}: ${hit ? "inside" : "outside"} its range.`, flag: { text: hit ? "Landed" : "Missed", kind: hit ? "hit" : "miss" } },
      ] });
    })(),
    "your-data-visual": V.frame({ url: "hubricon.com/your-data",
      screen: { kind: "log", loading: { title: "Your data", done: "✓ yours", steps: ["six answers", "before you ask"] },
        lines: [
          { p: "✓", tone: "ok", t: "We ask for the least the work needs." },
          { p: "✓", tone: "ok", t: "Where it lives, and who opens it." },
          { p: "✓", tone: "ok", t: "What we never do, in writing." },
          { p: "✓", tone: "ok", t: "If something goes wrong, you hear it from us." },
          { p: "✓", tone: "ok", t: "It stays yours." },
          { p: "✓", tone: "ok", t: "Who else touches it, AI included, by name." },
        ],
        caption: ["Your files hold your margins.", "Here is how they are kept."] } }),
  };
}

/* ---------------------------------------------------------------------- /honesty ---- */
/** How many of the brands modeled from public pages showed nothing worth fixing, as a bar (data/case-study.json). */
export function honestyBlocks() {
  const sel = json("data/case-study.json").selection;
  const share = (sel.brands_silent / sel.brands_modeled) * 100;
  const [y, m, d] = sel.measured_on.split("-").map(Number);
  return {
    "honesty-silence": `
<figure class="vpiece silence">
  <div class="vpiece-k"><span class="label label-box">Modeled from public data</span><span class="mono">Measured ${MON[m - 1].slice(0, 3)} ${d}, ${y}</span></div>
  <p class="silence-big"><b>${n(sel.brands_silent)}</b> of ${n(sel.brands_modeled)}</p>
  <div class="silence-bar" role="img" aria-label="${n(sel.brands_silent)} of ${n(sel.brands_modeled)}"><span style="width: ${share.toFixed(1)}%"></span></div>
  <p class="silence-k">Amazon brands we modeled from public pages showed nothing worth fixing.</p>
</figure>`,
  };
}

/* ----------------------------------------------------------------------- /start ---- */
// what each kind of find is called on the wire between the file and the finds: one plain word
const START_CHIP = { slipping: "late", lapsed: "quiet", stale_price: "price", slow_payer: "terms" };
/** Henderson Supply's invented invoice export as /start reads it: lib/importer.js, then lib/found.js, the code
    the page runs on a dropped file (scripts/fixtures/henderson/make.mjs writes the file on a fixed day). */
export function startExample() {
  const rows = importInvoices(read(`scripts/fixtures/henderson/${HENDERSON}invoice-lines.csv`)).rows;
  const found = foundModel(rows, { file: "henderson-invoices.csv" });
  const months = Math.round((Date.parse(rows.at(-1).when) - Date.parse(rows[0].when)) / 864e5 / (365.25 / 12));
  return { rows, found, months };
}
/** /start's first screen opens on what an invoice export becomes: Henderson Supply's, read in the browser,
    its three biggest finds, each with its account and its yearly range, as the page shows them. No money
    class (the page's one blue is its headline's money word) and no link or button (the page names its own). */
export function startBlocks() {
  const { rows, found, months } = startExample();
  if (found.top.length < 3) throw new Error("start example: Henderson's invoice export shows fewer than three finds");
  const plain = (tag) => tag.charAt(0) + tag.slice(1).toLowerCase();
  return {
    "start-visual": V.frame({ url: "Hubris · reading an invoice export", label: "An invented example", fig: "Fig. 01",
      screen: { kind: "flow", cols: ["Your file", "Read here", "Found"],
        source: { glyph: "file", title: "henderson-invoices.csv", sub: `${months} months · ${n(rows.length)} lines` },
        targets: found.top.map((f) => ({ title: plain(f.tag), sub: `${f.who}: ${f.near} a year`, chip: START_CHIP[f.kind] })),
        caption: ["Every account, line by line.", "Who's slipping, and what it's worth."] } }),
  };
}

/* ----------------------------------------------------------------- /case-study ---- */
/** The proof page opens on the store study, played as the sequence: real public data, labelled so. */
export function caseBlocks() {
  return { "cs-reel": storeStudyReel({ id: "reel-store" }) };
}

/* ---------------------------------------------------------------------- /offer ---- */
// /offer, rebuilt on 2026-12-09 for the offer as it stands (docs/build/SPEC.md sections 0.6 and 0.7): the outcome and
// the price beside the ordering page Hubris builds (the home page's phone, on Henderson's sample, labelled), the five
// things it builds in one row (lib/demo.js BUILT's titles, each in one short line), the terms after today on the page's
// one blue band (its first stop says your part, its third a month once proven), and the close with the promise under its
// button and the three places it is written. What the main button does is said under it, so it is never a mystery click. Its days and dollars are
// data/offer.json's; its own words stay under 180 (the founder, 2026-11-30: "so many words that people don't want
// to read"). The v4 page, the referee's call card and its four lines, is in archive/.
export const OFFER_STACK = {
  foundation: { glyph: "cart", line: "Customers reorder in two taps.", pain: "Orders come in by phone, text and email, and someone types every one." },
  attack: { glyph: "users", line: "Slipping accounts hear from you in time.", pain: "An account goes quiet, and nobody notices until it's gone." },
  defense: { glyph: "receipt", line: "Current prices, late invoices chased.", pain: "Prices sit at last year's, and invoices get paid late." },
  proof: { glyph: "seal", line: "What each note and price earned you.", pain: "Nobody can say which call, note or price change made money." },
  // the home page says it as #fde does: the gap in their words, built on their invoices (lib/demo.js BUILT says it for the demo)
  ai: { glyph: "chat", line: "Your words, built on your invoices.", pain: "Your software makes you work its way, and the rest is done by hand.", home: "Name the gap in your own words. Hubris builds it on your invoices." },
};
/** What $1,000 a month builds: each piece of lib/demo.js BUILT by its title, with one short line of what it does. */
/** Under the main button: what the next page asks for and gives back (/start reads the file in the browser). */
/** Where each promise is written down, under the close's button. */
export const OFFER_WRITTEN = [{ label: "The terms", href: "/terms#card-plan" }, { label: "Your data", href: "/your-data" }, { label: "Check our work", href: "/verify" }];
export const OFFER_NEXT = "Next: drop in your invoice export and see who's slipping. No charge.";
export function offerStack() {
  return `<figure class="ostack" data-v-play><p class="ostack-k mono">Included</p><ol>${BUILT.map((b, i) => {
    const s = OFFER_STACK[b.key];
    if (!s) throw new Error(`/offer: no line for ${b.key}`);
    return `
  <li style="--i:${i}">${V.gtile(s.glyph, { tone: "paper", size: "m" })}<span class="ostack-t"><b>${esc(b.title)}</b><span>${esc(s.line)}</span></span></li>`;
  }).join("")}
</ol></figure>`;
}
/** Only when it pays, as the terms say it (the founder, 2026-12-12): the first fee today starts it; each move is checked
    on the client's invoices over the days after it; then each month, one of two outcomes, side by side: a month that made
    them the amount is charged it once that's proven, and a month that didn't is not charged. */
export function offerBack(offer = json("data/offer.json")) {
  const fee = usd(offer.monthly_fee_usd), proven = usd(offer.proven_to_charge_usd);
  const stop = (k, t, cls = "") => `
      <li${cls ? ` class="${cls}"` : ""} data-v-play><span class="mono">${esc(k)}</span><b>${esc(t)}</b></li>`;
  return `
<section class="fullbleed" id="back">
  ${V.wavesSVG({ w: 1440, h: 760, bands: 10, seed: 23, tilt: 0.1 })}
  <div class="wrap fb-grid">
    <div class="fb-head" data-v-play>
      <h2>${esc(`After today, you only pay in a month we've made you ${proven}.`)}</h2>
    </div>
    <ol class="fb-time">${stop("Today", `You pay ${fee} and send your invoices.`)}${stop("Each month after", "Notes and new prices go out, each checked on your invoices.")}${stop(`Made you ${proven}`, `${fee} for that month.`, "is-fork")}${stop(`Short of ${proven}`, "You don't pay for it.", "is-fork is-lead")}
    </ol>
  </div>
</section>`;
}
export function offerBlocks() {
  const offer = json("data/offer.json");
  return {
    // the outcome the home page's pitch names, the price, the promise and the two ways forward, all from data
    "offer-hero": `
      <span class="label">The offer</span>
      <h1 id="offer-h">Orders taken. Accounts kept. <span class="then">${usd(offer.monthly_fee_usd)} a month.</span></h1>
      <p class="offer-promise">${esc(promise(offer))}</p>
      <div class="cta"><a class="btn btn-lg" href="${CALL.href}" data-cta="offer">${esc(CALL.label)} ${arrow}</a><span class="cta-or">or</span><a class="btn-ghost" href="${HOME.book.href}" data-cta="book">${esc(HOME.book.label)}</a></div>
      <p class="offer-next">${OFFER_NEXT}</p>`,
    "offer-phone": homePhone(undefined, { caption: "" }),
    "offer-stack": offerStack(),
    "offer-back": offerBack(offer),
    // the promise beside the button that acts on it, and the three places it is written down
    "offer-close": V.closeCard({ title: "See your numbers first.", button: { label: CALL.label, href: CALL.href, cta: "offer-close" }, ghost: HOME.book, note: esc(promise(offer)), links: OFFER_WRITTEN }),
  };
}

/* --------------------------------------------------------------- /how-it-works ---- */
// /how-it-works, rebuilt on 2026-12-09 for a wholesale distributor (docs/build/SPEC.md sections 0.6 to 0.8), by best
// judgment on Hagen's "do the pages that matter": the invoices in and the ordering system out, beside the ordering page
// Hubris builds (the home page's phone, on Henderson's sample, labelled); three steps from the call to every morning; how
// each move is written down before it goes out and checked after, on Henderson's own moves (assets/demo-henderson.json,
// "An invented example"); the kinds of grade its moves carry; who it is for; the questions; the close. Every figure is
// data/offer.json's or the code's (lib/agent.js, lib/calls.js); the words are plain. The v3 page, the referee's layer
// stack, the A/C shop's Record and the check as a terminal, is in archive/how-it-works-2026-12-09.html, its build code
// in archive/how-it-works-v3-2026-12-09.mjs.
export const HOW = {
  head: "Your invoices in.",
  then: "Your ordering system out.",
  lede: "Hubris reads the invoice export your accounting software already makes. It builds every customer an ordering page at their own prices, and each morning it lists the moves that keep accounts buying, for you to approve or stop.",
  close: "See what Hubris would build from your invoices.",
  closeSub: "Drop in your invoice export and see which accounts are slipping, in your browser. No charge.",
};
/** The three steps, from the call to every morning: each says only what the code does (lib/owner.js, lib/owner_page.js). */
export const HOW_STEPS = [
  { glyph: "file", time: "On the call", t: "Send your invoice export.", html: "The one your accounting software already makes. Hubris reads it. Nothing in your books changes." },
  { glyph: "cart", time: "The same day", t: "Hubris builds your system.", html: "An ordering page for every customer, at their own prices. The accounts that have gone quiet. The prices left behind." },
  { glyph: "check", time: "Every morning", t: "You decide.", html: "The moves wait on Today, each with the note it sends in your name. Approve it, or stop it." },
];
const stopWindow = () => (STOP_WINDOW_HOURS === 24 ? "a day" : `${STOP_WINDOW_HOURS} hours`);
/**
 * How a move is checked, on Henderson's own moves: each one as Today shows it (lib/owner_calls.js coming), with what
 * Hubris expects from it in its first days, and whether it waits for a yes. Nothing on it says what any move made: they
 * are written down, not yet checked. Throws if the sample stops having a waiting move of each kind and one inside the rules.
 */
export function howRecord(demo = json("assets/demo-henderson.json"), offer = json("data/offer.json")) {
  const coming = demo.calls?.coming ?? [];
  const pick = [
    coming.find((m) => m.needsYes && m.side === "attack" && m.words),
    coming.find((m) => m.needsYes && m.side === "defense"),
    coming.find((m) => !m.needsYes && m.side === "attack" && m.words),
  ];
  if (pick.some((m) => !m)) throw new Error("/how-it-works: assets/demo-henderson.json needs a waiting move of each kind and one inside the rules");
  const days = MEASURE_AFTER_DAYS;
  const steps = [
    ["Written down", "The move, and what Hubris expects from it, before it goes out."],
    ["Goes out", "With your yes, or inside the rules you set."],
    ["Checked", `On your own invoices and statements, over the ${days} days after.`],
  ];
  return `
    <div class="vhead">
      <p class="eyebrow-rule"><span>Your Record</span></p>
      <h2 id="record-h">Each move, written down before it goes out.</h2>
      <p class="lede">Then it is checked on your own numbers over the ${days} days after. After your first ${usd(offer.monthly_fee_usd)}, a month is paid only once its moves have made you ${usd(offer.proven_to_charge_usd)}.</p>
    </div>
    <div class="hr-grid">
      <ol class="hr-steps">${steps.map(([k, t], i) => `
        <li><span class="mono-n" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span><b>${esc(k)}</b><span>${esc(t)}</span></li>`).join("")}
      </ol>
      <figure class="hr">
        <p class="hr-bar"><span class="mono">Record · ${esc(demo.business)}</span><span class="mono">${Word(pick.length)} moves written down</span></p>
        <ol class="hr-list">${pick.map((m, i) => `
          <li><p class="hr-who">${esc(m.who)}</p><p class="hr-move">${esc(m.move)}</p>`
          + `<p class="hr-exp">Hubris expects <b class="money">${esc(m.range)}</b> from it in its ${days} days.</p>`
          + (i === 0 && m.words ? `<p class="hr-note"><span class="mono">The note, in your name</span>${esc(m.words)}</p>` : "")
          + `<p class="hr-when">${esc(m.when)}</p></li>`).join("")}
        </ol>
        <figcaption><span class="label label-box">An invented example</span> Henderson Supply&#39;s moves, each written down before it goes out.</figcaption>
      </figure>
    </div>
    <div class="cta hr-cta"><a class="btn" href="${CALL.href}" data-cta="how-record">${esc(CALL.label)} ${arrow}</a><span class="cta-note">See the moves Hubris would write down from your invoices. No charge.</span></div>`;
}
/** The questions a distributor's owner asks, each answered in a sentence or two, the figures data/offer.json's. */
export function howFaq(offer = json("data/offer.json")) {
  const fee = usd(offer.monthly_fee_usd), proven = usd(offer.proven_to_charge_usd);
  const qs = [
    ["software", "Do I change my accounting software?", `No. Hubris reads the invoice export it already makes, from QuickBooks, Xero, NetSuite, Sage or a spreadsheet, and never changes your books. <a href="/your-data">What we can see, and what we can&#39;t</a>.`],
    ["customers", "What do my customers see?", "Their own ordering page: your name at the top, their usual items at their own prices, and one button to repeat their last order. No app and no login, and only once you send them their link."],
    ["texts", "What if a customer still texts or calls?", "Paste the text, or what the voicemail said, on Today. Hubris types up the order at that customer&#39;s prices and writes your reply, for you to send from your own phone."],
    ["yes", "Does anything go out without me?", `Every move shows on Today first, with the note it sends in your name. Anything outside the rules you set waits for your yes; the rest waits ${stopWindow()}, so you can stop it.`],
    ["cost", "What does it cost, and what if it doesn&#39;t work?", `${fee} when you sign: it starts everything. After that, a month is charged ${fee} only once the moves Hubris made in it have proven ${proven} on your own numbers. A month that doesn&#39;t, you don&#39;t pay for. <a href="/terms#card-plan">The terms</a>.`],
    ["cancel", "How do I cancel?", `Online, under Your plan in your app, in two clicks. Nothing more is charged after, and your Record is yours to keep.`],
  ];
  return qs.map(([k, q, a]) => `
      <details class="fold" data-q="${k}"${k === "cost" ? " open" : ""}><summary>${q}</summary>
        <div class="fold-body"><p>${a}</p></div></details>`).join("") + "\n    ";
}
export function howBlocks() {
  const offer = json("data/offer.json");
  return {
    "how-hero": `
      <span class="label">How it works</span>
      <h1 id="hw-h">${esc(HOW.head)} <span class="then">${esc(HOW.then)}</span></h1>
      <p class="lede">${esc(HOW.lede)}</p>
      <div class="cta"><a class="btn btn-lg" href="${CALL.href}" data-cta="how-hero">${esc(CALL.label)} ${arrow}</a><span class="cta-or">or</span><a class="btn-ghost" href="${HOME.book.href}" data-cta="book">${esc(HOME.book.label)}</a></div>
      <p class="how-next">${esc(HOW.closeSub)}</p>
      <p class="how-promise">${esc(promise(offer))}</p>`,
    "how-phone": homePhone(),
    "how-steps": stepCards(HOW_STEPS),
    "how-record": howRecord(undefined, offer),
    "how-grades": `
    <div class="vhead">
      <p class="eyebrow-rule"><span>How a dollar is known</span></p>
      <h2>Every dollar we count, you can find in your own books.</h2>
      <p class="lede">Each move is counted one of three ways. Never above the top of its range. Nothing under ${usd(GRADING.floorCents / 100)}. A move that can&#39;t be told apart from the rest counts nothing.</p>
    </div>
    ${gradeCards()}`,
    "how-who": `<div class="who-card"><p class="label">Who you work with</p>${V.brackets(V.titleBlock({ Founder: "Hagen Simmons", Trained: "Applied mathematics", Based: "Dallas, Texas", "Sets it up": "With you, on the call" }))}</div>`,
    "how-faq": howFaq(offer),
    "how-close": V.closeCard({ title: esc(HOW.close), sub: HOW.closeSub, button: { label: CALL.label, href: CALL.href, cta: "how" }, ghost: HOME.book, note: esc(promise(offer)) }),
  };
}
