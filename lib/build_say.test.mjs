// What an owner says in Build and what the screen says back, through the signed-in app on an invented company: the faults a tester found
// on 2026-12-22, each held here.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../scripts/trial/serve.mjs";
import { tableRows } from "./build_rows.js";
import { cellSaid } from "./build_stage.js";
import { knobsOf, turned } from "./knobs.js";
import { ownResult, ownSaid, readOwn } from "./own.js";
import { askCard } from "./built_page.js";
import { builtTable } from "./built_table.js";
import { ontologyOf } from "./ontology.js";
import { lastDay } from "./last_day.js";

let app, inputs, cookie;
const call = async (method, q, body, who = cookie) => {
  const r = await app.fetch(new Request(`http://127.0.0.1/api/owner${q}`, { method, headers: { cookie: who, "content-type": "application/json", origin: "http://127.0.0.1", host: "127.0.0.1" }, ...(body ? { body: JSON.stringify(body) } : {}) }));
  return { status: r.status, ...(await r.json()) };
};
const signIn = async (role = "") => ((await app.fetch(new Request(`http://127.0.0.1/${role ? `as/${role}` : ""}`))).headers.get("set-cookie") ?? "").split(";")[0];
const post = (body, who) => call("POST", "", body, who);
const say = (words, more = {}) => post({ gap: { do: "say", words, ...more } });
const at = async (address, who) => (await call("GET", `?business=${encodeURIComponent(address.replace(/^#business\?/, ""))}`, null, who)).html;
const text = (h) => String(h).replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");
/** What was held up beside their words, and what their press on it opens. */
const heldUp = async (r) => { const html = await at(r.open); return { html, key: html.match(/data-gap-open="([^"]+)"/)[1].replace(/&amp;/g, "&") }; };
const press = async (r) => post({ gap: { do: "open", key: (await heldUp(r)).key } });
const gapOf = (r, words) => r.view.yours.gaps.list.find((g) => g.words === words);
before(async () => { app = await appOf(); cookie = await signIn(); inputs = async () => app.store.inputs(app.id); });

test("a file a build waits on: a wrong one is refused in words, and the right one fills the build in", async () => {
  const r = await say("we keep running out of the 2 inch stuff");
  // "the 2 inch stuff" is in no part of it, so it is said beside what would open, and nothing opens before their press
  const { html: up } = await heldUp(r);
  assert.match(text(up), /This leaves out: “[^”]*2 inch stuff”/); assert.doesNotMatch(up, /data-build=/);
  r.open = (await press(r)).open; assert.equal(r.open, "#business?build=Running+low");
  assert.match(await at(r.open), /Send a stock count/);
  const wrong = await post({ file: { name: "MADE-UP-wrong.csv", text: "Colour,Shape\nred,round\n" } });
  assert.notEqual(wrong.status, 200);
  assert.ok((wrong.say ?? "").length > 10, "why it was not taken is said");
  const codes = [...new Map((await inputs()).rows.slice(-400).map((x) => [x.code, x.what])).entries()].slice(0, 8);
  const sent = await post({ file: { name: "MADE-UP-count.csv", text: `Product Code,Product,On Hand,Count Date\n${codes.map(([k, w], i) => `${k},"${w}",${i * 3},2026-06-05`).join("\n")}\n` } });
  assert.equal(sent.status, 200);
  // a count alone can't say what is low: it asks for the next file, and never says nothing is on it
  const next = await at(r.open);
  assert.doesNotMatch(next, /Send a stock count|Nothing on it/);
  assert.match(next, /Send your purchase orders/);
  const pos = codes.flatMap(([k, w], i) => [1, 2, 3].map((n) => `MADE-UP-${i}${n},NORDEN FASTENER,${k},"${w}",200,2026-0${n + 1}-02,2026-0${n + 1}-16`));
  assert.equal((await post({ file: { name: "MADE-UP-orders.csv", text: `PO Number,Vendor,Product Code,Product,Qty Ordered,Order Date,Date Received\n${pos.join("\n")}\n` } })).status, 200);
  const html = await at(r.open);
  assert.ok((html.match(/<tr data-row=/g) ?? []).length > 0, "its rows are on the same screen");
});

test("two asks in one sentence: both are shown, and the second opens", async () => {
  const SECOND = "Running low", r = await say("whos past due and also which items are running low"), html = await at(r.open);
  const also = html.match(/<ul class="hb-also"[\s\S]*?<\/ul>/)[0], href = also.match(/href="([^"]+)"/)[1].replace(/&amp;/g, "&");
  assert.match(text(also), new RegExp(`You asked for this too: ${SECOND} [^“]*I took “running low” to mean about to run out\\. It leaves out “whos past due”`), "with what it shows, and what it leaves out");
  // it is held up like the first, and opens on their press
  const second = await heldUp({ open: href }); assert.match(text(second.html), new RegExp(`What I'd open: ${SECOND}`));
  assert.match(await at((await post({ gap: { do: "open", key: second.key } })).open), /data-build="Running low"/);
});

