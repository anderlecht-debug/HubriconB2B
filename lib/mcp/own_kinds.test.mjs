// What one business alone has, through its owner's own assistant: kinds of thing of its own (lib/ontology.js
// ownKindsOf), read, acted on and made into a list that then stands in the app; and what the owner told Hubris, asked
// (lib/mcp/recall.js). Through POST /mcp with the fake database of lib/mcp/fixtures.mjs. Every business, machine, name
// and note here is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LISTS_BEFORE } from "./lists_before.mjs";
import { handleMcp } from "./routes.js";
import { SlidingWindow } from "../ratelimit.js";
import { checkAction, defineKind, mapShape, ontologyOf } from "../ontology.js";
import { keepNote, keepDocument } from "../memory.js";
import { earlierOf, putBack } from "../argo.js";
import { ownView, readOwn } from "../own.js";
import { proposeForGaps } from "../own_propose.js";
import { builtScreen } from "../owner_tool.js";
import { yoursView } from "../owner_yours.js";
import { ENV, KEY_A, KEY_B, fakeDb } from "./fixtures.mjs";

const NOW = () => new Date("2026-11-30T18:00:00Z");
let n = 0;
async function ask(name, args, { key = KEY_A, db }) {
  const res = await handleMcp(new Request("https://www.hubricon.com/api/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18", authorization: `Bearer ${key}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method: "tools/call", params: { name, arguments: args } }),
  }), { env: ENV, makeDb: () => db, now: NOW, limiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }),
    ipLimiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }), more: LISTS_BEFORE, onError: (err) => { throw err; } });
  const r = (await res.json()).result;
  return { text: r?.content?.[0]?.text ?? "", data: r?.structuredContent ?? null, isError: Boolean(r?.isError) };
}

const { setup: KINDS } = defineKind({}, { name: "Machine", means: "Each machine on the floor, and when it is next serviced.", key: "machine",
  properties: { machine: { type: "text", means: "its name on the floor" }, runs_for: { type: "text", means: "the customer it runs for" }, next_service: { type: "date", means: "the day its next service is due" }, hours: { type: "number", unit: "hours", means: "hours run" } },
  links: [{ by: "runs_for", to: "customer", says: "runs for", back: "is served by" }] });
// Henderson's files end on 2026-11-30
const SETUP = { ...KINDS, entered: { machine: [
  { machine: "Press 1", next_service: "2026-12-05", hours: 310 },
  { machine: "Press 2", next_service: "2027-03-01", hours: 90 },
  { machine: "Lathe", next_service: "2026-11-20", hours: 700 }] } };
const DUE = { name: "Service due", of: "machine", where: [{ property: "next_service", op: "<=", value: "in 14 days" }], blocks: [{ id: "rows", block: "table", show: ["machine", "next_service"], sort: [{ by: "next_service", dir: "asc" }] }] };
const ASKED = "Which machines need a service in the next two weeks?";

test("a business's own kind is on its map and read like any other; no other business has it", async () => {
  const db = fakeDb({ setup: SETUP });
  const map = await ask("map", {}, { db });
  assert.ok(map.data.kinds.some((k) => k.kind === "machine" && k.count === 3));
  assert.deepEqual(map.data.kinds.find((k) => k.kind === "machine").links, ["runs for a customer"]);
  assert.match(map.text, /- log_quote: date\*, total_usd\*, item, what/, "the args an action takes are named");
  const due = await ask("objects", { kind: "machine", where: [{ property: "next_service", op: "<=", value: "in 14 days" }], sort: { by: "hours", dir: "desc" } }, { db });
  assert.equal(due.isError, false, due.text);
  assert.deepEqual(due.data.objects.map((o) => o.title), ["Lathe", "Press 1"]);
  const one = await ask("objects", { kind: "machine", key: "press 1" }, { db });
  assert.match(one.text, /entered in Hubris/);
  assert.ok(one.data.detail.actions.includes("edit") && !one.data.detail.actions.includes("log_quote"));
  assert.match((await ask("objects", { kind: "machine", q: "Pres 1" }, { db })).text, /Nearest: Press 1/);
  const other = await ask("objects", { kind: "machine" }, { key: KEY_B, db });
  assert.ok(other.isError);
  assert.doesNotMatch(other.text, /machine/);
  assert.doesNotMatch((await ask("map", {}, { key: KEY_B, db })).text, /machine/i);
});

test("an action on a thing of its own is checked; a name every object answers to is refused, never a crash", async () => {
  const db = fakeDb({ setup: SETUP });
  const ok = await ask("act", { action: "edit", target: { kind: "machine", key: "Press 1" }, args: { property: "hours", value: "320" } }, { db });
  assert.equal(ok.isError, false, ok.text);
  assert.match(ok.text, /checked against the map/);
  for (const bad of ["constructor", "toString", "__proto__"]) {
    for (const args of [{ action: bad, target: { kind: "machine", key: "Press 1" } }, { action: "edit", target: { kind: bad, key: "Press 1" } }, { action: "log_quote", target: { kind: "customer", key: "x" }, args: { [bad]: 1 } }]) {
      const r = await ask("act", args, { db });
      assert.ok(r.isError, JSON.stringify(args));
      assert.doesNotMatch(r.text, /could not answer/, JSON.stringify(args));
    }
    for (const args of [{ kind: bad }, { kind: "machine", walk: [bad] }, { kind: "machine", sort: { by: bad } }, { kind: "machine", where: [{ property: bad, op: "=", value: "x" }] }]) assert.match((await ask("objects", args, { db })).text, /one of|is a kind/, JSON.stringify(args));
    assert.match(checkAction(bad, { kind: "machine", key: "Press 1" }, {}, ontologyOf({ rows: [], setup: SETUP })).say, /There is no action/);
  }
});

test("a list of its own kind is tried, kept, shown on Today and in Hubris, opened, and put back, on that business alone", async () => {
  const db = fakeDb({ setup: SETUP });
  const tried = await ask("try_list", { asked: ASKED, tool: DUE }, { db });
  assert.equal(tried.isError, false, tried.text);
  assert.deepEqual(tried.data.today.map((x) => x.who), ["Lathe", "Press 1"]);
  assert.match(tried.data.said, /your machines with next service past or in the next 14 days/);
  assert.equal((await ask("keep_list", { asked: ASKED, tool: DUE }, { db })).data.waiting, true);
  assert.match((await db.says(true))[0].said, /^Turned on: “Service due”/);
  const later = { ...DUE, where: [{ property: "next_service", op: "<=", value: "in 200 days" }] };
  assert.equal((await ask("keep_list", { name: "Service due", asked: ASKED, tool: later }, { db })).data.replaces, true);
  await db.says(true);
  assert.match((await ask("describe", {}, { db })).text, /Service due/);

  const kept = [...db.owns.values()][0], inputs = { rows: [{ line: 2, who: "Ann", when: "2026-11-30", what: "Bolt", qty: 1, unitCents: 1, cents: 1, invoice: "1" }], bills: [], files: { invoices: "a.csv" }, setup: SETUP, own: kept }, asOf = "2026-11-30";
  assert.equal(ownView(kept, inputs, asOf).due[0].rows.length, 3);
  const [row] = yoursView({ own: kept, inputs, asOf }).lists;
  assert.deepEqual([row.earlier, Boolean(row.held), row.total], [true, false, 3]);
  const html = builtScreen(inputs, { tool: "Service due" });
  assert.match(html, /Press 2/);
  assert.match(html, /3 of 3 machines/);
  assert.equal(earlierOf(kept[0]), null, "without the business's own map its earlier version is not one that works");
  const back = putBack(kept, "Service due", null, mapShape(SETUP));
  assert.equal(ownView(back.list, inputs, asOf).due[0].rows.length, 2);
  // the list Hubris built from a gap is checked against the same map
  const [p] = proposeForGaps({ inputs: { ...inputs, own: [] }, asOf, gaps: [{ id: "x1", words: "zzz", spec: { name: "Service due", tool: DUE } }] });
  assert.deepEqual([p.noun, p.total], ["machine", 2]);
  // with no machine entered yet it says what it waits for; another business is told the kind is not one of its own
  assert.match((await ask("try_list", { asked: ASKED, tool: DUE }, { db: fakeDb({ setup: KINDS }) })).text, /needs machines, added in Your business/);
  assert.ok((await ask("try_list", { asked: ASKED, tool: DUE }, { key: KEY_B, db })).isError);
  assert.ok(readOwn({ name: "x", asked: "x", tool: DUE }).say);
});

test("recall: the owner's own words, quoted with where they were said; nothing told, nothing given; never another business's", async () => {
  const at = "2026-10-02T09:00:00Z";
  let memory = keepNote({}, { words: "Zeller Tool goes on hold at 45 days past due.", at }).memory;
  memory = keepDocument(memory, { name: "Shipping rules", text: "RUSH ORDERS\nA rush order ships the same day if it is in by 11 am.", at }).memory;
  const db = fakeDb({ setup: { memory } });
  const hold = await ask("recall", { question: "when does a customer go on hold?" }, { db });
  assert.equal(hold.isError, false, hold.text);
  assert.match(hold.text, /> Zeller Tool goes on hold at 45 days past due\.\n\nYour note, /);
  const rush = await ask("recall", { question: "cutoff for a rush order" }, { db });
  assert.match(rush.data.found[0].source, /^Shipping rules, lines 1 to 2, kept /);
  const none = await ask("recall", { question: "who is our insurance broker?" }, { db });
  assert.deepEqual(none.data.found, []);
  assert.match(none.text, /Nothing the owner told Hubris answers .*1 note and 1 document/s);
  assert.doesNotMatch((await ask("recall", { question: "when does a customer go on hold?" }, { key: KEY_B, db })).text, /45 days/);
  assert.ok((await ask("recall", { question: "  " }, { db })).isError);
});

test("a list of the owner's own comes with every column it has, and where some are left out it says which and gives them when asked", async () => {
  const fields = Object.fromEntries(["job", "customer", "show", "city", "opens", "ship_by", "booth", "stage", "lead", "notes"].map((p) => [p, { type: "text", means: `its ${p}` }]));
  const { setup } = defineKind({}, { name: "Booth", means: "Each booth being built.", key: "job", properties: fields, links: [] });
  const of = (job) => ({ ...Object.fromEntries(Object.keys(fields).map((p) => [p, `${p} of ${job}`])), job }), db = fakeDb({ setup: { ...setup, entered: { booth: [of("J-1"), of("J-2")] } } });
  const all = await ask("objects", { kind: "booth" }, { db }); for (const p of Object.keys(fields).slice(1)) assert.ok(all.text.includes(`${p} of J-2`), `${p} is left out: ${all.text}`);
  assert.doesNotMatch(all.text, /not shown/);
  const some = await ask("objects", { kind: "booth", show: ["stage", "lead"] }, { db }); assert.match(some.text, /\| Key \| stage \| lead \|/); assert.match(some.text, /not shown: customer, show, city, opens, ship_by, booth, notes\. Name the ones you want in show/);
  const theirs = await ask("objects", { kind: "customer" }, { db }); assert.match(theirs.text, /not shown: .*spend_usd/);
  assert.equal((await ask("objects", { kind: "booth", show: ["colour"] }, { db })).isError, true);
});
