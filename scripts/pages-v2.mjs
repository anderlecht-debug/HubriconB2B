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
import { firstMoves, readExport, bankModel, paidModel, FIRST_CALL_DAYS } from "../lib/start.js";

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

/** The price move as two lines of arithmetic, for the home page's first screen: its count times its raise,
    and the jobs it assumes are lost, at the new price. The same sums priceLedger checks. */
function priceSums(pm) {
  const most = pm.per_month * (pm.to - pm.from), lost = pm.assumed_lost * pm.to;
  priceLedger(pm);   // throws unless the range is exactly these two sums
  return [
    { glyph: "plus", what: `${pm.per_month} jobs × ${usd(pm.to - pm.from)}`, eff: `+${usd(most)}`, money: true },
    { glyph: "users", what: `If ${pm.assumed_lost} fewer book × ${usd(pm.to)}`, eff: `−${usd(lost)}`, money: true },
  ];
}

/** The referee at work on the invented shop, three screens a contractor reads in seconds (the founder,
    2026-11-30: "I want it to be painfully obvious"): BEFORE, a raise sized in dollars before the price
    changes; AFTER, what each move made beside what we said, the miss kept; FOUND, the bill in his bank
    file that crept up. Each is labelled "An invented example"; every figure is the example's own
    arithmetic; the still frame is the first. No sub-labels, so each row is one line on a phone. */
export function refereeReel({ id = "reel-referee", ex = json("data/referee-example.json"), still = 0 } = {}) {
  const b = ex.bank, pm = ex.price_move, R = refereeCalls(ex);
  const up = b.crept.to - b.crept.from;
  if (!ex.calls.every((x) => x.short)) throw new Error("referee example: every call needs its short name for the reel");
  return V.reel({
    id, label: ex.label, fig: "Fig. 01", still,
    screens: [
      { kind: "ledger", step: "Before", url: "hubricon.com/portal",
        title: `${pm.job} · ${usd(pm.from)} → ${usd(pm.to)}`,
        figure: { value: rangeText(pm.range), from: 0, money: true, k: "a month" },
        lines: priceSums(pm),
        caption: ["Sized in dollars,", "in writing before a price changes."] },
      { kind: "table", step: "After", url: "hubricon.com/portal", head: ["Move", "We said", "Measured", "Landed?"], money: true, oneLine: true,
        rows: R.rows.map((r) => ({ what: r.short, a: rangeText(r.range), b: `+${usd(r.graded)}`, mark: r.hit ? "hit" : "miss", gap: "" })),
        marks: { hit: "Landed in its range", miss: "Missed its range" }, legend: "✓ landed in its range · ✗ missed it",
        caption: ["Checked on your own numbers.", `The miss${R.misses === 1 ? "" : "es"} stay${R.misses === 1 ? "s" : ""}.`] },
      { kind: "chain", step: "Found", url: "hubricon.com/start",
        links: [
          { glyph: "file", title: b.file, sub: `${b.months} months` },
          { glyph: "receipt", title: b.crept.vendor, sub: `${usd(b.crept.from)} → ${usd(b.crept.to)}` },
        ],
        figure: { value: `+${usd(up)}`, from: 0, money: true, k: "a month" },
        caption: ["From its bank file:", `one bill crept up ${usd(up)}.`] },
    ],
  });
}