test("what was made of their words stands beside them before it opens, stays on it after, and That's not it puts it away", async () => {
  const r = await say("who hasnt ordered from us in 90 days"), html = await at(r.open);
  assert.match(text(html), /You said who hasnt ordered from us in 90 days What I'd open: No order in 90 days Customers with no order in over 90 days\./);
  assert.match(html, /data-gap-not="/); assert.doesNotMatch(text(html), /Here it is/);
  // the same words stay on it once it is open
  const open = await at((await press(r)).open); assert.match(text(open), /Customers with no order in over 90 days\./); assert.match(open, /Not what I meant[\s\S]*data-gap-again=/);
  // "That's not it" puts it away: it is not offered again, and their words are kept
  const id = gapOf(r, "who hasnt ordered from us in 90 days").id, no = await post({ gap: { do: "not", key: `g:${id}` } });
  assert.match(no.said, /Not that, then/); assert.equal(no.view.yours.gaps.list.find((g) => g.id === id).check, undefined);
  assert.ok(!no.view.yours.proposed.some((p) => p.gap === id));
});

test("one that leaves out the point of what they said is never offered", async () => {
  const words = "whos buying less welding wire then they used to", r = await say(words), g = gapOf(r, words);
  assert.equal(r.open, undefined); assert.match(r.said, /I can't make that from words here yet\.$/); assert.match(text(askCard(r.view.yours.gaps)), /What I have doesn't show this part: “[^”]*less welding wire[^”]*”\. (?!The nearest)/);
  assert.equal(g.check, undefined); assert.ok(!r.view.yours.proposed.some((p) => p.gap === g.id));
  const asked = askCard(r.view.yours.gaps); assert.match(asked, /data-mcp-open[^>]*>Have it built whole</); assert.doesNotMatch(asked, /data-gap-open/);
});

test("the part of a sentence a build leaves out is said before it opens and after, and one press asks for it", async () => {
  const words = "I call the ones that owe me money but only the ones over five grand", r = await say(words), up = await heldUp(r);
  assert.match(text(up.html), /This leaves out: [^]*but only the ones over five grand”/); assert.match(up.html, /data-mcp-open[^>]*>Have it built whole</);
  const html = await at((await press(r)).open);
  assert.match(text(html), /It leaves out “[^”]*over five grand”/);
  const part = html.match(/data-bs-part="([^"]*five grand)"/)[1], name = html.match(/data-build="([^"]+)"/)[1];
  const did = await post({ build: { do: "say", at: name, as: "", words: part } });
  assert.match(did.heard, /\$5,000/);
});

test("what we don't do is said as it is, and offers no list", async () => {
  const words = "can you do payroll", r = await say(words);
  assert.equal(r.open, undefined);
  assert.match(r.said, /never .*runs payroll/);
  assert.ok(!gapOf(r, words).near);
});

test("a bigger ask lands where each thing is done", async () => {
  const r = await say("I retype every order from email into quickbooks"), html = text(await at(r.open));
  assert.match(html, /Hubris doesn't write into QuickBooks/);
  assert.doesNotMatch(html, /Messages, sent for you/);
});

const CODE = /\bon or after\b|\b(?:after|before) \d+ days ago| is true| is false|days since sold over|past due over|this long|-\d[\d,]* units|New ones|\d found today|\b\d{4}-\d\d-\d\d\b/i;
test("no screen of a list reads like code, whoever looks", async () => {
  for (const [role, who] of [["owner", cookie], ["manager", await signIn("manager")], ["office", await signIn("office")]]) for (const name of ["Past due", "Late on their usual", "Prices left behind", "Suppliers that went up", "Slow to pay", "Cutting fluid watch"]) for (const tab of ["", "&tab=map&box=b"]) {
    const t = text(await at(`build=${encodeURIComponent(name)}${tab}`, who));
    assert.equal(t.match(CODE)?.[0], undefined, `${role}, ${name}${tab}: ${t.slice(Math.max(0, t.search(CODE) - 60), t.search(CODE) + 80)}`);
  }
  cookie = await signIn();
});

const P = (property, op, value) => ({ property, op, value });
const list = (of, where) => ownSaid({ name: "x", every: 1, tool: { name: "x", of, where, any: [], filters: [], blocks: [{ id: "rows", block: "table", show: ["account"], sort: [], limit: 20 }] } });
test("a list made of conditions says them as an owner would", () => {
  assert.equal(list("order", [P("date", ">=", "425 days ago")]), "Every Monday: your orders from the last 14 months.");
  assert.equal(list("order", [P("open", "=", true), P("days_past_due", ">", 0)]), "Every Monday: your orders past due.");
  assert.equal(list("item", [P("days_since_sold", ">", 90)]), "Every Monday: your items not sold in over 90 days.");
  assert.equal(list("customer", [P("gap_this_long_pct", "<", 5)]), "Every Monday: your customers quiet for longer than they almost ever are.");
  assert.equal(list("order", [P("total_usd", ">", 5000)]), "Every Monday: your orders where total over $5,000.");
  assert.equal(cellSaid(-62, { by: "on_hand", type: "number", unit: "units" }), "None");
});

test("a bill entered twice is one row", async () => {
  const base = await inputs(), x = base.bills.at(-1), day = base.rows.map((r) => r.when).sort().at(-1), bill = { ...x, when: day, bill: "MADE-UP-1", order: "MADE-UP-1" };
  const r = ownResult({ name: "Billed twice", recipe: "billed_twice", inputs: {}, every: "day" }, { ...base, bills: [...base.bills, { ...bill, line: 90001 }, { ...bill, line: 90002 }] }, day);
  assert.equal(r.rows.length, new Set(r.rows.map((y) => `${y.who}|${y.says}`)).size);
  assert.ok(r.rows.length >= 1, "it is on the list");
  assert.equal(r.total, r.rows.length);
  assert.ok(r.rows.some((y) => y.lines.length === 2), "with both its lines behind it");
});

test("a second tab that turns on what is on already is told so, and shown it", async () => {
  const name = "Suppliers that went up", first = await post({ build: { do: "on", at: name, as: "" } });
  assert.match(first.said, /is on\./);
  const own = (await inputs()).own.length, second = await post({ build: { do: "on", at: name, as: "" } });
  assert.equal(second.status, 200);
  assert.match(second.said, /is on already\./);
  assert.equal((await inputs()).own.length, own, "and it is kept once");
  const html = await at(second.open);
  assert.match(html, /data-build-state="on"/);
  assert.doesNotMatch(html, /data-bs-on>/, "with nothing left to turn on");
});

test("a guess never lends its words to a list on the table", () => {
  const html = builtTable({ lists: [{ name: "Past due", asked: "Who is late?", total: 1, rows: [{ who: "Ann" }], when: "Every Friday" }], proposed: [], gaps: { list: [{ id: "a", words: "it is all chaos", state: "ready", name: "Past due", guess: true, mine: true, when: "Jun 1" }] } });
  assert.match(html, /“Who is late\?”/);
});

test("what a list waits on is said the same way in every place on its screen", async () => {
  for (const [words, on] of [["Which quotes turned into orders, and which are still open?", "your first quote"]]) {
    const id = ((await say(words)), (await inputs()).setup.gaps.find((g) => g.words === words).id), r0 = await post({ gap: { do: "mean", id, key: "quotes" } }), r = /data-check-screen/.test(await at(r0.open)) ? await press(r0) : r0, name = decodeURIComponent(r.open.split("build=")[1].replace(/\+/g, " ")), did = await post({ build: { do: "on", at: name, as: "" } }), html = await at(did.open), t = text(html);
    assert.match(did.said, new RegExp(`is on\\. It's waiting on ${on}\\.`));
    assert.equal(text(html.match(/data-bs-line>([\s\S]*?)<\/p>/)[1]).trim(), `It's waiting on ${on}.`);
    assert.equal(text(html.match(/class="hb-tag[^>]*>([\s\S]*?)<\/span>/)[1]).trim(), `Waiting on ${on}`);
    assert.match(t, new RegExp(`It's waiting on ${on}\\. Write one from a customer's page`));
    assert.doesNotMatch(t, /Send the file|Waiting on a file/);
  }
});

const kept = (o) => { const r = readOwn({ asked: "what they said", every: "day", ...o }); assert.ok(!r.say, r.say); return r.own ?? r; };
test("a fall is said as one and moved as one, and what is kept is still the fall", () => {
  const own = kept({ name: "Buying less", measure: "spend_change_pct", op: "under", value: -25 }), [k] = knobsOf(own);
  assert.deepEqual([k.label, k.value, k.unit], ["Down more than", 25, "%"]);
  assert.equal(turned(own, { value: 40 }).own.value, -40);
});

test("a row about a customer opens that customer, and a question their AI asked shows its rows in columns", async () => {
  const now = await inputs(), asOf = lastDay(now.rows, now.today), ont = ontologyOf(now), read = (own) => tableRows(own, { inputs: now, asOf, ont });
  const quiet = read(kept({ name: "Quiet", measure: "days_since_order", op: "over", value: 30 }));
  assert.ok(quiet.rows.length > 0 && quiet.rows.every((r) => r.on?.kind === "customer" && ont.get("customer", r.on.key)), JSON.stringify(quiet.rows[0]));
  const late = read(kept({ name: "Late", query: { table: "orders", where: [{ field: "open", op: "=", value: true }, { field: "days_past_due", op: ">", value: 30 }] } }));
  assert.equal(late.columns[0].by, "days_past_due", "what it is held to comes first");
  assert.ok(late.columns.length > 1 && late.rows.length > 0 && late.rows.every((r) => r.cells.length === late.columns.length && r.cells[0] > 30 && r.on), JSON.stringify(late.rows[0]));
});
