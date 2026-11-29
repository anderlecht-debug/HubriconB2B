// /start: the one page where a cold-called owner reads their own numbers free, pays $1,000 a
// month on the page, and uploads in the same sitting (the offer decision of 27 Nov 2026).
// Held here: the four states and their words, nothing untrue, nothing leaving the browser
// before payment, the checkout contract, the house design, and every figure the reader
// shows coming from the visitor's own file (made-up fixtures, labelled made-up).
//   node --test scripts/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as start from "../lib/start.js";
import * as checkout from "../lib/checkout.js";
import * as call from "../lib/call.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const page = read("start.html");
const js = read("assets/start.js");
const style = page.match(/<style>([\s\S]*?)<\/style>/)[1];
const rc = JSON.parse(read("ratecard.json"));
const FIXTURES = ["MADE-UP-shopify-products.csv", "MADE-UP-shopify-orders.csv", "MADE-UP-amazon-fee-preview.txt"];
const fixture = (f) => read(`scripts/fixtures/start/${f}`);
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/g, " ").replace(/\s+/g, " ").trim();
const wordCount = (s) => text(s).split(" ").filter(Boolean).length;
const sections = [...page.matchAll(/<section\b([^>]*)>([\s\S]*?)<\/section>/g)].map(([, attrs, body]) => ({
  id: attrs.match(/\bid="([^"]+)"/)?.[1], band: attrs.match(/\bdata-band="([^"]+)"/)?.[1], attrs, body,
}));
const band = (name) => sections.find((s) => s.band === name);
const [beforePay, afterPay] = js.split("// ---- after payment ----");

function filesFrom(...names) {
  const files = {};
  for (const name of names) {
    const got = start.readExport(name, fixture(name));
    assert.ok(got.kind, `${name} is read`);
    files[got.kind] = { name, parsed: got.parsed };
  }
  return files;
}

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
      // two in the HTML, never on screen together: Send (Shopify, a file kept) or Open (Amazon)
      assert.equal(buttons, 2);
      assert.match(s.body, /id="paid-send"[^>]*hidden/);
      assert.match(s.body, /id="paid-open"[^>]*hidden/);
      assert.match(afterPay, /\$\("paid-open"\)\.hidden = true;\s*\$\("paid-upload"\)\.hidden = false;/);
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

test("State A: one promise, the drop zone and the three clicks", () => {
  const a = band("arrive").body;
  assert.match(a, /<h1>See what each product keeps\.<\/h1>/);
  assert.doesNotMatch(text(a), /\bnew\b|no clients?|results yet|\byet\b/i, "State A says what the page does, never what Hubricon lacks");
  assert.match(a, /It is read in this browser, free, and not uploaded\./);
  assert.equal((page.match(/id="drop"/g) || []).length, 1, "one drop zone, moved between states");
  assert.match(a, /<input type="file" id="drop-file" multiple accept="\.csv,\.txt,\.tsv,text\/csv,text\/plain"/);
  for (const id of ["steps-shopify", "steps-amazon"]) {
    const steps = a.match(new RegExp(`id="${id}"[\\s\\S]*?</details>`))[0];
    assert.equal((steps.match(/<li>/g) || []).length, 3, `${id}: three clicks`);
  }
  assert.match(a, /<b>Products<\/b>[\s\S]*<b>Export<\/b>[\s\S]*<b>Export products<\/b>/);
  assert.match(a, /<b>Reports<\/b>[\s\S]*<b>Fulfillment<\/b>[\s\S]*<b>Fee Preview<\/b>/);
  assert.match(a, /If nothing downloads, Shopify has emailed the file\./, "DECISION.md amendment 8.1");
  assert.match(beforePay, /if \(urlPlatform === "amazon"\) \{ \$\("steps-amazon"\)\.open = true; \$\("steps-shopify"\)\.open = false; \}/);
  assert.match(beforePay, /params\.get\("platform"\)/, "/start?platform=amazon|shopify preselects");
});

