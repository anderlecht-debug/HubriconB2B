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
import { MEASURE_AFTER_DAYS, STOP_WINDOW_HOURS } from "../lib/agent.js";
import { COVER_FIG, FDE_SOURCE, FDE_STEPS, VERSUS } from "../lib/demo_page.js";
import { importInvoices } from "../lib/importer.js";
import { foundModel } from "../lib/found.js";
import { PREFIX as HENDERSON } from "./fixtures/henderson/make.mjs";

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
// The founder, 12 Dec 2026 (evening): "The offer now is we are the FDE ... Your business isn't a template, so we don't
// hand you one. Hubricon is your forward deployed engineer. We mold ourselves to how you run, and you get the creative
// freedom to build what your current systems leave out. And then that's what it should be." One button, "Book a demo";
// no "See my numbers", no phone, no morning, no math, no offer stack, no steps after yes, no tree. "It needs to be like
// acquisition.com. Their main lander is just white space gets straight to the meat and bones." So: the promise, centred,
// with the one button; template software against Hubricon; what an FDE does; creative freedom and the button again.
// The two middle headlines are the demo's own slides (lib/demo_page.js), so the page and the call say the same thing.
// Ink and the marker only: nothing here is money. The amounts in the terms are data/offer.json's.
export const HOME = {
  head: "Your business isn't a template.",
  then: "So we don't hand you one.",
  line: "Hubricon is your forward-deployed engineer. We mold ourselves to how you run, and you get the creative freedom to build what your current systems leave out.",
  // the demo's template slide (lib/demo_page.js templateBeat), its point on the marker
  versusHead: "Other software hands you a template. Hubricon molds itself to your business.",
  versusMark: "molds itself to your business",
  // the demo's FDE slide (lib/demo_page.js fdeBeat), its point on the marker
  fdeHead: "A forward-deployed engineer works inside your business, and builds around it.",
  fdeMark: "your business",
  free: "Whatever your current systems leave out, you choose what gets built. Name the gap in your own words, and Hubris builds it on your invoices.",
  who: "Your demo is with him.",
  // the founder's pick of 2026-12-12 for the white space under the hero, in place of "Trusted by users of Cin7, Shopify,
  // HubSpot and Choco" (untrue: no business uses Hubricon yet). A sentence about how Hubricon works, never a logo strip.
  keep: { tools: "Cin7, Shopify, HubSpot or Choco", line: "Keep them. We build what they leave out." },
};
/** The headline as text (the page's title) and as HTML: plain ink, since it names no money. */
export const pitchText = () => `${HOME.head} ${HOME.then}`;
const pitchHtml = () => `${esc(HOME.head)} <span class="then">${esc(HOME.then)}</span>`;
/** A phrase of a line on the marker, the demo's highlighter (never money). */
const onMark = (line, phrase) => esc(line).replace(esc(phrase), `<mark class="dm-mark">${esc(phrase)}</mark>`);
/** The line under it, the founder's risk reversal (2026-12-12: "after their first $1,000 charge, which is their
 *  initiation. They will never be charged again until that $1,000 is proven every single month"), from data/offer.json. */
export const promise = (offer = json("data/offer.json")) =>
  `Your first ${usd(offer.monthly_fee_usd)} starts it. After that, you only pay in a month we've brought you ${usd(offer.proven_to_charge_usd)} in sales or savings.`;

/** Template software against Hubricon: the demo's drawing beside the four rows that set them apart (lib/demo_page.js). */
export function homeVersus() {
  const rows = VERSUS.map(([t, u]) => `
        <tr><td>${esc(t)}</td><td>${esc(u)}</td></tr>`).join("");
  return `
<section class="vsec home-vs" id="versus" aria-labelledby="versus-h">
  <div class="wrap">
    <div class="vhead">
      <h2 id="versus-h">${onMark(HOME.versusHead, HOME.versusMark)}</h2>
    </div>
    <div class="hf-body">
      <figure class="hf-fig">${COVER_FIG}</figure>
      <table class="hf-vs">
        <thead><tr><th scope="col">Template software</th><th scope="col">Hubricon</th></tr></thead>
        <tbody>${rows}
        </tbody>
      </table>
    </div>
  </div>
</section>`;
}