/* ------------------------------------------------- the home page: the card-saved screen ---- */
// The founder, 2026-11-30 ("yes follow the recommendation"): between the promise and the close, a still
// of what /start shows the second a card is saved. Every figure is lib/start.js run, at build time, on the
// made-up A/C shop's bank file the tests already read; the day the card is saved is fixed, so the page
// changes only when the code or the file does (the stale-page test catches either).
export const SAVED_EXAMPLE = {
  file: "scripts/fixtures/bank/MADE-UP-chase-checking.csv",
  savedAt: "2026-11-30T15:00:00Z",
  timeZone: "America/Chicago",
  label: "An invented example · a made-up A/C shop's bank file",
  head: "The second your card is saved.",
  line: "Your own bank file, read back: what goes out, where we start.",
};
/** What /start's State C reads back on the made-up shop's file: lib/start.js paidModel, nothing typed. */
export function savedModel(ex = SAVED_EXAMPLE) {
  const name = ex.file.split("/").pop();
  const { parsed } = readExport(name, read(ex.file));
  const bank = bankModel({ name, parsed });
  const at = Date.parse(ex.savedAt);
  const w = paidModel({ bank, savedAt: at, today: new Date(at), timeZone: ex.timeZone });
  if (!w || !w.year) throw new Error("the card-saved example: the made-up file no longer leads with a yearly figure; choose the band again");
  return w;
}
/** The card-saved screen, still and finished, in a browser frame: the flag, the yearly figure, the first
    call as a card, the rail's four steps (their titles; the lines under them are /start's own). */
export function savedBand(ex = SAVED_EXAMPLE) {
  const w = savedModel(ex);
  return `
<section class="vsec saved" id="saved" aria-labelledby="saved-h">
  <div class="wrap">
    <div class="vhead">
      <h2 id="saved-h">${esc(ex.head)}</h2>
      <p class="lede">${esc(ex.line)}</p>
    </div>
    <figure class="pframe saved-frame"><div class="app">${V.wbar({ url: "hubricon.com/start · card saved", right: '<span class="wbar-tag">Fig. 02</span>' })}
      <div class="pw pw-mock" data-v-play>
        <p class="pw-flag"><span class="pw-tick" aria-hidden="true">✓</span><span>${esc(w.flag)}</span></p>
        <div class="pw-year">
          <p class="pw-num"><span class="money" data-v-count data-from="0">${esc(w.year.figure)}</span></p>
          <p class="pw-unit">${esc(w.year.unit)}</p>
        </div>
        <div class="pw-call">
          <p class="pw-call-k"><span>First call</span><span>Draft</span></p>
          <p class="pw-call-what">${esc(w.first.what)}</p>${w.first.worth ? `
          <p class="pw-call-worth"><span class="money">${esc(w.first.worth)}</span></p>` : ""}
          <p class="pw-call-move">${esc(w.first.move)}</p>
        </div>
        <ol class="pw-rail">${w.rail.map((r, i) => `
          <li${r.done ? ' class="done"' : ""}><span class="n">${r.done ? "✓" : `0${i + 1}`}</span><span><b>${esc(i === 2 ? `First sealed call within ${FIRST_CALL_DAYS} days` : r.k)}</b></span></li>`).join("")}
        </ol>
      </div>
      <div class="reel-foot"><span class="label label-box">${esc(ex.label)}</span></div>
    </div></figure>
  </div>
</section>`;
}

/* ------------------------------------------------------------------ the home page ---- */
// The founder, 2026-11-30: "There's still so many words that people don't want to read, and it's kind of
// confusing to see what exactly Hubricon does. I want it to be painfully obvious." Two bands: the promise,
// with the reel between its words and the button, and the close on the blue.
export const HOME = {
  prompt: "Free, before any card.",
  close: "See the dollars first.",
};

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
      "home-prompt": V.promptCard({ prompt: HOME.prompt, glyph: "file", button: { label: CALL.label, href: CALL.href, cta: "hero" }, ghost: { label: "How it works →", href: "/how-it-works" } }),
      "home-reel": refereeReel({ id: "reel-home" }),
      "home-saved": savedBand(),
      "home-close": V.fullbleedClose({ id: "close", title: esc(HOME.close), button: { label: CALL.label, href: CALL.href, cta: "close" }, note: priceLine(offer) }),
      "home-dock": V.dock({ label: CALL.label, href: CALL.href }),
      "home-jsonld": `<script type="application/ld+json">
${JSON.stringify({
        "@context": "https://schema.org", "@type": "ProfessionalService", name: "Hubricon", url: "https://www.hubricon.com/",
        description: "The referee of an owner's money moves: each price change and cost cut Hubricon finds, and each move the owner sends, sized in dollars before the owner makes it, then checked on the owner's own invoices and bank statement.",
        priceRange: `${fee}/month`, founder: { "@type": "Person", name: "Hagen Simmons", jobTitle: "Founder" }, areaServed: "US",
      }, null, 2)}
</script>`,
    },
    fill: { offer_fee: fee, charge_line: esc(offer.charge_line) },
  };
}

