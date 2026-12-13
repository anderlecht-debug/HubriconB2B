// Offer terms on client surfaces: data/offer.json is the one place the offer's figures live.
//
// The assumption under test (the copy chief, 2026-12-11): "if data/offer.json changes, every client surface
// changes with it, and no surface states a term that disagrees". It is only partly true, so this file holds
// three things:
//
// 1. Today every surface that states an offer term states data/offer.json's figures, and the charge line
//    (itself typed text inside data/offer.json) says what the figures say.
// 2. A counterexample run: in a throwaway copy of the tree, every figure is moved (the fee 1,000 -> 1,200, the
//    proven amount 1,000 -> 1,500, a month's days 30 -> 45, a month's last day 75 -> 90) in data/offer.json and
//    in every mirror the other tests already pin to it (lib/checkout.js, lib/forest.js, engine golive.py), the
//    pages are rebuilt with scripts/build-pages.mjs, and every client surface is read for the OLD figures in a
//    sentence about the offer. Each one left is a figure typed by hand. TYPED below is the ledger of them, per
//    file, as a ceiling: a new one fails (derive it from data/offer.json or a mirror instead); one fixed passes,
//    and its count should then be lowered so it cannot come back.
// 3. Terms that the card plan does not have: a fee other than data/offer.json's stated as a monthly price,
//    the pre-6-December promise that the card is charged only once the money is proven, or the money back of
//    6 to 12 December (the founder, 2026-12-12: "one offer everywhere"). KNOWN_OTHER_TERMS is the ledger of the
//    ones on the site today; a new one fails.
//
// Run alone: node --test scripts/offer-terms.test.mjs (about a second; it copies no engine, docs or git).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readIn = (root, f) => fs.readFileSync(path.join(root, f), "utf8");
const offer = JSON.parse(readIn(ROOT, "data/offer.json"));
const usd = (v) => `$${Number(v).toLocaleString("en-US")}`;

