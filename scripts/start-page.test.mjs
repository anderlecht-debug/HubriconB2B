// /start: where an owner who booked a call drops their invoice export before it (the call's own link,
// /start?meet=<token>), says yes and pays on the same page, and lands back from Stripe into setup in the owner app.
// Every other visit goes to /book (vercel.json). Held here: the states and their words, nothing untrue, nothing
// leaving the browser before payment but the figures Hubris found (lib/found.js dropNotice), the export carried into
// setup only through lib/carry.js, the checkout contract, the house design, and the first screen's budget.
// Below the page's own tests, lib/start.js's older readers (a bank statement, an invoice list, a store's export) are
// held as they stand: the page no longer reads those files, and they leave with the rest of the store era.
//   node --test scripts/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import * as paid from "../lib/paid.js";
import { posix } from "node:path";
import { gzipSync } from "node:zlib";
import * as start from "../lib/start.js";
import * as checkout from "../lib/checkout.js";
import * as importer from "../lib/importer.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const page = read("start.html");
const js = read("assets/start.js");
const style = page.match(/<style>([\s\S]*?)<\/style>/)[1];
// inline tags (a money word's span, a bold lead) join their words; every other tag is a break
const text = (html) => html.replace(/<\/?(?:span|b|a)\b[^>]*>/g, "").replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const wordCount = (s) => text(s).split(" ").filter(Boolean).length;
const sections = [...page.matchAll(/<section\b([^>]*)>([\s\S]*?)<\/section>/g)].map(([, attrs, body]) => ({
  id: attrs.match(/\bid="([^"]+)"/)?.[1], band: attrs.match(/\bdata-band="([^"]+)"/)?.[1], attrs, body,
}));
const band = (name) => sections.find((s) => s.band === name);
const [beforePay, afterPay] = js.split("// ---- after payment ----");

