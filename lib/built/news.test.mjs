// What another version changes, said before the press (lib/built/news.js). An invented shop.
import test from "node:test";
import assert from "node:assert/strict";
import { leftOf, newsOf } from "./news.js";

const text = (means, more = {}) => ({ type: "text", means, ...more }), num = (means, unit) => ({ type: "number", means, unit });
const JOB = { id: "job", name: "Job", plural: "Jobs", means: "one job", key: "job", properties: { job: text("which"), step: text("where it is", { choices: ["Cut", "Painted"] }), qty: num("how many", "pieces") }, links: {} };
const ONE = { name: "Jobs", does: "x", adds: [JOB], reads: { item: ["item", "last_cost_usd"] }, changes: [{ kind: "job", may: ["add", "edit"], roles: ["sales"], only: ["step"] }], open_to: ["sales"], today: [], not: [], checks: [] };
const map = { kinds: { item: { name: "Item", plural: "Items" }, order: { name: "Order", plural: "Orders" } } }, files = { "app.js": "1" };
const said = (change, was = ONE, code = files) => { const b = structuredClone(was); change(b); return newsOf({ was: { manifest: was, files }, now: { manifest: b, files: code }, map }); };

test("each thing that differs is one sentence, in the owner's words and never by an id", () => {
  for (const [what, change, says] of [
    ["the name", (m) => { m.name = "Shop"; }, "It is called Shop. It was Jobs."], ["opened wider", (m) => { m.open_to = ["sales", "office"]; }, "Office can open it now."], ["and shut", (m) => { m.open_to = []; }, "Sales can't open it any more."],
    ["it reads more of one", (m) => { m.reads.item.push("last_price_usd"); }, "It reads the last price of items now."], ["another", (m) => { m.reads.order = ["order", "total_usd"]; }, "It reads the order and the total of orders now."], ["and less", (m) => { delete m.reads.item; }, "It no longer reads items."],
    ["a list", (m) => { m.adds.push({ ...JOB, id: "van", name: "Van", plural: "Vans", properties: { van: text("which van"), holds: num("how many fit", "pallets") } }); }, "It keeps vans now: which van and how many fit."],
    ["a field", (m) => { m.adds[0].properties.weight = num("how heavy", "lb"); }, "Each job has a weight now."], ["one whose id is no word", (m) => { m.adds[0].properties.shp_dt = { type: "date", means: "the day it ships" }; }, "Each job has a day it ships now."], ["one less", (m) => { delete m.adds[0].properties.qty; }, 'A job no longer has "how many".'],
    ["a step more", (m) => { m.adds[0].properties.step.choices.push("Boxed", "Gone"); }, 'The step of a job can be "Boxed" or "Gone" now.'], ["one less", (m) => { m.adds[0].properties.step.choices = ["Cut", "Boxed"]; m.adds[0].properties.step.renamed = { Painted: "Boxed" }; }, 'On jobs, "Painted" is called "Boxed" now.'],
    ["what it counts", (m) => { m.adds[0].properties.qty.unit = "boxes"; }, '"how many" of a job is counted in boxes now, and was in pieces.'], ["a number of ours", (m) => { m.adds[0].properties.job.numbered = { from: 100, before: "J-" }; }, "Hubricon gives each job its number now, from J-100 up."],
    ["a sign-off", (m) => { m.adds[0].signs = { ok: { means: "it may go", roles: ["office"], locks: true } }; }, 'A job can be signed off as "it may go" now, by you and Office.'],
    ["who may remove", (m) => { m.changes[0].may.push("remove"); }, "You and Sales can remove jobs now."], ["the rest of it", (m) => { delete m.changes[0].only; }, "You and Sales can change jobs now."], ["one more", (m) => { m.changes[0].only.push("qty"); }, 'You and Sales can change "how many" of jobs now.'],
    ["somebody else", (m) => { m.changes[0].roles.push("office"); }, "Office can add jobs and change the step of jobs now."], ["nobody", (m) => { m.changes = []; }, "You and Sales can't add jobs or change jobs any more."], ["Today", (m) => { m.today = [{ kind: "job" }]; }, "It puts things on Today now."],
  ]) assert.ok(said(change).includes(says), `${what}: ${JSON.stringify(said(change))}`);
});
test("two versions that keep and read the same say so, and what is said of the code is only that it differs", () => {
  assert.deepEqual(said(() => {}, ONE, { "app.js": "2" }), ["What it reads, keeps and can change is the same. How it looks or works is different."]); assert.deepEqual(said(() => {}), ["Nothing you would see: it reads, keeps and does the same."]);
  assert.deepEqual(said((m) => { m.open_to = []; }, ONE, { "app.js": "2" }).at(-1), "How it looks and works is changed too.");
});
test("a reminder that comes, goes or is worded another way is said, by its rule", () => {
  const LEASE = { id: "lease", name: "Lease", plural: "Leases", means: "one lease", key: "lease", properties: { lease: text("which"), ends: { type: "date", means: "the last day" } }, links: {} }, rule = (before, more = {}) => ({ kind: "lease", before, date: "ends", where: [], to: ["owner"], ...more });
  const none = { ...ONE, adds: [JOB, LEASE] }, one = { ...none, reminders: [rule(60)] };
  assert.deepEqual(said((m) => { m.reminders = [rule(60)]; }, none), ['It reminds people now: 60 days before the "last day" of each lease.']);
  assert.deepEqual(said((m) => { m.reminders = []; }, one), ['It no longer reminds anybody: 60 days before the "last day" of each lease.']);
  assert.deepEqual(said((m) => { m.reminders = [rule(30)]; }, one), ['It reminds people now: 30 days before the "last day" of each lease.', 'It no longer reminds anybody: 60 days before the "last day" of each lease.']);
  assert.deepEqual(said((m) => { m.reminders[0].says = "Call them"; }, one), ['The words with a reminder are different: 60 days before the "last day" of each lease. Its words: “Call them”']);
  assert.deepEqual(said((m) => { m.reminders[0].to = ["warehouse"]; }, { ...none, reminders: [rule(60, { to: ["office"] })] }), ['A reminder is for Warehouse now, and was for Office, unless you chose who hears it: 60 days before the "last day" of each lease.']);
  assert.deepEqual(said((m) => { m.reminders[0].to = ["office", "owner"]; }, { ...none, reminders: [rule(60, { to: ["owner", "office"] })] }), ["Nothing you would see: it reads, keeps and does the same."], "the same people in another order");
  // each carries its own identity, so the one that went is named and not the one that stands where it stood
  const two = { ...none, reminders: [{ ...rule(60), id: "a", says: "Ring the landlord" }, { ...rule(60), id: "b", says: "Ring the agent", where: [{ property: "lease", op: "filled" }] }] };
  assert.deepEqual(said((m) => { m.reminders.shift(); }, two), ['It no longer reminds anybody: 60 days before the "last day" of each lease. Its words: “Ring the landlord”']); assert.deepEqual(said((m) => { m.reminders.reverse(); }, two), ['Nothing you would see: it reads, keeps and does the same.']);
  assert.deepEqual(said((m) => { m.reminders[0].where = [{ property: "lease", op: "filled" }]; }, two).map((x) => x.split(":")[0]), ["A reminder is different"]);
  // two alike but for their words, both new: told apart by them, and what is typed in them can't end the quotes
  assert.deepEqual(said((m) => { m.reminders = [rule(60, { says: "Ring the landlord" }), rule(60, { says: "Ring the ❞agent❞" })]; }, none), ["Ring the landlord", "Ring the 'agent'"].map((x) => `It reminds people now: 60 days before the "last day" of each lease. Its words: “${x}”`));
  assert.deepEqual(said((m) => { m.adds = [JOB]; m.reminders = []; }, one), ["It no longer keeps leases.", 'It no longer reminds anybody: 60 days before the "last day" of each lease.']);
});
test("what stands at a step the version before lacks is counted and said", () => {
  const e = (step, more = {}) => ({ kind: "job", key: step, row: { step }, ...more });
  assert.deepEqual(leftOf({ rows: [e("Cut"), e("Boxed"), e("Boxed"), e("Gone"), e("Lost", { gone: true }), e(null)], to: ONE }), ['2 jobs are at "Boxed", which the version before doesn\'t have. They stay as they are, and may not show until each is given another step.', '1 job is at "Gone", which the version before doesn\'t have. It stays as it is, and may not show until it is given another step.']);
});
test("a reminder's words that name a field are said with what it stands for", () => {
  const LEASE = { id: "lease", name: "Lease", plural: "Leases", means: "one lease", key: "lease", properties: { lease: text("which"), ends: { type: "date", means: "the last day" } }, links: {} }, none = { ...ONE, adds: [JOB, LEASE] };
  const [s] = said((m) => { m.reminders = [{ kind: "lease", before: 60, date: "ends", where: [], to: ["owner"], says: "{lease} is nearly up" }]; }, none); assert.match(s, /is nearly up”$/); assert.doesNotMatch(s, /[{}]/);
});