// ---------------------------------------------------------------------------------------------------------
// Where a client reads an offer term: every served page, the lessons, the page and email builders, the
// checkout's words on Stripe's card page and receipt, the founder's call script (said aloud to the client)
// and the engine's client email.
export function surfaces(root) {
  const ls = (dir, re) => fs.existsSync(path.join(root, dir))
    ? fs.readdirSync(path.join(root, dir)).filter((f) => re.test(f) && !/\.test\.|fakes/.test(f)).map((f) => path.posix.join(dir, f))
    : [];
  return [
    ...ls(".", /\.html$/),
    ...ls("learn", /\.html$/),
    ...ls("lib", /(_page|mail|checkout|caller|demo_script)\w*\.js$/),
    ...(fs.existsSync(path.join(root, "engine/src/hubricon_engine/notify.py")) ? ["engine/src/hubricon_engine/notify.py"] : []),
  ].map((f) => f.replace(/^\.\//, "")).sort();
}

const ENT = { "&#39;": "'", "&quot;": '"', "&amp;": "&", "&nbsp;": " ", "&rarr;": "→", "&lt;": "<", "&gt;": ">" };
/** What a client reads: tags dropped from pages; comments dropped from code, so only its strings count. */
export function words(file, text) {
  if (file.endsWith(".html")) {
    return text.replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")
      .replace(/&#39;|&quot;|&amp;|&nbsp;|&rarr;|&lt;|&gt;/g, (m) => ENT[m]);
  }
  if (file.endsWith(".py")) return text.replace(/^\s*#.*$/gm, " ");
  return text.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " ").replace(/\s\/\/ .*$/gm, " ");
}

const sentences = (s) => s.split(/(?<=[.!?])\s+|\n+/).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);

// A sentence is about the offer when it speaks of the price or the charge.
const ABOUT_OFFER = /a month|\/mo\b|per month|today|you sign|back in full|money back|comes back|refund|prove|charged|first month|never before day|at the latest|after it began|starts (?:it|everything)|only pay|Pay \$/i;
// a day count alone is everywhere in the lessons ("last 30 days"); it is an offer term only beside the charge
const DAYS_ABOUT_OFFER = /back|refund|prove|charged|never before day|at the latest|after it began|each month runs/i;
const WORD = { 30: "thirty", 45: "forty-five", 75: "seventy-five", 90: "ninety" };
const money = (v) => new RegExp(`\\$${Number(v).toLocaleString("en-US").replace(/,/g, ",?")}(?![\\d]|,\\d)`);
const days = (d) => new RegExp(`\\b(?:${d}|${WORD[d] || d})[- ]days?\\b|\\bday (?:${d}|${WORD[d] || d})\\b`, "i");

/** Every sentence on every surface that states one of these figures in an offer term. */
export function offerSentences(root, figs) {
  const cash = [...new Set([figs.fee, figs.proven])].map(money), when = [days(figs.days), days(figs.last)];
  const hit = (s) => (ABOUT_OFFER.test(s) && cash.some((p) => p.test(s))) || (DAYS_ABOUT_OFFER.test(s) && when.some((p) => p.test(s)));
  const out = {};
  for (const f of surfaces(root)) {
    const hits = sentences(words(f, readIn(root, f))).filter(hit);
    if (hits.length) out[f] = hits;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// 1. Today: the charge line says what the figures say.
test("data/offer.json's charge line is its figures, not a second copy of them", () => {
  assert.equal(offer.charge_line,
    `${usd(offer.monthly_fee_usd)} today starts it. After that, ${usd(offer.monthly_fee_usd)} only for a month that's brought you ${usd(offer.proven_to_charge_usd)} in sales or savings. Cancel online.`,
    "charge_line is typed text inside data/offer.json: when a figure moves, rewrite it to match (the home page's close and /start print it)");
});

// 1b. Today: no surface states a fee, an amount or a day the offer does not have, in the offer's own sentences.
test("the promise says sales or savings everywhere, inside tags too (meta descriptions, link previews)", () => {
  // Hagen, 2026-12-13: the promise counts sales, so it is worded "brought you $1,000 in sales or savings". words()
  // drops tags, so this reads the raw file: a meta description or og:description is a client surface too.
  const bad = [];
  for (const f of surfaces(ROOT)) {
    const raw = readIn(ROOT, f).replace(/&#39;/g, "'");
    for (const m of raw.matchAll(/(?:we've|that's|it has|Hubris has) made you \$[\d,]+/g)) bad.push(`${f}: ${m[0]}`);
  }
  assert.deepEqual(bad, [], "the old promise wording is still on a surface");
});

test("every offer sentence on every surface uses today's figures", () => {
  const ok = new Set([usd(offer.monthly_fee_usd), usd(offer.proven_to_charge_usd)]);
  const bad = [];
  for (const f of surfaces(ROOT)) {
    for (const s of sentences(words(f, readIn(ROOT, f)))) {
      // the promise and the charge line, in any of their wordings
      const m = s.match(/only (?:pay in|for) a month (?:that's|that has|we've|it has|Hubris has) (?:made|brought) you (\$\d{1,3}(?:,\d{3})*)/);
      if (m && !ok.has(m[1])) bad.push(`${f}: ${s}`);
      const first = s.match(/(?:Your|the) first (\$\d{1,3}(?:,\d{3})*) starts/i);
      if (first && first[1] !== usd(offer.monthly_fee_usd)) bad.push(`${f}: ${s}`);
      const last = s.match(/by day (\d+) after it began/);
      if (last && Number(last[1]) !== offer.month_decided_day) bad.push(`${f}: ${s}`);
    }
  }
  assert.deepEqual(bad, [], "a surface states the promise with figures data/offer.json does not hold");
});

// ---------------------------------------------------------------------------------------------------------
// 2. The counterexample run.
const MOVED = { fee: 1200, proven: 1500, days: 45, last: 90 };
// Each mirror another test pins to data/offer.json, moved as a careful change would move it.
const MIRRORS = [
  ["lib/checkout.js", /MONTHLY_FEE_USD = \d+/, `MONTHLY_FEE_USD = ${MOVED.fee}`],
  ["lib/checkout.js", /MONTH_DAYS = \d+/, `MONTH_DAYS = ${MOVED.days}`],
  ["lib/checkout.js", /MONTH_DECIDED_DAY = \d+/, `MONTH_DECIDED_DAY = ${MOVED.last}`],
  ["lib/forest.js", /FEE_CENTS = [\d_]+;/, `FEE_CENTS = ${MOVED.fee * 100};`],
  ["lib/forest.js", /FIRST_PROVEN_CENTS = [\d_]+;/, `FIRST_PROVEN_CENTS = ${MOVED.proven * 100};`],
  ["lib/forest.js", /MONTH_DAYS = \d+;/, `MONTH_DAYS = ${MOVED.days};`],
  ["lib/forest.js", /MONTH_DECIDED_DAY = \d+;/, `MONTH_DECIDED_DAY = ${MOVED.last};`],
  ["engine/src/hubricon_engine/golive.py", /^PROVEN_TO_CHARGE_USD = [\d.]+/m, `PROVEN_TO_CHARGE_USD = ${MOVED.proven}.0`],
  ["engine/src/hubricon_engine/golive.py", /^MONTH_DAYS = \d+/m, `MONTH_DAYS = ${MOVED.days}`],
  ["engine/src/hubricon_engine/golive.py", /^MONTH_DECIDED_DAY = \d+/m, `MONTH_DECIDED_DAY = ${MOVED.last}`],
];

// The figures typed by hand, per file: sentences that kept the OLD figures after every figure was moved in
// data/offer.json and its mirrors. Measured 2026-12-11. Lower a count when a sentence is made to read its
// figures; never raise one: derive the new sentence instead.
const TYPED = process.env.OFFER_TERMS_DUMP ? {} : {
  "book.html": 1,                    // the promise, typed in lib/book.js (only the fee beside it is a data-fill)
  "case-study.html": 2,              // "$1,000 a month." and the charge line, typed into the page
  "learn/account-rhythm.html": 1,    // "If its first 30 days don't make you $1,000, you get your $1,000 back."
  "learn/capital-and-cash.html": 3,  // the price line: "$1,000 a month. $1,000 today. Back in full if our first 30 days ..."
  "learn/cost-to-serve.html": 1,
  "learn/fee-staircase.html": 3,
  "learn/forgotten-rebate.html": 1,
  "learn/operators-math.html": 3,
  "learn/price-curve.html": 3,
  "learn/shopify-margin.html": 3,
  "learn/slow-payer.html": 1,
  "learn/small-drop.html": 1,
  "learn/stale-price.html": 1,
  "lib/caller.js": 4,                // the call script, said aloud: THE DEAL, "How much is it?", two more
  "lib/checkout.js": 8,              // Stripe's card page and receipt: the days are read, "$1,000" is typed
  "lib/forest_page.js": 2,           // "a first $1,000 proven", "paying, at $1,000 a month"
  "manifesto.html": 4,               // "$1,000 a month, never a percentage" and the close's price line
  "privacy.html": 2,                 // "the first $1,000 the day you sign, refunded ... first 30 days ..."
  "start.html": 8,                   // "Pay $1,000 and start", "What $1,000 a month buys" ... (lib/start.js)
  "terms.html": 28,                  // the card plan's terms: every figure typed
};

let moved; // the moved copy's offer sentences, built once
function movedRun() {
  if (moved) return moved;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "offer-terms-"));
  const skip = new Set([".git", "node_modules", "docs", "archive", "engine", "brands", "runs", "teardowns", ".claude"]);
  for (const e of fs.readdirSync(ROOT)) {
    if (skip.has(e)) continue;
    fs.cpSync(path.join(ROOT, e), path.join(tmp, e), { recursive: true, dereference: false });
  }
  for (const d of ["engine/src", "engine/scripts"]) fs.cpSync(path.join(ROOT, d), path.join(tmp, d), { recursive: true, filter: (s) => !/__pycache__|\.venv/.test(s) });
  fs.symlinkSync(path.join(ROOT, "node_modules"), path.join(tmp, "node_modules"));

  const o = JSON.parse(readIn(tmp, "data/offer.json"));
  Object.assign(o, { monthly_fee_usd: MOVED.fee, proven_to_charge_usd: MOVED.proven, month_days: MOVED.days, month_decided_day: MOVED.last,
    charge_line: `${usd(MOVED.fee)} today starts it. After that, ${usd(MOVED.fee)} only for a month that's brought you ${usd(MOVED.proven)} in sales or savings. Cancel online.` });
  fs.writeFileSync(path.join(tmp, "data/offer.json"), JSON.stringify(o, null, 2) + "\n");
  for (const [f, re, to] of MIRRORS) {
    const s = readIn(tmp, f);
    assert.match(s, re, `${f} no longer holds ${re}: update MIRRORS in this test to where the figure lives now`);
    fs.writeFileSync(path.join(tmp, f), s.replace(re, to));
  }
  execFileSync(process.execPath, ["scripts/build-pages.mjs"], { cwd: tmp, stdio: "pipe" });
  moved = { tmp, hits: offerSentences(tmp, { fee: offer.monthly_fee_usd, proven: offer.proven_to_charge_usd, days: offer.month_days, last: offer.month_decided_day }) };
  return moved;
}

test("the counterexample run moves every figure the builders read", () => {
  const { tmp } = movedRun();
  const home = words("index.html", readIn(tmp, "index.html"));
  assert.ok(home.includes(`Your first ${usd(MOVED.fee)} starts it. After that, you only pay in a month we've brought you ${usd(MOVED.proven)} in sales or savings.`),
    "the home page's promise did not follow data/offer.json");
  assert.ok(words("offer.html", readIn(tmp, "offer.html")).includes(`After today, you only pay in a month we've brought you ${usd(MOVED.proven)} in sales or savings.`),
    "/offer's band did not follow");
  assert.ok(words("how-it-works.html", readIn(tmp, "how-it-works.html")).includes(`${usd(MOVED.fee)} when you sign`), "/how-it-works's fee did not follow");
});

test("no offer figure is typed by hand beyond the ledger (a ceiling per file)", () => {
  const { hits } = movedRun();
  const got = Object.fromEntries(Object.entries(hits).map(([f, s]) => [f, s.length]));
  const files = [...new Set([...Object.keys(got), ...Object.keys(TYPED)])].sort();
  if (process.env.OFFER_TERMS_DUMP) console.log(JSON.stringify(got, null, 1), JSON.stringify(hits, null, 1));
  const diff = [];
  for (const f of files) {
    const want = TYPED[f] ?? 0, n = got[f] ?? 0;
    if (n > want) diff.push(`${f}: ${n - want} new typed figure(s), derive them from data/offer.json:\n    ` + hits[f].join("\n    "));
    // fewer is a fix, never a failure: another branch (the site redesign) may fix a page before this ledger is lowered
  }
  assert.deepEqual(diff, []);
});

// ---------------------------------------------------------------------------------------------------------
// 3. Terms the card plan does not have.
// A monthly price other than the fee, or the promise the card plan replaced on 6 Dec 2026 (charged only once
// the money is proven). The ones on the site today, each a sentence a client can read:
const KNOWN_OTHER_TERMS = {
  // Managed Profit, the older retainer, still described in sections 1 to 9 of the terms
  "terms.html": [
    "If you stay, it is $6,000 a month, flat, month to month.",
    "If you stay past day thirty, the fee is $6,000 per month, flat.",
  ],
};
const OTHER_TERM = (fee) => [
  new RegExp(`(?:fee is|it is|price is|plan,? at|Hubricon costs) \\$(?!${Number(fee).toLocaleString("en-US")}\\b)[\\d,]+ (?:a|per) month`, "i"),
  /paid for once it has made you|charged (?:only )?once (?:the first )?\$[\d,]+ is proven|card is charged when the first/i,
  // the money back of 6 to 12 December, replaced by "after that, you only pay in a month we've made you $1,000" (and that,
  // on 13 December, by "... we've brought you $1,000 in sales or savings")
  /you get your \$[\d,]+ back|back in full|money back|money-back|refunded in full, automatically|comes back in full/i,
  // the promise of 12 December, untrue as built: the Record counts sales and savings, not what a month "made" (the
  // founder, 2026-12-13, CLAUDE.md)
  /(?:that\x27s|that has|we\x27ve|it has|Hubris has|until a month) (?:made|makes) (?:you|them) \$[\d,]+/i,
];

test("no surface states a price or a charge rule the card plan does not have, beyond the known ones", () => {
  const pats = OTHER_TERM(offer.monthly_fee_usd);
  const found = [];
  for (const f of surfaces(ROOT)) {
    for (const s of sentences(words(f, readIn(ROOT, f)))) {
      if (pats.some((p) => p.test(s)) && !(KNOWN_OTHER_TERMS[f] || []).some((k) => s.includes(k) || k.includes(s))) found.push(`${f}: ${s}`);
    }
  }
  assert.deepEqual(found, [], "a term that disagrees with data/offer.json");
});

test.after(() => { if (moved) fs.rmSync(moved.tmp, { recursive: true, force: true }); });
