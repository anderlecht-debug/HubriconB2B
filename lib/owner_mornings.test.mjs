// The first morning and each Monday (lib/owner_mornings.js; docs/build/FDE.md, "Ready on day one", 2026-12-13): one
// push (or email, when no device takes pushes) the first morning after Today opens, naming what the owner can't see
// from their chair; and each Monday one push saying what the owner's kept lists show. On Henderson Supply's invented
// files, with one more invented account, Elm Street Grill (scripts/fixtures/elm_street.mjs), that stopped buying fryer
// oil on Oct 12 and still orders every week.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { elmStreet } from "../scripts/fixtures/elm_street.mjs";
import { importInvoices } from "./importer.js";
import { handleArrival } from "./agent.js";
import { memoryStore } from "./agent_store.js";
import { deliverPushes } from "./owner_push.js";
import { firstMorning, mondayLists, morningPushes } from "./owner_mornings.js";
import { readOwn } from "./own.js";

const { files, golden } = build();
const T0 = new Date(`${golden.fixed_day}T15:00:00Z`);   // Monday Nov 30, 9:00 in Dallas: the Meet, and Today opened
const at = T0.toISOString();
const setup = { ...JSON.parse(files[`${PREFIX}setup.json`]), steps: { opened_at: at } };
const HENDERSON = importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows;
const ELM = elmStreet();
const DALE = "dale@henderson.example";
const client = (rows, extra = {}) => ({ setup, invoices: { name: `${PREFIX}invoice-lines.csv`, rows, at }, contact: { email: DALE, business: "Henderson Supply" }, ...extra });
async function rig(rows = [...HENDERSON, ...ELM], extra = {}) {
  const store = memoryStore({ clients: { h: client(rows, extra) } });
  await handleArrival({ store, clientId: "h", kind: "file", now: T0 });
  return store;
}
// Dallas mornings: Tuesday Dec 1 at 8:00 is the first morning after Today opened; Monday Dec 7 at 8:00 a Monday
const DEC1_8AM = new Date("2026-12-01T14:00:00Z"), DEC7_8AM = new Date("2026-12-07T14:00:00Z");