test("State B: the reading beside the pay button, $1,000 a month, cancel any time, online", () => {
  const b = band("numbers").body;
  assert.match(b, /<button class="btn btn-lg" id="pay" type="button">Start my Profit Record <span class="arrow" aria-hidden="true">→<\/span><\/button>/);
  assert.match(b, /<p class="lede" data-line><b>\$1,000 a month\.<\/b> Cancel any time, online\.<\/p>/);
  assert.ok(b.indexOf('id="reading"') < b.indexOf('id="pay"'), "the numbers come first, the button beside them");
  assert.match(b, /<p class="yours-note">A reading of your file today, in this browser\.<\/p>/, "the reading says what it is");
  assert.match(b, /keeps your file in this browser for a day/, "the page says it keeps the file before it does");
  assert.match(b, /Your files upload only after you pay, and only when you send them\./);
  assert.match(b, /Card checkout is run by Stripe\./);
});

test("nothing untrue: no client count, no refund, no guarantee, no clock, no scarcity", () => {
  for (const [name, src] of [["start.html", page], ["assets/start.js", js], ["lib/start.js", read("lib/start.js")]]) {
    assert.doesNotMatch(src, /refund|guarantee|Proven or Void|money.back|risk.free|24 hours|within \d+ (hours|days)|spots? left|countdown|limited offer|testimonial/i, `${name} promises nothing it cannot keep`);
    assert.doesNotMatch(src, /type="checkbox"|type="email"|type="tel"|type="password"/, `${name} has no consent box and no typed identity`);
  }
  // the money question gets the promise term and the method; the page names no client, and no absence of one
  assert.match(page, /<summary>Will it make me money\?<\/summary><div class="fold-body"><p>Your Record answers it: each call written down with its dollars before you make it, graded on your numbers after\.<\/p>/);
  assert.doesNotMatch(page, /Who else uses this|Nobody yet|Hubricon is new|no paying client|no measured result|no clients/i);
});

