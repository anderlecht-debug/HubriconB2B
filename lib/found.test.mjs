// What /start shows when a distributor drops an invoice export. The file is Henderson Supply's, an invented business;
// every visitor and number here is invented. No dollar figure is put on the file (Hagen, 2026-12-21).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CAPTION, HEADLINE, WAYS, dropNotice, foundModel } from "./found.js";
import { followUp, handleBook, keptOf, mapOf, readDrop, readKept } from "./book.js";
import { importInvoices } from "./importer.js";
import * as start from "./start.js";
import { memoryCaller } from "./caller_data.js";
import { founderAlerts } from "./founder_push.js";
import { handleAdmin } from "./admin_route.js";
import { droppedPanel } from "./caller_page.js";
import { adminPage } from "./admin_page.js";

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
  assert.equal(start.HEADLINES.arrive, "See your accounts, read from your invoices.");
  assert.equal(start.HEADLINES.found, HEADLINE);
  assert.deepEqual(Object.keys(start.FILE_KINDS), ["invoice_lines"], "the invoice export is the one file /start reads");
});

test("what the invoices hold: counts and two dates, and no figure in dollars", () => {
  const m = foundModel(rows(), { file: "invoices.csv" });
  assert.equal(m.headline, "Here's what your invoices hold.");
  assert.equal(m.accounts, 40);
  assert.equal(m.lines, 7195);
  assert.equal(m.caption, CAPTION);
  assert.deepEqual(m.kept, keptOf(rows()), "what a booking would keep is the booking's own shape");
  assert.deepEqual(Object.keys(m.kept).sort(), ["accounts", "asOf", "map"]);
  assert.deepEqual(m.kept.map, mapOf(rows()));
  assert.equal(m.kept.map.customer, 40);
  assert.equal(m.kept.map.order_line, 7195);
  // nothing in what is shown or kept is money, a name or a line of the file
  const all = JSON.stringify(m);
  assert.doesNotMatch(all, /\$|low|high|finds|worth|cents/);
  for (const who of ["Acme Foods", "Blue Door Catering", "Nitrile gloves"]) assert.ok(!all.includes(who), `${who} is not kept`);
});

test("what a booking keeps reads back unchanged, and anything else is dropped", () => {
  const k = keptOf(rows());
  assert.deepEqual(readKept(k), k);
  assert.deepEqual(readKept({ ...k, low: 2800000, finds: [{ who: "Acme Foods" }] }), k, "an old figure sent along is dropped");
  assert.equal(readKept({ accounts: 3 }), null, "no map, nothing kept");
  assert.equal(readKept({ ...k, map: { ...k.map, customer: 0 } }), null);
});

test("what Hagen hears of a drop: counts only, and a number only with the box ticked", () => {
  const m = foundModel(rows(), { file: "invoices.csv" });
  const plain = dropNotice(m, { phone: "(214) 555-0101", okToText: false });
  assert.deepEqual(plain, { drop: { accounts: 40, lines: 7195 } }, "no box, no number");
  const yes = dropNotice(m, { phone: "+1 (214) 555-0101", okToText: true });
  assert.equal(yes.drop.phone, "2145550101");
  assert.equal(yes.drop.okToText, true);
  assert.equal(dropNotice(m, { phone: "555", okToText: true }).drop.phone, undefined, "a number that isn't one goes nowhere");
  const sent = JSON.stringify(yes);
  for (const who of ["Acme Foods", "Blue Door Catering", "Nitrile gloves"]) assert.ok(!sent.includes(who), `${who}: no account or product leaves the browser`);
  assert.deepEqual(readDrop(yes.drop), { accounts: 40, lines: 7195, phone: "2145550101", ok_to_text: true });
  assert.equal(readDrop({ ...yes.drop, accounts: "40" }), null);
  assert.equal(readDrop({ ...yes.drop, phone: "2145550101", okToText: false }).phone, null);
});

test("a drop reaches Hagen at once, opens in the private page, and carries the text for him to send", async () => {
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
  assert.equal((await post({ drop: { accounts: "x" } })).status, 422);

  const [alert] = founderAlerts({ events: [ev] }, { now: NOW });
  assert.equal(alert.title, "A file was dropped");
  assert.equal(alert.body, "Invoices dropped on /start: 40 accounts. They said yes to a text.");
  assert.equal(alert.url, `/admin#drop=${ev.id}`);
  // without the box ticked, the alert says so by saying nothing, and opens the private page itself
  const [quiet] = founderAlerts({ events: [{ ...ev, id: 9, payload: { ...ev.payload, phone: null, ok_to_text: false } }] }, { now: NOW });
  assert.equal(quiet.body, "Invoices dropped on /start: 40 accounts.");
  assert.equal(quiet.url, "/admin");

  const deps = { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "y" }, access: async () => "ok", caller: store, now: () => NOW };
  const got = await (await handleAdmin(new Request(`https://www.hubricon.com/api/admin?drop=${ev.id}`, { headers: { host: "www.hubricon.com", origin: "https://www.hubricon.com" } }), deps)).json();
  assert.equal(got.dropped.accounts, 40);
  assert.equal(got.dropped.message.text, "Hi, it's the team at Hubricon. You dropped your invoices on hubricon.com. Want us to walk you through what Hubris would build from them? We have 1:00 PM today or 2:00 PM today.");
  assert.match(got.dropped.message.sms, /^sms:\+12145550101&body=Hi%2C%20it's%20the%20team%20at%20Hubricon/);
  assert.equal((await handleAdmin(new Request("https://www.hubricon.com/api/admin?drop=abc", { headers: { host: "www.hubricon.com", origin: "https://www.hubricon.com" } }), deps)).status, 404);
  assert.equal(followUp({ accounts: 40 }, { now: NOW }).sms, null, "no number, no text link");

  // the private page's panel: what was read and the text, in the demos room with its way back
  const html = droppedPanel(got.dropped);
  assert.match(html, /FILE DROPPED ON \/START/);
  assert.match(html, /40 accounts<\/h1>/);
  assert.match(html, /7195 invoice lines, read in their browser\. They were offered a walkthrough\./);
  assert.doesNotMatch(html, /\$|a year/);
  assert.match(html, /data-text>Text it<\/a>/);
  assert.match(adminPage(null, { room: "demos", dropped: got.dropped }), /href="#demos">All demos<\/a>[\s\S]*data-dropped/);
});

test("the page: the found band and every control its script reads", () => {
  const found = page.match(/<section id="found"[\s\S]*?<\/section>/)[0];
  assert.match(found, new RegExp(`<h2 id="found-head">${HEADLINE.replace(/[.']/g, (c) => `\\${c}`)}</h2>`));
  assert.ok(found.includes(`>${WAYS.card}</button>`));
  assert.ok(found.includes(`>${WAYS.walk}</button>`));
  assert.ok(found.includes(CAPTION));
  for (const id of ["found-total", "found-under", "found-wait", "found-note", "found-top", "found-all"]) assert.ok(!found.includes(`id="${id}"`), `#${id} is gone`);
  assert.doesNotMatch(found, /class="money"|a year/);
  for (const id of [...js.matchAll(/\$\("((?:found|drop)-[a-z-]+)"\)/g)].map(([, id]) => id)) assert.match(page, new RegExp(`id="${id}"`), `#${id} is on the page`);
  // the walk-through is booked on /book, which asks its own questions: the page keeps no form of its own
  assert.doesNotMatch(found, /<form\b/);
  assert.match(js, /\$\("found-walk"\)\.addEventListener\("click", \(\) => \{ location\.href = "\/book"; \}\);/);
});