test("six bands, each a section with an id and its data-band", () => {
  assert.deepEqual(sections.map((s) => s.band), ["not-paid", "arrive", "found", "paid", "stack", "objections"]);
  for (const s of sections) assert.equal(s.id, s.band, `section ${s.band} has the id ${s.band}`);
  // the first screen is whole without a script; the other states wait for one
  for (const name of ["arrive", "stack", "objections"]) assert.doesNotMatch(band(name).attrs, /\bhidden\b/);
  for (const name of ["not-paid", "found", "paid"]) assert.match(band(name).attrs, /\bhidden\b/);
  assert.match(beforePay, /const BANDS = \["arrive", "found", "paid", "not-paid", "stack", "objections"\];/);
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
    if (s.band === "found") {
      // two ways forward: "Continue to checkout" the one solid button, "Walk me through it" the ghost beside it
      assert.equal(buttons, 2);
      assert.match(s.body, /<button class="btn" id="found-card" type="button">Continue to checkout<\/button>/);
      assert.match(s.body, /<button class="btn-ghost" id="found-walk" type="button"/);
    } else if (s.band === "arrive") {
      // the call's own card, hidden on every other visit
      assert.equal(buttons, 1);
      assert.match(s.body, /id="meet-card-btn"/);
    } else {
      assert.ok(buttons <= 1, `${s.band}: one button at most`);
    }
  }
  for (const [k, h] of Object.entries(start.HEADLINES)) assert.ok(wordCount(h) <= 8, `HEADLINES.${k}: "${h}"`);
  // the lines the script writes into a state are short too
  for (const [, l] of js.matchAll(/(?:setLine\("paid-line-[12]", |\$\("np-line"\)\.textContent = [^"]*)"([^"]+)"/g)) {
    assert.ok(wordCount(l) <= 18, `"${l}" is short`);
  }
});

test("the offer's words: what it builds, no moves, no calls sealed, no ordering page, and never the word for the old ledger", () => {
  const all = text(page);
  // what Hubris does, as the offer says it (docs/foundation/OFFER.md): the owner names the gaps, it finds more, it builds
  assert.ok(all.includes("Tell it what's missing, in your own words. It builds each one around how you run, and shows you the gaps you didn't name."));
  // the old offer's proof step and its dollar finding are gone (Hagen, 2026-12-21)
  assert.ok(!all.includes("checked on your own numbers"));
  assert.doesNotMatch(all, /slipping|to win back|a year\b|money in your invoices/i);
  // the old offer's words, gone from the page and from every line the script writes
  const said = [...js.matchAll(/start\.HEADLINES\.(\w+)/g)].map(([, k]) => start.HEADLINES[k]);
  for (const src of [all, beforePay, afterPay, said.join(" ")]) {
    assert.doesNotMatch(src, /\brecords?\b|\bsealed?\b|\bmoves?\b|\bgraded\b|ordering page|Shopify|Amazon|Profit Brief|drafts each/i);
  }
  assert.equal(start.HEADLINES.paidTree, "You're in. Let's set up Hubris.");
});

test("State A: the promise, the invoice export, its four columns named, and nothing else read", () => {
  const a = band("arrive").body;
  assert.match(a, /<h1>See your accounts, read from your invoices\.<\/h1>/);
  assert.equal(text(a.match(/<h1>[\s\S]*?<\/h1>/)[0]), start.HEADLINES.arrive);
  assert.match(a, /<p class="lede" data-line>Drop your invoice export\. Hubris, Hubricon's software, reads every account and item in it, in seconds\.<\/p>/);
  assert.doesNotMatch(text(a), /\bnew\b|no clients?|results yet|\byet\b/i, "State A says what the page does, never what Hubricon lacks");
  assert.equal((page.match(/id="drop"/g) || []).length, 1, "one drop zone, moved between states");
  assert.match(a, /<input type="file" id="drop-file" multiple accept="\.csv,\.tsv,\.txt,\.xlsx,\.xlsm,\.xls,\.json,\.xml,\.zip,text\/csv,text\/plain"/);
  assert.match(a, /<b id="drop-label">Drop your invoice export<\/b>/);
  assert.match(a, /<span class="sp-choose" id="drop-choose" aria-hidden="true">Choose file<\/span>/, "the box shows a button, so a phone reads it as one");
  assert.match(a, /<button class="link-btn" id="drop-sample" type="button">No file at hand\? See it on a sample file<\/button>/);
  assert.match(a, /<span class="yours-drop-state" id="drop-state" role="status">An Excel or CSV file of 12 months or more, one line per product sold\.<\/span>/);
  assert.match(a, /<span class="sp-drop-cols"><span>Customer<\/span><span>Invoice date<\/span><span>Product<\/span><span>Amount<\/span><\/span>/);
  // the number to text is asked for beside the box, optional, and the page says what our team sees before the file is read
  const consent = a.match(/<div class="sp-consent" id="drop-consent">[\s\S]*?<\/div>/)[0];
  assert.match(consent, /<input id="drop-phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20">/);
  assert.match(consent, /<input type="checkbox" id="drop-ok"> <span>Text me about a walkthrough\. Our team sends it\.<\/span>/);
  assert.match(consent, /<p class="cta-note" id="drop-kept">When your file is read, our team sees how many accounts and lines it read\. The file itself stays in this browser\.<\/p>/);
  assert.doesNotMatch(consent, /\bchecked\b/, "the box starts unticked");
  // the order: the drop zone, then the four columns it reads; no fold for another kind of file
  const order = ["id=\"drop\"", "id=\"drop-consent\"", "id=\"columns\""].map((x) => a.indexOf(x));
  assert.ok(order.every((x, i) => x > 0 && (i === 0 || x > order[i - 1])), `in order: ${order}`);
  for (const id of ["banks", "sell-online", "steps-chase", "steps-shopify", "steps-amazon", "drop-invoices"]) assert.ok(!page.includes(`id="${id}"`), `${id} is gone`);
  assert.doesNotMatch(beforePay, /urlPlatform|params\.get\("platform"\)|platformNow|routeNow/);
  // a file the page reads but does not take (a bank's CSV, an invoice list, a store's export) is told what it takes
  assert.match(beforePay, /if \(got\.kind !== "invoice_lines"\) \{ bad = \[start\.INVOICES_ONLY, start\.COLUMNS_LINE\]; continue; \}/);
  assert.equal(start.INVOICES_ONLY, "This page reads an invoice export, one line per product sold.");
});

test("the four columns: named on the first screen as the importer reads them, and again beside any file it cannot read", () => {
  // "If the file cannot be read, ask for the four columns by name." The names are lib/importer.js's
  const cols = band("arrive").body.match(/<div class="sp-steps" id="columns">[\s\S]*?<\/div>/)[0];
  assert.match(cols, /<h2>The four columns Hubris reads<\/h2>/);
  const KEYS = { Customer: "who", "Invoice date": "when", Product: "what", Amount: "cents" };
  const items = [...cols.matchAll(/<li><b>([^<]+)<\/b><p>Or ([^<]+)\.<\/p><\/li>/g)];
  assert.deepEqual(items.map(([, b]) => KEYS[b]), Object.keys(importer.NEEDED), "the four, in the contract's order");
  const norm = (h) => h.toLowerCase().replace(/[^a-z0-9]/g, "");
  for (const [, b, also] of items) {
    const key = KEYS[b];
    for (const name of [b, ...also.split(/, | or /)]) assert.ok(importer.COLUMN_NAMES[key].includes(norm(name)) || (key === "what" && importer.COLUMN_NAMES.code.includes(norm(name))), `${b}: the importer reads a column called "${name}"`);
  }
  const more = cols.match(/<p class="cta-note" id="columns-more">([^<]+)<\/p>/)[1];
  assert.equal(more, "One line per product sold. Quantity, unit price, invoice number, due date and paid date are read too, when your file has them.");
  for (const k of ["qty", "unitCents", "invoice", "due", "paid"]) assert.ok(importer.COLUMN_NAMES[k].length, `${k}: the importer reads it`);
  // a file with every name the page gives, and no other, is read: the page names columns that work
  const header = items.map(([, b]) => b).join(",");
  assert.equal(importer.importInvoices(`${header}\nMade-up Diner,2026-11-02,Rice,120.00\n`).rows.length, 1);
  // a file it cannot read: the importer's ask (what is missing), and under it all four by name
  assert.equal(start.COLUMNS_LINE, "Hubris reads four: the customer, the invoice date, the product and the amount.");
  assert.match(beforePay, /if \(got\.error\) \{ bad = got\.ask \? \[got\.ask, start\.COLUMNS_LINE\] : \[got\.error, got\.detail\]; continue; \}/);
  // nothing typed is sent: the page has no form
  assert.doesNotMatch(page, /<form\b/);
});

test("nothing untrue: no client count, no guarantee, no clock, no scarcity, no money back", () => {
  for (const [name, src] of [["start.html", page], ["assets/start.js", js], ["lib/paid.js", read("lib/paid.js")]]) {
    assert.doesNotMatch(src, /refund|guarantee|Proven or Void|money.back|risk.free|24 hours|within \d+ (hours|days)|spots? left|countdown|limited offer|testimonial/i, `${name} promises nothing it cannot keep`);
    if (name !== "start.html") assert.doesNotMatch(src, /type="checkbox"|type="email"|type="tel"|type="password"/, `${name} adds no consent box and no typed identity`);
  }
  // the only identity on the page: the number to text, with its box
  assert.deepEqual([...page.matchAll(/type="(checkbox|email|tel|password)"/g)].map(([, t]) => t), ["tel", "checkbox"]);
  assert.doesNotMatch(page, /Who else uses this|Nobody yet|Hubricon is new|no paying client|no measured result|no clients/i);
  // "proven" only as the charge term (when the card is charged), never as a claimed result
  assert.doesNotMatch(page, /Paid on proof|proven/i);
  // no money back
  assert.doesNotMatch(text(page), /back in full|comes back|you get your \$[\d,]+ back/i);
  // no pay-on-proof line: the plan is a plain monthly charge, said on the call and written first at Stripe's checkout
  assert.doesNotMatch(text(page), /only (?:for )?a month that's brought you|only pay in a month/i);
});

test("the only things typed are the file and the number to text; Stripe collects the card's email", () => {
  const inputs = [...page.matchAll(/<input\b[^>]*>/g)].map(([t]) => t);
  const ids = inputs.map((t) => t.match(/\bid="([^"]+)"/)[1]);
  assert.deepEqual(ids.sort(), ["drop-file", "drop-ok", "drop-phone"]);
  for (const t of inputs) {
    assert.match(t, /type="(file|tel|checkbox)"/);
    assert.doesNotMatch(t, /placeholder=|\bvalue="/, "nothing is filled in for them, and no placeholder speaks for them");
  }
  assert.doesNotMatch(page, /<textarea/);
});

test("below the fold: what you get and the objections, one line each", () => {
  assert.match(band("stack").body, /<h2>What you get<\/h2>/);
  const items = [...band("stack").body.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(([, l]) => text(l));
  assert.deepEqual(items, [
    "Your invoices read first, in this browser, before any card.",
    "What you said was missing, built on your own data, around how you run.",
    "The gaps you didn't name, found in your files and shown to you first.",
    "Alongside what you already run. Nothing to switch off.",
    "What it built is yours: export it free, any day.",
  ]);
  for (const l of items) assert.ok(wordCount(l) <= 16, `"${l}" is one line`);
  const answers = [...band("objections").body.matchAll(/<summary>([\s\S]*?)<\/summary><div class="fold-body"><p>([\s\S]*?)<\/p>/g)];
  assert.deepEqual(answers.map(([, q]) => q), ["I already have my accounting system, my tools and my reps.", "Is this a template?", "Is my invoice file safe?"]);
  for (const [, q, a] of answers) assert.ok(wordCount(a) <= 20, `"${q}": the answer is one line`);
  assert.equal(answers[0][2], "Keep them. Hubris works alongside what you run, starting from the invoice export your accounting system already makes.");
  assert.equal(answers[1][2], "No. It builds what you name and what your own invoices show, around how you run.");
  assert.equal(answers[2][2], "Read in this browser. We see only its counts, never the file. Kept after sign-up: encrypted, deleted when you ask.");
  assert.match(read("privacy.html"), /encrypted bucket/, "the privacy policy says the stored file is encrypted");
});

test("on the house design: the shared stylesheet, and a page style that is layout only", () => {
  assert.match(page, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(page, /<link rel="stylesheet" href="\/assets\/hubricon\.css">/);
  assert.match(page, /family=Inter:opsz,wght@14\.\.32/);
  assert.doesNotMatch(style, /#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i, "no colour of its own");
  const LAYOUT = new Set(["display", "grid-template-columns", "gap", "align-items", "align-content", "justify-content",
    "padding-block", "padding-top", "padding-bottom", "margin-top", "margin-bottom", "max-width", "position", "top"]);
  const props = [...style.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([a-z-]+)\s*:\s*[^;{}]+;/g)].map(([, p]) => p);
  assert.ok(props.length > 10);
  for (const p of props) assert.ok(LAYOUT.has(p), `"${p}" is layout; faces, sizes, colours and lines belong in /assets/hubricon.css`);
  assert.doesNotMatch(page, /<header class="nav"/, "no tab bar: once someone is paying, nothing else is offered");
  assert.doesNotMatch(page, /_vercel\/insights|googletagmanager|gtag\(|js\.stripe\.com/, "nothing watches the page that reads the file");
  // the only links: the legal pages (in a new tab, so a tap never throws a reading away), the contact address, the
  // owner app once paid, /book under the questions, and on the sample the sample file and a mail with no recipient
  const hrefs = [...page.replace(/<link rel="modulepreload" href="[^"]+">/g, "").matchAll(/href="([^"]+)"/g)].map(([, h]) => h).filter((h) => !/^https:\/\/fonts\.|^\/assets\/|^\/favicon\.svg$|^data:|^https:\/\/www\.hubricon\.com\/start$/.test(h));
  assert.deepEqual(hrefs.sort(), ["/app", "/book", "/privacy", "/samples/MADE-UP-henderson-invoice-lines.csv", "/terms", "/terms#card-plan", "/terms#card-plan", "mailto:?body=https%3A%2F%2Fhubricon.com%2Fstart", "mailto:hagen.simmons@hubricon.com", "mailto:hagen.simmons@hubricon.com", "mailto:hagen.simmons@hubricon.com", "mailto:hagen.simmons@hubricon.com"].sort());
  // the photo goes to a person, by mail, outside this page: nothing on the page uploads it
  assert.match(band("arrive").body, /<p class="cta-note" id="drop-photo">No export\? Email a photo of each page of your invoice report to <a href="mailto:hagen\.simmons@hubricon\.com">hagen\.simmons@hubricon\.com<\/a>\. Our team reads it\.<\/p>/);
  assert.match(page, /<script type="module" src="\/assets\/start\.js"><\/script>/);
  // no money word on the first screen: the page reads a file, it puts no figure on it
  assert.equal([...band("arrive").body.matchAll(/class="money"/g)].length, 0);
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

test("nothing leaves the browser before payment: no file and no row in any request", () => {
  assert.ok(afterPay, "assets/start.js has the after-payment marker");
  const fetches = [...js.matchAll(/fetch\(([^,]*?)(?:,|\)\.then)/g)].map(([, a]) => a.trim());
  assert.deepEqual(fetches, ["SAMPLE", '"/api/book"', '"/api/checkout"', "`/api/checkout-session?session_id=${encodeURIComponent(id)}${own ? \"&sit=1\" : \"\"}`"]);
  // the sample is a plain GET of a public file: it carries nothing out, and a sample read sends Hagen no note
  assert.match(beforePay, /^const SAMPLE = "\/samples\/MADE-UP-henderson-invoice-lines\.csv";$/m);
  assert.match(beforePay, /function tellHagen\(\) \{\s*if \(sample\) return;/);
  // the note to /api/book carries the figures Hubris found (lib/found.js), never the rows; a page opened from a call's
  // own file link sends its token back as it came, and nothing else from the address
  assert.match(beforePay, /const meetToken = params\.get\("meet"\);/);
  assert.match(beforePay, /const body = dropNotice\(foundM, \{ phone: \$\("drop-phone"\)\.value, okToText: \$\("drop-ok"\)\.checked, meet: meetToken \}\);\s*fetch\("\/api\/book", \{ method: "POST", headers: \{ "content-type": "application\/json" \}, body: JSON\.stringify\(body\) \}\)/);
  assert.match(beforePay, /if \(told === key \|\| !foundM\) return;/, "one note per file");
  assert.doesNotMatch(js, /\/api\/intake|method: "PUT"|FormData|sendBeacon|XMLHttpRequest|WebSocket|navigator\.share|signed_url|upload_token/);
  // the pay button sends the one route and where it was pressed, nothing else
  assert.match(beforePay, /const ROUTE = "tree";/);
  assert.match(beforePay, /body: JSON\.stringify\(\{ platform: ROUTE, from: "\/start" \}\)/);
  assert.equal((js.match(/JSON\.stringify\(/g) || []).length, 3, "the note, the pay button's body, and the browser's own storage");
  assert.equal((beforePay.match(/return paid\(body, id, \{ own, again \}\);/g) || []).length, 1, "the paid screen opens from one place: the server's paid answer");
});

test("the export goes with them into setup: written when the card is saved, named under the button, sent by no request of this page", async () => {
  const carry = await import("../lib/carry.js");
  const tree = band("paid").body.match(/<div class="sp-c" id="paid-tree" hidden>[\s\S]*?<aside class="pt-builds"/)[0];
  assert.match(tree, /<\/a><\/div>\s*<p class="cta-note" id="paid-carry" hidden><\/p>\s*<p class="cta-note" id="paid-app-line">/);
  // only with a sitting seated in this browser; with none, and none still being asked for, nothing of the reading stays
  assert.match(afterPay, /const carry = sitting \? await carryExport\(sitting, id\) : null;\s*if \(!sitting && !askingAgain\) \{ await forgetCarry\(\); await forgetReading\(\); \}\s*setLine\("paid-carry", carrySaid\(carry\)\);\s*\$\("paid-tree"\)\.hidden = false;/);
  // the carried export: the invoice lines this page read, written back as a file (lib/start.js), in place of the reading
  assert.match(beforePay, /const kept = rec\?\.files\?\.find\(\(f\) => f\.kind === "invoice_lines" && f\.parsed\?\.rows\?\.length\);/);
  assert.match(beforePay, /\? carryOf\(\{ name: kept\.name, text: start\.invoiceLinesCsv\(kept\.parsed\), lines: kept\.parsed\.rows\.length, sitting, session, now: rec\.saved_at \}\)/);
  assert.match(beforePay, /: carryAgain\(await idbDo\("readonly", \(s\) => s\.get\(KEPT\.carry\)\), \{ sitting, session \}\);/);
  // it goes when the reading goes: "Clear this browser", and a day after it was written
  assert.match(beforePay, /dropLS\(KEY_PAID\); dropLS\(KEY_SESSION\); dropLS\(KEY_SITTING\);\s*await forgetReading\(\);\s*await forgetCarry\(\);/);
  assert.match(js, /await recallReading\(\);[^\n]*\n\s*await forgetOldCarry\(\);/);
  // this page keeps it and sends it nowhere: no request here carries it or its text
  for (const c of js.match(/fetch\([\s\S]*?\);/g) || []) assert.doesNotMatch(c, /carry|made\b|kept\.parsed|invoiceLinesCsv/i, c.slice(0, 80));
  assert.equal((js.match(/KEPT\.carry/g) || []).length, 4, "read once to rebind, written once, deleted, and checked for its age");
  // what the line says, from a real reading: the made-up invoice export, read as /start reads it
  const parsed = start.FILE_KINDS.invoice_lines.parse(read("scripts/fixtures/henderson/MADE-UP-henderson-invoice-lines.csv"));
  const rec = carry.carryOf({ name: "invoice-lines.csv", text: start.invoiceLinesCsv(parsed), lines: parsed.rows.length, sitting: "s".repeat(80), session: "cs_test_made_up" });
  assert.ok(rec, "the whole export fits in one record");
  assert.match(carry.carrySaid(rec), /^invoice-lines\.csv goes with you: pressing the button sends its [\d,]+ lines to your account/);
  assert.ok(read("privacy.html").replace(/\s+/g, " ").includes("After you check out, a file reaches us only when you send it."));
  assert.deepEqual(importer.importInvoices(rec.text).rows, parsed.rows);
});

test("the reading is kept in this browser only on the way to the card page, and for a day", () => {
  assert.equal((js.match(/await keepReading\(\)/g) || []).length, 1);
  assert.match(beforePay, /writeLS\(KEY_SESSION, \{ id: body\.session_id, at: Date\.now\(\), route: ROUTE \}\);\s*await keepReading\(\);\s*location\.assign\(body\.url\);/);
  assert.match(beforePay, /const DAY = 24 \* 60 \* 60 \* 1000;/);
  assert.match(beforePay, /if \(!\(Date\.now\(\) - rec\.saved_at < DAY\)\) \{ await forgetReading\(\); return null; \}/);
  // kept only as read (its rows), never as dropped
  assert.match(beforePay, /s\.put\(\{ files: \[\{ kind: "invoice_lines", name: invoice\.name, parsed: invoice\.parsed \}\], route: ROUTE, saved_at: Date\.now\(\) \}, IDB\.key\)/);
  assert.doesNotMatch(js, /sessionStorage|text: f\.text/);
  // the privacy policy says what happens, as the page did before it went to the card page
  assert.ok(read("privacy.html").replace(/\s+/g, " ").includes("after a day it no longer uses them, and deletes them the next time it opens"));
  // back without paying, the reading comes back to the result
  assert.match(beforePay, /async function restore\(rec\) \{[\s\S]*?drawFound\(\);/);
  assert.match(beforePay, /"not-paid": \["not-paid", \.\.\.\(invoice \? \["found"\] : \[\]\)\],/);
});

test("the checkout contract, built to exactly", () => {
  // POST /api/checkout { platform } -> { url, session_id }; 503 is "not switched on"
  assert.equal(start.NOT_SWITCHED_ON, checkout.NOT_SWITCHED_ON, "the page and the API say the same sentence");
  assert.ok(band("found").body.includes(`<b>${checkout.NOT_SWITCHED_ON}</b>`));
  assert.match(beforePay, /if \(res\.status === 503\) \{\s*btn\.hidden = true;\s*\$\(off\)\.hidden = false;/);
  // the result's "Continue to checkout" and the call's card open the same card page, as a distributor's
  assert.match(beforePay, /\$\("found-card"\)\.addEventListener\("click", \(\) => checkout\(\$\("found-card"\), \{ msg: "found-msg", off: "found-off" \}\)\);/);
  assert.match(beforePay, /\$\("meet-card-btn"\)\.addEventListener\("click", \(\) => checkout\(\$\("meet-card-btn"\), \{ msg: "meet-msg", off: "meet-off" \}\)\);/);
  assert.ok(checkout.parsePlatform("tree").ok);
  assert.equal(checkout.parsePlatform("tree").platform, "any");
  // paid: one button to the owner app, and the first month's line, dated from the day the card was saved
  assert.match(afterPay, /\$\("paid-head"\)\.textContent = start\.HEADLINES\.paidTree;\s*const paidCode = await import\("\/lib\/paid\.js"\)\.catch\(\(\) => null\);\s*setLine\("paid-line-1", paidCode\?\.dated\(savedAt\) \?\? start\.PAID_LINE\);/);
  assert.equal(paid.dated(Date.UTC(2026, 11, 9, 18)), "Paid on December 9, 2026. Your plan renews each month, next on January 9, 2027. Cancel online any time.");
  // the same day of the next month, as Stripe bills a monthly price; a month without that day is charged on its last
  for (const [paidOn, next] of [["2026-12-23", "January 23, 2027"], ["2027-01-31", "February 28, 2027"], ["2026-12-31", "January 31, 2027"], ["2027-04-30", "May 30, 2027"]]) {
    assert.ok(paid.dated(Date.parse(`${paidOn}T18:00:00Z`)).includes(`next on ${next}.`), `paid ${paidOn}: ${paid.dated(Date.parse(`${paidOn}T18:00:00Z`))}`);
  }
  assert.equal(paid.dated(undefined), null, "no day known: the page says its plain line");
  assert.ok(!firstScreen().some((f) => f.file === "lib/paid.js"), "lib/paid.js waits for the card");
  assert.ok(!("month_days" in JSON.parse(read("data/offer.json"))), "no month count in the offer: the renewal day is Stripe's");
  assert.equal(start.PAID_LINE, "Paid today. Your plan renews each month. Cancel online any time.");
  assert.doesNotMatch(`${start.PAID_LINE} ${paid.dated(Date.UTC(2026, 11, 9, 18))}`, /\$\d/, "no figure: Stripe's page and receipt say it");
  const tree = band("paid").body.match(/<div class="sp-c" id="paid-tree" hidden>[\s\S]*?<aside class="pt-builds" id="paid-builds" hidden><\/aside>/)[0];
  assert.match(tree, /<a class="btn btn-lg" id="paid-app" href="\/app">Set up Hubris <span class="arrow" aria-hidden="true">→<\/span><\/a>/);
  // under it, what happens next, in the owner's order: the one file setup needs (lib/owner.js: the app opens once the
  // sales file is in), the map, then their own words. Never a fixed set of things we build (docs/foundation/COMPANY.md)
  assert.deepEqual(paid.NEXT.map(([t]) => t), ["Send what you have", "See your business on one map", "Say what's missing"]);
  assert.match(paid.NEXT[0][1], /invoice export/);
  assert.doesNotMatch(paid.nextHtml(), /<ol|\b0?[1-9]\b/, "no numbered steps");
  assert.match(afterPay, /if \(paidCode\) \{ \$\("paid-builds"\)\.innerHTML = paidCode\.nextHtml\(\); \$\("paid-builds"\)\.hidden = false; \}/);
  assert.match(band("paid").body, /<span id="paid-where">Hubris stays at hubricon\.com\/app\. Sign in there with the email you gave at checkout\.<\/span>/);
  for (const id of ["paid-upload", "paid-amazon", "paid-open", "paid-next", "paid-win", "paid-send", "paid-rows"]) assert.ok(!page.includes(`id="${id}"`), `${id} is gone: no file is asked for here`);
  // on the call the button goes straight into setup: the page asks for a sitting (sit=1) and keeps the one it is given
  // in this browser, where the owner app looks; without one the app asks for the email, and the line says so
  assert.match(beforePay, /const own = ownCheckout\(id\);\s*for \(;;\) \{[\s\S]*?fetch\(`\/api\/checkout-session\?session_id=\$\{encodeURIComponent\(id\)\}\$\{own \? "&sit=1" : ""\}`/);
  assert.match(afterPay, /const given = own && typeof answer\.sitting === "string" && \/\^\[A-Za-z0-9_-\]\{60,600\}\$\/\.test\(answer\.sitting\) \? answer\.sitting : null;\s*const sitting = given && seat\(given\) \? given : null;\s*\$\("paid-app-line"\)\.hidden = Boolean\(sitting\);/);
  assert.match(beforePay, /const ownCheckout = \(id\) => readLS\(KEY_SESSION\)\?\.id === id \|\| \(readLS\(KEY_PAID\)\?\.id === id && readLS\(KEY_PAID\)\?\.own === true\);/);
  assert.match(afterPay, /const kept = writeLS\(KEY_PAID, \{ id, at: savedAt, route: ROUTE, \.\.\.\(own \? \{ own: true \} : \{\}\) \}\);/);
  assert.doesNotMatch(js, /#sitting|paid-app"\)\.href/, "no link carries a sitting");
  assert.match(afterPay, /const askingAgain = own && !given && !again && Date\.now\(\) - savedAt < 5 \* 60 \* 1000;\s*if \(askingAgain\) setTimeout\(\(\) => checkPayment\(id, "paid", \{ again: true \}\), 1500\);/);
  assert.match(tree, /<p class="cta-note" id="paid-app-line">Sign in with the email you gave at checkout\. A sign-in code comes to your inbox\.<\/p>/);
  // back from Stripe: ?session_id= is polled until paid, processing keeps asking, open/expired is State D
  const made = checkout.checkoutParams({ price: "price_x", base: "https://www.hubricon.com", platform: "tree", from: "/start" });
  assert.equal(made.success_url, "https://www.hubricon.com/start?session_id={CHECKOUT_SESSION_ID}");
  assert.equal(made.cancel_url, "https://www.hubricon.com/start?cancelled=1");
  for (const s of ["paid", "processing", "open", "expired"]) assert.match(beforePay, new RegExp(`body\\.status === "${s}"`));
  assert.match(beforePay, /await sleep\(Date\.now\(\) - began < 60000 \? 3000 : 15000\);/, "every 3 seconds for a minute, then every 15");
  assert.equal([...beforePay.matchAll(/notPaid\(/g)].length, 2, "defined once, called once");
  assert.match(beforePay, /async function leftCardPage\(\) \{[\s\S]*?HEADLINES\.left/, "?cancelled=1 alone says only that they left the card page");
  assert.doesNotMatch(beforePay.match(/async function leftCardPage\(\) \{[\s\S]*?\n\}/)[0], /HEADLINES\.open|No charge/);
  assert.match(band("not-paid").body, /<h2 id="np-head">Your reading is still here\.<\/h2>/);
  assert.match(afterPay, /if \(kept && params\.has\("session_id"\)\) history\.replaceState\(null, "", location\.pathname\);/);
});

test("back from the card page wears the booking page's look, from the first paint, and no other visit pays for it", () => {
  // Hagen, 2026-12-23, of the page before this one: "That looks like the old Hubricon. That is unacceptable."
  const head = page.slice(0, page.indexOf("</head>")), book = read("book.html");
  assert.match(head, /classList\.add\("returning"\);[\s\S]*?for \(const f of \["book", "enterprise", "paid"\]\) document\.write\(/);
  assert.deepEqual([...page.matchAll(/<link rel="stylesheet" href="\/assets\/([^"]+)"/g)].map(([, f]) => f), ["hubricon.css"], "the first screen loads the house stylesheet alone");
  const classes = page.match(/document\.body\.className = "([^"]+)"/)[1].split(" ");
  assert.deepEqual(classes, JSON.parse(beforePay.match(/const PANEL = (\[[^\]]+\]);/)[1]), "the first paint and the script put on the same look");
  const inPanel = (h) => h.match(/<div class="bk-behind-t">[\s\S]*?<\/div>/)[0];
  assert.equal(inPanel(page), inPanel(book), "the same words stand on the picture as on /book");
  assert.match(beforePay, /const panel = name === "paid" \|\| \(name === "not-paid" && !invoice\);/);
  assert.doesNotMatch(read("assets/paid.css").replace(/\/\*[\s\S]*?\*\//g, ""), /#[0-9a-f]{3,8}\s*[;}]|rgb\(|hsl\(/i, "every colour is a token");
});

test("BRAND.md records /start's buttons and its one-page rule, dated", () => {
  const brand = read("BRAND.md");
  assert.match(brand, /### \/start: read free, pay, set up/);
  assert.match(brand, /Continue to checkout/);
  assert.doesNotMatch(brand.slice(brand.indexOf("### /start"), brand.indexOf("### /start") + 1200), /Record|upload/);
  assert.match(brand, /no calendar/i);
});

test("a call's own link: the first month can be paid on the first screen, before a file; every other visit never sees it", () => {
  const a = band("arrive").body;
  assert.match(a, /<div class="sp-consent" id="meet-card" hidden>/);
  assert.match(a, /<button class="btn" id="meet-card-btn" type="button">Continue to checkout<\/button>/);
  assert.match(a, /id="meet-card" hidden>[\s\S]*?<b>Hubricon<\/b> · from your call with our team[\s\S]*?<h2 class="sp-meet-h">Said yes on the call\? Start now\.<\/h2>\s*<p class="lede sp-meet-lede">Your export goes in at setup, right after you pay\.<\/p>/);
  assert.match(beforePay, /if \(meetToken && !adding\) \{ \$\("meet-card"\)\.hidden = false; \$\("arrive"\)\.classList\.add\("is-meet"\); \}/);
  assert.match(a, /<button class="link-btn" id="meet-more" type="button" aria-expanded="false">Still deciding\? See your invoices read first<\/button>/);
  // the same terms as the result's button, before any card, and no figure: Stripe's checkout is the first place the price is written
  assert.match(a, /id="meet-card" hidden>[\s\S]*?<a href="\/terms#card-plan" target="_blank" rel="noopener">terms<\/a>/);
  assert.doesNotMatch(page.replace(/<div class="rs-dest"[\s\S]*?<\/div>/g, ""), /\$\d|data-fill="(offer_fee|charge_line|promise)"/);
  assert.match(band("found").body, /Paying means you agree to the card plan's <a href="\/terms#card-plan" target="_blank" rel="noopener">terms<\/a>\./);
  assert.match(read("terms.html"), /id="card-plan"/, "the anchor exists");
  assert.equal((js.match(/\$\("meet-card"\)\.hidden = false/g) || []).length, 1);
  // what it says when card payment is off is written only if that happens: the first screen announces no absence
  assert.match(a, /<p class="cta-note" id="meet-off" role="status" hidden><\/p>/);
  assert.match(beforePay, /if \(!\$\(off\)\.textContent\) \$\(off\)\.textContent = `\$\{start\.NOT_SWITCHED_ON\} To start today, email hagen\.simmons@hubricon\.com\.`;/);
});

test("a file that is not an invoice export is asked for by its four columns; a bank's download by name", () => {
  assert.equal(start.readExport("checking.qfx", "").error, start.INVOICES_ONLY);
  assert.equal(start.readExport("statement.pdf", "").error, start.INVOICES_ONLY);
  const other = start.readExport("orders.csv", "Handle,Title,Variant Price\nshirt,Shirt,20\n");
  assert.ok(other.error && other.ask, "a store's export is not read");
  assert.equal(other.kind, undefined);
});

// ---------------------------------------------------------------------------------- the minute --
// Section 14's "Done means": "From landing to their own stacked total in under a minute." A browser does not run
// in `npm test`, so this holds what the first screen of /start costs to load: the page, the stylesheet it links
// from this site, every module its script imports before anything is dropped, and the rate card it fetches as it
// starts. The timed run in a real browser is `node scripts/visitor-still.mjs start-timed` (docs/history/PROGRESS.md).
// Measured 2026-12-04 on this branch: 582,215 bytes (156,764 gzipped) in 16 requests, the module graph 13 files four
// imports deep, all 13 hinted by modulepreload so they are asked for together. The budget is that plus about a tenth.
// Estimate, not measured: on a mid-range phone on 4G, taken as DevTools' "Slow 4G" (1.6 Mbps down, 150 ms round trip;
// Vercel sends it compressed), the 157 KB is about 0.8 s on the wire and the three round trips (the page, then the
// stylesheet and modules together, then the rate card) about another 0.45 s, so under 2 seconds to a working page,
// leaving the visitor the rest of the minute to find their export. Google Fonts' two stylesheets and font files
// come from another site and are not counted.
const FIRST_SCREEN_BUDGET = { bytes: 640_000, gzipped: 175_000, requests: 18 };
// The tree on the result is drawn from code loaded once a file is dropped (assets/start.js loadTree), never before
const LAZY = ["lib/tree.js", "lib/tree_data.js", "lib/formats.js"];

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
  // what the first screen needs is there: the page, the house stylesheet, the reader and what it keeps of a file
  for (const f of ["start.html", "assets/hubricon.css", "assets/start.js", "lib/start.js", "lib/importer.js", "lib/found.js", "lib/book.js"]) {
    assert.ok(got.some((x) => x.file === f), `${f} is counted`);
  }
  // the tree's code is not: it is asked for when a file is dropped, and the figure shows once it is drawn
  for (const f of [...LAZY, "lib/caller.js", "lib/firstrun.js"]) assert.ok(!got.some((x) => x.file === f), `${f} waits`);
  assert.match(beforePay, /const loadTree = \(\) => \(treeCode \?\?= Promise\.all\(\[import\("\/lib\/tree_data\.js"\), import\("\/lib\/tree\.js"\)\]\)\);/);
  assert.match(beforePay, /drop\.setAttribute\("aria-busy", "true"\);\s*loadTree\(\)\.catch\(\(\) => \{\}\);/, "asked for the moment a file is dropped, while it is read");
  assert.match(beforePay, /fig\.hidden = true;\s*loadTree\(\)\.then\(/, "the figure is hidden until its tree is drawn: never blank");
  assert.equal((beforePay.match(/\bimport\(/g) || []).length, 3, "the tree's two modules and what opens a file are the only code loaded before the card");
  assert.match(beforePay, /const loadFormats = \(\) => import\("\/lib\/formats\.js"\);/, "what opens a workbook waits for a file");
  assert.ok(!page.includes("ratecard.json") && !js.includes("ratecard.json"), "a store's rate card is no longer asked for");
  // the result's layout is the same: its own sheet, asked for with the tree's code, and the result waits for it
  assert.ok(!page.includes("/assets/found.css"), "the first screen never links the result's sheet");
  assert.match(beforePay, /Object\.assign\(document\.createElement\("link"\), \{ rel: "stylesheet", href: "\/assets\/found\.css" \}\)/);
  assert.match(beforePay, /loadTree\(\)\.catch\(\(\) => \{\}\);\s*loadFoundLook\(\);/, "asked for the moment a file is dropped");
  assert.match(beforePay, /await loadFoundLook\(\);\s*drawFound\(\);\s*show\(view === "not-paid" \? "not-paid" : "found"\);/, "the result shows once its layout is in");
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
  assert.match(beforePay, /sample \? "Here's what a sample file holds\." : foundM\.headline/);
  assert.match(beforePay, /HENDERSON SUPPLY'S TREE, AN INVENTED EXAMPLE/);
  assert.match(page, /<p class="fd-sample-note">This is Henderson Supply, an invented distributor\./);
  // and hands over to the visitor's own file: where the export is, the sample to see its layout, a phone's way to the computer
  assert.match(page, /<p class="fd-how">Your invoice register, exported as Excel or CSV\. <a href="\/samples\/MADE-UP-henderson-invoice-lines\.csv" download>/);
  assert.match(page, /<p class="fd-away"><a href="mailto:\?body=https%3A%2F%2Fhubricon\.com%2Fstart">Email yourself this page<\/a>/);
  // a file the visitor drops is theirs again: the flag clears before it is read
  assert.match(beforePay, /sample = false;\s*[^\n]*readFiles\(/);
});
