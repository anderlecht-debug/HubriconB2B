// /start: the one page where a cold-called owner reads his own numbers free, pays $1,000 a month
// on the page, and sends his files in the same sitting (the offer decisions of 27 Nov 2026, and
// the referee of 29 Nov 2026: scratchpad REFEREE.md and the copy chief's words).
// Held here: the four states and their words, nothing untrue, nothing leaving the browser before
// payment, a bank file leaving after payment only as lib/bank.js's rewrite, the checkout contract,
// the house design, and every figure coming from the visitor's own file or typed numbers
// (made-up fixtures, labelled made-up).
//   node --test scripts/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import * as start from "../lib/start.js";
import * as bank from "../lib/bank.js";
import * as checkout from "../lib/checkout.js";
import * as call from "../lib/call.js";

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
const PAY_LINE = "$1,000 a month. Your card is charged when your first sealed call arrives. Cancel online.";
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

test("six bands, each a section with an id and its data-band", () => {
  assert.deepEqual(sections.map((s) => s.band), ["not-paid", "arrive", "numbers", "paid", "stack", "objections"]);
  for (const s of sections) assert.equal(s.id, s.band, `section ${s.band} has the id ${s.band}`);
  for (const s of sections) assert.ok(s.id && s.band);
  // the first screen is whole without a script; the other states wait for one
  for (const name of ["arrive", "stack", "objections"]) assert.doesNotMatch(band(name).attrs, /\bhidden\b/);
  for (const name of ["not-paid", "numbers", "paid"]) assert.match(band(name).attrs, /\bhidden\b/);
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
      // two in the HTML, never on screen together: Send (a file kept) or Open (Amazon, or no upload link)
      assert.equal(buttons, 2);
      assert.match(s.body, /id="paid-send"[^>]*hidden/);
      assert.match(s.body, /id="paid-open"[^>]*hidden/);
      assert.match(afterPay, /\$\("paid-open"\)\.hidden = true;\s*\$\("paid-upload"\)\.hidden = false;/);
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

test("State A: the promise, the bank's CSV first, five numbers second, a store's export third", () => {
  const a = band("arrive").body;
  assert.match(a, /<h1>Costs that crept up\. What a raise <span class="money">keeps<\/span>\.<\/h1>/);
  assert.equal(text(a.match(/<h1>[\s\S]*?<\/h1>/)[0]), start.HEADLINES.arrive);
  assert.match(a, /<p class="lede" data-line>On a computer, drop your bank's CSV\. On a phone, type five numbers\.<\/p>/);
  assert.match(a, /<p class="lede" data-line>Read in this browser\. Your file stays here until you pay\.<\/p>/);
  assert.doesNotMatch(text(a), /\bnew\b|no clients?|results yet|\byet\b/i, "State A says what the page does, never what Hubricon lacks");
  assert.equal((page.match(/id="drop"/g) || []).length, 1, "one drop zone, moved between states");
  assert.match(a, /<input type="file" id="drop-file" multiple accept="\.csv,\.txt,\.tsv,text\/csv,text\/plain"/);
  assert.match(a, /<b id="drop-label">Drop your bank's CSV here, or tap to choose it\.<\/b>/);
  assert.match(a, /Choose the last 12 months if your bank allows it\./);
  // the order: the drop zone and the banks' clicks, then the five numbers, then a store's export
  const order = ["id=\"drop\"", "id=\"banks\"", "id=\"prices-zone\"", "id=\"sell-online\""].map((x) => a.indexOf(x));
  assert.ok(order.every((x, i) => x > 0 && (i === 0 || x > order[i - 1])), `in order: ${order}`);
  // three clicks for each big bank, and a line for every other
  assert.match(a, /<h2>From your bank, three clicks<\/h2>/);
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
  assert.match(sell, /<summary>Sell online\? Your Shopify or Amazon export works too\.<\/summary>/);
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

test("the five numbers: two jobs with their prices and counts, the parts-and-labor share, up to five jobs", () => {
  const form = band("arrive").body.match(/id="prices-zone"[\s\S]*?id="prices-live"[^>]*><\/p>/)[0];
  assert.match(form, /<h3 id="prices-h">No file handy\? Type five numbers\.<\/h3>/);
  assert.match(form, /Your numbers appear as you type\./);
  for (const label of ["Your most common job, and its price.", "How many of those a month.", "Your next most common job, and its price.",
    "Parts and labor, as a share of the price."]) assert.ok(form.includes(label), label);
  assert.match(form, /A rough guess is fine\./);
  for (let i = 1; i <= start.MAX_JOBS; i++) for (const id of [`job-${i}`, `price-${i}`, `count-${i}`]) assert.match(form, new RegExp(`id="${id}"`));
  assert.match(form, /<div class="yours-fields" id="more-jobs" hidden>/, "jobs 3 to 5 wait behind one link");
  assert.match(form, /<button class="link-btn" id="add-job" type="button">Add another job<\/button>/);
  // nothing is sent: no <form>, so no submit can carry a typed number anywhere
  assert.doesNotMatch(page, /<form\b/);
  assert.match(beforePay, /pricesZone\.addEventListener\("input"/, "the numbers appear as they are typed");
});

test("State B: what the file shows beside the button; the button, the payment line and the terms", () => {
  const b = band("numbers").body;
  assert.match(b, /<h2 id="numbers-head">Here's what your bank file shows\.<\/h2>/);
  assert.match(b, /<p class="lede" id="numbers-line" data-line>Every figure below is from your file, read in this browser\.<\/p>/);
  assert.match(b, /<button class="btn btn-lg" id="pay" type="button">Start my Record <span class="arrow" aria-hidden="true">→<\/span><\/button>/);
  assert.ok(b.includes(`<p class="lede" data-line><b>$1,000 a month.</b> ${PAY_LINE.replace("$1,000 a month. ", "")}</p>`), "the payment line, word for word");
  for (const id of ["bank", "reading", "prices", "calls"]) assert.ok(b.indexOf(`id="${id}"`) < b.indexOf('id="pay"'), `${id}: the numbers come first, the button beside them`);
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

test("nothing untrue: no client count, no refund, no guarantee, no clock, no scarcity", () => {
  for (const [name, src] of [["start.html", page], ["assets/start.js", js], ["lib/start.js", read("lib/start.js")], ["lib/bank.js", read("lib/bank.js")]]) {
    assert.doesNotMatch(src, /refund|guarantee|Proven or Void|money.back|risk.free|24 hours|within \d+ (hours|days)|spots? left|countdown|limited offer|testimonial/i, `${name} promises nothing it cannot keep`);
    assert.doesNotMatch(src, /type="checkbox"|type="email"|type="tel"|type="password"/, `${name} has no consent box and no typed identity`);
  }
  assert.doesNotMatch(page, /Who else uses this|Nobody yet|Hubricon is new|no paying client|no measured result|no clients/i);
  // the files named are the files that read today: a bank's CSV, Shopify, Amazon, or typed numbers
  const offered = text(["arrive", "numbers", "paid", "stack"].map((x) => band(x).body).join(" "));
  assert.doesNotMatch(offered, /QuickBooks|Jobber|Housecall|ServiceTitan|invoicing export|\bPDF\b|\bOFX\b|\bQFX\b/i);
  assert.doesNotMatch(page, /Paid on proof|proven/i);
});

test("the only things typed are the five numbers, a store's cost share, and the owner's cell to text them to; Stripe collects the email", () => {
  const inputs = [...page.matchAll(/<input\b[^>]*>/g)].map(([t]) => t);
  const ids = inputs.map((t) => t.match(/id="([^"]+)"/)[1]);
  const jobs = Array.from({ length: start.MAX_JOBS }, (_, i) => [`job-${i + 1}`, `price-${i + 1}`, `count-${i + 1}`]).flat();
  // call-to: the cell the call link is texted to, read only into an sms: link on this device; call-url: the link, shown, read-only
  assert.deepEqual(ids.sort(), ["drop-file", ...jobs, "share", "cost", "call-to", "call-url"].sort());
  assert.match(inputs.find((t) => /id="call-url"/.test(t)), /\breadonly\b/);
  for (const t of inputs) {
    assert.match(t, /type="(file|number|text)"/);
    assert.doesNotMatch(t, /placeholder="[^"]*\d/, "no number on the page the visitor did not give it, not even a placeholder");
    assert.doesNotMatch(t, /\bvalue="/, "nothing is filled in for them");
  }
  assert.deepEqual(inputs.filter((t) => /placeholder=/.test(t)).map((t) => t.match(/placeholder="([^"]+)"/)[1]), ["A/C tune-up", "Service call"]);
  assert.doesNotMatch(page, /<textarea|<form\b/);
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
  assert.deepEqual(answers.map(([, q]) => q), ["I already have ServiceTitan, a price book or a coach.", "Won't a raise cost me jobs?", "Is my bank file safe?", "$1,000 a month is a lot."]);
});

test("on the house design: the shared stylesheet, and a page style that is layout only", () => {
  assert.match(page, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(page, /<link rel="stylesheet" href="\/assets\/hubricon\.css">/);
  assert.match(page, /family=Inter:opsz,wght@14\.\.32/);
  assert.doesNotMatch(style, /#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i, "no colour of its own");
  const LAYOUT = new Set(["display", "grid-template-columns", "gap", "align-items", "align-content", "justify-content",
    "padding-block", "padding-top", "padding-bottom", "margin-top", "margin-bottom", "max-width", "position", "top", "order"]);
  const props = [...style.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([a-z-]+)\s*:\s*[^;{}]+;/g)].map(([, p]) => p);
  assert.ok(props.length > 10);
  for (const p of props) assert.ok(LAYOUT.has(p), `"${p}" is layout; faces, sizes, colours and lines belong in /assets/hubricon.css`);
  assert.doesNotMatch(page, /<header class="nav"/, "no tab bar: once someone is paying, nothing else is offered");
  assert.doesNotMatch(page, /href="\/apply"|calendly/i, "no calendar and no booked call");
  assert.doesNotMatch(page, /_vercel\/insights|googletagmanager|gtag\(|js\.stripe\.com/, "nothing watches the page that reads the file");
  // the only links: the two legal pages (in a new tab, so a tap never throws a reading away),
  // the contact address when payment is off, the same address for a photo of the statement (an
  // owner with no CSV: docs/offer/NO_FILE.md), and the upload page after payment
  const hrefs = [...page.matchAll(/href="([^"]+)"/g)].map(([, h]) => h).filter((h) => !/^https:\/\/fonts\.|^\/assets\/|^data:|^https:\/\/www\.hubricon\.com\/start$/.test(h));
  assert.deepEqual(hrefs.sort(), ["/intake", "/intake", "/privacy", "/terms", "/terms#card-plan", "mailto:hagen.simmons@hubricon.com", "mailto:hagen.simmons@hubricon.com"].sort());
  // the photo goes to a person, by mail, outside this page: nothing on the page uploads it
  assert.match(band("arrive").body, /<p class="cta-note" id="drop-photo">No CSV\? Email a photo of each page of your statement to <a href="mailto:hagen\.simmons@hubricon\.com">hagen\.simmons@hubricon\.com<\/a>\. We copy out each line, and use the copy only once its lines add up from the opening balance printed on the statement to the closing one, to the cent\.<\/p>/);
  // who reads a photo is said on /privacy (Claude helps read it); /start says only what is done with it,
  // never a claim that a person alone reads it
  assert.doesNotMatch(band("arrive").body, /\b(himself|by hand|a person|human|founder reads|reads it)\b/i);
  // and /your-data, linked from every page, says the same about the photo route as /privacy
  assert.match(read("your-data.html"), /A statement you text or email as a photo or PDF instead reaches the founder's phone or mailbox as the paper shows it, your account number included/);
  assert.match(read("your-data.html"), /A statement sent as a photo or PDF it reads as the paper shows it, account number included\./);
  assert.match(read("your-data.html"), /only that copy is uploaded to our storage\. The photo stays on the founder's phone, in his mailbox and on his computer/);
  assert.doesNotMatch(read("your-data.html"), /only that copy is stored/);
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

test("nothing leaves the browser before payment: no file and no typed number in any request above the marker", () => {
  assert.ok(afterPay, "assets/start.js has the after-payment marker");
  const fetches = [...beforePay.matchAll(/fetch\(([^,]*?)(?:,|\)\.then)/g)].map(([, a]) => a.trim());
  assert.deepEqual(fetches, ['"/ratecard.json"', '"/api/checkout"', "`/api/checkout-session?session_id=${encodeURIComponent(id)}`"]);
  assert.doesNotMatch(beforePay, /\/api\/intake|method: "PUT"|FormData|sendBeacon|XMLHttpRequest|WebSocket|navigator\.share/);
  assert.match(beforePay, /body: JSON\.stringify\(\{ platform: routeNow\(\) \?\? platformNow\(\), from: "\/start" \}\)/, "the pay button sends the route it read and nothing else");
  assert.equal((beforePay.match(/JSON\.stringify\(/g) || []).length, 2, "the pay button's body and the browser's own storage, nothing else");
  // the upload exists only below it, and only to the client's own link
  assert.match(afterPay, /fetch\("\/api\/intake", \{ method: "POST"/);
  assert.match(afterPay, /fetch\(target\.signed_url, \{ method: "PUT"/);
  assert.match(afterPay, /async function paid\(answer, id\)/);
  assert.equal((beforePay.match(/afterPayment\.paid\(/g) || []).length, 1, "the upload opens from one place: the server's paid answer");
  assert.match(beforePay, /if \(res && res\.ok && body\.status === "paid"\) return afterPayment\.paid\(body, id\);/);
});

test("a bank file or invoices are kept and sent only as lib/bank.js's rewrite: dates, descriptions, amounts", () => {
  // kept in memory and in the browser as they were read, never as dropped
  assert.match(beforePay, /const READ_ONLY = new Set\(\["bank_statement", "invoices"\]\);/);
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

test("the reading is kept in this browser only on the way to the card page, and for a day", () => {
  assert.equal((js.match(/await keepReading\(\)/g) || []).length, 1);
  assert.match(beforePay, /writeLS\(KEY_SESSION, \{ id: body\.session_id, at: Date\.now\(\), route: routeNow\(\) \}\);\s*await keepReading\(\);\s*location\.assign\(body\.url\);/);
  assert.match(beforePay, /const DAY = 24 \* 60 \* 60 \* 1000;/);
  assert.match(beforePay, /if \(!\(Date\.now\(\) - rec\.saved_at < DAY\)\) \{ await forgetReading\(\); return null; \}/);
  assert.doesNotMatch(js, /sessionStorage/);
});

test("the checkout contract, built to exactly", () => {
  // POST /api/checkout { platform } -> { url, session_id }; 503 is "not switched on"
  assert.equal(start.NOT_SWITCHED_ON, checkout.NOT_SWITCHED_ON, "the page and the API say the same sentence");
  assert.ok(band("numbers").body.includes(`<b>${checkout.NOT_SWITCHED_ON}</b>`));
  assert.match(band("numbers").body, /email <a href="mailto:hagen\.simmons@hubricon\.com">hagen\.simmons@hubricon\.com<\/a>/);
  assert.match(beforePay, /if \(res\.status === 503\) \{\s*pay\.hidden = true;\s*\$\("pay-off"\)\.hidden = false;/);
  assert.match(beforePay, /location\.assign\(body\.url\)/);
  // the button sends the route the page read: a bank statement, typed prices, or the store a file came from,
  // and the server takes each one (lib/checkout.js ROUTES), filing a bank statement or prices as platform 'any'
  assert.match(beforePay, /const platformNow = \(\) => model\?\.platform \?\? \(files\.fee_preview \|\| files\.inventory_health \? "amazon" : files\.shopify_products \|\| files\.shopify_orders \? "shopify" : urlPlatform \?\? "shopify"\);/);
  assert.match(beforePay, /const routeNow = \(\) => \(files\.bank_statement \|\| files\.invoices \? "bank"\s*: files\.shopify_products \|\| files\.shopify_orders \|\| files\.fee_preview \|\| files\.inventory_health \? platformNow\(\)\s*: pricesM \? "prices" : null\);/);
  for (const route of ["bank", "prices", "shopify", "amazon"]) assert.ok(checkout.parsePlatform(route).ok, `the server takes ${route}`);
  assert.equal(checkout.parsePlatform("bank").platform, "any");
  assert.equal(checkout.parsePlatform("prices").platform, "any");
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
  // card saved: the files, on the token the server handed back; the address bar cleaned
  assert.match(afterPay, /token = answer\.upload_token \|\| new URL\(answer\.upload_url\)\.searchParams\.get\("t"\)/);
  assert.match(afterPay, /answer\.email/);
  assert.match(afterPay, /if \(kept && params\.has\("session_id"\)\) history\.replaceState\(null, "", location\.pathname\);/);
  assert.match(afterPay, /report_type: type/);
  assert.match(afterPay, /\$\("paid-head"\)\.textContent = start\.HEADLINES\.paidBank;\s*setLine\("paid-line-1", "Send your file now\. Your card is charged the day your first sealed call is delivered\."\);/);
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

test("the five numbers: what a raise is worth, as a range, with its arithmetic and one stated assumption", () => {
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

test("the first calls: from the file and the typed numbers, worth what they show, graded by kind", () => {
  const m = bankModelOf("MADE-UP-chase-checking.csv");
  const p = start.pricesModel(TUNE_UP);
  const both = start.firstMoves({ bank: m, prices: p });
  assert.deepEqual(both.map((c) => c.text), [
    "Lone Star Fleet Ins rose from $612 to $668 a month. The call: back to the old plan or cancel, worth $56 a month.",
    "Your A/C tune-up price. The call: a raise sized with a range, $534 to $1,068 a month at the count you typed.",
    "6 other recurring charges besides payroll, loans and utilities, $3,079 a month. The call: cut the ones you no longer use, each with its dollars.",
  ]);
  assert.deepEqual(both.map((c) => c.grade), ["Graded on your next statement.",
    "Graded on invoices: price paid, jobs done, before and after.", "Graded on your next statement."]);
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
  // a statement alone: the price call asks for the five numbers
  assert.match(start.firstMoves({ bank: m })[1].text, /Type five numbers below to size it\.$/);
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
  assert.match(band("arrive").body, /<p class="cta-note" id="drop-invoices">It reads a CSV with a date, a description and an amount on each line: your bank's, or your invoices from your invoicing software, in the same box\.<\/p>/);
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
  // invoices that name no job: the raise waits for five numbers
  assert.match(start.firstMoves({ invoices: invoicesModelOf("MADE-UP-quickbooks-like-invoice-list.csv") })[0].text, /Type five numbers below to size it\.$/);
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

test("the terms are beside the pay button, before any card", () => {
  const pay = page.slice(page.indexOf('id="pay-block"'), page.indexOf('id="tiles"'));
  assert.match(pay, /Paying means you agree to the card plan's <a href="\/terms#card-plan" target="_blank" rel="noopener">terms<\/a>\./);
  assert.match(read("terms.html"), /id="card-plan"/, "the anchor exists");
});

test("what goes out on repeat: the recurring charges a call can act on plus card fees, × 12, from the file", () => {
  const july = { today: new Date("2026-07-05T12:00:00Z") };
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
    lastCents: 100, perMonthCents: 100, lines: [2] }], cardFees: { perMonthCents: 0 } }, { today: new Date("2026-02-01T00:00:00Z") });
  assert.equal(late.upcoming[0].date, "2026-02-28");
});

test("the card-saved screen: his own reading as where we start, $0 today, and the day the first call is due", () => {
  const offer = JSON.parse(read("data/offer.json"));
  assert.equal(start.FEE_MONTHLY_USD, offer.monthly_fee_usd, "the fee is data/offer.json's");
  assert.equal(start.FIRST_CALL_DAYS, checkout.GOLIVE_DEADLINE_DAYS, "the days a first call has are the checkout's");
  const bankOf = (f) => start.bankModel({ name: f, parsed: start.readExport(f, bankFile(f)).parsed });
  const savedAt = Date.UTC(2026, 10, 30, 15, 0);           // 30 Nov 2026
  const w = start.paidModel({ bank: bankOf("MADE-UP-chase-checking.csv"), savedAt, today: new Date(savedAt), timeZone: "America/Chicago" });
  assert.equal(w.head, start.HEADLINES.paidCall);
  assert.ok(wordCount(w.head) <= 8);
  assert.equal(w.flag, "Card saved · $0 charged today", "checkout saves the card and charges nothing");
  assert.equal(w.dueOn, "December 14", "checkout + 14 days");
  assert.match(w.rail[2].k, /December 14$/);
  assert.match(w.noCall, /^No sealed call by December 14: nothing is charged, and the plan ends\.$/);
  assert.equal(w.year.figure, "$46,166", "the year leads: it is more than a year of the fee");
  assert.match(w.year.sub, /From your file\./);
  assert.equal(w.first.what, "Lone Star Fleet Ins · $612 → $668");
  assert.equal(w.first.worth, "$56 a month");
  assert.ok(w.more.length >= 1 && w.upcoming.rows.length >= 1);
  // a small file: the year is below a year of the fee, so the first call leads instead
  const small = start.paidModel({ bank: bankOf("MADE-UP-capital-one-card.csv"), savedAt, today: new Date(savedAt) });
  assert.equal(small.year, null);
  // nothing kept, nothing invented
  assert.equal(start.paidModel({ savedAt }), null);
  // the page never prints a guarantee, a refund or a result here
  const all = JSON.stringify(w);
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

test("the first call's deadline is the server's, in the buyer's own time zone, and the charge is the day the call reaches him (red team, R3-R4)", () => {
  const bm = start.bankModel({ name: "x.csv", parsed: start.readExport("x.csv", bankFile("MADE-UP-chase-checking.csv")).parsed });
  // a Texas evening checkout: the card saved 2026-12-01 03:00 UTC is 30 Nov, 9 pm in Dallas
  const dueAt = new Date(Date.UTC(2026, 11, 1, 3) + 14 * 86400000).toISOString();
  const w = start.paidModel({ bank: bm, dueAt, savedAt: Date.UTC(2026, 11, 3), timeZone: "America/Chicago" });
  assert.equal(w.dueOn, "December 14", "the server's deadline, read in Dallas, not this browser's first sight of paid");
  assert.match(w.rail[2].v, /is charged the day it reaches you\.$/);
  assert.match(w.first.worth ?? "", /a month$/);
  assert.doesNotMatch(JSON.stringify(w), /on your list\.|that day\./);
});

test("the call link: the numbers said on the call open /start filled, carried only after the #, never cut or changed", () => {
  const h = start.callHash(TUNE_UP);
  assert.match(h, /^#n=[A-Za-z0-9_-]+$/, "a fragment: browsers never send it to the server");
  const back = start.readCallHash(h);
  assert.deepEqual(start.readPrices(back.input), start.readPrices(TUNE_UP), "the same jobs, prices, counts and share come back");
  assert.equal(start.readCallHash("#s=abc"), null, "/money's list is not ours");
  assert.equal(start.readCallHash(""), null);
  assert.deepEqual(start.readCallHash("#n=not*ours"), { broken: true });
  // every cut, and every one-character change, reads as broken: never as other numbers
  const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const body = h.slice(3);
  for (let n = 0; n < body.length; n++) assert.deepEqual(start.readCallHash(`#n=${body.slice(0, n)}`), { broken: true });
  let changed = 0;
  for (let i = 0; i < body.length; i++) for (const ch of ALPHABET) {
    if (ch === body[i]) continue;
    const r = start.readCallHash(`#n=${body.slice(0, i)}${ch}${body.slice(i + 1)}`);
    if (r && !r.broken) assert.deepEqual(start.readPrices(r.input), start.readPrices(TUNE_UP), "a changed link that still reads must carry the same numbers");
    changed++;
  }
  assert.ok(changed > 1000);
  // too long for one text: refused, never cut; the longest five plain names still fit
  assert.throws(() => start.callHash({ jobs: [{ name: "Tune-up" }] }), { message: start.CALL_EMPTY });
  const five = (name) => ({ jobs: Array.from({ length: 5 }, (_, i) => ({ name: `${name}`.slice(0, 59) + i, price: "999999.99", perMonth: "99999" })), share: "33.3" });
  assert.ok(start.readCallHash(start.callHash(five("x".repeat(60)))).input, "five 60-character plain names fit");
  assert.throws(() => start.callHash(five("é".repeat(60))), { message: start.CALL_TOO_LONG });
  // the words say where the numbers came from, and the text names nobody
  const said = start.saidOnCall(start.pricesModel(back.input));
  assert.match(said.facts[1].sub, /at the counts in your link/);
  assert.doesNotMatch(JSON.stringify(said), /you typed/);
  assert.match(start.saidOnCall(start.firstMoves({ prices: start.pricesModel(back.input) }))[0].text, /at the count in your link\.$/);
  assert.match(start.callText(`https://www.hubricon.com/start${h}`), /^Here are the numbers from our call, .*https:\/\/www\.hubricon\.com\/start#n=/);
  assert.doesNotMatch(start.callText("x"), /Hagen|Hubricon/, "anyone can make a link, so the text names nobody");
  // above the button, every number to check: each job's count and price, the total, the raise as a range
  assert.equal(start.callSum(start.pricesModel(TUNE_UP)),
    "A/C tune-up: 120 × $89.00. Service call: 60 × $79.00. Your two jobs bring in $15,420 a month. A 5% to 10% raise: $771 to $1,542 a month more coming in, if you keep as many jobs. Estimate.");
  // the page that opens it says only what it knows
  const page = read("start.html");
  assert.match(page, /These numbers came in the link you were texted\.<\/b> Check each one\./);
  assert.doesNotMatch(page, /Typed by Hagen/, "anyone on /start can make a link");
  assert.match(page, /The link itself never reaches Hubricon's server\./);
  assert.match(read("privacy.html"), /The numbers you give on a call/);
  // the label goes when he changes a number, or once a file is read (assets/start.js onCall)
  const js = read("assets/start.js");
  assert.match(js, /const onCall = \(\) => fromCall && !editedHere && !fileRead\(\);/);
  assert.match(js, /\$\("from-call"\)\.hidden = !\(onCall\(\) && pricesM\);/);
});