test("the first morning: one push naming the lists ready in Yours, once, by email when no device takes pushes", async () => {
  const store = await rig();
  // no move of its own (Hagen, 2026-12-19: "Only what owners name or keep"): what it found is a list to keep
  assert.equal((await store.calls("h")).length, 0);
  const inputs = await store.inputs("h");
  const p = firstMorning({ inputs, calls: await store.calls("h"), log: await store.recent("h", 400), now: DEC1_8AM });
  assert.equal(p.title, "Your lists are ready");
  assert.equal(p.call, null);
  assert.match(p.body, /^Three lists are ready in Yours, from your own invoices\. Slow to pay shows 1 account today, .+ first\. Keep the ones you want\.$/);
  // only that morning, where the owner is: not at 6:00, not the afternoon, not the day Today opened, not the day after
  for (const when of ["2026-12-01T12:00:00Z", "2026-12-01T18:00:00Z", "2026-11-30T16:00:00Z", "2026-12-02T14:00:00Z"]) {
    assert.equal(firstMorning({ inputs, calls: await store.calls("h"), log: [], now: new Date(when) }), null, when);
  }
  // the hourly pass writes it to the outbox once, and logs it; the next pass that morning writes nothing
  assert.deepEqual(await morningPushes({ store, now: DEC1_8AM }), { first: 1, monday: 0, failed: [] });
  assert.deepEqual(await morningPushes({ store, now: new Date(DEC1_8AM.getTime() + 3600000) }), { first: 0, monday: 0, failed: [] });
  const sent = store.outbox.filter((e) => e.type === "push" && e.body.kind === "first_morning");
  assert.equal(sent.length, 1);
  assert.deepEqual([sent[0].client_id, sent[0].body.call, sent[0].body.title], ["h", null, p.title]);
  assert.ok(store.logs.some((l) => l.what === "first_morning"));
  // no device has alerts on: it goes by email to the owner, who has signed in
  const mails = [];
  const fetchFn = async (url, init) => { mails.push({ url, body: JSON.parse(init.body) }); return { ok: true, status: 200, json: async () => ({ id: "em_1" }) }; };
  const done = await deliverPushes({ store, env: { TEST_MODE: "off", RESEND_API_KEY: "re_test" }, clientId: "h", fetchFn, now: DEC1_8AM });
  assert.ok(done.emailed >= 1);
  const mail = mails.find((m) => m.body.subject.startsWith("Your lists are ready"));
  assert.ok(mail, mails.map((m) => m.body.subject).join(" | "));
  assert.deepEqual(mail.body.to, [DALE]);
  assert.match(mail.body.text, /See it in your app: https:\/\/www\.hubricon\.com\/app#home/);
});

test("the first morning on the old moves names the move first on Today; a business that has not opened Today hears nothing", async () => {
  // the old moves' machinery (lib/agent.js OWN_MOVES), kept on here until that code is taken out
  const store = await rig([...HENDERSON, ...ELM], { setup: { ...setup, own_moves: true } });
  const stopped = (await store.calls("h")).find((c) => c.kind === "item_stopped");
  const p = firstMorning({ inputs: await store.inputs("h"), calls: await store.calls("h"), log: [], now: DEC1_8AM });
  assert.equal(p.title, "Elm Street Grill stopped buying fryer oil");
  assert.equal(p.call, stopped.id);
  assert.match(p.body, /^Elm Street Grill still orders from you, but hasn't bought fryer oil since Oct 12\. It's first on Today, with the note Hubris would send\. It (waits for your yes|goes out unless you stop it)\.$/);
  const notOpen = await store.inputs("h");
  assert.equal(firstMorning({ inputs: { ...notOpen, setup: { ...notOpen.setup, steps: {} } }, calls: await store.calls("h"), log: [], now: DEC1_8AM }), null);
});

test("Monday: one push with what the kept lists show this week, once a Monday, and none without a list that shows anybody", async () => {
  const kept = [
    { name: "Fryer oil watch", asked: "Who usually buys fryer oil and hasn't in over 14 days?", measure: "days_since_item", op: "over", value: 14, item: "FRY35", every: "day" },
    { name: "Big orders", asked: "Whose last order was over $50,000?", measure: "last_order_usd", op: "over", value: 50000, every: 1 },
  ].map((raw) => readOwn(raw, { rows: [...HENDERSON, ...ELM] }).own);
  const store = await rig([...HENDERSON, ...ELM], { own: { name: "Your own", rows: kept, at } });
  const inputs = await store.inputs("h");
  const m = mondayLists({ inputs, log: [], now: DEC7_8AM });
  assert.equal(m.title, "Your lists this week");
  assert.match(m.body, /^Fryer oil watch: \d+, .+ and .+ first\. Big orders: nobody this week\. From your own invoices\. Each is on Today\.$/);
  assert.ok(m.body.includes("Elm Street Grill"), "the account that stopped buying fryer oil is on it");
  assert.equal(mondayLists({ inputs, log: [], now: new Date("2026-12-08T14:00:00Z") }), null, "a Tuesday");
  assert.equal(mondayLists({ inputs, log: [{ what: "monday_lists", detail: { day: "2026-12-07" } }], now: DEC7_8AM }), null, "already sent this Monday");
  assert.equal(mondayLists({ inputs: { ...inputs, own: [] }, log: [], now: DEC7_8AM }), null, "no list kept");
  assert.equal(mondayLists({ inputs: { ...inputs, own: [kept[1]] }, log: [], now: DEC7_8AM }), null, "no list shows anybody");
  const passes = [await morningPushes({ store, now: DEC7_8AM }), await morningPushes({ store, now: new Date(DEC7_8AM.getTime() + 3600000) })];
  assert.deepEqual(passes.map((x) => x.monday), [1, 0]);
  const push = store.outbox.find((e) => e.body.kind === "monday_lists");
  assert.deepEqual([push.type, push.client_id, push.body.title, push.body.call], ["push", "h", "Your lists this week", null]);
});

test("one client's trouble never stops another's mornings, and a business with no file is passed over", async () => {
  const store = memoryStore({ clients: { h: client([...HENDERSON, ...ELM]), empty: { setup: { steps: { opened_at: at } } } }, failOn: { broken: "the connection dropped" } });
  store.inputsOf.broken = {};
  await handleArrival({ store, clientId: "h", kind: "file", now: T0 });
  const r = await morningPushes({ store, now: DEC1_8AM });
  assert.equal(r.first, 1);
  assert.deepEqual(r.failed, [{ clientId: "broken", error: "the connection dropped" }]);
});
