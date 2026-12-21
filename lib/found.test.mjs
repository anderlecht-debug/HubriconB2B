// See my numbers with a distributor's invoice export (task 10b, docs/history/SPEC.md section 14.2). The file is
// Henderson Supply's, an invented business; every visitor and number here is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CAPTION, HEADLINE, UNDER, WAYS, dropNotice, foundModel, linesOf } from "./found.js";
import { HONEST_NOTE, followUp, handleBook, keptOf, readDrop } from "./book.js";
import { HEALTHY, firstRun } from "./firstrun.js";
import { importInvoices } from "./importer.js";
import * as start from "./start.js";
import { memoryCaller } from "./caller_data.js";
import { founderAlerts } from "./founder_push.js";
import { handleForest } from "./forest_route.js";
import { callerBody, droppedPanel } from "./caller_page.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const NOW = new Date("2026-12-04T16:00:00Z");   // Friday, 10:00 in Dallas
const CSV = read("scripts/fixtures/henderson/MADE-UP-henderson-invoice-lines.csv");
const rows = () => importInvoices(CSV).rows;
const page = read("start.html");
const js = read("assets/start.js");

test("the drop zone reads an invoice export first, and names its four columns when it can't", () => {
  const got = start.readExport("invoices.csv", CSV);
  assert.equal(got.kind, "invoice_lines");
  assert.equal(start.doneLine(got.kind, got.parsed), "Reading your invoices: 7,195 lines.");
  assert.equal(start.HEADLINES.arrive, "See the money in your invoices.");
  assert.equal(start.HEADLINES.found, HEADLINE);
  assert.deepEqual(Object.keys(start.FILE_KINDS), ["invoice_lines"], "the invoice export is the one file /start reads");
});

test("what the invoices show: the total, the cost of waiting, the three biggest finds and the rest", () => {
  const m = foundModel(rows(), { file: "invoices.csv" });
  const r = firstRun(rows(), { file: "invoices.csv" });
  assert.equal(m.headline, "Here's what your invoices show.");
  assert.equal(m.total, "$28,000 to $61,000 a year");
  assert.equal(m.under, UNDER);
  assert.equal(m.waiting, r.waiting.says);
  assert.equal(m.waiting, "Each week these accounts stay quiet, about $1,620 in orders doesn't come back.");
  assert.equal(m.clears, true);
  assert.equal(m.note, null, "over the bar, no honest note");
  assert.equal(m.top.length, 3);
  assert.equal(m.count, 6);
  assert.equal(m.rest.length, 3);
  assert.deepEqual(m.top.map((x) => x.who), ["Acme Foods", "Blue Door Catering", "Cedar Creek Café"]);
  assert.deepEqual(m.top.map((x) => x.tag), ["ACCOUNT SLIPPING", "ACCOUNT GONE QUIET", "PRICE LEFT BEHIND"]);
  assert.equal(m.top[0].range, "$20,339 to $40,678");
  // shown beside the rounded total, each end rounded down to the hundred; the figures stay firstRun's
  assert.equal(m.top[0].near, "$20,300 to $40,600");
  for (const x of [...m.top, ...m.rest]) {
    assert.match(x.range, /^\$[\d,]+ to \$[\d,]+$/);
    assert.ok(x.lines.length > 0, `${x.who}: the lines behind it`);
  }
  assert.equal(m.caption, CAPTION);
  assert.deepEqual(m.kept, keptOf(r, rows()), "what a booking would keep is the booking's own shape");
  // the shape of their map, for the demo: counts and two days, never a name, an amount or a line (lib/book.js mapOf)
  assert.deepEqual(Object.keys(m.kept.map), ["customer", "item", "order", "order_line", "price", "payment", "first", "last"]);
  assert.equal(m.kept.map.customer, m.kept.accounts);
  assert.ok(Object.values(m.kept.map).every((v) => Number.isInteger(v) || /^\d{4}-\d{2}-\d{2}$/.test(v)), "a count or a day, nothing else");
  // "Show the invoice lines": the file's own rows, by line number
  const shown = linesOf(rows(), m.top[0].lines);
  assert.equal(shown.length, m.top[0].lines.length);
  for (const l of shown) {
    assert.deepEqual(Object.keys(l), ["line", "when", "who", "what", "amount"]);
    assert.equal(l.who, "Acme Foods");
    assert.match(l.amount, /^−?\$[\d,]+$/);
  }
});

test("under the bar: the honest note, and nothing after it", () => {
  // one quiet month of a few accounts: too little to clear $12,000 a year
  const few = rows().filter((x) => ["Acme Foods", "Cedar Creek Café"].includes(x.who) && x.when >= "2026-10-01");
  const m = foundModel(few, { file: "small.csv" });
  assert.equal(m.clears, false);
  assert.equal(m.note, HEALTHY);
  assert.equal(HONEST_NOTE, HEALTHY, "the page and /book say the same sentence");
  assert.match(js, /\$\("found-note"\)\.hidden = foundM\.clears;/);
  assert.match(js, /for \(const el of document\.querySelectorAll\("#found \.fd-band, #found-more"\)\) el\.hidden = !foundM\.clears;\s*if \(!foundM\.clears\) return;/);
});

