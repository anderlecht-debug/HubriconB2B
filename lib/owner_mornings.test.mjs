// The first morning and each Monday (lib/owner_mornings.js; docs/build/FDE.md, "Ready on day one", 2026-12-13): one
// push (or email, when no device takes pushes) the first morning after Today opens, naming what the owner can't see
// from their chair; and each Monday one push saying what the owner's kept lists show. On Henderson Supply's invented
// files, with one more invented account, Elm Street Grill (scripts/fixtures/elm_street.mjs), that stopped buying fryer
// oil on Oct 12 and still orders every week.
//   npm test
import { waitMark, withWait } from "./waiting.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { elmStreet } from "../scripts/fixtures/elm_street.mjs";
import { importInvoices } from "./importer.js";
import { handleArrival } from "./agent.js";
import { memoryStore } from "./agent_store.js";
import { deliverPushes, pushMessage } from "./owner_push.js";
import { firstMorning, mondayLists, morningPushes, weeklyReport } from "./owner_mornings.js";
import { readOwn } from "./own.js";
import { LOANS, handKept } from "../scripts/trial/hand_kept.mjs";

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

/** The same shop with two sheets it works from: what a first morning has to say (docs/build/GAPS.md). */
const SHEETS = { setup: [["Loaned gauges.csv", LOANS], ["Skids out.csv", LOANS.replace("Gauge no", "Skid").replaceAll("G-", "S-")]].reduce((s, [name, text]) => handKept(s, { rows: HENDERSON, day: "2026-11-30", name, text }), setup) };
test("the first morning: one push naming a list they still keep by hand, once, by email when no device takes pushes, and none where there is no such list", async () => {
  const bare = await rig(); assert.equal(firstMorning({ inputs: await bare.inputs("h"), log: [], now: DEC1_8AM }), null, "a customer gone quiet is no reason to write"); assert.equal((await morningPushes({ store: bare, now: DEC1_8AM })).first, 0);
  const store = await rig(undefined, SHEETS);
  // no move of its own (Hagen, 2026-12-19: "Only what owners name or keep"): what it found is a list to keep
  const inputs = await store.inputs("h");
  const p = firstMorning({ inputs, log: await store.recent("h", 400), now: DEC1_8AM });
  assert.equal(p.title, "Still kept by hand");
  assert.match(p.body, /^[A-Z][\w ]+ are tracked by hand on [\w ]+\.csv\. And 1 more list on Today and your map\. Press Build it on the ones you want software for\.$/);
  // a list their software that is on keeps is no longer by hand, so the morning is silent about it
  const all = [{ kind: "loaned_gauge", names: ["g-1", "g-2", "g-3", "g-4"], from: { "Loaned gauges.csv": 4 } }].map((k) => ({ name: "Loaned gauge", plural: "Loaned gauges", piece: "p1", ...k }));
  assert.doesNotMatch(firstMorning({ inputs, log: [], now: DEC1_8AM, held: all }).body, /Loaned gauges/);
  // only that morning, where the owner is: not at 6:00, not the afternoon, not the day Today opened, not the day after
  for (const when of ["2026-12-01T12:00:00Z", "2026-12-01T18:00:00Z", "2026-11-30T16:00:00Z", "2026-12-02T14:00:00Z"]) {
    assert.equal(firstMorning({ inputs, log: [], now: new Date(when) }), null, when);
  }
  // the hourly pass writes it to the outbox once, and logs it; the next pass that morning writes nothing
  assert.deepEqual(await morningPushes({ store, now: DEC1_8AM }), { first: 1, monday: 0, fresh: 0, report: 0, failed: [] });
  assert.deepEqual(await morningPushes({ store, now: new Date(DEC1_8AM.getTime() + 3600000) }), { first: 0, monday: 0, fresh: 0, report: 0, failed: [] });
  const sent = store.outbox.filter((e) => e.type === "push" && e.body.kind === "first_morning");
  assert.equal(sent.length, 1);
  assert.deepEqual([sent[0].client_id, sent[0].body.call, sent[0].body.title], ["h", null, p.title]);
  assert.ok(store.logs.some((l) => l.what === "first_morning"));
  // no device has alerts on: it goes by email to the owner, who has signed in
  const mails = [];
  const fetchFn = async (url, init) => { mails.push({ url, body: JSON.parse(init.body) }); return { ok: true, status: 200, json: async () => ({ id: "em_1" }) }; };
  const done = await deliverPushes({ store, env: { TEST_MODE: "off", RESEND_API_KEY: "re_test" }, clientId: "h", fetchFn, now: DEC1_8AM });
  assert.ok(done.emailed >= 1);
  const mail = mails.find((m) => m.body.subject.startsWith("Still kept by hand"));
  assert.ok(mail, mails.map((m) => m.body.subject).join(" | "));
  assert.deepEqual(mail.body.to, [DALE]);
  assert.match(mail.body.text, /See it in your app: https:\/\/www\.hubricon\.com\/app#home/);
});

test("a business that has not opened Today hears nothing on the first morning", async () => {
  const store = await rig();
  const notOpen = await store.inputs("h");
  assert.equal(firstMorning({ inputs: { ...notOpen, setup: { ...notOpen.setup, steps: {} } }, log: [], now: DEC1_8AM }), null);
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
  const waiting = withWait(inputs.setup, waitMark({ kind: "invoices", name: "new.csv", text: "x", rows: [], at: "2026-12-06T00:00:00Z" }));
  assert.match(mondayLists({ inputs: { ...inputs, setup: waiting }, log: [], now: DEC7_8AM }).body, /Each is on Today\. Your invoices reach [A-Z][a-z]{2} \d+, 2026\. new\.csv is waiting on an answer\.$/, "what is not counted yet is said");
  assert.equal(mondayLists({ inputs, log: [], now: new Date("2026-12-08T14:00:00Z") }), null, "a Tuesday");
  assert.equal(mondayLists({ inputs, log: [{ what: "monday_lists", detail: { day: "2026-12-07" } }], now: DEC7_8AM }), null, "already sent this Monday");
  assert.equal(mondayLists({ inputs: { ...inputs, own: [] }, log: [], now: DEC7_8AM }), null, "no list kept");
  assert.equal(mondayLists({ inputs: { ...inputs, own: [kept[1]] }, log: [], now: DEC7_8AM }), null, "no list shows anybody");
  // one this release can't work out, or one waiting on a stock count, is left out: never "nobody this week"
  const odd = [{ name: "Old one", asked: "x", reading: "gone_from_this_release", every: "day" }, readOwn({ name: "Low", asked: "What runs out soon?", reading: "running_low" }, { rows: HENDERSON }).own];
  assert.equal(mondayLists({ inputs: { ...inputs, own: [...kept, ...odd] }, log: [], now: DEC7_8AM }).body, m.body);
  assert.equal(mondayLists({ inputs: { ...inputs, own: odd }, log: [], now: DEC7_8AM }), null);
  const passes = [await morningPushes({ store, now: DEC7_8AM }), await morningPushes({ store, now: new Date(DEC7_8AM.getTime() + 3600000) })];
  assert.deepEqual(passes.map((x) => x.monday), [1, 0]);
  const push = store.outbox.find((e) => e.body.kind === "monday_lists");
  assert.deepEqual([push.type, push.client_id, push.body.title, push.body.call], ["push", "h", "Your lists this week", null]);
});

test("the weekly report: told on the morning they chose, once, in the one push about lists that morning", async () => {
  const kept = [
    { name: "Fryer oil watch", asked: "Who usually buys fryer oil and hasn't in over 14 days?", measure: "days_since_item", op: "over", value: 14, item: "FRY35", every: "day" },
    { name: "Slow payers", asked: "Who takes over 20 days to pay?", measure: "days_to_pay", op: "over", value: 20, every: 1 },
  ].map((raw) => readOwn(raw, { rows: [...HENDERSON, ...ELM] }).own);
  assert.ok(kept.every(Boolean));
  const own = { name: "Your own", rows: kept, at };
  const on = (day, set = at) => ({ setup: { ...setup, report: { lists: ["Fryer oil watch"], day, at: set } } });
  const inputs = { setup: on(1).setup, rows: [...HENDERSON, ...ELM], own: kept };
  const r = weeklyReport({ inputs, now: DEC7_8AM });
  assert.equal(r.title, "Your weekly report is ready");
  assert.match(r.body, /^Fryer oil watch: \d+, .+ first\..* From your own files, to print or download\.$/);
  assert.equal(weeklyReport({ inputs, now: new Date("2026-12-08T14:00:00Z") }), null, "a Tuesday");
  assert.equal(weeklyReport({ inputs, now: new Date("2026-12-07T20:00:00Z") }), null, "past their morning");
  assert.equal(weeklyReport({ inputs: { ...inputs, own: [kept[1]] }, now: DEC7_8AM }), null, "its lists were taken out of Hubris");
  assert.equal(weeklyReport({ inputs: { ...inputs, setup: on(1, "2026-12-07T13:30:00Z").setup }, now: DEC7_8AM }), null, "set up this same morning: they have it open");
  assert.equal(weeklyReport({ inputs, log: [{ what: "monday_lists", detail: { day: "2026-12-07" } }], now: DEC7_8AM }), null, "Monday's push already went out that morning");
  // Monday: the report's push and no other, and the second pass the same morning says nothing
  const store = await rig([...HENDERSON, ...ELM], { ...on(1), own });
  const again = new Date(DEC7_8AM.getTime() + 3600000);
  const passes = [await morningPushes({ store, now: DEC7_8AM }), await morningPushes({ store, now: again })];
  assert.deepEqual(passes.map(({ monday, fresh, report }) => [monday, fresh, report]), [[0, 0, 1], [0, 0, 0]]);
  const lists = store.outbox.filter((e) => ["weekly_report", "monday_lists", "new_on_lists"].includes(e.body.kind));
  assert.deepEqual(lists.map((e) => [e.type, e.body.kind]), [["push", "weekly_report"]]);
  assert.match(lists[0].body.body, /Slow payers: /, "Monday's other list is named in it too");
  assert.equal(pushMessage(lists[0]).url, "/app#business?report=1", "it opens the report itself");
  // a Wednesday report leaves Monday's push as it was
  const wed = await rig([...HENDERSON, ...ELM], { ...on(3), own });
  const days = []; for (const d of [7, 8, 9, 10]) { const { monday, report } = await morningPushes({ store: wed, now: new Date(`2026-12-${String(d).padStart(2, "0")}T14:00:00Z`) }); days.push([d, monday, report]); }
  assert.deepEqual(days, [[7, 1, 0], [8, 0, 0], [9, 0, 1], [10, 0, 0]]);
});

test("said once by two passes at one moment, and again the next week: Monday's lists, the report, and who is new", async () => {
  const kept = [readOwn({ name: "Fryer oil watch", asked: "Who usually buys fryer oil and hasn't in over 14 days?", measure: "days_since_item", op: "over", value: 14, item: "FRY35", every: "day" }, { rows: [...HENDERSON, ...ELM] }).own];
  const own = { name: "Your own", rows: kept, at }, go = (store, day, n = 2) => Promise.all(Array.from({ length: n }, () => morningPushes({ store, now: new Date(`2026-12-${day}T14:00:00Z`) })));
  const said = (store, kind) => store.outbox.filter((e) => e.body.kind === kind).length;
  const store = await rig([...HENDERSON, ...ELM], { own });
  await go(store, "07"); assert.equal(said(store, "monday_lists"), 1);
  // a name taken off the last look is new again on Tuesday; the pass that found it dies before it writes the look, and it is still said once
  const forget = () => { for (const l of store.logs.filter((x) => x.what === "lists_watched")) for (const list of Object.values(l.detail.lists)) delete list.on[Object.keys(list.on)[0]]; };
  forget(); const log = store.log; store.log = async (l) => { if (l.what === "lists_watched") throw new Error("the pass died"); return log.call(store, l); };
  await go(store, "08", 1); store.log = log;
  await go(store, "08"); assert.equal(said(store, "new_on_lists"), 1, "found again by the next pass, and said once");
  // and one that dies before the alert is written keeps no look either, or the name would never be said
  forget(); const emit = store.emitOnce; store.emitOnce = async () => { throw new Error("the pass died"); };
  await go(store, "09", 1); store.emitOnce = emit;
  await go(store, "09"); assert.equal(said(store, "new_on_lists"), 2, "said by the pass after it");
  await go(store, "14"); assert.equal(said(store, "monday_lists"), 2, "the next Monday has its own");
  const weekly = await rig([...HENDERSON, ...ELM], { own, setup: { ...setup, report: { lists: ["Fryer oil watch"], day: 3, at } } });
  await go(weekly, "09"); assert.equal(said(weekly, "weekly_report"), 1);
  await go(weekly, "16"); assert.equal(said(weekly, "weekly_report"), 2);
});

test("one client's trouble never stops another's mornings, and a business with no file is passed over", async () => {
  const store = memoryStore({ clients: { h: client([...HENDERSON, ...ELM], SHEETS), empty: { setup: { steps: { opened_at: at } } } }, failOn: { broken: "the connection dropped" } });
  store.inputsOf.broken = {};
  await handleArrival({ store, clientId: "h", kind: "file", now: T0 });
  const r = await morningPushes({ store, now: DEC1_8AM });
  assert.equal(r.first, 1);
  assert.deepEqual(r.failed, [{ clientId: "broken", error: "the connection dropped" }]);
});