/* ------------------------------------------------------------ shared pieces ---- */
/** The invented shop's Record as a still frame: every call, called and graded (the hero's still screen). */
export function recordFrame({ ex = json("data/referee-example.json"), fig = "" } = {}) {
  const R = refereeCalls(ex);
  return V.frame({
    url: "hubricon.com/portal", tabs: ["Your Record", "Calls", "Grades"], status: "2 months", label: ex.label, fig,
    screen: { kind: "table", head: ["The call", "Called before", "Graded after", "Landed?"],
      rows: R.rows.map((r) => ({ what: r.call, sub: `${r.kind} · ${r.basis}`, a: rangeText(r.range), b: `+${usd(r.graded)}`, mark: r.hit ? "hit" : "miss", gap: r.gap })),
      marks: { hit: "Landed in its range", miss: "Missed its range" }, legend: "✓ landed in its range · ✗ missed it · dollars kept a month",
      caption: [`${Word(R.hits)} of ${word(R.rows.length)} calls landed in range.`, `The miss${R.misses === 1 ? "" : "es"} stay${R.misses === 1 ? "s" : ""} on the Record.`] },
  });
}
/**
 * The kinds of grade, each saying how it is known (referee-copy.md, part 4). A price is read from
 * invoices, which count the price paid and the jobs done; a customer who said no leaves none. A new
 * card rate is isolated: the fee moves with how much is paid by card, so the grade is the rate on the
 * next statement (fees over card sales) times the card sales taken, never the bill alone.
 */
export const GRADES = [
  { k: "Direct", glyph: "check", t: "The charge stopped.", s: "Read on your next statement: a cut shows as a debit that drops or stops." },
  { k: "Isolated", glyph: "card", t: "The rate, not the bill.", s: "A new card rate: your next statement's fees over card sales, times the sales you took." },
  { k: "Price realised", glyph: "receipt", t: "What customers paid.", s: "Read from your invoices: what each job sold for, and how many were done, before and after." },
  { k: "Forecast check", glyph: "scale", t: "Inside the range, or out.", s: "Your numbers landed inside the sealed range, or outside it. Either way it stays." },
];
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
/** The close every page ends on: the copy chief's line, the one button, the price as the checkout charges it today. */
export function closeBlock(cta) {
  return V.closeCard({ title: `See which one ${V.chip("paid.", { money: true })}`, button: { label: CALL.label, href: CALL.href, cta }, note: priceLine() });
}
/**
 * The check, as a terminal: what the export's own checker does, run in an export's folder on the file
 * every export holds (RECORD_FILE), so the command the button copies is the one that works on any
 * client's export. Its log is what the checker prints, on the invented shop's Record.
 */
