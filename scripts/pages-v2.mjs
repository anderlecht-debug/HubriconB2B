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
import { orderScreen } from "../lib/order_page.js";
import { GRADE_WORDS } from "../lib/owner_verdict.js";
import { MEASURE_AFTER_DAYS, STOP_WINDOW_HOURS } from "../lib/agent.js";
import { GRADING } from "../lib/calls.js";
import { BUILT } from "../lib/demo.js";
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
  `Your first ${usd(offer.monthly_fee_usd)} starts it. After that, you only pay in a month we've made you ${usd(offer.proven_to_charge_usd)}.`;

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
/** Under the main button: what the booking page asks for (a time for the Meet; the invoice export is optional). */
/** Where each promise is written down, under the close's button. */
export const OFFER_WRITTEN = [{ label: "The terms", href: "/terms#card-plan" }, { label: "Your data", href: "/your-data" }, { label: "Check our work", href: "/verify" }];
export const OFFER_NEXT = "Next: pick a time for a 20-minute Google Meet with Hagen.";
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
    // the outcome, the price, the promise and the one way forward (Book a demo), all from data
    "offer-hero": `
      <span class="label">The offer</span>
      <h1 id="offer-h">Orders taken. Accounts kept. <span class="then">${usd(offer.monthly_fee_usd)} a month.</span></h1>
      <p class="offer-promise">${esc(promise(offer))}</p>
      <div class="cta"><a class="btn btn-lg" href="${CALL.href}" data-cta="offer">${esc(CALL.label)} ${arrow}</a></div>
      <p class="offer-next">${OFFER_NEXT}</p>`,
    "offer-phone": homePhone(undefined, { caption: "" }),
    "offer-stack": offerStack(),
    "offer-back": offerBack(offer),
    // the promise beside the button that acts on it, and the three places it is written down
    "offer-close": V.closeCard({ title: "See what we&#39;d build around you.", button: { label: CALL.label, href: CALL.href, cta: "offer-close" }, note: esc(promise(offer)), links: OFFER_WRITTEN }),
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
  closeSub: "Pick a time for a 20-minute Google Meet with Hagen. Add your invoice export, and the demo runs on your own numbers.",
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
    <div class="cta hr-cta"><a class="btn" href="${CALL.href}" data-cta="how-record">${esc(CALL.label)} ${arrow}</a><span class="cta-note">On the demo, the moves Hubris would write down from your own invoices.</span></div>`;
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
      <div class="cta"><a class="btn btn-lg" href="${CALL.href}" data-cta="how-hero">${esc(CALL.label)} ${arrow}</a></div>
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
    "how-close": V.closeCard({ title: esc(HOW.close), sub: HOW.closeSub, button: { label: CALL.label, href: CALL.href, cta: "how" }, note: esc(promise(offer)) }),
  };
}
