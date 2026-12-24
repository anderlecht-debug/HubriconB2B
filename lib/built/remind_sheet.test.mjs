// A sheet an owner brings in, and the reminders over what it holds (lib/built/sheet_door.js with lib/built/remind_run.js): what a sheet of old days
// sends, what goes with a sheet taken back out, a day a later sheet moves, a line that waits for an answer, and money in a column. Everything is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mapShape } from "../ontology.js";
import { memoryStore } from "../agent_store.js";
import { deliverPushes } from "../owner_push.js";
import { localNow } from "../local_time.js";
import { seatOf } from "../access.js";
import { newStore } from "../../scripts/trial/built_stores.mjs";
import { checkedNow, madeDoor } from "./door.js";
import { filesFor } from "./sample.mjs";
import { reminderPushes, reminderWords, remindersToday } from "./remind_run.js";

const ZONE = "America/Chicago", nine = (day, hour = 9) => new Date(`${day}T${String(hour + 6).padStart(2, "0")}:10:00Z`);   // in Chicago, in winter
const text = (means) => ({ type: "text", means }), date = (means) => ({ type: "date", means });
const CONTRACT = { id: "contract", name: "Contract", plural: "Contracts", means: "one contract we signed", key: "contract", sheet: { contract: "Contract", ends: "End date", handled: "Dealt with", rent: "Monthly cost" },
  properties: { contract: text("which contract"), ends: date("its last day"), handled: date("the day it was dealt with"), rent: { type: "number", unit: "$", means: "what it costs us a month" } } };
const BEFORE = { kind: "contract", before: 60, date: "ends", done: "handled" };
const piece = (reminders, more = {}) => ({ name: "Contracts", does: "Keeps contracts.", adds: [CONTRACT], reads: {}, changes: [{ kind: "contract", may: ["add", "edit", "remove"], roles: ["office"] }], open_to: ["office"], reminders, checks: [], ...more });
const SAM = { id: "u-sam", user_id: "au-sam", name: "Sam", email: "sam@invented.example", role: "office", sees_costs: false, sees_prices: true };
const plus = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10), sheet = (rows) => `Contract,End date,Dealt with,Monthly cost\n${rows.map((r) => r.join(",")).join("\n")}\n`;

async function shop(m, { turn = true, hide_money = [], people = [SAM] } = {}) {
  const store = memoryStore({ clients: { one: { setup: { timezone: ZONE }, contact: { email: "owner@invented.example", business: "Made Up Mill" }, people } } }), built = { store: newStore() }, mails = [], map = Object.assign(Object.create(mapShape({})), { things: () => [] });
  const env = { RESEND_API_KEY: "invented", TEST_MODE: "off" }, fetchFn = async (_u, o) => { mails.push(JSON.parse(o.body)); return new Response('{"id":"x"}', { status: 200 }); }, start = nine("2027-01-04", 6);
  const door = (body, at = start, as = null) => madeDoor({ built, clientId: "one", seat: seatOf(as ?? { role: "owner" }), me: { id: as?.id ?? "owner", name: as?.name ?? "Pat" }, business: "Made Up Mill", at, people: async () => people, load: async () => ({ map: Object.assign(Object.create(map), { asOf: null, day: localNow(at, ZONE).date }), setup: { timezone: ZONE }, as() { return this.map; } }), body });
  const good = async (body, at) => { const r = await door(body, at); assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 400)); return r.body; };
  const c = await checkedNow(built.store, "one", null, filesFor(m), map); assert.deepEqual(c.say ?? [], []);
  const v = await built.store.addVersion("one", { piece: null, manifest: c.manifest, files: filesFor(m), at: start.toISOString() }), at_ = { piece: v.piece.id, n: v.version.n }; if (turn) await good({ do: "on", ...at_, hide_money });
  const S = (t) => ({ ...at_, name: "contracts.csv", sheets: [{ name: "", text: t }] });
  return { good, door, mails, v: at_, map, store: built.store,
    look: async (t, more = {}, at) => (await good({ do: "sheet", ...S(t), ...more }, at)).look,
    async keep(t, more = {}, at) { const l = (await good({ do: "sheet", ...S(t), ...more }, at)).look; return good({ do: "sheet_keep", ...S(t), ...more, seal: l.seal }, at); },
    write: async (now) => { const r = await reminderPushes({ store, built, now }); assert.deepEqual(r.failed, []); return r.told; }, send: (now) => deliverPushes({ store, env, now, fetchFn, reminder: (event) => reminderWords({ store, built, event, now }) }),
    async day(d) { const had = mails.length; await this.write(nine(d)); await this.send(nine(d)); return mails.slice(had); },
    today: async (d, as = null) => (await remindersToday({ built, clientId: "one", setup: { timezone: ZONE }, now: nine(d), people, who: { id: as?.id ?? "owner", seat: seatOf(as ?? { role: "owner" }) } })).today[0] ?? { rows: [], notes: [], n: 0 } };
}
const names = (t) => t.rows.map((r) => r.title.replace(/^“|”$/g, ""));

