// What an owner says in Build and what the screen says back, through the signed-in app on an invented company: the faults a tester found
// on 2026-12-22, each held here.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../scripts/trial/serve.mjs";
import { tableRows } from "./build_rows.js";
import { cellSaid } from "./build_stage.js";
import { knobsOf, turned } from "./knobs.js";
import { ownResult, ownSaid, readOwn } from "./own.js";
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
const gapOf = (r, words) => r.view.yours.gaps.list.find((g) => g.words === words);
before(async () => { app = await appOf({ lists: true, built: null }); cookie = await signIn(); inputs = async () => app.store.inputs(app.id); });

test("a file a build waits on: a wrong one is refused in words, and the right one fills the build in", async () => {
  await app.keep({ name: "Running low", asked: "we keep running out of the 2 inch stuff", recipe: "running_low", inputs: {} });
  const r = { open: "#business?build=Running+low" };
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

test("the box holds their words to change, and what they say in place of them takes their place", async () => {
  const first = await say("whos buying less welding wire then they used to"), id = gapOf(first, "whos buying less welding wire then they used to").id, html = await at(first.open);
  assert.match(html, new RegExp(`data-instead="${id}"`)); assert.match(html, /<textarea[^>]*>whos buying less welding wire then they used to<\/textarea>/);
  assert.match(html, /data-give-words="whos buying less welding wire then they used to"/, "and are what is handed to their own LLM");
  const again = await say("who quit buying welding wire", { instead: id }), list = again.view.yours.gaps.list.map((g) => g.words);
  assert.ok(list.includes("who quit buying welding wire") && !list.includes("whos buying less welding wire then they used to"));
});

test("on a list of theirs the box says what to change, and an amount is one of those", async () => {
  const did = await post({ build: { do: "say", at: "Past due", as: "", words: "only the ones over five grand" } });
  assert.match(did.heard, /\$5,000/);
});

test("a bigger ask is kept in their words, with the way to have it built whole", async () => {
  for (const words of ["I retype every order from email into quickbooks", "can you do payroll"]) {
    const r = await say(words), html = await at(r.open);
    assert.match(html, /data-near-screen/); assert.match(html, /data-mcp-open/); assert.match(html, new RegExp(`data-give-words="${words}"`));
    assert.equal(r.give.words, words);
  }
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

test("words nothing was pressed for never lend themselves to a list on the table", () => {
  const html = builtTable({ lists: [{ name: "Past due", asked: "Who is late?", total: 1, rows: [{ who: "Ann" }], when: "Every Friday" }], proposed: [], gaps: { list: [{ id: "a", words: "it is all chaos", state: "heard", mine: true, when: "Jun 1" }] } });
  assert.match(html, /“Who is late\?”/);
});

test("what a list waits on is said the same way in every place on its screen", async () => {
  for (const on of ["your first quote"]) {
    await app.keep({ name: "Quotes and what they became", asked: "Which quotes turned into orders, and which are still open?", recipe: "quotes", inputs: {} });
    const html = await at("#business?build=Quotes+and+what+they+became"), t = text(html);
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