export function checkTerminal(ex = json("data/referee-example.json")) {
  const R = refereeCalls(ex);
  const cmd = `node verify-record.mjs ${RECORD_FILE}`;
  return V.terminal({
    bar: ["verify-record.mjs", RECORD_FILE, "intact"], about: cmd,
    title: "Don't trust us. Check us.",
    body: "Every Record export carries its own checker. Run it in the export's folder, or drop the export on hubricon.com/verify: each entry against its seal, in the order sealed, nothing taken out.",
    cmd, link: { label: "Check a Record", href: "/verify" },
    list: { k: "what-it-checks", items: [
      { t: "Each entry against its seal", s: "A call says today what it said the moment it was sealed, before its email went out." },
      { t: "The order it was sealed in", s: "Entries in the order they were sealed, with nothing taken out." },
      { t: "Each grade against its call", s: "Every grade answers the call it claims to, and says how it is known." },
    ] },
    // the checker's own lines (scripts/verify-record.mjs main): the count, then OK
    log: { k: "check.log", n: `${R.rows.length * 2} entries`, lines: [
      { p: "›", t: `${R.rows.length * 2} entries: ${R.rows.length} called, ${R.rows.length} measured` },
      { p: "✓", tone: "ok", t: CHECK_OK },
    ] },
    status: ["INTACT", RECORD_FILE], label: ex.label,
  });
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
    "manifesto-visual": V.frame({ url: "hubricon.com/portal", label: ex.label, fig: "Fig. 01",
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
/** /start's first screen opens on what a bank file becomes: the invented shop's statement, read in the
    browser, its recurring charges, the one that crept up, its card fees. No money class (the page's one
    blue is its headline's money word) and no link or button (the page names its own). */
export function startBlocks() {
  const ex = json("data/referee-example.json"), b = ex.bank;
  return {
    "start-visual": V.frame({ url: "hubricon.com/start", label: ex.label, fig: "Fig. 01",
      screen: { kind: "flow", cols: ["Your file", "Read here", "Found"],
        source: { glyph: "file", title: b.file, sub: `${b.months} months · ${n(b.lines)} lines` },
        targets: [
          { title: "Recurring charges", sub: `${b.recurring.count} charges, ${usd(b.recurring.monthly)} a month`, chip: "monthly" },
          { title: "Went up", sub: `${b.crept.vendor}: ${usd(b.crept.from)} to ${usd(b.crept.to)}`, chip: `+${usd(b.crept.to - b.crept.from)}` },
          { title: "Card fees", sub: `${usd(b.card_fees.monthly)} a month to ${b.card_fees.processor}`, chip: "fees" },
        ],
        caption: ["Read in this browser, line by line.", "What comes back, and what crept up."] } }),
  };
}

/* ----------------------------------------------------------------- /case-study ---- */
/** The proof page opens on the store study, played as the sequence: real public data, labelled so. */
export function caseBlocks() {
  return { "cs-reel": storeStudyReel({ id: "reel-store" }) };
}

/* ---------------------------------------------------------------------- /offer ---- */
// /offer, cut to its value stack on 2026-11-30 (the founder: "There's still so many words that people
// don't want to read"): one call beside the price, four lines of what it buys, the first moves, your part,
// where it is written down, and the close.
export const BUYS = [
  "Every call checked by the founder",
  "Each move, ours or yours, in dollars first",
  "Each one checked on your own numbers",
  "Export your Record free, any day",
];
/** One call of the invented shop, start to check: the raise, what we said before, what it made after. */
export function callCard({ ex = json("data/referee-example.json"), fig = "" } = {}) {
  const pm = ex.price_move, R = refereeCalls(ex);
  const c = R.rows.find((r) => r.call === `${pm.job}, ${usd(pm.from)} to ${usd(pm.to)}`);
  if (!c || c.range.join() !== pm.range.join()) throw new Error("referee example: the price move is not one of its calls");
  return V.frame({ url: "hubricon.com/portal", label: ex.label, fig,
    screen: { kind: "ledger", title: `${pm.job} · ${usd(pm.from)} → ${usd(pm.to)}`,
      figure: { value: rangeText(pm.range), money: true, k: "a month, in writing before" },
      // the working: the two sums the range is, its low end an assumption ("If"); then what the invoices
      // measured, a month, on the comparison the terms grade a price on, the season left in (job 7)
      lines: [...priceSums(pm), { glyph: c.hit ? "check" : "cross", mark: c.hit ? "hit" : "miss", what: "Then measured", eff: `+${usd(c.graded)} a month`, money: true }],
      caption: [`On ${c.basis},`, "season not taken out."] } });
}
export function offerBlocks() {
  const offer = json("data/offer.json");
  return {
    "offer-record": callCard({ fig: "Fig. 01" }),
    "offer-buys": `<div class="worklist buys" data-v-play>
  <div class="wl-head"><span>No.</span><span>What $${n(offer.monthly_fee_usd)} a month buys</span></div>
  <ol>${BUYS.map((t, i) => `
    <li style="--i:${i}"><span class="mono-n" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span><div><p class="wl-t">${esc(t)}</p></div></li>`).join("")}
  </ol>
</div>`,
    "offer-first": V.fullbleed({ id: "first", eyebrow: "The first moves", title: "We start where the check comes fastest.", cards: [
      { glyph: "receipt", title: "What you charge", sub: "Checked on invoices, 6 weeks before and after.", href: CALL.href, go: "" },
      { glyph: "card", title: "What you pay", sub: "Checked on your next statement.", href: CALL.href, go: "" },
    ] }),
    "offer-part": stepCards([
      { glyph: "file", time: "Each month", t: "Text a photo of your statement." },
      { glyph: "check", time: "Each call", t: "Make the move, or say no." },
      { glyph: "seal", time: "After", t: "Read your Record." },
    ]),
    "offer-close": closeBlock("offer-close"),
  };
}

/* --------------------------------------------------------------- /how-it-works ---- */
export function howBlocks() {
  const offer = json("data/offer.json"), ex = json("data/referee-example.json"), R = refereeCalls(ex);
  return {
    "how-iso": V.isoStack({
      layers: [{ label: "Your own records" }, { label: "Read and joined" }, { label: "Each move, sized in dollars" }, { label: "Sealed before you act", strong: true }, { label: "Graded on your numbers" }],
      tiles: [{ label: "Bank\nfile", glyph: "file" }, { label: "Invoices", glyph: "receipt" }, { label: "Prices", glyph: "card" }, { label: "Shopify", glyph: "store" }, { label: "Amazon", glyph: "box" }, { label: "Vendor\npitch", glyph: "ad" }, { label: "Software\ntip", glyph: "terminal" }, { label: "Your\nhunch", glyph: "user" }],
      callout: { k: "All refereed on", title: "Your Record", sub: "every call sealed before, graded after" },
      scale: "Five layers · file to grade",
    }),
    "how-steps": stepCards([
      { glyph: "file", time: "Today", t: "See your numbers.", html: "Drop your file on the page. Read in this browser." },
      { glyph: "card", time: "Today", t: "Pay on the page.", html: `<span data-fill="offer_fee">$${n(offer.monthly_fee_usd)}</span> a month. <span data-fill="charge_line">${esc(offer.charge_line)}</span>` },
      { glyph: "seal", time: "Every call", t: "We call it. You make it.", html: "Each call sealed with its dollars before you act, then graded. Misses stay on." },
    ]),
    "how-sheet": V.blueprint({ cols: 6, rows: 4, divider: "Sheet 2 · How a grade is known",
      block: { Project: ex.shop, "Fig.": "02 · Sealed, then graded", Data: ex.label, Sheet: "1 of 2" },
      inner: `
    ${V.vhead({ eyebrow: "Sheet 1 · Every call, sealed then graded", title: `Your Record: every call, ${V.chip("graded.")}`, lede: "The move, what it should earn, what it earned, and how we know." })}
    <div class="bp-grid">${recordFrame()}${V.worklist({ head: ["No.", "The calls", "Status"], active: 1, label: ex.label,
      rows: R.rows.map((r) => ({ title: r.call, short: r.call.split(",")[0], text: `${rangeText(r.range)} called · +${usd(r.graded)} graded · ${r.kind.toLowerCase()}`, flag: r.hit ? { text: "Landed", kind: "hit" } : { text: "Missed", kind: "miss" } })) })}</div>` }),
    "how-grades": gradeCards(),
    "how-who": V.brackets(V.titleBlock({ Founder: "Hagen Simmons", Trained: "Applied mathematics", Based: "Dallas", Reads: "Every call, before it reaches you" })),
    "how-check": checkTerminal(ex),
    "how-close": closeBlock("how"),
  };
}