test("what Hagen hears of a drop: the figures only, and a number only with the box ticked", () => {
  const m = foundModel(rows(), { file: "invoices.csv" });
  const plain = dropNotice(m, { phone: "(214) 555-0101", okToText: false });
  assert.deepEqual(plain, { drop: { low: m.kept.low, high: m.kept.high, accounts: m.kept.accounts, finds: 6, clears: true } }, "no box, no number");
  const yes = dropNotice(m, { phone: "+1 (214) 555-0101", okToText: true });
  assert.equal(yes.drop.phone, "2145550101");
  assert.equal(yes.drop.okToText, true);
  assert.equal(dropNotice(m, { phone: "555", okToText: true }).drop.phone, undefined, "a number that isn't one goes nowhere");
  const sent = JSON.stringify(yes);
  for (const who of ["Acme Foods", "Blue Door Catering", "Nitrile gloves"]) assert.ok(!sent.includes(who), `${who}: no account or product leaves the browser`);
  // the server reads it back, and decides the bar itself
  assert.deepEqual(readDrop(yes.drop), { low: m.kept.low, high: m.kept.high, accounts: m.kept.accounts, finds: 6, clears: true, phone: "2145550101", ok_to_text: true });
  assert.equal(readDrop({ ...yes.drop, low: "28000" }), null);
  assert.equal(readDrop({ ...yes.drop, phone: "2145550101", okToText: false }).phone, null);
});

test("a drop reaches Hagen at once, opens in the Forest, and carries the text for him to send", async () => {
  const store = memoryCaller({});
  let told = 0;
  const m = foundModel(rows(), { file: "invoices.csv" });
  const post = (b) => handleBook(new Request("https://www.hubricon.com/api/book", { method: "POST", body: JSON.stringify(b) }), { store, hagen: async () => { told++; }, now: () => NOW, ip: "203.0.113.7" });
  const res = await post(dropNotice(m, { phone: "214-555-0101", okToText: true }));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { noted: true });
  assert.equal(told, 1, "Hagen is told at once");
  const ev = store.state.events.find((e) => e.kind === "file_dropped");
  assert.equal(ev.payload.source, "start");
  assert.equal(ev.payload.phone, "2145550101");
  assert.equal(store.state.meets.length, 0, "a drop books nothing");
  assert.equal((await post({ drop: { low: "x" } })).status, 422);

  const [alert] = founderAlerts({ events: [ev] }, { now: NOW });
  assert.equal(alert.title, "A file was dropped");
  assert.equal(alert.body, "Invoices dropped on /start: $28,000 to $61,000 a year across 40 accounts. They said yes to a text.");
  assert.equal(alert.url, `/forest#drop=${ev.id}`);
  // without the box ticked, the alert says so by saying nothing, and opens the Forest itself
  const [quiet] = founderAlerts({ events: [{ ...ev, id: 9, payload: { ...ev.payload, phone: null, ok_to_text: false } }] }, { now: NOW });
  assert.equal(quiet.body, "Invoices dropped on /start: $28,000 to $61,000 a year across 40 accounts.");
  assert.equal(quiet.url, "/forest");

  const deps = { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "y" }, access: async () => "ok", caller: store, now: () => NOW };
  const got = await (await handleForest(new Request(`https://www.hubricon.com/api/forest?drop=${ev.id}`, { headers: { authorization: "Bearer t" } }), deps)).json();
  assert.equal(got.dropped.low, m.kept.low);
  assert.equal(got.dropped.message.text, "Hi, it's the team at Hubricon. You dropped your invoices on hubricon.com and Hubris found $28,000 to $61,000 a year. Want us to walk you through it? We have 1:00 PM today or 2:00 PM today.");
  assert.match(got.dropped.message.sms, /^sms:\+12145550101&body=Hi%2C%20it's%20the%20team%20at%20Hubricon/);
  assert.equal((await handleForest(new Request("https://www.hubricon.com/api/forest?drop=abc", { headers: { authorization: "Bearer t" } }), deps)).status, 404);
  assert.equal(followUp({ low: 2800000, high: 6100000 }, { now: NOW }).sms, null, "no number, no text link");

  // the Forest's panel: the range, the text, and the way back to calling
  const html = droppedPanel(got.dropped);
  assert.match(html, /FILE DROPPED ON \/START/);
  assert.match(html, /\$28,000 to \$61,000<\/span> a year/);
  assert.match(html, /40 accounts in their invoices\. They were offered a walkthrough\./);
  assert.match(html, /data-text>Text it<\/a>/);
  assert.match(html, /data-booked-next>Back to calling/);
  assert.match(callerBody({ leads: [], done: 0 }, { dropped: got.dropped }), /data-dropped/);
});

test("the page: the found band and every control its script reads", () => {
  const found = page.match(/<section id="found"[\s\S]*?<\/section>/)[0];
  assert.match(found, new RegExp(`<h2 id="found-head">${HEADLINE.replace(/[.']/g, (c) => `\\${c}`)}</h2>`));
  assert.ok(found.includes(`>${WAYS.card}</button>`));
  assert.ok(found.includes(`>${WAYS.walk}</button>`));
  assert.ok(found.includes(CAPTION));
  assert.ok(found.indexOf('id="found-total"') < found.indexOf('id="found-top"'), "the total first, then the finds");
  assert.ok(found.indexOf('id="found-top"') < found.indexOf('id="found-card"'), "the finds before the two ways forward");
  for (const id of [...js.matchAll(/\$\("((?:found|drop)-[a-z-]+)"\)/g)].map(([, id]) => id)) assert.match(page, new RegExp(`id="${id}"`), `#${id} is on the page`);
  // the walk-through is booked on /book, which asks its own questions: the page keeps no form of its own
  assert.doesNotMatch(found, /<form\b/);
  assert.match(js, /\$\("found-walk"\)\.addEventListener\("click", \(\) => \{ location\.href = "\/book"; \}\);/);
});