/** What a forward-deployed engineer does, in the demo's three steps, and where the role comes from beside it. */
export function homeFde() {
  return `
<section class="vsec home-fde" id="fde" aria-labelledby="fde-h">
  <div class="wrap">
    <div class="vhead">
      <h2 id="fde-h">${onMark(HOME.fdeHead, HOME.fdeMark)}</h2>
    </div>
    <ol class="hf-steps">${FDE_STEPS.map(([t, w], i) => `
      <li><span class="hf-n" aria-hidden="true">${i + 1}</span><p><b>${esc(t)}</b> ${esc(w)}</p></li>`).join("")}
    </ol>
    <p class="hf-end"><b>Hubricon is your FDE.</b> Hubris, our engine, does the building. <span class="hf-src">${esc(FDE_SOURCE)}</span></p>
  </div>
</section>`;
}

/** The close: creative freedom, in so many words, then the one button again with the price under it. On the paper, not
 *  a band: the page is white space to its last line. */
export function homeClose(offer = json("data/offer.json")) {
  return `
<section class="vsec home-close" id="close" aria-labelledby="close-h" data-dock-hide>
  <div class="wrap">
    <h2 id="close-h" class="hc-free"><mark class="dm-mark">Creative freedom.</mark> ${esc(HOME.free)}</h2>
    <div class="cta home-cta"><a class="btn btn-lg" href="${CALL.href}" data-cta="close">${esc(CALL.label)} ${arrow}</a></div>
    <p class="cta-note">${priceLine(offer)}</p>
  </div>
</section>`;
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
  <h1 id="headline">${pitchHtml()}</h1>
  <p class="lede">${onMark(HOME.line, "creative freedom")}</p>
  <div class="cta home-cta"><a class="btn btn-lg" href="${CALL.href}" data-cta="hero">${esc(CALL.label)} ${arrow}</a></div>
  <p class="home-terms">${esc(promise(offer))}</p>
  <p class="home-who"><span class="home-face" aria-hidden="true">HS</span><span><b>Hagen Simmons</b>, founder · Dallas, Texas. ${esc(HOME.who)}</span></p>
  <p class="home-keep">Already on <b>${esc(HOME.keep.tools)}</b>? ${esc(HOME.keep.line)}</p>
</div>`,
      "home-versus": homeVersus(),
      "home-fde": homeFde(),
      "home-close": homeClose(offer),
      "home-dock": V.dock({ label: CALL.label, href: CALL.href }),
      "home-jsonld": `<script type="application/ld+json">
${JSON.stringify({
        "@context": "https://schema.org", "@type": "ProfessionalService", name: "Hubricon", url: "https://www.hubricon.com/",
        description: `Hubricon is a business's forward-deployed engineer: it molds itself to how the business runs and builds what its current systems leave out. The first ${usd(offer.monthly_fee_usd)} starts it; after that, a month is paid only once Hubris has made the business ${usd(offer.proven_to_charge_usd)} in it, on its own numbers.`,
        priceRange: `${fee}/month`, founder: { "@type": "Person", name: "Hagen Simmons", jobTitle: "Founder" }, areaServed: "US",
      }, null, 2)}
</script>`,
    },
    fill: { offer_fee: fee, charge_line: esc(offer.charge_line) },
  };
}

/* ------------------------------------------------------------ shared pieces ---- */
/** Numbered lines on the home page's pattern (assets/home.css .hf-steps): a bold lead, then its one sentence. */
export function numbered(items, cls = "") {
  return `<ol class="hf-steps${cls ? ` ${cls}` : ""}">${items.map(([t, w], i) => `
      <li><span class="hf-n" aria-hidden="true">${i + 1}</span><p><b>${esc(t)}</b> ${esc(w)}</p></li>`).join("")}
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
// /offer, rebuilt on 2026-12-12 (evening) for the FDE offer (CLAUDE.md, "Amended by the founder, 2026-12-12 (evening)").
// Hagen: "Get rid of the whole ordering thing. That's not what they're paying for. If they want to build that, they can."
// So no ordering page, no phone and no stack of what it builds: on the home page's white space, the promise and the price,
// centred, with the one button and what it does; what the owner gets, four lines (their invoices read, their lists ready
// the first morning, what their systems leave out built from shared parts on their invoices, through their own AI if they
// use one, and every note in their name shown to them first); the month-by-month price on the page's one blue band; and the close, the button again and where each
// promise is written. Its days and dollars are data/offer.json's; its own words stay under 180 (the founder, 2026-11-30:
// "so many words that people don't want to read").
export const OFFER = {
  head: "Hubricon is your forward-deployed engineer.",
  getsHead: "What you get.",
  // the FDE as built (docs/build/FDE.md's one rule; docs/build/OWN.md): what an owner's AI builds is composed from parts
  // every owner shares, on their own files, and only shows on their Today; a note in their name waits there first
  // (terms.html, "What Hubricon does": every planned move shows in the app with a "Stop this" button)
  // nothing here needs an AI (Hagen, 2026-12-13: "Works without AI; the owner's AI amplifies"): the lists are proposed in
  // the app and kept with a tap (lib/own_propose.js); an owner who uses an AI connects it to ask for more
  gets: [
    ["It reads your invoices.", "The export your accounting software makes."],
    ["Your lists, ready the first morning.", "From what you tell Hagen. Keep them with a tap."],
    ["It builds what your systems leave out.", "Ask your AI, if you use one. Built from shared parts, on your invoices."],
    ["It shows you first.", "What it builds sends nothing. A note in your name waits on Today, and you can stop it."],
  ],
  close: "See what we&#39;d build around you.",
};
/** Where each promise is written down, under the close's button. */
export const OFFER_WRITTEN = [{ label: "The terms", href: "/terms#card-plan" }, { label: "Your data", href: "/your-data" }, { label: "Check our work", href: "/verify" }];
/** Under the main button: what the booking page asks for. */
export const OFFER_NEXT = "Next: a 20-minute Google Meet with Hagen.";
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
      <h2>${esc(`After today, you only pay in a month we've brought you ${proven} in sales or savings.`)}</h2>
    </div>
    <ol class="fb-time">${stop("Today", `You pay ${fee} and send your invoices.`)}${stop("Each month after", "Notes and new prices go out, checked on your invoices.")}${stop(`Reached ${proven}`, `${fee} for that month.`, "is-fork")}${stop(`Short of ${proven}`, "You don't pay for it.", "is-fork is-lead")}
    </ol>
  </div>
</section>`;
}
export function offerBlocks() {
  const offer = json("data/offer.json");
  return {
    // the promise and the price, centred, the one way forward (Book a demo) and what it does, all from data
    "offer-hero": `
<div class="wrap home-head">
  <span class="label">The offer</span>
  <h1 id="offer-h">${esc(OFFER.head).replace("forward-deployed", '<span class="nw">forward-deployed</span>')} <span class="then">${usd(offer.monthly_fee_usd)} a month.</span></h1>
  <p class="offer-promise">${esc(promise(offer))}</p>
  <div class="cta home-cta"><a class="btn btn-lg" href="${CALL.href}" data-cta="offer">${esc(CALL.label)} ${arrow}</a></div>
  <p class="offer-next">${esc(OFFER_NEXT)}</p>
</div>`,
    "offer-gets": `
<section class="vsec home-fde" id="included" aria-labelledby="included-h">
  <div class="wrap">
    <div class="vhead">
      <h2 id="included-h">${esc(OFFER.getsHead)}</h2>
    </div>
    ${numbered(OFFER.gets, "offer-gets")}
  </div>
</section>`,
    "offer-back": offerBack(offer),
    // the one button again, and the three places its promises are written down
    "offer-close": `
<section class="vsec home-close" id="close" aria-labelledby="close-h" data-dock-hide>
  <div class="wrap">
    <h2 id="close-h" class="hc-free">${OFFER.close}</h2>
    <div class="cta home-cta"><a class="btn btn-lg" href="${CALL.href}" data-cta="offer-close">${esc(CALL.label)} ${arrow}</a></div>
    <p class="cc-links">${OFFER_WRITTEN.map((l) => `<a href="${esc(l.href)}">${esc(l.label)}</a>`).join('<span aria-hidden="true"> · </span>')}</p>
  </div>
</section>`,
  };
}

/* --------------------------------------------------------------- /how-it-works ---- */
// /how-it-works, rebuilt on 2026-12-12 (evening) for the FDE offer, on the home page's white space. Hagen: "Get rid of the
// whole ordering thing." So no ordering page, no phone and nothing about customers reordering: the promise, centred; three
// steps from the demo on (the demo with Hagen; their lists ready the first morning, kept with a tap; more asked for
// through their own AI, if they use one: Hagen, 2026-12-13, "Works without AI; the owner's AI amplifies"), and the
// month that is paid only once it has made them the amount; what Hubricon never does (change their books, send in their
// name without showing them first, let their AI send or charge); what makes a month's amount, on Henderson Supply's moves
// (assets/demo-henderson.json, "An invented example"), which keeps the footer's word true; the questions; the close. Every
// figure is data/offer.json's or the code's (lib/agent.js).
export const HOW = {
  head: "How Hubricon molds itself to your business.",
  lede: "Hubris reads your invoices and has your first lists ready the first morning. If you use an AI, connect it and ask for what your systems leave out, in your own words.",
  next: "Pick a time for a 20-minute Google Meet with Hagen. Add your invoice export, and the demo runs on your own numbers.",
  stepsHead: "From the demo to what you keep.",
  neverHead: "What it never does.",
  close: "See what we&#39;d build around you.",
};
/** The three steps from the demo on: each says only what is built (lib/demo_page.js, lib/own_propose.js, lib/owner_mcp.js, lib/mcp/lists.js). */
export const HOW_STEPS = [
  ["The demo, with Hagen.", "How you run, what your systems leave out, and what we'd build around you."],
  ["Your lists, ready the first morning.", "From what you told Hagen and what your customers buy, each worked out on your invoices with today's names. Keep the ones you want on your Today with a tap."],
  ["Ask for more, if you use an AI.", "Connect Claude, ChatGPT, Gemini or another AI app with a key from your app, and say what you need in your own words. Hubris builds it from shared parts on your invoices. Keep it, or take it out."],
];
const stopWindow = () => (STOP_WINDOW_HOURS === 24 ? "a day" : `${STOP_WINDOW_HOURS} hours`);
/** What it never does, each as the terms say it: no sign-in to the owner's books (terms.html, "What stays yours to
    decide"); every planned move shown first, inside the house rules for a day, outside them until a yes (lib/agent.js
    STOP_WINDOW_HOURS); and what the owner's AI sends Hubricon is a proposal for Hagen (terms.html, "ChatGPT or Claude
    can read it"; a watch it saves only shows, docs/build/OWN.md). */
export const HOW_NEVER = () => [
  ["Change your books.", "It has no sign-in to your bank or your accounting software. It reads the files you send."],
  ["Send in your name without showing you first.", `Every note waits on your Today. Outside the rules you set, it waits for your yes; inside them, ${stopWindow()}, so you can stop it.`],
  ["Let your AI send or charge.", "What your AI builds through Hubricon only shows on your Today. A move it suggests is a proposal for Hagen to read."],
];
/**
 * What makes a month's amount, on Henderson's own moves: each one as Today shows it (lib/owner_calls.js coming), with what
 * Hubris expects from it in its first days, and whether it waits for a yes. A note to an account, a price brought up to
 * date: none is about taking an order. Nothing on it says what any move made: they are written down, not yet checked.
 * Throws if the sample stops having a waiting note, a waiting price and a note inside the rules.
 */
export function howRecord(demo = json("assets/demo-henderson.json"), offer = json("data/offer.json")) {
  const coming = (demo.calls?.coming ?? []).filter((m) => !/\border/i.test(m.move));
  const pick = [
    coming.find((m) => m.needsYes && m.side === "attack"),
    coming.find((m) => m.needsYes && m.side === "defense"),
    coming.find((m) => !m.needsYes && m.side === "attack"),
  ];
  if (pick.some((m) => !m)) throw new Error("/how-it-works: assets/demo-henderson.json needs a waiting note, a waiting price and a note inside the rules");
  const days = MEASURE_AFTER_DAYS;
  return `
    <div class="vhead">
      <p class="eyebrow-rule"><span>Your Record</span></p>
      <h2 id="record-h">What makes a month&#39;s ${usd(offer.proven_to_charge_usd)}.</h2>
      <p class="lede">Hubris&#39;s own moves: a note to an account going quiet, a price brought up to date, a cost cut. Each is written down before it goes out, and checked on your own numbers over the ${days} days after.</p>
    </div>
    <figure class="hr">
      <p class="hr-bar"><span class="mono">Record · ${esc(demo.business)}</span><span class="mono">${Word(pick.length)} moves written down</span></p>
      <ol class="hr-list">${pick.map((m) => `
        <li><p class="hr-who">${esc(m.who)}</p><p class="hr-move">${esc(m.move)}</p>`
        + `<p class="hr-exp">Hubris expects <b class="money">${esc(m.range)}</b> from it in its ${days} days.</p>`
        + `<p class="hr-when">${esc(m.when)}</p></li>`).join("")}
      </ol>
      <figcaption><span class="label label-box">An invented example</span> Henderson Supply&#39;s moves, each written down before it goes out.</figcaption>
    </figure>
    <p class="hr-more"><a href="/terms#card-counts">What counts toward a month</a></p>`;
}
/** The questions an owner asks before the demo, each answered in a sentence or two, the figures data/offer.json's. */
export function howFaq(offer = json("data/offer.json")) {
  const fee = usd(offer.monthly_fee_usd), proven = usd(offer.proven_to_charge_usd);
  const qs = [
    ["software", "Do I change my accounting software?", `No. Hubris reads the invoice export it already makes, from QuickBooks, Xero, NetSuite, Sage or a spreadsheet, and never changes your books. <a href="/your-data">What we can see, and what we can&#39;t</a>.`],
    ["ai", "Which AI can I connect?", `Claude, ChatGPT, Gemini or another AI app you use. Your key reaches only your business, and it stops when you make a new one or turn it off in your app. <a href="/privacy#llm">What we keep</a>.`],
    ["build", "What can I ask it to build?", "What your systems leave out, in your own words, like a list every Monday of anyone who buys fryer oil and hasn&#39;t in two weeks. Hubris builds it from shared parts, and it shows on your Today, worked out fresh from your files each time."],
    ["no-ai", "Do I need an AI app?", "No. Your first lists are ready the first morning, built from what you told Hagen and what your customers buy, and you keep them with a tap. Hubris reads your invoices and puts its moves on your Today either way. An AI app lets you ask for more in your own words."],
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
<div class="wrap home-head">
  <span class="label">How it works</span>
  <h1 id="hw-h">${esc(HOW.head)}</h1>
  <p class="lede">${esc(HOW.lede)}</p>
  <div class="cta home-cta"><a class="btn btn-lg" href="${CALL.href}" data-cta="how-hero">${esc(CALL.label)} ${arrow}</a></div>
  <p class="home-terms">${esc(promise(offer))}</p>
  <p class="how-next">${esc(HOW.next)}</p>
</div>`,
    "how-steps": `
    <div class="vhead">
      <p class="eyebrow-rule"><span>Three steps</span></p>
      <h2>${esc(HOW.stepsHead)}</h2>
    </div>
    ${numbered(HOW_STEPS)}
    <p class="hf-end"><b>Then, month by month.</b> ${esc(`After your first ${usd(offer.monthly_fee_usd)}, a month is paid only once it has brought you ${usd(offer.proven_to_charge_usd)} in sales or savings, on your own numbers.`)}</p>`,
    "how-never": `
    <div class="vhead">
      <h2 id="never-h">${esc(HOW.neverHead)}</h2>
    </div>
    <ul class="hw-never">${HOW_NEVER().map(([t, w]) => `
      <li><b>${esc(t)}</b><span>${esc(w)}</span></li>`).join("")}
    </ul>`,
    "how-record": howRecord(undefined, offer),
    "how-faq": howFaq(offer),
    "how-close": `
    <h2 id="book-h" class="hc-free">${HOW.close}</h2>
    <div class="cta home-cta"><a class="btn btn-lg" href="${CALL.href}" data-cta="how">${esc(CALL.label)} ${arrow}</a></div>
    <p class="cta-note">${esc(promise(offer))}</p>`,
  };
}