test("the only thing typed is one number; Stripe collects the email", () => {
  const inputs = [...page.matchAll(/<input\b[^>]*>/g)].map(([t]) => t);
  assert.equal(inputs.length, 2);
  assert.match(inputs[0], /type="file"/);
  assert.match(inputs[1], /id="cost" type="number"/);
  assert.doesNotMatch(inputs[1], /placeholder="\d/, "no number on the page the visitor's file did not produce, not even a placeholder");
  assert.doesNotMatch(page, /<textarea|<form\b/);
});

test("below the fold: what $1,000 buys and the objections, one line each", () => {
  const items = [...band("stack").body.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(([, l]) => text(l));
  assert.equal(items.length, 7);
  for (const l of items) assert.ok(wordCount(l) <= 16, `"${l}" is one line`);
  assert.doesNotMatch(items.join(" "), /every 2 weeks|each week|No meetings/, "no cadence or service the build does not keep (DECISION.md 9.6)");
  const answers = [...band("objections").body.matchAll(/<summary>([\s\S]*?)<\/summary><div class="fold-body"><p>([\s\S]*?)<\/p>/g)];
  assert.equal(answers.length, 4);
  for (const [, q, a] of answers) assert.ok(wordCount(a) <= 20, `"${q}": the answer is one line`);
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
  assert.doesNotMatch(page, /href="\/apply"|calendly/i, "no calendar and no booked call");
  assert.doesNotMatch(page, /_vercel\/insights|googletagmanager|gtag\(|js\.stripe\.com/, "nothing watches the page that reads the file");
  // the only links: the two legal pages (in a new tab, so a tap never throws a reading away),
  // the contact address when payment is off, and the upload page after payment
  const hrefs = [...page.matchAll(/href="([^"]+)"/g)].map(([, h]) => h).filter((h) => !/^https:\/\/fonts\.|^\/assets\/|^data:|^https:\/\/www\.hubricon\.com\/start$/.test(h));
  assert.deepEqual(hrefs.sort(), ["/intake", "/intake", "/privacy", "/terms", "/terms#card-plan", "mailto:hagen.simmons@hubricon.com"].sort());
  assert.match(page, /<a href="\/privacy" target="_blank" rel="noopener">Privacy<\/a>/);
  assert.match(page, /<script type="module" src="\/assets\/start\.js"><\/script>/);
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

test("nothing leaves the browser before payment: no file in any request above the marker", () => {
  assert.ok(afterPay, "assets/start.js has the after-payment marker");
  const fetches = [...beforePay.matchAll(/fetch\(([^,]*?)(?:,|\)\.then)/g)].map(([, a]) => a.trim());
  assert.deepEqual(fetches, ['"/ratecard.json"', '"/api/checkout"', "`/api/checkout-session?session_id=${encodeURIComponent(id)}`"]);
  assert.doesNotMatch(beforePay, /\/api\/intake|method: "PUT"|FormData|sendBeacon|XMLHttpRequest|WebSocket|navigator\.share/);
  assert.match(beforePay, /body: JSON\.stringify\(\{ platform: platformNow\(\), from: "\/start" \}\)/, "the pay button sends where they sell and nothing else");
  // the upload exists only below it, and only to the client's own link
  assert.match(afterPay, /fetch\("\/api\/intake", \{ method: "POST"/);
  assert.match(afterPay, /fetch\(target\.signed_url, \{ method: "PUT"/);
  assert.match(afterPay, /async function paid\(answer, id\)/);
  assert.equal((beforePay.match(/afterPayment\.paid\(/g) || []).length, 1, "the upload opens from one place: the server's paid answer");
  assert.match(beforePay, /if \(res && res\.ok && body\.status === "paid"\) return afterPayment\.paid\(body, id\);/);
});

test("the reading is kept in this browser only on the way to the card page, and for a day", () => {
  assert.equal((js.match(/await keepReading\(\)/g) || []).length, 1);
  assert.match(beforePay, /writeLS\(KEY_SESSION, \{ id: body\.session_id, at: Date\.now\(\) \}\);\s*await keepReading\(\);\s*location\.assign\(body\.url\);/);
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
  // paid: email and the upload zone, on the token the server handed back; the address bar cleaned
  assert.match(afterPay, /token = answer\.upload_token \|\| new URL\(answer\.upload_url\)\.searchParams\.get\("t"\)/);
  assert.match(afterPay, /answer\.email/);
  assert.match(afterPay, /if \(kept && params\.has\("session_id"\)\) history\.replaceState\(null, "", location\.pathname\);/);
  assert.match(afterPay, /report_type: type/);
  // after payment a dropped file IS sent, so the zone stops saying it is not
  assert.match(afterPay, /zone\("A \.csv file\. A file dropped here is sent to your own Hubricon upload\."\);/);
  assert.doesNotMatch(afterPay, /not uploaded/);
  assert.match(afterPay, /period_start: got\.parsed\.first, period_end: got\.parsed\.last/, "an Orders file's own dates, so nobody picks one");
});

test("which file was dropped: the header row decides, and Excel and .zip are named", () => {
  assert.equal(start.detectKind(fixture("MADE-UP-shopify-products.csv")).kind, "shopify_products");
  assert.equal(start.detectKind(fixture("MADE-UP-shopify-orders.csv")).kind, "shopify_orders");
  assert.equal(start.detectKind(fixture("MADE-UP-amazon-fee-preview.txt")).kind, "fee_preview");
  assert.equal(start.detectKind("sku,available,units-shipped-t30,inv-age-0-to-90-days\nA,4,2,4\n").kind, "inventory_health");
  assert.equal(start.readExport("x.csv", "date,amount,memo\n2026-01-01,4,hi\n").error, start.UNRECOGNISED);
  assert.match(start.readExport("export.xlsx", "").error, /Excel/);
  assert.match(start.readExport("export.zip", "").error, /unzip it first/);
  assert.match(start.readExport("blank.csv", "").detail, /No header row/);
  assert.equal(start.doneLine("shopify_products", call.parseShopifyProducts(fixture("MADE-UP-shopify-products.csv"))), "8 variants read");
});

test("the fixtures are labelled made-up, and never a result", () => {
  for (const f of FIXTURES) {
    assert.match(f, /^MADE-UP-/);
    assert.match(fixture(f).split("\n")[0], /^MADE-UP DATA .* not a client - not a result$/);
  }
});

test("every figure on State B comes from the visitor's own file, and says so", () => {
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
  assert.match(brand, /### \/start: read free, pay, upload \(amended 2026-11-28\)/);
  assert.match(brand, /Start my Profit Record →/);
  assert.match(brand, /no calendar/i);
});

test("the terms are beside the pay button, before any card", () => {
  const html = readFileSync(new URL("../start.html", import.meta.url), "utf8");
  const pay = html.slice(html.indexOf('id="pay-block"'), html.indexOf('id="tiles"'));
  assert.match(pay, /Paying means you agree to <a href="\/terms#card-plan" target="_blank" rel="noopener">the card plan's terms<\/a>\./);
  assert.match(readFileSync(new URL("../terms.html", import.meta.url), "utf8"), /id="card-plan"/, "the anchor exists");
});