test("four hundred contracts brought in with old dates send nothing for the old ones: one alert for what is still ahead, and one line for the rest", async () => {
  const old = Array.from({ length: 390 }, (_, i) => [`Old ${i}`, plus("2019-01-01", i * 7), "", 100]), ahead = Array.from({ length: 10 }, (_, i) => [`Live ${i}`, plus("2027-01-20", i), "", 100]);
  const s = await shop(piece([{ ...BEFORE, to: ["owner", "office"] }, { kind: "contract", after: 30, date: "ends" }])); assert.equal((await s.keep(sheet([...old, ...ahead]))).said, "contracts.csv: 400 contracts added.");
  const got = await s.day("2027-01-05"); assert.deepEqual(got.map((m) => [m.to[0], m.subject.split(":")[0]]).sort(), [["owner@invented.example", "10 reminders from “Contracts”"], ["sam@invented.example", "10 reminders from “Contracts”"]]);
  for (const m of got) { assert.doesNotMatch(m.text, /Old \d/); assert.ok(m.text.length < 1500, `${m.text.length} characters`); }
  const t = await s.today("2027-01-05"); assert.equal(t.n, 10); assert.ok(t.notes.some((x) => /^The day has passed on 390 contracts, and no reminder went out for them: “Old 0”, “Old 1”, “Old 2” and 387 more\.$/.test(x)), t.notes.join("|"));
  assert.deepEqual(await s.day("2027-01-06"), [], "and nothing again the next morning");
});
test("where old days do call for a reminder, how many is said before the sheet is kept, and it is one alert with a few names whatever the number", async () => {
  const s = await shop(piece([{ kind: "contract", after: 30, date: "ends", done: "handled" }, { kind: "contract", over: 5, count: true }])), rows = Array.from({ length: 400 }, (_, i) => [`Old ${i}`, plus("2019-01-01", i * 7), i < 100 ? "2027-01-02" : "", 100]), note = (l) => l.notes.filter((x) => /remind/i.test(x));
  assert.deepEqual(note(await s.look(sheet(rows))), ["Your reminders would name 300 of these on Mon Jan 4, all in one alert. A line with its \"dealt with\" filled in isn't said."]);
  await s.keep(sheet(rows)); const [m, ...more] = await s.day("2027-01-05"); assert.deepEqual(more, []); assert.match(m.subject, /^301 reminders /); assert.ok(m.text.length < 1500); assert.equal((await s.today("2027-01-05")).n, 301);
  assert.deepEqual(note(await s.look(sheet(rows), {}, nine("2027-01-06"))), [], "said already, so nothing more is on its way"); assert.deepEqual(note(await s.look(sheet([["Next", "2027-09-01", "", 100]]))), []);
  // only the lines of this sheet are counted, and one that was said and has only its rent changed isn't on its way again
  const y = await shop(piece([BEFORE])); await y.good({ do: "save", ...y.v, ops: [{ do: "add", kind: "contract", values: { contract: "Yard", ends: "2027-02-10" } }] }); const two = [["Dock 4", "2027-02-01", "", 100], ["Shed", "2027-02-02", "", 100]]; assert.match(note(await y.look(sheet(two))).join(), /would name 2 of these/); await y.keep(sheet(two)); await y.day("2027-01-05");
  const dearer = await y.look(sheet(two.map((r) => [...r.slice(0, 3), 105])), {}, nine("2027-01-05", 10)); assert.equal(dearer.change.length, 2); assert.deepEqual(note(dearer), []);
  // a colleague's look says nothing of it: who hears what is the owner's to know
  const t = await shop(piece([BEFORE])), look = await t.door({ do: "sheet", ...t.v, name: "x.csv", sheets: [{ name: "", text: sheet([["Dock 4", "2027-02-01", "", 100]]) }] }, undefined, SAM); assert.equal(look.status, 200); assert.deepEqual(note(look.body.look), []); assert.deepEqual(note(await t.look(sheet([["Dock 4", "2027-02-01", "", 100]]))), ["Your reminders would name 1 of these on Mon Jan 4. A line with its \"dealt with\" filled in isn't said."]);
  // in a draft it is said of the day it goes on
  const d = await shop(piece([BEFORE]), { turn: false }); assert.match(note(await d.look(sheet([["Dock 4", "2027-02-01", "", 100]]))).join(), /^Once this is on, your reminders would name 1 of these the next morning\./);
});
test("brought into a draft, a sheet reminds nobody", async () => {
  const s = await shop(piece([BEFORE]), { turn: false }); await s.keep(sheet([["Dock 4", "2027-02-01", "", 100]])); assert.deepEqual(await s.day("2027-01-05"), []); assert.deepEqual((await s.today("2027-01-05")).rows, []);
  // nor beside a version that is on
  const o = await shop(piece([BEFORE])), next = await o.store.addVersion("one", { piece: o.v.piece, was: null, manifest: (await o.store.version("one", o.v.piece, 1)).manifest, files: filesFor(piece([BEFORE])), at: nine("2027-01-04", 7).toISOString() }); o.v.n = next.version.n; await o.keep(sheet([["Dock 4", "2027-02-01", "", 100]])); assert.deepEqual(await o.day("2027-01-05"), []);
});
test("a sheet taken back out takes its reminders with it, also one written and not yet sent; what was entered by hand stays", async () => {
  const s = await shop(piece([BEFORE])); await s.good({ do: "save", ...s.v, ops: [{ do: "add", kind: "contract", values: { contract: "Yard", ends: "2027-02-10" } }] });
  const { save } = await s.keep(sheet([["Dock 4", "2027-02-01", "", 100], ["Shed", "2027-02-02", "", 100]])); assert.equal((await s.today("2027-01-05")).n, 3);
  assert.equal(await s.write(nine("2027-01-05")), 1); await s.good({ do: "sheet_out", ...s.v, save }); await s.send(nine("2027-01-05")); assert.equal(s.mails.length, 1); assert.match(s.mails[0].subject, /^1 reminder /); assert.doesNotMatch(s.mails[0].text, /Dock 4|Shed/);
  assert.deepEqual(names(await s.today("2027-01-06")), ["Yard"]);
  // all of it gone before it is sent: nothing goes
  const x = await shop(piece([BEFORE])), k = await x.keep(sheet([["Dock 4", "2027-02-01", "", 100]])); await x.write(nine("2027-01-05")); await x.good({ do: "sheet_out", ...x.v, save: k.save }); await x.send(nine("2027-01-05")); assert.deepEqual(x.mails, []);
  // and the same sheet brought in again is reminded of again
  await x.keep(sheet([["Dock 4", "2027-02-01", "", 100]]), {}, nine("2027-01-05", 10)); assert.equal((await x.day("2027-01-06")).length, 1);
});
test("a later sheet that moves a day moves the reminder, and one that says it was dealt with ends it", async () => {
  const s = await shop(piece([BEFORE])); await s.keep(sheet([["Dock 4", "2027-02-01", "", 100], ["Shed", "2027-02-02", "", 100]])); assert.match((await s.day("2027-01-05"))[0].subject, /^2 reminders /);
  await s.keep(sheet([["Dock 4", "2027-06-01", "", 100], ["Shed", "2027-02-02", "1/5/2027", 100]]), { change: true }, nine("2027-01-05", 10)); assert.deepEqual((await s.today("2027-01-06")).rows, []); assert.deepEqual(await s.day("2027-01-06"), []); assert.deepEqual(await s.day("2027-04-01"), []);
  const [m] = await s.day("2027-04-02"); assert.match(m.text, /Dock 4”: “end date” Tue Jun 1, in 60 days/); assert.deepEqual(names(await s.today("2027-04-02")), ["Dock 4"]);
});
test("a line held back by a question adds no reminder and moves none until it is answered", async () => {
  const LET = { id: "let", name: "Let", plural: "Lets", means: "one place we rent", properties: { let: text("which of them"), who: text("who we rent from"), what: text("what it is"), ends: date("its last day") }, sheet: { who: "Landlord", what: "Place", ends: "Ends" } };
  const s = await shop({ ...piece([{ kind: "let", before: 60, date: "ends" }]), adds: [LET], changes: [{ kind: "let", may: ["add", "edit", "remove"], roles: [] }] }), of = (rows) => `Landlord,Place,Ends\n${rows.map((r) => r.join(",")).join("\n")}\n`;
  await s.keep(of([["Alder", "Dock", "2027-02-01"], ["Birch", "Yard", "2027-08-01"]])); assert.deepEqual(names(await s.today("2027-01-05")), ["Let 1"]);
  const later = of([["Alder", "Dock", "2027-02-01"], ["Birch", "Yard", "2027-02-10"], ["Cedar", "Shed", "2027-02-11"]]), l = await s.look(later); assert.deepEqual(l.ask.map((a) => a.row.who), ["Birch"]); assert.deepEqual(l.add.map((a) => a.row.who), ["Cedar"]);
  await s.keep(later); assert.deepEqual(names(await s.today("2027-01-05")), ["Let 1", "Let 3"], "the one asked about is neither moved nor added"); assert.match((await s.day("2027-01-05"))[0].subject, /^2 reminders/);
  await s.keep(later, { pairs: { [l.ask[0].line]: l.ask[0].was[0].key } }, nine("2027-01-05", 10)); const [m] = await s.day("2027-01-06"); assert.match(m.subject, /^1 reminder /); assert.match(m.text, /“Let 2”: “ends” Wed Feb 10/);
});
test("a cost that came in with a sheet, named by a reminder, reaches nobody it is kept from, in the alert, on Today or by a vaguer line", async () => {
  const says = piece([{ ...BEFORE, says: "It costs {rent} a month", to: ["owner", "office"] }, { kind: "contract", over: 150, sum: "rent", to: ["owner", "office"] }]), s = await shop(says, { hide_money: ["office"] }); await s.keep(sheet([["Dock 4", "2027-02-01", "", 100], ["Shed", "2027-02-02", "", 110]]));
  const got = await s.day("2027-01-05"); assert.deepEqual(got.map((m) => m.to[0]), ["owner@invented.example"]); assert.match(got[0].text, /It costs \$100 a month/); assert.match(got[0].text, /\$210/); assert.deepEqual((await s.today("2027-01-05", SAM)).rows, []);
  // the owner lets the office see it: still not Sam, who may not see costs, and all of it to somebody who may see both
  const one = { ...says, reminders: [says.reminders[0]] }, o = await shop(one); await o.keep(sheet([["Dock 4", "2027-02-01", "", 100]])); assert.deepEqual((await o.day("2027-01-05")).map((m) => m.to[0]), ["owner@invented.example"]); assert.deepEqual((await o.today("2027-01-05", SAM)).rows, []);
  const JO = { ...SAM, sees_costs: true }, z = await shop(one, { people: [JO] }); await z.keep(sheet([["Dock 4", "2027-02-01", "", 100]])); assert.match((await z.day("2027-01-05")).find((m) => m.to[0] === "sam@invented.example").text, /It costs \$100 a month/);
});
