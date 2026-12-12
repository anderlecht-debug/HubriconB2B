// /start: the one page where a cold-called owner reads his own numbers free, pays $1,000 a month
// on the page, and sends his files in the same sitting (the offer decisions of 27 Nov 2026, and
// the referee of 29 Nov 2026: scratchpad REFEREE.md and the copy chief's words).
// Held here: the states and their words, nothing untrue, nothing leaving the browser before payment
// but the figures Hubris found (section 14.2 of docs/build/SPEC.md, 4 Dec 2026: Hagen hears of a drop at
// once, and the visitor may book a Meet after the numbers), a bank file leaving after payment only as
// lib/bank.js's rewrite, the checkout contract,
// the house design, and every figure coming from the visitor's own file or typed numbers
// (made-up fixtures, labelled made-up).
//   node --test scripts/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { BUILT } from "../lib/demo.js";
import * as paid from "../lib/paid.js";
import { posix } from "node:path";
import { gzipSync } from "node:zlib";
import * as start from "../lib/start.js";
import * as bank from "../lib/bank.js";
import * as checkout from "../lib/checkout.js";
import * as call from "../lib/call.js";
import * as importer from "../lib/importer.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const page = read("start.html");
const js = read("assets/start.js");
const style = page.match(/<style>([\s\S]*?)<\/style>/)[1];
const rc = JSON.parse(read("ratecard.json"));
const FIXTURES = ["MADE-UP-shopify-products.csv", "MADE-UP-shopify-orders.csv", "MADE-UP-amazon-fee-preview.txt"];
const fixture = (f) => read(`scripts/fixtures/start/${f}`);
const BANKS = readdirSync(new URL("./fixtures/bank/", import.meta.url)).filter((f) => f.endsWith(".csv")).sort();
const bankFile = (f) => read(`scripts/fixtures/bank/${f}`);
// inline tags (a money word's span, a bold lead) join their words; every other tag is a break
const text = (html) => html.replace(/<\/?(?:span|b|a)\b[^>]*>/g, "").replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/g, " ").replace(/\s+/g, " ").trim();
const wordCount = (s) => text(s).split(" ").filter(Boolean).length;
const sections = [...page.matchAll(/<section\b([^>]*)>([\s\S]*?)<\/section>/g)].map(([, attrs, body]) => ({
  id: attrs.match(/\bid="([^"]+)"/)?.[1], band: attrs.match(/\bdata-band="([^"]+)"/)?.[1], attrs, body,
}));
const band = (name) => sections.find((s) => s.band === name);
const [beforePay, afterPay] = js.split("// ---- after payment ----");
const PAY_LINE = "$1,000 a month. $1,000 today, back in full if our first 30 days don't prove $1,000. Cancel online.";
const html = (s) => s.replace(/'/g, "&#39;");
const TUNE_UP = { jobs: [{ name: "A/C tune-up", price: "89", perMonth: "120" }, { name: "Service call", price: "79", perMonth: "60" }], share: "60" };

function filesFrom(...names) {
  const files = {};
  for (const name of names) {
    const got = start.readExport(name, fixture(name));
    assert.ok(got.kind, `${name} is read`);
    files[got.kind] = { name, parsed: got.parsed };
  }
  return files;
}
const bankModelOf = (f) => {
  const got = start.readExport(f, bankFile(f));
  assert.equal(got.kind, "bank_statement", f);
  return start.bankModel({ name: f, parsed: got.parsed });
};

test("seven bands, each a section with an id and its data-band", () => {
  assert.deepEqual(sections.map((s) => s.band), ["not-paid", "arrive", "found", "numbers", "paid", "stack", "objections"]);
  for (const s of sections) assert.equal(s.id, s.band, `section ${s.band} has the id ${s.band}`);
  for (const s of sections) assert.ok(s.id && s.band);
  // the first screen is whole without a script; the other states wait for one
  for (const name of ["arrive", "stack", "objections"]) assert.doesNotMatch(band(name).attrs, /\bhidden\b/);
  for (const name of ["not-paid", "found", "numbers", "paid"]) assert.match(band(name).attrs, /\bhidden\b/);
});

test("each state: a headline of at most 8 words, at most two short lines, one button", () => {
  for (const s of sections) {
    const head = s.body.match(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/);
    assert.ok(head, `${s.band} has a headline`);
    assert.ok(wordCount(head[1]) <= 8, `${s.band}: "${text(head[1])}" is at most 8 words`);
    const lines = [...s.body.matchAll(/<p\b[^>]*\bdata-line\b[^>]*>([\s\S]*?)<\/p>/g)];
    assert.ok(lines.length <= 2, `${s.band}: at most two lines, not ${lines.length}`);
    for (const [, l] of lines) assert.ok(wordCount(l) <= 18, `${s.band}: "${text(l)}" is short`);
    const buttons = (s.body.match(/class="btn\b/g) || []).length;
    if (s.band === "paid") {
      // three in the HTML, never on screen together: Set up my tree (a distributor), Send (a file kept)
      // or Open (Amazon, or no upload link)
      assert.equal(buttons, 3);
      assert.match(s.body, /id="paid-tree" hidden>/);
      assert.match(s.body, /id="paid-send"[^>]*hidden/);
      assert.match(s.body, /id="paid-open"[^>]*hidden/);
      assert.match(afterPay, /\$\("paid-open"\)\.hidden = true;\s*\$\("paid-upload"\)\.hidden = false;/);
      // a distributor's button shows last, once the line under it (an export that goes with them) is written
      assert.match(afterPay, /for \(const id of \["paid-upload", "paid-amazon", "paid-open", "paid-next"\]\) \$\(id\)\.hidden = true;[\s\S]*?setLine\("paid-carry", carrySaid\(carry\)\);\s*\$\("paid-tree"\)\.hidden = false;\s*return;/);
      assert.equal((afterPay.match(/\$\("paid-tree"\)\.hidden = false;/g) || []).length, 1);
    } else if (s.band === "found") {
      // section 14.2's two ways forward: "Pay $1,000 and start" the one solid button, "Walk me through it" the ghost
      // beside it, and the booking's own button inside the walk-through, hidden until it is asked for
      assert.equal(buttons, 3);
      assert.match(s.body, /<button class="btn" id="found-card" type="button">Pay \$1,000 and start<\/button>/);
      assert.match(s.body, /<button class="btn-ghost" id="found-walk" type="button"/);
      assert.match(s.body, /<form class="fd-meet" id="found-meet" hidden[\s\S]*id="found-book"/);
    } else {
      assert.ok(buttons <= 1, `${s.band}: one button at most`);
    }
  }
  for (const [k, h] of Object.entries(start.HEADLINES)) assert.ok(wordCount(h) <= 8, `HEADLINES.${k}: "${h}"`);
  for (const [k, l] of Object.entries(start.LINES)) assert.ok(wordCount(l) <= 18, `LINES.${k}: "${l}"`);
  // the lines the script writes into a state are short too
  for (const [, l] of js.matchAll(/(?:setLine\("paid-line-[12]", |\$\("np-line"\)\.textContent = [^"]*)"([^"]+)"/g)) {
    assert.ok(wordCount(l) <= 18, `"${l}" is short`);
  }
});

test("State A: the promise, the invoice export first, its four columns named, then a bank's CSV and a store's export, each one fold down", () => {
  const a = band("arrive").body;
  assert.match(a, /<h1>See the <span class="money">money<\/span> in your invoices\.<\/h1>/);
  assert.equal(text(a.match(/<h1>[\s\S]*?<\/h1>/)[0]), start.HEADLINES.arrive);
  assert.match(a, /<p class="lede" data-line>Drop your invoice export\. Hubris, Hubricon's software, shows what's slipping, in seconds\.<\/p>/);
  assert.doesNotMatch(a.match(/<div class="sp-a-copy">[\s\S]*?<div class="dropcard">/)[0], /Your file stays here/, "said once, in the drop card");
  assert.doesNotMatch(text(a), /\bnew\b|no clients?|results yet|\byet\b/i, "State A says what the page does, never what Hubricon lacks");
  assert.equal((page.match(/id="drop"/g) || []).length, 1, "one drop zone, moved between states");
  assert.match(a, /<input type="file" id="drop-file" multiple accept="\.csv,\.txt,\.tsv,text\/csv,text\/plain"/);
  assert.match(a, /<b id="drop-label">Drop your invoice export<\/b>/);
  assert.match(a, /<span class="sp-choose" id="drop-choose" aria-hidden="true">Choose file<\/span>/, "the box shows a button, so a phone reads it as one");
  assert.match(a, /<button class="link-btn" id="drop-sample" type="button">No file at hand\? See it on a sample file<\/button>/);
  assert.match(a, /<span class="yours-drop-state" id="drop-state" role="status">A CSV of 12 months or more, one line per product sold\.<\/span>/);
  assert.match(a, /<span class="sp-drop-cols"><span>Customer<\/span><span>Invoice date<\/span><span>Product<\/span><span>Amount<\/span><\/span>/);
  // the number to text is asked for beside the box, optional, and the page says what Hagen sees before the file is read
  const consent = a.match(/<div class="sp-consent" id="drop-consent">[\s\S]*?<\/div>/)[0];
  assert.match(consent, /<input id="drop-phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20">/);
  assert.match(consent, /<input type="checkbox" id="drop-ok"> <span>Text me about my numbers\. Hagen sends it himself, from his phone\.<\/span>/);
  assert.match(consent, /<p class="cta-note" id="drop-kept">When your file is read, Hagen sees the total Hubris found and how many accounts it counted\. The file itself stays in this browser\.<\/p>/);
  assert.match(consent, /<details class="sp-text">[\s\S]*He sees your number with the total only if you tick the box\.[\s\S]*<\/details>/);
  assert.doesNotMatch(consent, /\bchecked\b/, "the box starts unticked");
  // the order: the drop zone, the four columns it reads, then a bank's CSV and a store's export, each a fold
  const order = ["id=\"drop\"", "id=\"drop-consent\"", "id=\"columns\"", "id=\"banks\"", "id=\"sell-online\""].map((x) => a.indexOf(x));
  assert.ok(order.every((x, i) => x > 0 && (i === 0 || x > order[i - 1])), `in order: ${order}`);
  // a bank statement still reads, one fold down: three clicks for each big bank, and a line for every other
  assert.match(a, /<details class="fold sp-sell" id="banks">\s*<summary>A bank statement reads here too\.<\/summary>/);
  for (const [id, name, clicks] of [["steps-chase", "Chase", ["Your account", "Download account activity", "Spreadsheet (Excel, CSV)"]],
    ["steps-bofa", "Bank of America", ["Your account", "Download", "Microsoft Excel"]],
    ["steps-wells", "Wells Fargo", ["Your account", "Download Account Activity", "Comma Delimited"]]]) {
    const steps = a.match(new RegExp(`id="${id}"[\\s\\S]*?</details>`))[0];
    assert.match(steps, new RegExp(`<summary>${name}</summary>`));
    assert.deepEqual([...steps.matchAll(/<b>([^<]+)<\/b>/g)].map(([, b]) => b), clicks, `${id}: three clicks`);
  }
  assert.match(a, /Any other bank: look for Download or Export near your transactions, then choose CSV\./);
  // the store path still works, one fold down, its three clicks kept
  const sell = a.match(/id="sell-online"[\s\S]*<\/details>\s*<\/div>\s*<\/details>/)[0];
  assert.match(sell, /<summary>A Shopify or Amazon export reads here too\.<\/summary>/, "said as what it reads, never as who the visitor is");
  for (const id of ["steps-shopify", "steps-amazon"]) {
    const steps = sell.match(new RegExp(`id="${id}"[\\s\\S]*?</details>`))[0];
    assert.equal((steps.match(/<li>/g) || []).length, 3, `${id}: three clicks`);
  }
  assert.match(sell, /<b>Products<\/b>[\s\S]*<b>Export<\/b>[\s\S]*<b>Export products<\/b>/);
  assert.match(sell, /<b>Reports<\/b>[\s\S]*<b>Fulfillment<\/b>[\s\S]*<b>Fee Preview<\/b>/);
  assert.match(sell, /If nothing downloads, Shopify has emailed the file\./, "DECISION.md amendment 8.1");
  assert.match(beforePay, /if \(urlPlatform \|\| urlKind === "store"\) \$\("sell-online"\)\.open = true;/, "a seller's link opens the store steps");
  assert.match(beforePay, /if \(urlPlatform === "amazon"\) \{ \$\("steps-amazon"\)\.open = true; \$\("steps-shopify"\)\.open = false; \}/);
  assert.match(beforePay, /params\.get\("platform"\)/, "/start?platform=amazon|shopify preselects");
});

test("the four columns: named on the first screen as the importer reads them, and again beside any file it cannot read", () => {
  // section 14.2: "If the file cannot be read, ask for the four columns by name." The names are lib/importer.js's
  const cols = band("arrive").body.match(/<div class="sp-steps" id="columns">[\s\S]*?<\/div>/)[0];
  assert.match(cols, /<h2>The four columns Hubris reads<\/h2>/);
  const KEYS = { Customer: "who", "Invoice date": "when", Product: "what", Amount: "cents" };
  const items = [...cols.matchAll(/<li><b>([^<]+)<\/b><p>Or ([^<]+)\.<\/p><\/li>/g)];
  assert.deepEqual(items.map(([, b]) => KEYS[b]), Object.keys(importer.NEEDED), "the four, in the contract's order");
  const norm = (h) => h.toLowerCase().replace(/[^a-z0-9]/g, "");
  for (const [, b, also] of items) {
    const key = KEYS[b];
    const names = [b, ...also.split(/, | or /)];
    for (const name of names) assert.ok(importer.COLUMN_NAMES[key].includes(norm(name)) || (key === "what" && importer.COLUMN_NAMES.code.includes(norm(name))), `${b}: the importer reads a column called "${name}"`);
    // and a one-column file under that name is read by it: the importer is what the page says it is
  }
  const more = cols.match(/<p class="cta-note" id="columns-more">([^<]+)<\/p>/)[1];
  assert.equal(more, "One line per product sold. Quantity, unit price, invoice number, due date and paid date are read too, when your file has them.");
  for (const k of ["qty", "unitCents", "invoice", "due", "paid"]) assert.ok(importer.COLUMN_NAMES[k].length, `${k}: the importer reads it`);
  // a file with every name the page gives, and no other, is read: the page names columns that work
  const header = items.map(([, b]) => b).join(",");
  assert.equal(importer.importInvoices(`${header}\nMade-up Diner,2026-11-02,Rice,120.00\n`).rows.length, 1);
  // a file it cannot read: the importer's ask (what is missing), and under it all four by name
  assert.equal(start.COLUMNS_LINE, "Hubris reads four: the customer, the invoice date, the product and the amount.");
  assert.match(beforePay, /last = \{ bad: got\.ask \? \[got\.ask, start\.COLUMNS_LINE\] : \[got\.error, got\.detail\] \};/);
  // the five typed numbers left the page on 4 Dec 2026 (archive/start-five-numbers-2026-12-04.html): a service shop's
  // jobs and prices are no distributor's numbers, and no figure can be read from them that the invoice export does not show
  for (const id of ["prices-zone", "arrive-prices", "job-1", "share", "add-job", "numbers-prices", 'id="prices"']) assert.ok(!page.includes(id.includes("=") ? id : `id="${id}"`), `${id} is gone`);
  assert.doesNotMatch(page + js, /five numbers|Type five|A\/C|ServiceTitan|jobs done/i);
  // nothing typed is sent: the page's one form is the walk-through's booking, in the found band
  assert.doesNotMatch(band("arrive").body, /<form\b/);
  assert.deepEqual([...page.matchAll(/<form\b[^>]*\bid="([^"]+)"/g)].map(([, id]) => id), ["found-meet"]);
  assert.equal((page.match(/<form\b/g) || []).length, 1);
});

test("State B: what the file shows beside the button; the button, the payment line and the terms", () => {
  const b = band("numbers").body;
  assert.match(b, /<h2 id="numbers-head">Here's what your bank file shows\.<\/h2>/);
  assert.match(b, /<p class="lede" id="numbers-line" data-line>Every figure below is from your file, read in this browser\.<\/p>/);
  assert.match(b, /<button class="btn btn-lg" id="pay" type="button">Start my Record <span class="arrow" aria-hidden="true">→<\/span><\/button>/);
  assert.ok(b.includes(`<p class="lede" data-line><b>$1,000 a month.</b> ${html(PAY_LINE.replace("$1,000 a month. ", ""))}</p>`), "the payment line, word for word");
  for (const id of ["bank", "invoices", "reading", "calls"]) assert.ok(b.indexOf(`id="${id}"`) > 0 && b.indexOf(`id="${id}"`) < b.indexOf('id="pay"'), `${id}: the numbers come first, the button beside them`);
  assert.match(b, /<h3>The calls we'd make first<\/h3>/);
  assert.match(b, /Each call is sealed before you act\. Every move is yours to make\./);
  assert.match(b, /<p class="yours-note">A reading of your file today, in this browser\.<\/p>/, "the store reading says what it is");
  // R22: a browser deletes nothing while the page is closed, so the page says what happens, as privacy does
  assert.match(b, /Going to it keeps your reading in this browser, so your numbers are here when you come back\. After a day this page no longer uses it, and deletes it the next time it opens\./, "the page says it keeps the reading before it does, and when it goes");
  assert.doesNotMatch(page + js, /in this browser for a day/, "never a promise that it is gone after a day");
  assert.ok(read("privacy.html").replace(/\s+/g, " ").includes("after a day it no longer uses them, and deletes them the next time it opens"), "privacy says the same");
  assert.match(b, /Your files upload only after checkout, and only when you send them\./);
  assert.match(b, /Card checkout is run by Stripe\./);
});

test("nothing untrue: no client count, no guarantee, no clock, no scarcity; money back only as the term says it", () => {
  for (const [name, src] of [["start.html", page], ["assets/start.js", js], ["lib/start.js", read("lib/start.js")], ["lib/bank.js", read("lib/bank.js")], ["lib/paid.js", read("lib/paid.js")]]) {
    assert.doesNotMatch(src, /refund|guarantee|Proven or Void|money.back|risk.free|24 hours|within \d+ (hours|days)|spots? left|countdown|limited offer|testimonial/i, `${name} promises nothing it cannot keep`);
    if (name !== "start.html") assert.doesNotMatch(src, /type="checkbox"|type="email"|type="tel"|type="password"/, `${name} adds no consent box and no typed identity`);
  }
  // the only identity on the page: the number to text with its box (section 14.2), and the booking's email
  assert.deepEqual([...page.matchAll(/type="(checkbox|email|tel|password)"/g)].map(([, t]) => t), ["tel", "checkbox", "email"]);
  assert.doesNotMatch(page, /Who else uses this|Nobody yet|Hubricon is new|no paying client|no measured result|no clients/i);
  // the files named are the files that read today: the invoice export, a bank's CSV, Shopify, Amazon
  const offered = text(["arrive", "numbers", "paid", "stack"].map((x) => band(x).body).join(" "));
  assert.doesNotMatch(offered, /QuickBooks|Jobber|Housecall|ServiceTitan|invoicing export|\bPDF\b|\bOFX\b|\bQFX\b/i);
  // "proven" only as the charge term (when the card is charged), never as a claimed result
  assert.doesNotMatch(page.replace(/(once|until) \$1,000 is proven/g, ""), /Paid on proof|proven/i);
  // the money back is said one way, the term's (lib/checkout.js, engine golive.settle_month_one): the first 30 days'
  // moves, graded on their own numbers, and never as a refund promised for anything else
  const back = [...text(page).matchAll(/[^.]*\bback in full\b[^.]*\./gi)].map(([s]) => s.trim());
  assert.ok(back.length >= 3, back.join(" | "));
  for (const s of back) assert.match(s, /back in full,? if our first 30 days don&#39;t prove \$1,000/i, s);
});

test("the only things typed are a store's cost share, the number to text and the walk-through; Stripe collects the card's email", () => {
  const inputs = [...page.matchAll(/<input\b[^>]*>/g)].map(([t]) => t);
  const ids = inputs.map((t) => (t.match(/\bid="([^"]+)"/) ?? t.match(/\bname="([^"]+)"/))[1]);
  // the walk-through's booking asks what /book asks (lib/book.js), and one field no person sees
  const booking = ["first", "business", "email", "city", "accounts", "tools", "website"];
  assert.deepEqual(ids.sort(), ["drop-file", "drop-phone", "drop-ok", "cost", ...booking].sort());
  for (const t of inputs) {
    assert.match(t, /type="(file|number|text|tel|checkbox|email)"/);
    assert.doesNotMatch(t, /placeholder="[^"]*\d/, "no number on the page the visitor did not give it, not even a placeholder");
    assert.doesNotMatch(t, /\bvalue="/, "nothing is filled in for them");
  }
  assert.deepEqual(inputs.filter((t) => /placeholder=/.test(t)), [], "no placeholder speaks for the visitor");
  assert.doesNotMatch(page, /<textarea/);
});

test("below the fold: what $1,000 buys and the objections, one line each", () => {
  const items = [...band("stack").body.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(([, l]) => text(l));
  assert.equal(items.length, 7);
  for (const l of items) assert.ok(wordCount(l) <= 16, `"${l}" is one line`);
  assert.equal(items[0], "Your numbers first, read in this browser before any card.");
  assert.doesNotMatch(items.join(" "), /every 2 weeks|each week|No meetings/, "no cadence or service the build does not keep (DECISION.md 9.6)");
  const answers = [...band("objections").body.matchAll(/<summary>([\s\S]*?)<\/summary><div class="fold-body"><p>([\s\S]*?)<\/p>/g)];
  assert.equal(answers.length, 4);
  for (const [, q, a] of answers) assert.ok(wordCount(a) <= 20, `"${q}": the answer is one line`);
  // a distributor's four questions (section 14): what they already use, an account, their file, the price
  assert.deepEqual(answers.map(([, q]) => q), ["I already have an ordering app, my accounting system and my reps.", "Will a price change cost me an account?", "Is my invoice file safe?", "$1,000 a month is a lot."]);
  // each answer says only what the code does: the export is read where it already comes from, a price is
  // graded on invoices as GRADED says, and only the figures leave the browser (lib/found.js dropNotice)
  assert.equal(answers[0][2], "Keep them. Hubris reads the invoice export your accounting system already makes.");
  assert.ok(answers[1][2].includes("graded on your invoices: price paid and orders, before and after") && start.GRADED.priceRealised.includes("price paid and orders, before and after"));
  assert.equal(answers[2][2], "Read in this browser. Hagen sees what it found, never the file. Kept after sign-up: encrypted, deleted when you ask.");
  assert.match(read("privacy.html"), /encrypted bucket/, "the privacy policy says the stored file is encrypted");
});

test("on the house design: the shared stylesheet, and a page style that is layout only", () => {
  assert.match(page, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(page, /<link rel="stylesheet" href="\/assets\/hubricon\.css">/);
  assert.match(page, /family=Archivo:wdth,wght@62\.\.125,100\.\.900/);
  assert.doesNotMatch(style, /#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i, "no colour of its own");
  const LAYOUT = new Set(["display", "grid-template-columns", "gap", "align-items", "align-content", "justify-content",
    "padding-block", "padding-top", "padding-bottom", "margin-top", "margin-bottom", "max-width", "position", "top"]);
  const props = [...style.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([a-z-]+)\s*:\s*[^;{}]+;/g)].map(([, p]) => p);
  assert.ok(props.length > 10);
  for (const p of props) assert.ok(LAYOUT.has(p), `"${p}" is layout; faces, sizes, colours and lines belong in /assets/hubricon.css`);
  assert.doesNotMatch(page, /<header class="nav"/, "no tab bar: once someone is paying, nothing else is offered");
  assert.doesNotMatch(page, /href="\/apply"|calendly/i, "no calendar and no booked call");
  assert.doesNotMatch(page, /_vercel\/insights|googletagmanager|gtag\(|js\.stripe\.com/, "nothing watches the page that reads the file");
  // the only links: the two legal pages (in a new tab, so a tap never throws a reading away),
  // the contact address when payment is off, the same address for a photo of the statement (an
  // owner with no CSV: docs/offer/NO_FILE.md), and the upload page after payment
  // (the modulepreload hints are the page's own script, asked for early: the minute's test holds them)
  const hrefs = [...page.replace(/<link rel="modulepreload" href="[^"]+">/g, "").matchAll(/href="([^"]+)"/g)].map(([, h]) => h).filter((h) => !/^https:\/\/fonts\.|^\/assets\/|^data:|^https:\/\/www\.hubricon\.com\/start$/.test(h));
  // and, on the invoice result, the card's terms and the same address when payment is off
  // and, on a Meet's own link, the card's terms beside the first screen's card button
  // and, once a distributor's card is saved, the owner app, where setup is
  // and, under the questions, a way to ask another: the address, or a Meet booked on /book
  // and, on the sample, the sample file itself and a mail with no recipient: the visitor sends this page to themselves
  assert.deepEqual(hrefs.sort(), ["/app", "/book", "/intake", "/intake", "/privacy", "/samples/MADE-UP-henderson-invoice-lines.csv", "/terms", "/terms#card-plan", "/terms#card-plan", "/terms#card-plan", "mailto:?body=https%3A%2F%2Fhubricon.com%2Fstart", "mailto:hagen.simmons@hubricon.com", "mailto:hagen.simmons@hubricon.com", "mailto:hagen.simmons@hubricon.com", "mailto:hagen.simmons@hubricon.com"].sort());
  // the photo goes to a person, by mail, outside this page: nothing on the page uploads it
  assert.match(band("arrive").body, /<p class="cta-note" id="drop-photo">No CSV\? Email a photo of each page of your invoice report or bank statement to <a href="mailto:hagen\.simmons@hubricon\.com">hagen\.simmons@hubricon\.com<\/a>\. The founder reads it himself\.<\/p>/);
  assert.match(read("privacy.html"), /A statement you text or email as a photo or PDF<\/b> reaches the founder's phone or mailbox/, "and the Privacy Policy says where a photo goes");
  assert.match(page, /<a href="\/privacy" target="_blank" rel="noopener">Privacy<\/a>/);
  assert.match(page, /<script type="module" src="\/assets\/start\.js"><\/script>/);
  // a money word in the headlines is the only blue on the first screen
  assert.deepEqual([...band("arrive").body.matchAll(/class="money"/g)].length, 1);
});

test("a returning buyer sees the payment being checked from the first paint, never a flash of State A", () => {
  const head = page.slice(0, page.indexOf("</head>"));
  assert.match(head, /\(session_id\|cancelled\)=/);
  assert.match(head, /localStorage\.getItem\("hubricon_start_session"\) \|\| localStorage\.getItem\("hubricon_start_paid"\)/);
  assert.match(style, /html\.returning #arrive, html\.returning #stack, html\.returning #objections \{ display: none !important; \}/);
  assert.match(style, /html\.returning #paid \{ display: block !important; \}/);
  assert.match(band("paid").body, /<h1 id="paid-head">Checking your payment…<\/h1>/);
  assert.match(js, /html\.classList\.remove\("returning"\)/);
});

test("nothing leaves the browser before payment: no file, no row and no typed price in any request above the marker", () => {
  assert.ok(afterPay, "assets/start.js has the after-payment marker");
  const fetches = [...beforePay.matchAll(/fetch\(([^,]*?)(?:,|\)\.then)/g)].map(([, a]) => a.trim());
  assert.deepEqual(fetches, ['"/ratecard.json"', "SAMPLE", '"/api/book"', '"/api/book"', '"/api/checkout"', "`/api/checkout-session?session_id=${encodeURIComponent(id)}${own ? \"&sit=1\" : \"\"}`"]);
  // the sample is a plain GET of a public file: it carries nothing out, and a sample read sends Hagen no note
  assert.match(beforePay, /^const SAMPLE = "\/samples\/MADE-UP-henderson-invoice-lines\.csv";$/m);
  assert.match(beforePay, /fetch\(SAMPLE\)\.then\(/);
  assert.match(beforePay, /function tellHagen\(\) \{\s*if \(sample\) return;/);
  // section 14.2: the two notes to /api/book carry the figures Hubris found (lib/found.js), never the rows; a page
  // opened from a Meet's own file link sends its token back as it came, and nothing else from the address
  assert.match(beforePay, /const meetToken = params\.get\("meet"\);/);
  assert.match(beforePay, /const body = dropNotice\(foundM, \{ phone: \$\("drop-phone"\)\.value, okToText: \$\("drop-ok"\)\.checked, meet: meetToken \}\);\s*fetch\("\/api\/book", \{ method: "POST", headers: \{ "content-type": "application\/json" \}, body: JSON\.stringify\(body\) \}\)/);
  assert.match(beforePay, /const booking = \{ at: walkAt, figures: foundM\.kept, /);
  assert.match(beforePay, /body: JSON\.stringify\(booking\) \}\)/);
  assert.match(beforePay, /if \(told === key \|\| !foundM\) return;/, "one note per file");
  assert.doesNotMatch(beforePay, /\/api\/intake|method: "PUT"|FormData|sendBeacon|XMLHttpRequest|WebSocket|navigator\.share/);
  assert.match(beforePay, /body: JSON\.stringify\(\{ platform: route \?\? routeNow\(\) \?\? platformNow\(\), from: "\/start" \}\)/, "the pay button sends the route it read and nothing else");
  // the one route not read from a file: a Meet's own link, where the owner said yes before dropping one
  assert.deepEqual([...beforePay.matchAll(/checkout\((?:pay|\$\("[a-z-]+"\)), \{[^}]*\}\)/g)].map(([c]) => c.match(/route: "([a-z]+)"/)?.[1] ?? null), [null, null, "tree"]);
  assert.equal((beforePay.match(/JSON\.stringify\(/g) || []).length, 4, "the pay button's body, the browser's own storage, and the two notes above, nothing else");
  // the upload exists only below it, and only to the client's own link
  assert.match(afterPay, /fetch\("\/api\/intake", \{ method: "POST"/);
  assert.match(afterPay, /fetch\(target\.signed_url, \{ method: "PUT"/);
  assert.match(afterPay, /async function paid\(answer, id, \{ own = false, again = false \} = \{\}\)/);
  assert.equal((beforePay.match(/afterPayment\.paid\(/g) || []).length, 1, "the upload opens from one place: the server's paid answer");
  assert.match(beforePay, /if \(res && res\.ok && body\.status === "paid"\) return afterPayment\.paid\(body, id, \{ own, again \}\);/);
});

test("a bank file or invoices are kept and sent only as lib/bank.js's rewrite: dates, descriptions, amounts", () => {
  // kept in memory and in the browser as they were read, never as dropped
  assert.match(beforePay, /const READ_ONLY = new Set\(\["bank_statement", "invoices", "invoice_lines"\]\);/);
  assert.match(beforePay, /files\[got\.kind\] = READ_ONLY\.has\(got\.kind\) \? \{ name: file\.name, parsed: got\.parsed \} :/);
  assert.match(beforePay, /READ_ONLY\.has\(kind\) \? \{ kind, name: f\.name, parsed: f\.parsed \}/);
  // sent after payment only through start.bankUpload and start.invoicesUpload, never the File itself
  const sends = [...afterPay.matchAll(/send\(TYPE\.bank_statement, ([^)]*\)[^)]*\))/g)].map(([, args]) => args);
  assert.equal(sends.length, 1);
  assert.match(sends[0], /csv\(start\.bankUpload\(got\.parsed\)\)/);
  const invSends = [...afterPay.matchAll(/send\(TYPE\.invoices, ([^)]*\)[^)]*\))/g)].map(([, args]) => args);
  assert.equal(invSends.length, 1);
  assert.match(invSends[0], /csv\(start\.invoicesUpload\(got\.parsed\)\)/);
  assert.match(afterPay, /carried\[TYPE\.bank_statement\] = \{ name: statement\.name, blob: csv\(start\.bankUpload\(statement\.parsed\)\)/);
  assert.match(afterPay, /carried\[TYPE\.invoices\] = \{ name: invoiced\.name, blob: csv\(start\.invoicesUpload\(invoiced\.parsed\)\)/);
  assert.doesNotMatch(afterPay, /send\(TYPE\.(bank_statement|invoices), file\.name, file\b/);
  assert.equal(start.bankUpload, start.bankUpload, "one function");
  // and the page says so, in one line, where it happens
  assert.match(band("paid").body, /<p class="cta-note" id="paid-only" hidden>From a bank file or your invoices, only the dates, descriptions and amounts are sent\.<\/p>/);
  assert.match(afterPay, /\$\("paid-only"\)\.hidden = lane !== "bank";/);
  // what bankUpload produces, on every made-up statement: exactly the three columns, digit runs masked
  for (const f of BANKS) {
    const got = start.readExport(f, bankFile(f));
    const out = start.bankUpload(got.parsed);
    const head = out.split("\n")[0];
    assert.equal(head, "Date,Description,Amount", f);
    for (const rec of bank.parseCsv(out).slice(1)) assert.doesNotMatch(rec.cells[1], /\d{6,}/, f);
    assert.doesNotMatch(out, /000123456789|Account Number|Member Number|Card No\./, f);
  }
});

test("a distributor's export goes with them into setup: written when the card is saved, named under the button, sent by no request of this page", async () => {
  const carry = await import("../lib/carry.js");
  // the line sits right under the button, empty and hidden until the script has a record to name
  const tree = band("paid").body.match(/<div class="sp-c" id="paid-tree" hidden>[\s\S]*?<\/div>\s*<div class="sp-c" id="paid-upload" hidden>/)[0];
  assert.match(tree, /<\/a><\/div>\s*<p class="cta-note" id="paid-carry" hidden><\/p>\s*<p class="cta-note" id="paid-app-line">/);
  // only with a sitting seated in this browser; with none, and none still being asked for, nothing of the reading stays
  assert.match(afterPay, /const carry = sitting \? await carryExport\(sitting, id\) : null;\s*if \(!sitting && !askingAgain\) \{ await forgetCarry\(\); await forgetReading\(\); \}\s*setLine\("paid-carry", carrySaid\(carry\)\);/);
  // the record: the invoice lines this page read, written back as a file (lib/start.js), in place of the reading
  assert.match(beforePay, /const kept = rec\?\.files\?\.find\(\(f\) => f\.kind === "invoice_lines" && f\.parsed\?\.rows\?\.length\);/);
  // and it keeps the reading's own clock, so the rows are held one day in all, as the page and the policy say
  assert.match(beforePay, /\? carryOf\(\{ name: kept\.name, text: start\.invoiceLinesCsv\(kept\.parsed\), lines: kept\.parsed\.rows\.length, sitting, session, now: rec\.saved_at \}\)/);
  assert.match(beforePay, /: carryAgain\(await idbDo\("readonly", \(s\) => s\.get\(KEPT\.carry\)\), \{ sitting, session \}\);/);
  assert.match(beforePay, /if \(!made\) \{ await forgetCarry\(\); return null; \}\s*await idbDo\("readwrite", \(s\) => s\.put\(made, KEPT\.carry\)\);\s*if \(kept\) await forgetReading\(\);/);
  // it goes when the reading goes: "Clear this browser", and a day after it was written
  assert.match(beforePay, /dropLS\(KEY_PAID\); dropLS\(KEY_SESSION\); dropLS\(KEY_SITTING\);\s*await forgetReading\(\);\s*await forgetCarry\(\);/);
  assert.match(beforePay, /await recallReading\(\);[^\n]*\n\s*await forgetOldCarry\(\);/);
  assert.match(beforePay, /if \(carryWhen\(await idbDo\("readonly", \(s\) => s\.get\(KEPT\.carry\)\)\) === "drop"\) await forgetCarry\(\);/);
  // this page keeps it and sends it nowhere: no request here carries the record or its text
  for (const call of js.match(/fetch\([\s\S]*?\);/g) || []) assert.doesNotMatch(call, /carry|made\b|kept\.parsed|invoiceLinesCsv/i, call.slice(0, 80));
  assert.equal((js.match(/KEPT\.carry/g) || []).length, 4, "read once to rebind, written once, deleted, and checked for its age");
  // what the line says, from a real reading: the made-up invoice export, read as /start reads it
  const parsed = start.FILE_KINDS.invoice_lines.parse(read("scripts/fixtures/henderson/MADE-UP-henderson-invoice-lines.csv"));
  const sitting = "s".repeat(80);
  const rec = carry.carryOf({ name: "invoice-lines.csv", text: start.invoiceLinesCsv(parsed), lines: parsed.rows.length, sitting, session: "cs_test_made_up" });
  assert.ok(rec, "the whole export fits in one record");
  const said = carry.carrySaid(rec);
  assert.equal(said, `invoice-lines.csv goes with you: pressing the button sends its ${parsed.rows.length.toLocaleString("en-US")} lines to your account, so step 1 is done for you.`);
  // the page's and the policy's promise holds: after checkout a file reaches us only when they send it, and the line
  // says pressing is sending before the button is there to press
  assert.match(band("numbers").body, /Your files upload only after checkout, and only when you send them\./);
  assert.ok(read("privacy.html").replace(/\s+/g, " ").includes("After you check out, a file reaches us only when you send it."));
  // and what was written back reads as the rows this page read
  assert.deepEqual(importer.importInvoices(rec.text).rows, parsed.rows);
});

test("the reading is kept in this browser only on the way to the card page, and for a day", () => {
  assert.equal((js.match(/await keepReading\(\)/g) || []).length, 1);
  assert.match(beforePay, /writeLS\(KEY_SESSION, \{ id: body\.session_id, at: Date\.now\(\), route: route \?\? routeNow\(\) \}\);\s*await keepReading\(\);\s*location\.assign\(body\.url\);/);
  assert.match(beforePay, /const DAY = 24 \* 60 \* 60 \* 1000;/);
  assert.match(beforePay, /if \(!\(Date\.now\(\) - rec\.saved_at < DAY\)\) \{ await forgetReading\(\); return null; \}/);
  assert.doesNotMatch(js, /sessionStorage/);
});

test("the checkout contract, built to exactly", () => {
  // POST /api/checkout { platform } -> { url, session_id }; 503 is "not switched on"
  assert.equal(start.NOT_SWITCHED_ON, checkout.NOT_SWITCHED_ON, "the page and the API say the same sentence");
  assert.ok(band("numbers").body.includes(`<b>${checkout.NOT_SWITCHED_ON}</b>`));
  assert.match(band("numbers").body, /email <a href="mailto:hagen\.simmons@hubricon\.com">hagen\.simmons@hubricon\.com<\/a>/);
  assert.match(beforePay, /if \(res\.status === 503\) \{\s*btn\.hidden = true;\s*\$\(off\)\.hidden = false;/);
  // the pay button and the invoice result's "Pay $1,000 and start" open the same card page
  assert.match(beforePay, /pay\.addEventListener\("click", \(\) => checkout\(pay, \{ msg: "pay-msg", off: "pay-off" \}\)\);/);
  assert.match(beforePay, /\$\("found-card"\)\.addEventListener\("click", \(\) => checkout\(\$\("found-card"\), \{ msg: "found-msg", off: "found-off" \}\)\);/);
  assert.ok(band("found").body.includes(`<b>${checkout.NOT_SWITCHED_ON}</b>`));
  assert.match(beforePay, /location\.assign\(body\.url\)/);
  // the button sends the route the page read: a bank statement, typed prices, or the store a file came from,
  // and the server takes each one (lib/checkout.js ROUTES), filing a bank statement or prices as platform 'any'
  assert.match(beforePay, /const platformNow = \(\) => model\?\.platform \?\? \(files\.fee_preview \|\| files\.inventory_health \? "amazon" : files\.shopify_products \|\| files\.shopify_orders \? "shopify" : urlPlatform \?\? "shopify"\);/);
  // a distributor's invoice export is the route "tree": its setup is the owner app's, never the upload page
  assert.match(beforePay, /const routeNow = \(\) => \(files\.invoice_lines \? "tree"\s*: files\.bank_statement \|\| files\.invoices \? "bank"\s*: files\.shopify_products \|\| files\.shopify_orders \|\| files\.fee_preview \|\| files\.inventory_health \? platformNow\(\)\s*: null\);/);
  for (const route of ["tree", "bank", "prices", "shopify", "amazon"]) assert.ok(checkout.parsePlatform(route).ok, `the server takes ${route}`);
  assert.equal(checkout.parsePlatform("tree").platform, "any");
  assert.equal(checkout.parsePlatform("bank").platform, "any");
  assert.equal(checkout.parsePlatform("prices").platform, "any");
  // a distributor paid: one button to the owner app, the three steps of setup, and no file asked for here; the
  // first month's line, and for a setup session from 2 to 6 Dec 2026 (nothing charged) the line it was saved under
  assert.match(afterPay, /if \(route === "tree"\) \{[\s\S]*?\$\("paid-head"\)\.textContent = start\.HEADLINES\.paidTree;\s*const paid = await import\("\/lib\/paid\.js"\)\.catch\(\(\) => null\);\s*setLine\("paid-line-1", answer\.charged === false \? "Nothing was charged\. Your card is charged once \$1,000 is proven on your own numbers\." : paid\?\.dated\(savedAt\) \?\? start\.PAID_LINE\);[\s\S]*?return;\s*\}\s*\$\("paid-open"\)\.href/);
  assert.equal(start.HEADLINES.paidTree, "You're in. Let's build your ordering pages.");
  // the first month's dates, from the day the card was saved, in Texas: what goes out by day 30 decides it; back by day 75
  assert.equal(paid.dated(Date.UTC(2026, 11, 9, 18)), "$1,000 paid on December 9, 2026. What Hubris sends out by January 8, 2027 decides your first month: if it doesn't make you $1,000, your $1,000 comes back, by February 22, 2027 at the latest.");
  assert.equal(paid.dated(undefined), null, "no day known: the page says its plain line");
  // fetched only once the card is saved, so the first screen never carries it
  assert.match(afterPay, /const paid = await import\("\/lib\/paid\.js"\)\.catch\(\(\) => null\);/);
  assert.ok(!firstScreen().some((f) => f.file === "lib/paid.js"), "lib/paid.js waits for the card");
  const offer = JSON.parse(readFileSync(new URL("../data/offer.json", import.meta.url), "utf8"));
  assert.deepEqual([paid.FIRST_MONTH_DAYS, paid.LATEST_DAY, paid.FEE_USD], [offer.money_back_days, offer.money_back_last_day, offer.monthly_fee_usd], "the dates are the offer's");
  assert.equal(start.PAID_LINE, "$1,000 paid today. Back in full if our first 30 days don't prove $1,000 on your own numbers.");
  const tree = band("paid").body.match(/<div class="sp-c" id="paid-tree" hidden>[\s\S]*?<\/div>\s*<div class="sp-c" id="paid-upload" hidden>/)[0];
  assert.match(tree, /<a class="btn btn-lg" id="paid-app" href="\/app">Set up Hubris <span class="arrow" aria-hidden="true">→<\/span><\/a>/);
  // steps 2 and 3 said optional, and only the first needed to start (lib/owner.js: the app opens once the sales file is in)
  assert.deepEqual([...tree.matchAll(/<li><b>(\d\d) [^<]+<\/b> (Optional\. )?/g)].map(([, n, o]) => [n, Boolean(o)]), [["01", false], ["02", true], ["03", true]]);
  assert.match(tree, /<p class="cta-note">Only step 1 is needed to start\.<\/p>/);
  // beside them, the five things Hubris builds, as the demo names them
  assert.deepEqual(paid.BUILDS, BUILT.map((r) => [r.title, r.line]), "what Hubris builds, the demo's five in its words");
  assert.match(paid.buildsHtml(), /^<p class="label">What Hubris builds from your invoices<\/p><ol class="scope" style="margin-top: var\(--s-3\)"><li><b>01 Your ordering page\.<\/b> Your customers reorder/);
  assert.match(tree, /<\/div><aside class="pt-builds" id="paid-builds" hidden><\/aside><\/div>/, "an empty place beside the steps, filled once paid");
  assert.match(afterPay, /if \(paid\) \{ \$\("paid-builds"\)\.innerHTML = paid\.buildsHtml\(\); \$\("paid-builds"\)\.hidden = false; \}/);
  assert.deepEqual([...tree.matchAll(/<li><b>([^<]+)<\/b>/g)].map(([, k]) => k), ["01 Your sales.", "02 Your bank.", "03 Your rules."], "setup's three panels, in the app's order");
  assert.doesNotMatch(tree, /upload page|Send my files|\/intake/, "a distributor is never sent to the upload page");
  assert.match(band("paid").body, /<span id="paid-where">Your Record opens at hubricon\.com\/app\. Sign in with the email you paid with\.<\/span>/);
  assert.match(afterPay, /\$\("paid-where"\)\.textContent = "Hubris stays at hubricon\.com\/app\. Sign in there with the email you gave at checkout\.";/);
  // on the Meet the button goes straight into setup: the page asks for a sitting (sit=1) and keeps the one it is given
  // in this browser, where the owner app looks; without one the app asks for the email, and the line says so
  assert.match(beforePay, /const own = ownCheckout\(id\);\s*for \(;;\) \{[\s\S]*?fetch\(`\/api\/checkout-session\?session_id=\$\{encodeURIComponent\(id\)\}\$\{own \? "&sit=1" : ""\}`/);
  assert.match(afterPay, /const given = own && typeof answer\.sitting === "string" && \/\^\[A-Za-z0-9_-\]\{60,600\}\$\/\.test\(answer\.sitting\) \? answer\.sitting : null;\s*const sitting = given && seat\(given\) \? given : null;\s*\$\("paid-app-line"\)\.hidden = Boolean\(sitting\);/);
  // only for a card page this browser opened itself: it kept the session when it went to Stripe, and a session that
  // only arrived in an address (a link somebody sent) is never asked a sitting for, and never seated
  assert.match(beforePay, /const ownCheckout = \(id\) => readLS\(KEY_SESSION\)\?\.id === id \|\| \(readLS\(KEY_PAID\)\?\.id === id && readLS\(KEY_PAID\)\?\.own === true\);/);
  assert.match(afterPay, /const kept = writeLS\(KEY_PAID, \{ id, at: savedAt, route, \.\.\.\(own \? \{ own: true \} : \{\}\) \}\);/);
  assert.match(beforePay, /const KEY_SITTING = "hubricon_sitting";/);
  assert.match(beforePay, /const seat = \(sitting\) => \{ try \{ localStorage\.setItem\(KEY_SITTING, sitting\); return localStorage\.getItem\(KEY_SITTING\) === sitting; \} catch \{ return false; \} \};/);
  // no link carries a sitting: the button's address is the app's own, in the page and in the script
  assert.doesNotMatch(js, /#sitting|paid-app"\)\.href/);
  // the business made a moment before this page asked (Stripe's own message), its note not yet written: asked once more
  assert.match(afterPay, /const askingAgain = own && !given && !again && answer\.waiting === true && Date\.now\(\) - savedAt < 5 \* 60 \* 1000;\s*if \(askingAgain\) setTimeout\(\(\) => checkPayment\(id, "paid", \{ again: true \}\), 1500\);/);
  assert.match(tree, /<p class="cta-note" id="paid-app-line">Sign in with the email you gave at checkout\. The sign-in link comes to your inbox\.<\/p>/);
  // the upload link is given to the card page that made the business; without one, no button here leads to an upload page
  assert.match(afterPay, /\$\("paid-open"\)\.hidden = !answer\.upload_url;\s*\$\("paid-upload"\)\.hidden = true;/);
  assert.doesNotMatch(afterPay, /\$\("paid-open"\)\.hidden = false;/);
  // back from the card page, the server's word decides which files are asked for, in any browser
  assert.match(afterPay, /const route = answer\.route \?\? readLS\(KEY_SESSION\)\?\.route \?\? readLS\(KEY_PAID\)\?\.route \?\? null;/);
  assert.match(afterPay, /lane = answer\.platform === "any" \|\| route === "bank" \|\| route === "prices" \? "bank" : platform;/);
  // a statement or price list refused on arrival says why, in the server's own sentence
  assert.match(afterPay, /const no = \(done\.refused \|\| \[\]\)\.find\(\(r\) => r\.upload_id === target\.upload_id\);\s*if \(no\) throw new Error\(no\.problem\);/);
  // back from Stripe: ?session_id= is polled until paid, processing keeps asking, open/expired is State D
  const made = checkout.checkoutParams({ priceId: "price_x", base: "https://www.hubricon.com", platform: "amazon", from: "/start" });
  assert.equal(made.success_url, "https://www.hubricon.com/start?session_id={CHECKOUT_SESSION_ID}");
  assert.equal(made.cancel_url, "https://www.hubricon.com/start?cancelled=1");
  assert.match(beforePay, /params\.get\("session_id"\)/);
  assert.match(beforePay, /params\.get\("cancelled"\) === "1"/);
  for (const s of ["paid", "processing", "open", "expired"]) assert.match(beforePay, new RegExp(`body\\.status === "${s}"`));
  assert.match(beforePay, /await sleep\(Date\.now\(\) - began < 60000 \? 3000 : 15000\);/, "every 3 seconds for a minute, then every 15");
  // "No charge was made" only after the server has said so for this browser's session
  const calls = [...beforePay.matchAll(/notPaid\(/g)].length;
  assert.equal(calls, 2, "defined once, called once");
  assert.match(beforePay, /return notPaid\(body\.status\);/);
  assert.match(beforePay, /async function leftCardPage\(\) \{[\s\S]*?HEADLINES\.left/, "?cancelled=1 alone says only that they left the card page");
  assert.doesNotMatch(beforePay.match(/async function leftCardPage\(\) \{[\s\S]*?\n\}/)[0], /HEADLINES\.open|No charge/);
  assert.match(band("not-paid").body, /<h2 id="np-head">Your numbers are still here\.<\/h2>/);
  assert.match(beforePay, /restored \? start\.HEADLINES\.stillHere/);
  // paid: the files, on the token the server handed back; the address bar cleaned
  assert.match(afterPay, /token = answer\.upload_token \|\| new URL\(answer\.upload_url\)\.searchParams\.get\("t"\)/);
  assert.match(afterPay, /answer\.email/);
  assert.match(afterPay, /if \(kept && params\.has\("session_id"\)\) history\.replaceState\(null, "", location\.pathname\);/);
  assert.match(afterPay, /report_type: type/);
  assert.match(afterPay, /\$\("paid-head"\)\.textContent = start\.HEADLINES\.paidBank;\s*setLine\("paid-line-1", answer\.charged === false \? "Send your file now\. Your card is charged once \$1,000 is proven on your own numbers\." : `Send your file now\. \$\{start\.PAID_LINE\}`\);/);
  assert.match(band("paid").body, /<h3>What happens next<\/h3>/);
  // after payment a dropped file IS sent, so the zone stops saying it is not
  assert.match(afterPay, /zone\("A \.csv file\. A file dropped here is sent to your own Hubricon upload\."\);/);
  assert.doesNotMatch(afterPay, /not uploaded/);
  assert.match(afterPay, /period_start: got\.parsed\.first, period_end: got\.parsed\.last/, "a file's own dates, so nobody picks one");
});

test("which file was dropped: a store's header row first, then any bank's CSV; Excel, .zip and PDF are named", () => {
  assert.equal(start.detectKind(fixture("MADE-UP-shopify-products.csv")).kind, "shopify_products");
  assert.equal(start.detectKind(fixture("MADE-UP-shopify-orders.csv")).kind, "shopify_orders");
  assert.equal(start.detectKind(fixture("MADE-UP-amazon-fee-preview.txt")).kind, "fee_preview");
  assert.equal(start.detectKind("sku,available,units-shipped-t30,inv-age-0-to-90-days\nA,4,2,4\n").kind, "inventory_health");
  for (const f of FIXTURES) assert.notEqual(start.readExport(f, fixture(f)).kind, "bank_statement", `${f} stays a store's export`);
  for (const f of BANKS) {
    const got = start.readExport(f, bankFile(f));
    assert.equal(got.kind, "bank_statement", f);
    assert.match(start.doneLine(got.kind, got.parsed), /^\d+ transactions read, 01\/01\/2026 to 06\/30\/2026$/);
  }
  assert.equal(start.readExport("x.csv", "colour,size,weight\nred,4,hi\nblue,5,lo\n").error, start.UNRECOGNISED);
  assert.match(start.readExport("x.csv", "colour,size,weight\nred,4,hi\n").detail, /No date and amount columns/);
  // /start shows the invoice export's ask instead: its four columns, by name
  assert.match(start.readExport("x.csv", "colour,size,weight\nred,4,hi\n").ask, /the customer, the invoice date, the product and the amount/);
  assert.match(beforePay, /last = \{ bad: got\.ask \? \[got\.ask, start\.COLUMNS_LINE\] : \[got\.error, got\.detail\] \};/);
  assert.match(start.readExport("export.xlsx", "").error, /Excel/);
  assert.match(start.readExport("export.zip", "").error, /unzip it first/);
  assert.match(start.readExport("statement.pdf", "").error, /your bank's CSV/);
  assert.match(start.readExport("blank.csv", "").detail, /empty/);
  assert.equal(start.doneLine("shopify_products", call.parseShopifyProducts(fixture("MADE-UP-shopify-products.csv"))), "8 variants read");
});

test("the fixtures are labelled made-up, and never a result", () => {
  for (const f of FIXTURES) {
    assert.match(f, /^MADE-UP-/);
    assert.match(fixture(f).split("\n")[0], /^MADE-UP DATA .* not a client - not a result$/);
  }
  assert.ok(BANKS.length >= 5);
  for (const f of BANKS) assert.match(f, /^MADE-UP-/);
});

test("a bank statement on State B: every figure from the file, and says so", () => {
  for (const f of BANKS) {
    const m = bankModelOf(f);
    const a = m.analysis;
    assert.equal(m.headline, start.HEADLINES.bank);
    assert.equal(m.line, start.LINES.bank);
    assert.match(m.from, new RegExp(`from ${f.replace(/\./g, "\\.")}$`), "the reading names the file it read");
    assert.ok(m.facts.length >= 3);
    for (const x of m.facts) assert.match(x.sub, /From your file\.$/, `${f}: "${x.k}" says where it came from`);
    for (const fold of m.folds) {
      assert.match(fold.note, /^From your file\. Lines are the line numbers in MADE-UP-/);
      if (fold.head.includes("Lines")) for (const r of fold.rows) assert.match(r[r.length - 1], /^\d+(, \d+)*( and \d+ more)?$/, `${fold.title}: the rows it came from`);
    }
    // the figures are lib/bank.js's, not the page's own
    assert.equal(m.facts[0].v, `${a.recurring.length} charges, ${start.usd(a.totals.recurringPerMonthCents / 100)} a month`);
    assert.ok(m.read.startsWith("Columns read: "));
  }
  const chase = bankModelOf("MADE-UP-chase-checking.csv");
  assert.deepEqual(chase.facts.map((x) => [x.k, x.v]), [
    ["Recurring charges", "10 charges, $13,618 a month"],
    ["Went up", "2 charges rose, $65 a month more than at the start of your file"],
    ["Card fees", "Square and Stripe deposited $24,534 a month"],
    ["Biggest payees", "Gusto $53,560 · Acme HVAC Supply $32,117 · Oakcliff Yard $14,400"],
  ]);
  // Square's $60 is its plan, never its card fees; the per-sale fee comes out before the deposit, so it is named, never counted
  assert.equal(chase.facts[2].sub, "Square's plan, $60 every month, is billed whatever you sell. Square and Stripe pay out after taking their fee from each payment, so that fee is not a line here: their own statements show it. From your file.");
  assert.equal(chase.facts[1].sub, "The biggest: Lone Star Fleet Ins, $612 to $668 a month, since 04/05/2026. From your file.");
  assert.match(bankModelOf("MADE-UP-credit-union-checking.csv").read, /the account number included\.$/);
  assert.deepEqual(chase.folds.map((x) => x.id), ["fold-recurring", "fold-rose", "fold-processors", "fold-payees", "fold-months"]);
  assert.equal(chase.folds[0].rows.find((r) => r[0] === "Cintas")[3], "$166.83 ($38.50 × 52 ÷ 12)", "the arithmetic of a month, shown");
  // the rule a charge that rose is held to, in one line where the rises are shown (R18)
  assert.ok(chase.folds.find((x) => x.id === "fold-rose").note.endsWith(bank.ROSE_RULE));
  // a processor's fee lines are its card fees; what else it was paid is named beside them (R17)
  const procs = chase.folds.find((x) => x.id === "fold-processors");
  assert.deepEqual(procs.head, ["Processor", "Fees to it", "Other payments to it", "Deposits from it", "Lines"]);
  assert.deepEqual(procs.rows.find((r) => r[0] === "Square").slice(0, 3), ["Square", "$360", "none"]);
  // a statement with Square Payroll, a Square Capital loan and a usage bill: the fees stay the fees
  const lines = ["Date,Description,Amount"];
  for (const m of ["01", "02", "03", "04"]) {
    lines.push(`2026-${m}-03,SQUARE INC DES:SUBSCR ID:1 INDN:MADEUP HVAC LLC CO ID:2 PPD,-60.00`, `2026-${m}-02,SQUARE INC DES:PAYROLL ID:3 INDN:MADEUP HVAC LLC CO ID:2 CCD,-8300.00`,
      `2026-${m}-20,SQUARE CAPITAL DES:LOAN PMT ID:4 INDN:MADEUP HVAC LLC CO ID:5 CCD,-900.00`, `2026-${m}-11,SQUARE INC DES:SQ26 ID:6 INDN:MADEUP HVAC LLC CO ID:2 CCD,5200.00`,
      `2026-${m}-12,TXU ENERGY DES:PAYMENT ID:7,${m < "03" ? "-300.00" : "-360.00"}`);
  }
  const probe = start.bankModel({ name: "MADE-UP-probe.csv", parsed: bank.readStatement(`${lines.join("\n")}\n`) });
  const fee = probe.facts.find((x) => x.k === "Card fees");
  assert.match(fee.v, /^Square deposited \$[\d,]+ a month$/, `the deposits, never the plan as a fee: ${fee.v}`);
  assert.equal(fee.sub, "Square's plan, $60 every month, is billed whatever you sell. Payroll and loan paid to a processor are not counted as fees. Square pays out after taking its fee from each payment, so that fee is not a line here: its own statement shows it. From your file.");
  assert.ok(!start.firstMoves({ bank: probe }).some((c) => /new rate/.test(c.text)), "no new rate on a plan");
  assert.deepEqual(probe.facts.find((x) => x.k === "Went up").v, "No fixed charge stepped up and held", "the electric bill moved with use");
  assert.match(probe.folds.find((x) => x.id === "fold-processors").rows[0][2], /^\$33,200 payroll · \$3,600 loan$/);
  assert.ok(probe.folds.find((x) => x.id === "fold-recurring").rows.some((r) => r[0] === "Square Payroll (payroll)"));
  assert.ok(!start.firstMoves({ bank: probe }).some((c) => /TXU|Payroll|Capital/i.test(c.text) && /rose/.test(c.text)));
});

test("typed prices (the connector's size_a_raise, lib/mcp/maths.js): what a raise is worth, as a range, with its arithmetic and one stated assumption", () => {
  const p = start.pricesModel(TUNE_UP);
  // the copy chief's worked example: 120 × $89 + 60 × $79, a 10% raise at 60% parts and labor
  assert.equal(p.revenue, 15420);
  assert.equal(p.revenueLine, "Your two jobs bring in $15,420 a month. From your numbers.");
  assert.equal(p.raiseLine, "Raise A/C tune-up by 10%: you keep more as long as you lose fewer than 1 in 5 of those jobs. From your numbers.");
  // said in jobs, which invoices count; never in customers who said no, whom no invoice counts (R8)
  assert.doesNotMatch(JSON.stringify(p), /say(s)? (yes|no)|said (yes|no)|customers who/i);
  assert.equal(p.breakEven.oneIn, 5);
  assert.match(p.breakEven.arithmetic, /^10% ÷ \(1 − 60% \+ 10%\) = 20\.0%/);
  // the range is the stated raise on the stated counts, and nothing more
  assert.deepEqual([start.RAISE.low, start.RAISE.high], [0.05, 0.1]);
  assert.equal(p.low, 89 * 0.05 * 120 + 79 * 0.05 * 60);
  assert.equal(p.high, 89 * 0.1 * 120 + 79 * 0.1 * 60);
  assert.equal(p.facts[1].v, "$771 to $1,542 a month");
  assert.match(p.facts[1].sub, /^Estimate, at the counts you typed, if you do as many jobs\./);
  assert.equal(p.facts[2].k, "Jobs you can lose");
  assert.match(p.note, /\$89\.00 × 5% × 120 = \$534; \$89\.00 × 10% × 120 = \$1,068/, "the arithmetic, shown");
  assert.match(p.note, /assumes the same number of jobs a month at the new price\. The Record grades it on your invoices: the price customers paid and the jobs done, before and after\./);
  assert.match(p.note, /Every figure here is an estimate\.$/);
  assert.doesNotMatch(JSON.stringify(p), /elastic|will lose|customers will|expect/i, "no claim about what customers will do");
  for (const x of p.facts) assert.match(x.sub, /From your numbers\.$/);
  // with no share typed, the break-even is on what comes in, and says so
  const bare = start.pricesModel({ jobs: [{ name: "", price: "$1,250", perMonth: "4" }] });
  assert.equal(bare.revenueLine, "Your one job brings in $5,000 a month. From your numbers.");
  assert.match(bare.raiseLine, /you take in more as long as you lose fewer than 1 in 11 of those jobs/);
  // an incomplete row is left out; nothing is sized until a job has a price and a count; five at most
  assert.equal(start.pricesModel({ jobs: [{ name: "Tune-up", price: "89" }] }), null);
  assert.equal(start.pricesModel({}), null);
  const many = start.readPrices({ jobs: Array.from({ length: 7 }, (_, i) => ({ name: `J${i}`, price: "10", perMonth: "1" })) });
  assert.equal(many.jobs.length, start.MAX_JOBS);
  assert.equal(start.readPrices({ jobs: [{ price: "-5", perMonth: "3" }] }).jobs.length, 0);
  assert.equal(start.pricesCsv(TUNE_UP), "Job,Price,Jobs a month,Parts and labor share\nA/C tune-up,89.00,120,60.0\nService call,79.00,60,60.0\n");
});

test("the first calls: from the file and typed prices, worth what they show, graded by kind", () => {
  const m = bankModelOf("MADE-UP-chase-checking.csv");
  const p = start.pricesModel(TUNE_UP);
  const both = start.firstMoves({ bank: m, prices: p });
  assert.deepEqual(both.map((c) => c.text), [
    "Lone Star Fleet Ins rose from $612 to $668 a month. The call: back to the old plan or cancel, worth $56 a month.",
    "Your A/C tune-up price. The call: a raise sized with a range, $534 to $1,068 a month at the count you typed.",
    "6 other recurring charges besides payroll, loans and utilities, $3,079 a month. The call: cut the ones you no longer use, each with its dollars.",
  ]);
  assert.deepEqual(both.map((c) => c.grade), ["Graded on your next statement.",
    "Graded on invoices: price paid and orders, before and after.", "Graded on your next statement."]);
  assert.deepEqual(both.map((c) => c.kind), ["direct", "price realised", "direct"]);
  assert.equal(both.length, start.MAX_FIRST_CALLS);
  assert.equal(both[0].lines.length, 4, "the charge before the rise and the three after it");
  // a card fee moves with how much is paid by card: its grade is the rate realised, never "direct" (R10).
  // Only per-sale fee lines a merchant account bills make that call; a processor's plan never does.
  const merchant = ["Date,Description,Amount"];
  for (const mo of ["01", "02", "03", "04"]) {
    merchant.push(`2026-${mo}-02,MERCHANT BANKCD DES:DISCOUNT ID:1 INDN:MADEUP HVAC LLC CO ID:2 CCD,-412.00`,
      `2026-${mo}-11,MERCHANT BANKCD DES:DEPOSIT ID:3 INDN:MADEUP HVAC LLC CO ID:2 CCD,15200.00`);
  }
  const fees = start.firstMoves({ bank: start.bankModel({ name: "MADE-UP-merchant.csv", parsed: bank.readStatement(`${merchant.join("\n")}\n`) }) })[0];
  assert.equal(fees.kind, "isolated");
  assert.equal(fees.grade, "Graded on your processor's next statement: the new rate, times your card sales.");
  assert.equal(fees.lines.length, 4, "the four fee lines it rests on");
  // typed numbers alone: a call on each of the two largest jobs
  assert.deepEqual(start.firstMoves({ prices: p }).map((c) => c.kind), ["price realised", "price realised"]);
  // a statement alone: the price call waits for the invoice export
  assert.match(start.firstMoves({ bank: m })[1].text, /a raise sized with a range, once your invoice export is read\.$/);
  assert.deepEqual(start.firstMoves({}), []);
  for (const c of both) assert.ok(wordCount(`${c.text} ${c.grade}`) <= 32, `"${c.text}" is short`);
});

const INVOICES = readdirSync(new URL("./fixtures/invoices/", import.meta.url)).filter((f) => f.endsWith(".csv")).sort();
const invoiceFile = (f) => read(`scripts/fixtures/invoices/${f}`);
const invoicesModelOf = (f) => {
  const got = start.readExport(f, invoiceFile(f));
  assert.equal(got.kind, "invoices", f);
  return start.invoicesModel({ name: f, parsed: got.parsed });
};

test("invoices on State B: dropped in the same box, read in this browser, every figure from the file (R7)", () => {
  // the page offers them, in the same box, and the reader exists that reads them
  // R23: it says what it reads, a date, a description and an amount on each line, and claims no bank or tool by name
  assert.match(band("arrive").body, /<p class="cta-note" id="drop-invoices">The same box reads a CSV with a date, a description and an amount on each line, such as your bank's\.<\/p>/);
  for (const p of ["start.html", "index.html", "intake.html"]) assert.doesNotMatch(read(p), /any bank|every bank|any invoicing/i, `${p} claims no file it has not read`);
  assert.equal(typeof bank.readInvoices, "function");
  assert.ok(band("numbers").body.indexOf('id="invoices"') < band("numbers").body.indexOf('id="pay"'), "beside the button, like the bank file");
  for (const id of ["invoices-from", "invoices-facts", "invoices-read"]) assert.match(band("numbers").body, new RegExp(`id="${id}"`));
  for (const f of INVOICES) {
    const got = start.readExport(f, invoiceFile(f));
    assert.equal(start.doneLine(got.kind, got.parsed), "120 invoices read, 01/05/2026 to 06/26/2026", f);
    const m = invoicesModelOf(f);
    assert.equal(m.headline, start.HEADLINES.invoices);
    assert.ok(m.facts.length >= 3);
    for (const x of m.facts) assert.match(x.sub, /From your file\.$/, `${f}: "${x.k}" says where it came from`);
    for (const fold of m.folds) assert.match(fold.note, new RegExp(`^From your file\\. Lines are the line numbers in ${f.replace(/\./g, "\\.")}\\.`));
    assert.equal(m.facts[0].v, "120 invoices, $14,714", f);
    assert.match(m.read, /^Columns read: /);
  }
  // a file that names its jobs: each job's count and middle price, and a raise sized on its counts
  const st = invoicesModelOf("MADE-UP-servicetitan-like-invoices.csv");
  assert.equal(st.facts[2].v, "A/C tune-up 60 × $89 · Capacitor replacement 14 × $245 · Refrigerant recharge 10 × $310");
  assert.match(st.read, /the customer's name included\.$/, "the customer's column is skipped, and the page says so");
  assert.equal(st.sized.lead, "A/C tune-up");
  const tune = st.sized.jobs.find((j) => j.name === "A/C tune-up");
  assert.equal(tune.price, 89);
  assert.equal(tune.perMonth, Math.round((60 / (173 / bank.MONTH_DAYS)) * 10) / 10, "the count a month is the file's own: 60 over its 173 days");
  assert.equal(st.facts[3].k, "A 5% to 10% raise on A/C tune-up");
  // a file that names only customers: what they came to, and no job's price
  const qb = invoicesModelOf("MADE-UP-quickbooks-like-invoice-list.csv");
  assert.equal(qb.facts[2].k, "Average invoice");
  assert.equal(qb.facts[2].v, "$122.62");
  assert.equal(qb.sized, null);
  // which file is which: no bank statement is read as invoices, and no invoices as a statement
  for (const f of BANKS) assert.equal(start.readExport(f, bankFile(f)).kind, "bank_statement", f);
  assert.match(start.readExport("x.csv", "Invoice #,Customer\n1001,Made-up Customer 01\n").error, /looks like your invoices/);
});

test("the first calls from invoices: a raise sized at the count invoiced, graded on invoices", () => {
  const inv = invoicesModelOf("MADE-UP-servicetitan-like-invoices.csv");
  const alone = start.firstMoves({ invoices: inv });
  assert.equal(alone.length, 2, "the two largest jobs");
  for (const c of alone) {
    assert.equal(c.kind, "price realised");
    assert.equal(c.grade, start.GRADED.priceRealised);
    assert.match(c.text, /a month at the count invoiced\.$/);
    assert.ok(c.lines.length >= start.SIZE_FROM.minCount, "the invoices it rests on");
    assert.ok(wordCount(`${c.text} ${c.grade}`) <= 32, `"${c.text}" is short`);
  }
  assert.match(alone[0].text, /^Your A\/C tune-up price\./);
  // with a statement: the charge that rose, then one price, from the invoices (Square's plan is no card-fee call)
  const both = start.firstMoves({ bank: bankModelOf("MADE-UP-chase-checking.csv"), invoices: inv });
  assert.deepEqual(both.map((c) => c.kind), ["direct", "price realised", "direct"]);
  assert.match(both[1].text, /at the count invoiced\.$/);
  // typed numbers come first: what the owner typed is what he asked about
  assert.match(start.firstMoves({ invoices: inv, prices: start.pricesModel(TUNE_UP) })[0].text, /at the count you typed\.$/);
  // invoices that name no job: the raise waits for the invoice export, a line per product
  assert.match(start.firstMoves({ invoices: invoicesModelOf("MADE-UP-quickbooks-like-invoice-list.csv") })[0].text, /once your invoice export is read\.$/);
});

test("every figure on State B from a store's export comes from the visitor's own file, and says so", () => {
  const shopify = filesFrom("MADE-UP-shopify-products.csv");
  const both = filesFrom("MADE-UP-shopify-products.csv", "MADE-UP-shopify-orders.csv");
  const amazon = filesFrom("MADE-UP-amazon-fee-preview.txt");
  const models = [
    start.readingModel(rc, shopify), start.readingModel(rc, both),
    start.readingModel(rc, amazon), start.readingModel(rc, amazon, { costShare: 0.3 }),
  ];
  for (const m of models) {
    // a slot with no figure yet ("needs Orders") says what fills it instead
    const figures = [m.lead, ...m.receipt, ...m.tiles].filter((f) => f && !f.empty);
    for (const t of m.tiles.filter((x) => x.empty)) assert.match(t.v, /^needs /);
    assert.ok(figures.length >= 1);
    for (const f of figures) assert.match(f.source, /\byour\b[\s\S]*(file|files|typed)|you typed/, `"${f.k ?? f.label}" says where it came from: "${f.source}"`);
    assert.match(m.from, /from MADE-UP-/, "the reading names the file it read");
  }
  // the lead is exactly the reader's arithmetic, not a number of the page's own
  const s = call.analyseShopify(rc, shopify.shopify_products.parsed, {});
  const tote = s.margins.find((x) => x.sku === "MU-TOTE-01");
  assert.equal(models[0].lead.value, start.cents(tote.contribution));
  assert.equal(models[0].lead.label, "Kept a unit");
  assert.equal(models[0].lead.product, "Made-up Canvas Tote · MU-TOTE-01");
  assert.equal(models[0].tiles[3].v, "needs Orders", "an empty slot says what fills it");
  // with the Orders export the best seller by sales leads, a month
  assert.equal(models[1].lead.label, "Kept a month");
  const sb = call.analyseShopify(rc, both.shopify_products.parsed, { orders: both.shopify_orders.parsed });
  assert.equal(models[1].lead.value, start.usd(sb.margins[0].kept_month));
  assert.equal(models[1].pickWhy, "Your best seller by sales in your Orders file. Pick any other.");
  // Amazon reports carry no cost: the one typed number is always asked, then it leads
  assert.equal(models[2].needsCost, true);
  assert.equal(models[2].headline, start.HEADLINES.noCostAmazon);
  assert.equal(models[2].lead, null);
  assert.equal(models[3].lead.label, "Kept a unit");
  assert.match(models[3].receipt[2].source, /the 30% you typed/);
});

test("which product leads without sales: the thinnest at or above the middle price; the owner can pick another", () => {
  const shopify = filesFrom("MADE-UP-shopify-products.csv");
  const model = start.readingModel(rc, shopify);
  assert.equal(model.pick, "MU-TOTE-01␟Made-up Canvas Tote");
  assert.match(model.pickWhy, /^Shown first: your thinnest product at or above your middle price\./);
  const other = model.options.find((o) => /Wool Throw/.test(o.label)).key;
  const picked = start.readingModel(rc, shopify, { pick: other });
  assert.equal(picked.pick, other);
  assert.equal(picked.pickWhy, "The product you picked.");
  // a file with no cost: nothing leads until the one number is typed, then the middle-priced product
  const bare = { shopify_products: { name: "MADE-UP-no-cost.csv", parsed: shopify.shopify_products.parsed.map((v) => ({ ...v, cost: null })) } };
  const asked = start.readingModel(rc, bare);
  assert.equal(asked.needsCost, true);
  assert.equal(asked.headline, start.HEADLINES.noCostShopify);
  assert.equal(asked.tiles[0].v, "needs a cost");
  const typed = start.readingModel(rc, bare, { costShare: 0.3 });
  const prices = typed.options.map((o) => bare.shopify_products.parsed.find((v) => `${v.sku}␟${v.name}` === o.key).price).sort((a, b) => a - b);
  const chosen = bare.shopify_products.parsed.find((v) => `${v.sku}␟${v.name}` === typed.pick);
  assert.ok(chosen.price >= prices[Math.floor((prices.length - 1) / 2)], "at or above the middle price");
  assert.equal(start.defaultPick([]), null);
});

test("BRAND.md records /start's button and its one-page rule, dated", () => {
  const brand = read("BRAND.md");
  assert.match(brand, /### \/start: read free, pay, upload \(amended 2026-11-28; the referee, 2026-11-29\)/);
  assert.match(brand, /Start my Record →/);
  assert.ok(brand.replace(/\s+/g, " ").includes(PAY_LINE), "BRAND.md carries the payment line, word for word");
  assert.match(brand, /no calendar/i);
});

test("a Meet's own link: the first month can be paid on the first screen, before a file; every other visit never sees it", () => {
  const a = band("arrive").body;
  // in the page but hidden, so a visitor from the site or an ad sees the drop box alone
  assert.match(a, /<div class="sp-consent" id="meet-card" hidden>/);
  assert.match(a, /<button class="btn" id="meet-card-btn" type="button">Pay \$1,000 and start<\/button>/);
  assert.match(a, /id="meet-card" hidden>[\s\S]*?<b>Hagen Simmons<\/b>, founder · from your Meet[\s\S]*?<h2 class="sp-meet-h">Said yes on the Meet\? Start now\.<\/h2>\s*<p class="lede sp-meet-lede">Your export goes in at setup, right after you pay\.<\/p>/);
  // the rest of the first screen waits under one line, and the price section's button pays
  assert.match(beforePay, /if \(meetToken\) \{ \$\("meet-card"\)\.hidden = false; \$\("arrive"\)\.classList\.add\("is-meet"\); stackGo\(\); \}/);
  assert.match(a, /<button class="link-btn" id="meet-more" type="button" aria-expanded="false">Still deciding\? See your numbers first<\/button>/);
  // the same terms and the same price line as the invoice result's button, before any card
  assert.match(a, /id="meet-card" hidden>[\s\S]*?data-fill="charge_line"[\s\S]*?<a href="\/terms#card-plan" target="_blank" rel="noopener">terms<\/a>/);
  // shown only when the address carries a Meet's token, and it asks for a distributor's card page
  assert.equal((js.match(/\$\("meet-card"\)\.hidden = false/g) || []).length, 1);
  assert.match(beforePay, /\$\("meet-card-btn"\)\.addEventListener\("click", \(\) => checkout\(\$\("meet-card-btn"\), \{ msg: "meet-msg", off: "meet-off", route: "tree" \}\)\);/);
  // what it says when card payment is off is written only if that happens: the first screen announces no absence
  assert.match(a, /<p class="cta-note" id="meet-off" role="status" hidden><\/p>/);
  assert.match(beforePay, /if \(!\$\(off\)\.textContent\) \$\(off\)\.textContent = `\$\{start\.NOT_SWITCHED_ON\} To start today, email hagen\.simmons@hubricon\.com\.`;/);
});

test("the terms are beside the pay button, before any card", () => {
  const pay = page.slice(page.indexOf('id="pay-block"'), page.indexOf('id="tiles"'));
  assert.match(pay, /Paying means you agree to the card plan's <a href="\/terms#card-plan" target="_blank" rel="noopener">terms<\/a>\./);
  assert.match(read("terms.html"), /id="card-plan"/, "the anchor exists");
});

test("what goes out on repeat: the recurring charges a call can act on plus card fees, × 12, from the file", () => {
  // the visitor's own today: noon on 5 July wherever the browser is (a UTC instant is 6 July east of UTC+12)
  const july = { today: new Date(2026, 6, 5, 12) };
  for (const f of BANKS) {
    const got = start.readExport(f, bankFile(f));
    const a = bank.analyseStatement(got.parsed);
    const m = start.repeatModel(a, { ...july, fileEnd: got.parsed.last });
    const callable = a.recurring.filter((s) => !s.payroll && !s.financing && !s.usage && !s.processor);
    assert.equal(m.monthCents, callable.reduce((x, s) => x + s.perMonthCents, 0) + a.cardFees.perMonthCents, f);
    assert.equal(m.yearCents, m.monthCents * 12, `${f}: a year is 12 of its months`);
    assert.ok(m.charges.every((c) => !/payroll|gusto|loan|txu|water|shell/i.test(c.payee)), `${f}: payroll, loans, usage bills and fuel stay out`);
    assert.ok(m.charges.every((c) => c.lines.length > 0), `${f}: every charge names its lines`);
    assert.ok(m.upcoming.every((u) => u.date >= m.from && u.date <= m.until), `${f}: the next autopays fall in the next 30 days`);
  }
  // the made-up A/C shop's checking file, worked by hand: 8 charges and card fees, a year of them
  const chase = start.repeatModel(bank.analyseStatement(start.readExport("x.csv", bankFile("MADE-UP-chase-checking.csv")).parsed), july);
  assert.equal(chase.charges.length, 7, "Square's plan is counted once, as card fees");
  assert.equal(start.money(chase.yearCents), "$46,166.40");
  assert.deepEqual(chase.upcoming[0], { payee: "Lone Star Fleet Ins", date: "2026-07-05", cents: 66800, every: "every month", rose: true });
  // a month's charge on the 31st steps to the last day of a shorter month
  const late = start.repeatModel({ recurring: [{ payee: "X", cadence: "monthly", every: "every month", lastDate: "2026-01-31",
    lastCents: 100, perMonthCents: 100, lines: [2] }], cardFees: { perMonthCents: 0 } }, { today: new Date(2026, 1, 1, 12) });
  assert.equal(late.upcoming[0].date, "2026-02-28");
});

test("the paid screen: his own reading as where we start, $1,000 paid today, and back in full unless the first 30 days prove it", () => {
  const offer = JSON.parse(read("data/offer.json"));
  assert.equal(start.FEE_MONTHLY_USD, offer.monthly_fee_usd, "the fee is data/offer.json's");
  assert.equal(checkout.MONTHLY_FEE_USD, start.FEE_MONTHLY_USD, "and the checkout's");
  const bankOf = (f) => start.bankModel({ name: f, parsed: start.readExport(f, bankFile(f)).parsed });
  const savedAt = Date.UTC(2026, 10, 30, 15, 0);           // 30 Nov 2026
  const w = start.paidModel({ bank: bankOf("MADE-UP-chase-checking.csv"), today: new Date(savedAt) });
  assert.equal(w.head, start.HEADLINES.paidCall);
  assert.ok(wordCount(w.head) <= 8);
  assert.equal(w.flag, "Paid · back in full if our first 30 days don't prove $1,000", "checkout charges the first month");
  assert.deepEqual(w.rail.map((r) => r.k), ["Paid", "Send your file", "Your first sealed call", "Kept once $1,000 is proven"]);
  assert.equal(w.rail[0].v, start.PAID_LINE);
  assert.match(w.rail[2].v, /A call alone charges nothing\.$/);
  assert.match(w.rail[3].v, /Proven, it's \$1,000 a month from then\.$/);
  assert.ok(!("dueOn" in w) && !("noCall" in w), "no date printed: the first 30 days' calls decide it once graded");
  assert.equal(w.year.figure, "$46,166", "the year leads: it is more than a year of the fee");
  assert.match(w.year.sub, /From your file\./);
  assert.equal(w.first.what, "Lone Star Fleet Ins · $612 → $668");
  assert.equal(w.first.worth, "$56 a month");
  assert.ok(w.more.length >= 1 && w.upcoming.rows.length >= 1);
  // a small file: the year is below a year of the fee, so the first call leads instead
  const small = start.paidModel({ bank: bankOf("MADE-UP-capital-one-card.csv"), today: new Date(savedAt) });
  assert.equal(small.year, null);
  // nothing kept, nothing invented
  assert.equal(start.paidModel({}), null);
  // the page never prints a guarantee, a refund or a result here (the money back and the charge are terms, not results)
  const all = JSON.stringify(w).replace(start.KEPT_ONCE, "").replace("Proven, it's $1,000 a month from then.", "");
  for (const bad of [/guarantee/i, /refund/i, /proven/i, /you will save/i]) assert.doesNotMatch(all, bad);
});

test("what goes out on repeat leaves out taxes, a card's own bill, a plan that stopped, and a processor counted twice (red team, R1)", () => {
  // made-up: six months of one shop, with every case the red team found that once inflated the figure
  const rows = [];
  const add = (d, x, a) => rows.push(`${d},"${x}",${a}`);
  for (const m of ["01", "02", "03", "04", "05", "06"]) {
    add(`2026-${m}-01`, "OAK PLAZA LLC RENT", "-2000.00");
    add(`2026-${m}-03`, "SQUARE INC DES:SUBSCR ID:148008015 INDN:MADEUP HVAC LLC", "-60.00");
    add(`2026-${m}-10`, "CAPITAL ONE ONLINE PMT", "-1500.00");
    add(`2026-${m}-15`, "SQUARE INC DES:SQ26 DEPOSIT", "4800.00");
    if (+m <= 3) add(`2026-${m}-20`, "ADOBE CREATIVE CLD", "-55.00");
  }
  for (const m of ["01", "04"]) add(`2026-${m}-15`, "IRS USATAXPYMT", "-3000.00");
  const csv = `Date,Description,Amount\n${rows.join("\n")}\n`;
  const bm = start.bankModel({ name: "MADE-UP-synthetic.csv", parsed: start.readExport("MADE-UP-synthetic.csv", csv).parsed });
  const m = start.repeatModel(bm.analysis, { today: new Date(2026, 6, 2), fileEnd: bm.lastDate });
  assert.deepEqual(m.charges.map((c) => c.payee), ["Oak Plaza LLC Rent"], "the rent repeats; taxes, the card bill, the stopped plan and Square's own series do not count");
  assert.equal(m.yearCents, (200000 + m.feesCents) * 12, "Square's plan counted once, as card fees");
  assert.deepEqual(m.upcoming.map((u) => u.payee), ["Oak Plaza LLC Rent"], "a plan that stopped is never listed as coming out");
});

test("the card-saved screen names no deadline and no charge for a call: the card waits for $1,000 proven (red team, R3-R4)", () => {
  const bm = start.bankModel({ name: "x.csv", parsed: start.readExport("x.csv", bankFile("MADE-UP-chase-checking.csv")).parsed });
  const w = start.paidModel({ bank: bm, today: new Date(Date.UTC(2026, 11, 3)) });
  assert.doesNotMatch(JSON.stringify(w), /charged the day|reaches you\.|\bby (January|February|March|April|May|June|July|August|September|October|November|December) \d/);
  assert.match(w.first.worth ?? "", /a month$/);
  assert.doesNotMatch(JSON.stringify(w), /on your list\.|that day\./);
});

// ---------------------------------------------------------------------------------- the minute --
// Section 14's "Done means": "From landing to their own stacked total in under a minute." A browser does not run
// in `npm test`, so this holds what the first screen of /start costs to load: the page, the stylesheet it links
// from this site, every module its script imports before anything is dropped, and the rate card it fetches as it
// starts. The timed run in a real browser is `node scripts/visitor-still.mjs start-timed` (docs/build/PROGRESS.md).
// Measured 2026-12-04 on this branch: 582,215 bytes (156,764 gzipped) in 16 requests, the module graph 13 files four
// imports deep, all 13 hinted by modulepreload so they are asked for together. The budget is that plus about a tenth.
// Estimate, not measured: on a mid-range phone on 4G, taken as DevTools' "Slow 4G" (1.6 Mbps down, 150 ms round trip;
// Vercel sends it compressed), the 157 KB is about 0.8 s on the wire and the three round trips (the page, then the
// stylesheet and modules together, then the rate card) about another 0.45 s, so under 2 seconds to a working page,
// leaving the visitor the rest of the minute to find their export. Google Fonts' two stylesheets and font files
// come from another site and are not counted.
const FIRST_SCREEN_BUDGET = { bytes: 640_000, gzipped: 175_000, requests: 18 };
// The tree on the result is drawn from code loaded once a file is dropped (assets/start.js loadTree), never before
const LAZY = ["lib/tree.js", "lib/tree_data.js"];

/** The first screen's files: [{ file, bytes, gzipped }], from start.html and assets/start.js as they stand. */
function firstScreen() {
  const files = ["start.html"];
  for (const [, href] of page.matchAll(/<link rel="stylesheet" href="\/([^"]+)"/g)) files.push(href);
  const graph = [];
  const walk = (p) => {
    if (graph.includes(p)) return;
    graph.push(p);
    // static imports and re-exports only: an import() waits until it is called
    for (const [, s] of read(p).matchAll(/^\s*(?:import|export)\b[^;]*?\bfrom\s*"([^"]+)"/gm)) walk(s.startsWith("/") ? s.slice(1) : posix.join(posix.dirname(p), s));
  };
  for (const [, src] of page.matchAll(/<script type="module" src="\/([^"]+)"/g)) walk(src);
  // what the module fetches as it starts, before any file is dropped
  const fetched = [...beforePay.matchAll(/^const \w+ = fetch\("\/([^"]+)"\)/gm)].map(([, u]) => u);
  return [...files, ...graph, ...fetched].map((file) => {
    const buf = readFileSync(new URL(`../${file}`, import.meta.url));
    return { file, bytes: buf.length, gzipped: gzipSync(buf).length };
  });
}

test("the minute: /start's first screen stays within its budget of bytes and requests, and the tree's code waits for a file", () => {
  const got = firstScreen();
  const sum = (k) => got.reduce((a, f) => a + f[k], 0);
  const list = got.map((f) => `${f.file} ${f.bytes}`).join(", ");
  assert.ok(sum("bytes") <= FIRST_SCREEN_BUDGET.bytes, `${sum("bytes")} bytes, over the budget of ${FIRST_SCREEN_BUDGET.bytes}: ${list}`);
  assert.ok(sum("gzipped") <= FIRST_SCREEN_BUDGET.gzipped, `${sum("gzipped")} bytes gzipped, over the budget of ${FIRST_SCREEN_BUDGET.gzipped}`);
  assert.ok(got.length <= FIRST_SCREEN_BUDGET.requests, `${got.length} requests, over the budget of ${FIRST_SCREEN_BUDGET.requests}: ${list}`);
  // what the first screen needs is there: the page, the house stylesheet, the reader, first-run mode and the rate card
  for (const f of ["start.html", "assets/hubricon.css", "assets/start.js", "lib/start.js", "lib/importer.js", "lib/found.js", "lib/firstrun.js", "ratecard.json"]) {
    assert.ok(got.some((x) => x.file === f), `${f} is counted`);
  }
  // the tree's code is not: it is asked for when a file is dropped, and the figure shows once it is drawn
  for (const f of [...LAZY, "lib/caller.js"]) assert.ok(!got.some((x) => x.file === f), `${f} waits`);
  assert.match(beforePay, /const loadTree = \(\) => \(treeCode \?\?= Promise\.all\(\[import\("\/lib\/tree_data\.js"\), import\("\/lib\/tree\.js"\)\]\)\);/);
  assert.match(beforePay, /drop\.setAttribute\("aria-busy", "true"\);\s*loadTree\(\)\.catch\(\(\) => \{\}\);/, "asked for the moment a file is dropped, while it is read");
  assert.match(beforePay, /fig\.hidden = true;\s*loadTree\(\)\.then\(/, "the figure is hidden until its tree is drawn: never blank");
  assert.equal((beforePay.match(/\bimport\(/g) || []).length, 2, "the tree's two modules are the only code loaded later");
  // the result's layout is the same: its own sheet, asked for with the tree's code, and the result waits for it
  assert.ok(!page.includes("/assets/found.css"), "the first screen never links the result's sheet");
  assert.match(beforePay, /Object\.assign\(document\.createElement\("link"\), \{ rel: "stylesheet", href: "\/assets\/found\.css" \}\)/);
  assert.match(beforePay, /loadTree\(\)\.catch\(\(\) => \{\}\);\s*loadFoundLook\(\);/, "asked for the moment a file is dropped");
  assert.match(beforePay, /await loadFoundLook\(\);\s*drawFound\(\);\s*show\("found"\);/, "the result shows once its layout is in");
  assert.doesNotMatch(read("assets/found.css").replace(/\/\*[\s\S]*?\*\//g, ""), /#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i, "assets/found.css: colours belong in /assets/hubricon.css");
  // every module of the first screen is hinted at once (modulepreload), so the import chain costs one round trip,
  // not four; the hints are exactly the graph, so none is stale and none loads the tree early
  const preload = [...page.matchAll(/<link rel="modulepreload" href="\/([^"]+)">/g)].map(([, h]) => h);
  assert.deepEqual([...preload].sort(), got.filter((f) => f.file.endsWith(".js")).map((f) => f.file).sort());
});

test("no file at hand: the sample is Henderson Supply's made-up invoices, the fixture byte for byte, and says so wherever it shows", () => {
  const bytes = (p) => readFileSync(new URL(`../${p}`, import.meta.url));
  assert.ok(bytes("samples/MADE-UP-henderson-invoice-lines.csv").equals(bytes("scripts/fixtures/henderson/MADE-UP-henderson-invoice-lines.csv")), "the served sample is the test fixture, unchanged");
  // the heading, the label bar (held at the top as the page scrolls), the line under the total, the tree's label and
  // the side panel all say what it is
  assert.match(page, /<p class="fd-ribbon" id="found-ribbon" hidden><span class="label label-box">An invented example<\/span> <label class="fd-ribbon-go" for="drop-file">Choose your own file<\/label><\/p>/);
  assert.match(beforePay, /\$\("found-ribbon"\)\.hidden = !sample;/);
  assert.match(read("assets/found.css"), /\.fd-ribbon \{ position: sticky; top: 0;/, "the label stays in view over every figure");
  assert.match(beforePay, /sample \? "to win back, found in the invoices of Henderson Supply, an invented distributor\." : foundM\.under/);
  assert.match(beforePay, /Henderson Supply's tree, an invented example/);
  assert.match(page, /<p class="fd-sample-note">This is Henderson Supply, an invented distributor\./);
  // and hands over to the visitor's own file: where the export is, the sample to see its layout, a phone's way to the computer
  assert.match(page, /<p class="fd-how">In QuickBooks: the Sales by Customer Detail report\. Elsewhere: the invoice register, as CSV\. <a href="\/samples\/MADE-UP-henderson-invoice-lines\.csv" download>/);
  assert.match(page, /<p class="fd-away"><a href="mailto:\?body=https%3A%2F%2Fhubricon\.com%2Fstart">Email yourself this page<\/a>/);
  // a file the visitor drops is theirs again: the flag clears before it is read
  assert.match(beforePay, /sample = false;\s*[^\n]*readFiles\(/);
});
