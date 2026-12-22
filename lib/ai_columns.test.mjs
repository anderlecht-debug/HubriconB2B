// The AI's guess at which column is which (lib/ai_columns.js): what it is sent, what it is allowed to say, and what it
// may spend. No model is called: a fake client answers as the API would. Every file is invented.
//   node --test lib/ai_columns.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { columnFiles } from "../scripts/trial/ai/column_files.mjs";
import { memoryStore } from "./agent_store.js";
import { AI } from "./ai_budget.js";
import { askColumns, askPrompt } from "./ai_columns.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { columnsHeld } from "./columns.js";
import { emptyBook, readInvoices } from "./layouts.js";
import { handleOwner } from "./owner_route.js";

const file = (id) => columnFiles().find((f) => f.id === id), A = "c1000000-0000-4000-8000-000000000001", now = new Date("2026-12-10T15:00:00Z");
// without its invoice number, so the values can't tell the customer from the product and the model has both to find
const WHOLE = file("german"), GERMAN = { ...WHOLE, text: WHOLE.text.split("\n").map((l) => l.slice(l.indexOf(",") + 1)).join("\n") }, pick = () => readInvoices(GERMAN.text, emptyBook()).pick;
const at = (f, h) => columnsHeld(f.text).cols.findIndex((c) => c.heading === h) + 1;
const model = (input) => { const asked = []; return { asked, messages: { create: async (req) => { asked.push(req); if (input instanceof Error) throw input;
  return { model: AI.reader.model, usage: { input_tokens: 800, output_tokens: 60 }, content: [{ type: "tool_use", name: "columns", input }] }; } } }; };
const ask = (ai, more = {}) => askColumns({ db: fakeDb({ usage_events: [] }), clientId: A, pick: pick(), text: GERMAN.text, makeAnthropic: () => ai, now, ...more });

test("it is sent the headings and what kind of thing each column holds, and not one value from the file", () => {
  for (const f of columnFiles()) {
    const sent = JSON.stringify(askPrompt(columnsHeld(f.text), ["who", "when", "what", "cents"]).messages);
    const values = new Set(f.text.split("\n").slice(1).flatMap((l) => l.split(",")).map((v) => v.replace(/"/g, "").trim()).filter((v) => v.length > 3));
    assert.deepEqual([...values].filter((v) => sent.includes(v)), [], f.id);
  }
});

test("it fills in only what the values left, and only a column that holds the right kind of thing", async () => {
  const good = model({ who: at(GERMAN, "Kunde"), what: at(GERMAN, "Bezeichnung") });
  const r = await ask(good);
  assert.deepEqual([r.state, r.picks], ["asked", { who: "Kunde", what: "Bezeichnung" }]);
  assert.deepEqual(Object.keys(good.asked[0].tools[0].input_schema.properties), ["who", "what"], "the day and the amount were already found");
  // a number for a customer, a column already spoken for, one that is not there, and a word for a number
  assert.deepEqual((await ask(model({ who: at(GERMAN, "Einzelpreis"), what: at(GERMAN, "Belegdatum") }))).picks, {});
  assert.deepEqual((await ask(model({ who: 99, what: "Bezeichnung" }))).picks, {});
  assert.deepEqual((await ask(model({ who: at(GERMAN, "Kunde"), what: at(GERMAN, "Kunde") }))).picks, { who: "Kunde" });
});

test("it is not asked with no switch, with no room in the month, when the spend can't be read, or for a file with no day in it", async () => {
  const never = model({});
  assert.equal((await ask(never, { makeAnthropic: null })).state, "off");
  const full = fakeDb({ usage_events: [{ id: 1, client_id: A, service: "anthropic", unit: "output_tokens", quantity: 2_499_500, item: "claude-opus-5-6", occurred_at: "2026-12-02T10:00:00Z" }] });
  assert.equal((await ask(never, { db: full })).state, "limit");
  const broken = fakeDb();
  broken.fail["usage_events.select"] = "down";
  assert.equal((await ask(never, { db: broken })).state, "off");
  assert.equal((await ask(never, { text: "Aa,Bb,Cc\nx,y,z\nq,r,s\n" })).state, "not_sales");
  assert.equal(never.asked.length, 0);
});

test("through the owner's door: its guess is filled in for them to check, counted against their month, and reads nothing by itself", async () => {
  const store = memoryStore({ clients: { [A]: { setup: { business: "Ashgrove" } } } });
  const db = fakeDb({ clients: [{ id: A, company_name: "Ashgrove", contact_name: "Pat Lee" }], client_users: [{ user_id: "ua", client_id: A }], usage_events: [] }, { sessions: { "tok-a": { id: "ua" } } });
  const send = async (ai) => { const r = await handleOwner(new Request("https://www.hubricon.com/api/owner", { method: "POST", headers: { authorization: "Bearer tok-a", "content-type": "application/json" }, body: JSON.stringify({ file: { name: "x.csv", text: GERMAN.text } }) }),
    { env: { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service" }, db, makeStore: () => store, makeReader: () => ai, now: () => now }); return { status: r.status, ...(await r.json()) }; };
  const r = await send(model({ who: at(GERMAN, "Kunde"), what: at(GERMAN, "Bezeichnung") }));
  assert.deepEqual([r.status, r.pick.suggest], [422, GERMAN.answer]);
  assert.deepEqual(db.store.usage_events.map((u) => [u.component, u.unit, u.quantity]), [["reader", "input_tokens", 800], ["reader", "output_tokens", 60]]);
  await assert.rejects(store.inputs(A), "nothing was read");
  // when the AI is down the owner is asked, as before
  const down = await send(model(new Error("overloaded")));
  assert.deepEqual([down.status, Object.keys(down.pick.suggest).sort()], [422, ["cents", "when"]]);
  assert.match(down.say, /I filled in the ones I could tell/);
});
