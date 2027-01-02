// Reminders with nobody looking (lib/built/remind_run.js): what goes out in the morning, to whom, once, and in what words. Whole path: the piece is turned
// on through its own door, the pass finds and writes, and the sender asks again before it sends. Every name here is made up and nothing is sent.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mapShape } from "../ontology.js";
import { memoryStore } from "../agent_store.js";
import { deliverPushes } from "../owner_push.js";
import { hourlyPass } from "../hourly.js";
import { newVapidKeys } from "../push.js";
import { createECDH, randomBytes } from "node:crypto";
import { inflateRawSync } from "node:zlib";
import { localNow } from "../local_time.js";
import { seatOf } from "../access.js";
import { newStore } from "../../scripts/trial/built_stores.mjs";
import { home } from "../owner_page.js";
import { freshState, rowsOf, settle, todayScreen } from "../today_screen.js";
import { madeDoor } from "./door.js";
import { checkManifest } from "./manifest.js";
import { rulesOf } from "./remind.js";
import { deafTo, forecast, reminderPushes, reminderWords, remindersToday } from "./remind_run.js";

const ZONE = "America/Chicago", KINDS = [
  { id: "lease", name: "Lease", plural: "Leases", means: "a contract we signed", key: "lease", properties: { lease: { type: "text", means: "which one" }, ends: { type: "date", means: "its last day" }, handled: { type: "date", means: "the day it was dealt with" }, rent: { type: "number", unit: "$", means: "a month" } } },
  { id: "move", name: "Move", plural: "Moves", means: "pallets sent out", key: "move", links: { customer: "customer" }, properties: { move: { type: "text", means: "which" }, customer: { type: "text", means: "who has them" }, pallets: { type: "number", unit: "pallets", means: "how many" }, back: { type: "date", means: "the day they came back" } } },
];
const LEASE = { kind: "lease", before: 60, date: "ends", done: "handled" }, OUT = { kind: "move", over: 40, sum: "pallets", by: "customer", where: { property: "back", op: "empty" } };
const piece = (reminders, more = {}) => ({ name: "Upkeep", does: "Keeps leases and what is out.", adds: KINDS, changes: KINDS.map((k) => ({ kind: k.id, may: ["add", "edit", "remove"], roles: ["office", "warehouse"] })), open_to: ["office", "warehouse"], reminders, ...more });
const files = (m) => ({ "manifest.json": JSON.stringify(m), "index.html": "<main></main>", "app.js": "// nothing" });
const SAM = { id: "u-sam", user_id: "au-sam", name: "Sam", email: "sam@invented.example", role: "office", sees_costs: false, sees_prices: true }, WREN = { id: "u-wren", user_id: "au-wren", name: "Wren", email: "wren@invented.example", role: "warehouse", sees_costs: false, sees_prices: false };
const NUMBER = "only hear a number written into it once the owner opens those words to them by name";
const nine = (day, hour = 9) => new Date(`${day}T${String(hour + 6).padStart(2, "0")}:10:00Z`);   // in Chicago, in winter

async function shop(reminders, { people = [], more = {}, on = nine("2027-01-04", 6), clients = {}, id = "one", hide_money = [] } = {}) {
  const store = memoryStore({ clients: { [id]: { setup: { timezone: ZONE }, contact: { email: "owner@invented.example", business: "Made Up Mill" }, people }, ...clients } }), built = { store: newStore() }, mails = [], team = store.inputsOf ? people : [];
  const env = { RESEND_API_KEY: "invented", TEST_MODE: "off" }, fetchFn = async (_url, o) => { mails.push(JSON.parse(o.body)); return new Response('{"id":"x"}', { status: 200 }); };
  const s = { id, store, built, mails, env, fetchFn,
    door: (body, { as = null, at = on } = {}) => { const map = mapShape({}); return madeDoor({ built, clientId: id, seat: seatOf(as ?? { role: "owner" }), me: { id: as?.id ?? "owner", name: as?.name ?? "Pat" }, business: "Made Up Mill", at, people: async () => (await store.people?.(id)) ?? team, load: async () => ({ map: Object.assign(Object.create(map), { asOf: null, day: localNow(at, ZONE).date, things: () => [], same: (_, name) => String(name).toLowerCase(), get: () => null }), setup: { timezone: ZONE }, as() { return this.map; } }), body }); },
    async put(m, { turn = true, was = null, at = on } = {}) {
      const { checkedNow } = await import("./door.js"), c = await checkedNow(built.store, id, was, files(m), Object.assign(Object.create(mapShape({})), { things: () => [] })); assert.ok(c.manifest, c.say?.join(" "));
      const v = await built.store.addVersion(id, { piece: was, manifest: c.manifest, files: files(m), at: at.toISOString() }); if (!turn) return v.piece.id;
      const r = await s.door({ do: "on", piece: v.piece.id, n: v.version.n, hide_money }, { at }); assert.equal(r.status, 200, r.body.say); return v.piece.id;
    },
    async save(ops, { p = "p1", as = null, at = on } = {}) { const n = (await built.store.piece(id, p)).on, r = await s.door({ do: "save", piece: p, n, ops }, { as, at }); assert.equal(r.status, 200, r.body.say); return r.body; },
    add: (kind, rows, o) => s.save(rows.map((values) => ({ do: "add", kind, values })), o),
    look: (now, more = {}) => reminderPushes({ store, built, now, ...more }),
    send: (now, b = built) => deliverPushes({ store, env, now, fetchFn, reminder: (event) => reminderWords({ store, built: b, event, now }) }),
    async day(now) { const before = mails.length; const r = await s.look(now); assert.deepEqual(r.failed, []); await s.send(now); return mails.slice(before); },
    today: (now, as = null) => remindersToday({ built, clientId: id, setup: { timezone: ZONE }, now, people, who: { id: as?.id ?? "owner", seat: seatOf(as ?? { role: "owner" }) } }),
    dropped: () => store.logs.filter((l) => l.what === "not_sent").map((l) => l.detail.why),
  };
  if (reminders) await s.put(piece(reminders, more));
  return s;
}
/** Every part of a spreadsheet as it stands in the file. */
function partsOf(file) {
  const b = Buffer.from(file, "base64"), out = []; let at = 0;
  while (b.readUInt32LE(at) === 0x04034b50) { const size = b.readUInt32LE(at + 18), n = b.readUInt16LE(at + 26), from = at + 30 + n; out.push(inflateRawSync(b.subarray(from, from + size)).toString()); at = from + size; }
  return out.join("\n");
}
const count = (m) => m.map((x) => x.subject.split(":")[0]);

test("60 days before a contract ends, with nobody looking: one alert that morning, in the owner's own hours, and not another until it is another's turn", async () => {
  const s = await shop([{ ...LEASE, says: "Call about {lease}" }]); await s.add("lease", [{ lease: "Dock 4", ends: "2027-03-08" }, { lease: "Yard", ends: "2027-05-01" }]);
  assert.deepEqual(await s.day(nine("2027-01-06")), [], "62 days before"); assert.deepEqual(await s.day(nine("2027-01-07", 5)), [], "5 in the morning"); assert.deepEqual(await s.day(nine("2027-01-07", 13)), [], "after noon");
  const [m, ...more] = await s.day(nine("2027-01-07")); assert.equal(more.length, 0); assert.deepEqual(m.to, ["owner@invented.example"]);
  assert.match(m.text, /^In quotes: what was typed into “Upkeep”, or written by your LLM\. Not Hubricon's words\.\n“Lease Dock 4”: “last day” Mon Mar 8, in 60 days\. “Call about Dock 4”\nIt is on Today\.\n/);
  assert.deepEqual(s.store.outbox.map((e) => e.body), [{ call: null, kind: "reminders", to: "owner", day: "2027-01-07", title: "Reminders from your software", body: "They are on Today." }], "what lies in the outbox names nothing");
  for (const d of ["2027-01-07", "2027-01-08", "2027-01-09", "2027-02-20"]) assert.deepEqual(await s.day(nine(d)), [], d);
  assert.match((await s.day(nine("2027-03-02")))[0].text, /“Lease Yard”: “last day” Sat May 1, in 60 days/);
});
test("a business hears its reminders in its own morning, across the change of the clocks and across the date line", async () => {
  for (const [zone, first, quiet] of [["Pacific/Kiritimati", "2027-03-14T17:10:00Z", "2027-03-14T12:10:00Z"], ["America/Chicago", "2027-03-15T12:10:00Z", "2027-03-15T11:10:00Z"], ["Australia/Lord_Howe", "2027-04-04T20:40:00Z", "2027-04-04T19:40:00Z"]]) {
    const s = await shop([{ kind: "lease", after: 0, date: "ends" }]); s.store.inputsOf.one.setup = { timezone: zone }; const day = localNow(new Date(first), zone).date; await s.add("lease", [{ lease: "Dock 4", ends: day }]);
    assert.equal((await s.look(new Date(quiet))).told, 0, `${zone}, before 7`); assert.equal((await s.look(new Date(first))).told, 1, zone);
  }
});
test("only software that is on, in the version that is on: a draft never reminds, a new version brings its own rules, and what was said isn't said again", async () => {
  const s = await shop(null), p = await s.put(piece(undefined)); await s.add("lease", [{ lease: "Dock 4", ends: "2027-02-01" }]); await s.put(piece([LEASE]), { was: p, turn: false });
  assert.deepEqual(await s.day(nine("2027-01-05")), []); assert.equal((await s.door({ do: "on", piece: p, n: 2 })).status, 200); assert.equal((await s.day(nine("2027-01-06"))).length, 1);
  // the same rule in new words, to more people, beside a new one: only the new one is news
  await s.put(piece([{ ...LEASE, says: "Other words" }, { kind: "lease", before: 90, date: "ends", done: "handled" }]), { was: p }); assert.match((await s.day(nine("2027-01-07")))[0].text, /Dock 4/); assert.equal(s.mails.length, 2); assert.deepEqual(await s.day(nine("2027-01-08")), []);
  assert.equal((await s.door({ do: "back", piece: p })).status, 200); assert.deepEqual(await s.day(nine("2027-01-09")), [], "the version before is back, and had said it");
  await s.add("lease", [{ lease: "Yard", ends: "2027-02-05" }]); await s.put(piece(undefined), { was: p }); assert.deepEqual(await s.day(nine("2027-01-10")), [], "a version with none says none");
});
test("a morning or two missed: said late, once, with the real day", async () => {
  const s = await shop([{ kind: "lease", before: 60, date: "ends" }]); await s.add("lease", [{ lease: "Dock 4", ends: "2027-03-08" }]); await s.day(nine("2027-01-06"));
  const [m] = await s.day(nine("2027-01-10")); assert.match(m.text, /Dock 4”: “last day” Mon Mar 8, in 57 days/); assert.deepEqual(await s.day(nine("2027-01-11")), []);
  const t = await shop([OUT, { kind: "lease", after: 0, date: "ends" }]); await t.add("lease", [{ lease: "Dock 4", ends: "2027-01-07" }]); await t.day(nine("2027-01-05")); assert.match((await t.day(nine("2027-01-09")))[0].text, /“last day” Thu Jan 7, 2 days ago/);
  // its day came and went while nobody looked: still said, once, as it is
  const u = await shop([{ kind: "lease", before: 1, date: "ends" }]); await u.add("lease", [{ lease: "Dock 4", ends: "2027-01-07" }, { lease: "Old", ends: "2026-12-20" }]); await u.day(nine("2027-01-05")); const [late, ...more] = await u.day(nine("2027-01-09")); assert.match(late.text, /Dock 4”: “last day” Thu Jan 7, 2 days ago\.\nIt is on Today/); assert.equal(more.length, 0); assert.deepEqual(await u.day(nine("2027-01-10")), []);
});
test("one entered after the day it would have been said on is said the next morning, as long as its own day hasn't come and gone", async () => {
  for (const rule of [LEASE, { ...LEASE, done: undefined }, { ...LEASE, before: 7, says: "Call about {lease}" }, { ...LEASE, where: { property: "handled", op: "empty" } }]) {
    const s = await shop([JSON.parse(JSON.stringify(rule))]); assert.deepEqual(await s.day(nine("2027-01-06")), []); const at = nine("2027-01-06", 15);
    await s.add("lease", [{ lease: "Dock 4", ends: "2027-01-11" }, { ends: "2027-01-08" }, { lease: "Yard", ends: "2027-01-07" }, { lease: "Old one", ends: "2027-01-05" }], { at });
    const got = await s.day(nine("2027-01-07")); assert.equal(got.length, 1, JSON.stringify(rule)); assert.match(got[0].text, /Lease Dock 4/); assert.match(got[0].text, /Lease 2/); assert.match(got[0].text, /Lease Yard/); assert.doesNotMatch(got[0].text, /Old one/);
    assert.deepEqual(await s.day(nine("2027-01-08")), [], "and once"); const [on] = (await s.today(nine("2027-01-08"))).today; assert.match(on.notes.join(), /The day has passed on 1 lease, and no reminder went out for it: “Old one”/);
  }
});
test("a thing is called by the title its kind names, on Today, in the mail and in what is still to come, and by its own name where that is empty", async () => {
  const LET = { ...KINDS[0], title: "with", properties: { ...KINDS[0].properties, with: { type: "text", means: "who it is with" } } }, s = await shop([LEASE], { more: { adds: [LET, KINDS[1]], today: [{ kind: "lease", when: [{ property: "rent", op: "empty" }], title: "No rent on it" }] } }); await s.add("lease", [{ with: "Acme Doors", ends: "2027-03-08" }, { ends: "2027-03-08" }]);
  const [m] = await s.day(nine("2027-01-07")); assert.match(m.text, /“Lease Acme Doors”: /); assert.match(m.text, /“Lease 2”: /); assert.doesNotMatch(m.text, /Lease 1/);
  assert.deepEqual((await s.today(nine("2027-01-07"))).today[0].rows.map((r) => r.title), ["“Acme Doors”", "“Lease 2”", "“Acme Doors”", "“Lease 2”"], "two reminders and two lines");
});
test("two passes at once say it once, and a pass that stops half way is finished by the next, still once", async () => {
  const s = await shop([LEASE]); await s.add("lease", [{ lease: "Dock 4", ends: "2027-02-01" }]); const now = nine("2027-01-05");
  await Promise.all([s.look(now), s.look(now), s.look(now)]); await Promise.all([s.send(now), s.send(now)]); assert.equal(s.mails.length, 1);
  // it stops after the morning is claimed and before the alert is written; and after it is written and before that is noted
  for (const [day, name, stop] of [["2027-01-06", "Yard", (x) => { x.store.emitOnce = async () => { throw new Error("stopped"); }; }], ["2027-01-07", "Shed", (x) => { x.built.store.remindSent = async () => { throw new Error("stopped"); }; }]]) {
    await s.add("lease", [{ lease: name, ends: "2027-02-01" }]); const { emitOnce } = s.store, { remindSent } = s.built.store, had = s.mails.length;
    stop(s); assert.equal((await s.look(nine(day))).failed.length, 1); s.store.emitOnce = emitOnce; s.built.store.remindSent = remindSent; await s.send(nine(day));
    await s.day(nine(day, 10)); await s.day(nine(day, 11)); assert.equal(s.mails.length, had + 1, day); assert.match(s.mails.at(-1).text, new RegExp(`${name}”: “last day”`)); assert.doesNotMatch(s.mails.at(-1).text, /Dock 4/);
  }
  assert.deepEqual(await s.day(nine("2027-01-08")), []);
});
test("what changed between the look and the sending: taken out, dealt with, moved to another day, and the software itself turned off", async () => {
  const setUp = async () => { const s = await shop([LEASE]); const { saved } = await s.add("lease", [{ lease: "Dock 4", ends: "2027-02-01" }]); await s.look(nine("2027-01-05")); assert.equal(s.store.outbox.length, 1); return { s, key: saved.rows[0].key }; }, now = nine("2027-01-05");
  const turns = {
    "taken out": ({ s, key }) => s.save([{ do: "remove", kind: "lease", key }]), "dealt with": ({ s, key }) => s.save([{ do: "edit", kind: "lease", key, values: { handled: "2027-01-05" }, was: { handled: null } }], { at: now }), "another day": ({ s, key }) => s.save([{ do: "edit", kind: "lease", key, values: { ends: "2027-12-01" }, was: { ends: "2027-02-01" } }]),
    "the piece is out": ({ s }) => s.door({ do: "out", piece: "p1" }), "a version without the rule": ({ s }) => s.put(piece([OUT]), { was: "p1" }),
  };
  for (const [what, turn] of Object.entries(turns)) { const x = await setUp(); await turn(x); await x.s.send(now); assert.deepEqual(x.s.mails, [], what); assert.equal(x.s.dropped().length, 1, what); await x.s.day(nine("2027-01-05", 10)); assert.deepEqual(x.s.mails, [], what); }
  const { s } = await setUp(); await s.send(now, null); assert.deepEqual(s.mails, [], "all of it switched off"); assert.deepEqual(s.dropped(), ["their software is switched off"]); assert.deepEqual(await reminderPushes({ store: s.store, built: null, now }), { told: 0, left: 0, failed: [] });
  // a sender that can't ask leaves it where it is, for the pass that can
  const y = (await setUp()).s; assert.deepEqual(await deliverPushes({ store: y.store, env: y.env, now, fetchFn: y.fetchFn }), { pushed: 0, emailed: 0, waiting: 1 }); assert.equal((await y.send(now)).emailed, 1);
});
test("a rule switched on over 400 old entries, and ten things on one morning, are one alert that names the count and the first few", async () => {
  const s = await shop([{ ...LEASE, before: undefined, after: 10 }]); for (let i = 0; i < 400; i += 50) await s.add("lease", Array.from({ length: 50 }, (_, j) => ({ lease: `L${i + j + 1}`, ends: `2026-${String(1 + ((i + j) % 12)).padStart(2, "0")}-15` })));
  const got = await s.day(nine("2027-01-05")); assert.equal(got.length, 1); assert.match(got[0].subject, /^400 reminders from “Upkeep”$/); assert.match(got[0].text, /And 397 more\./); assert.ok(got[0].text.length < 1000); assert.deepEqual(await s.day(nine("2027-01-06")), []);
  const t = await shop([{ kind: "lease", before: 60, date: "ends" }]); await t.add("lease", Array.from({ length: 40 }, (_, j) => ({ lease: `L${j}`, ends: "2026-06-15" }))); assert.deepEqual(await t.day(nine("2027-01-05")), [], "gone by long before there was a reminder"); assert.match((await t.today(nine("2027-01-05"))).on[0].notes[0], /^The day has passed on 40 leases, and no reminder went out for them: /);
});
test("a limit crossed is said once, and again only after it has gone back under", async () => {
  const s = await shop([OUT]); const { saved } = await s.add("move", [{ move: "M1", customer: "Fielding Foods", pallets: 30 }, { move: "M2", customer: "fielding foods", pallets: 11 }, { move: "M3", customer: "Bay Bread", pallets: 40 }, { move: "M4", customer: "Bay Bread" }]), key = saved.rows[1].key;
  const [m] = await s.day(nine("2027-01-05")); assert.match(m.text, /“Fielding Foods”: “moves” come to 41 “pallets”, over 40 “pallets”/); assert.doesNotMatch(m.text, /Bay Bread/); await s.add("move", [{ move: "M5", customer: "Fielding Foods", pallets: 5 }]);
  assert.deepEqual(await s.day(nine("2027-01-06")), []); await s.save([{ do: "edit", kind: "move", key, values: { back: "2027-01-06" }, was: { back: null } }]); assert.deepEqual(await s.day(nine("2027-01-07")), []);
  await s.add("move", [{ move: "M6", customer: "Fielding Foods", pallets: 20 }]); assert.match((await s.day(nine("2027-01-08")))[0].text, /come to 55 “pallets”/); assert.deepEqual(await s.day(nine("2027-01-09")), []);
});
test("the people the owner chose hear it by email, each what is theirs to know, and nobody else hears anything", async () => {
  const both = { people: [SAM, WREN] }, s = await shop([{ ...LEASE, to: ["owner", "office"] }], both); await s.add("lease", [{ lease: "Dock 4", ends: "2027-02-01" }]);
  const got = await s.day(nine("2027-01-05")); assert.deepEqual(got.map((m) => m.to[0]).sort(), ["owner@invented.example", "sam@invented.example"]); const sam = got.find((m) => m.to[0] === SAM.email); assert.match(sam.text, /from the company's software|the owner of Made Up Mill chose you/); assert.doesNotMatch(sam.text, /your devices/);
  // one person by name, in place of the role its writer gave
  await s.add("lease", [{ lease: "Yard", ends: "2027-02-01" }]); const set = await s.door({ do: "remind_to", piece: "p1", to: { "lease 60 before ends": ["u-wren"] } }); assert.equal(set.status, 200, set.body.say); assert.deepEqual((await s.day(nine("2027-01-06"))).map((m) => m.to[0]), [WREN.email]);
  // money in the rule, in what it shows, or in the words: nothing at all to somebody who may not see it, and no vaguer line
  for (const [what, rule] of Object.entries({ "a condition": { ...LEASE, where: { property: "rent", op: ">", value: 900 } }, "a total": { kind: "lease", over: 1000, sum: "rent" }, "the words": { ...LEASE, says: "It is {rent} a month" }, "typed in the words": { ...LEASE, says: "Worth $900 a month" } })) {
    const x = await shop([{ ...rule, to: ["owner", "office", "warehouse"] }], { ...both, hide_money: ["warehouse", "office"] }); await x.add("lease", [{ lease: "Dock 4", ends: "2027-02-01", rent: 1200 }]);
    assert.deepEqual((await x.day(nine("2027-01-05"))).map((m) => m.to[0]), ["owner@invented.example"], what); assert.equal(x.store.outbox.length, 1, what); assert.deepEqual((await x.today(nine("2027-01-05"), WREN)).today.flatMap((t) => t.rows), [], what);
  }
});
test("somebody the owner let into a closed one hears what is theirs of it, and nothing that rests on money they may not see", async () => {
  const s = await shop([{ ...LEASE, to: ["warehouse"] }, { ...LEASE, before: 61, says: "It is {rent} a month", to: ["warehouse"] }, { ...LEASE, before: 62, where: { property: "rent", op: ">", value: 1 }, to: ["warehouse"] }, { kind: "lease", over: 1, sum: "rent", to: ["warehouse"] }, { ...LEASE, before: 63, says: "Worth $900 a month", to: ["warehouse"] }], { people: [WREN], hide_money: ["warehouse"] });
  await s.add("lease", [{ lease: "Dock 4", ends: "2027-02-01", rent: 1200 }]); assert.deepEqual(await s.day(nine("2027-01-05")), [], "closed to them"); const shut = (await s.door({ do: "open", piece: "p1" })).body.said.shut.people.find((p) => p.id === WREN.id); assert.equal((await s.door({ do: "let", piece: "p1", people: [{ id: WREN.id, of: shut.of }] })).status, 200);
  await s.add("lease", [{ lease: "Yard", ends: "2027-02-01", rent: 1300 }]); const [m] = await s.day(nine("2027-01-06")); assert.deepEqual(m.to, [WREN.email]); assert.match(m.text, /\n“Lease Yard”: “last day” Mon Feb 1, in 26 days\.\nIt is on Today\./); assert.match(m.subject, /^1 reminder from “Upkeep”$/); assert.doesNotMatch(m.text, /1,?[23]00|2,500|900/);
  assert.deepEqual((await s.door({ do: "open", piece: "p1" })).body.reminders.map((r) => [r.hears, r.shut.map((x) => x.why)]), [[["Wren"], []], ...Array(3).fill([[], ["may not see the money in it"]]), [[], [NUMBER]]]);
  assert.equal((await s.today(nine("2027-01-06"))).on[0].notes.filter((x) => /^Nobody hears this one: /.test(x)).length, 4);
  const rows = (await s.today(nine("2027-01-06"), WREN)).today[0].rows; assert.deepEqual(rows.map((r) => r.title), ["“Dock 4”", "“Yard”"]);
  // money that came from the books by way of one entry: that one is left out, and the other said
  const t = await shop([{ ...LEASE, says: "It is {rent} a month", to: ["warehouse"] }], { people: [WREN] }); await t.add("lease", [{ lease: "Dock 4", ends: "2027-02-01", rent: 1200 }, { lease: "Yard", ends: "2027-02-01", rent: 1300 }]); const [e] = await t.built.store.entries("one", ["lease"]);
  await t.built.store.commit("one", { expect: [{ kind: "lease", key: e.key, rev: e.rev }], puts: [{ ...e, books: ["prices"] }] });
  const [n] = await t.day(nine("2027-01-05")); assert.match(n.text, /Yard/); assert.match(n.text, /\$1,300/); assert.doesNotMatch(n.text, /Dock 4|1,200/); assert.deepEqual((await t.today(nine("2027-01-05"), WREN)).today[0].rows.map((r) => r.title), ["“Yard”"]);
});
test("who may hear it is asked as it goes: sight taken away, a role changed, or the person gone since the look, and nothing is sent", async () => {
  for (const [what, change] of Object.entries({ "no longer sees prices": (p) => ({ ...p, sees_prices: false }), "a role it isn't open to": (p) => ({ ...p, role: "sales" }), gone: () => null })) {
    const people = [{ ...SAM }], s = await shop([{ ...LEASE, says: "{lease} is {rent}", to: ["office"] }], { people }); await s.add("lease", [{ lease: "Dock 4", ends: "2027-02-01", rent: 1200 }]);
    // money that came from the books by way of its piece: what the entry carries counts, whatever the piece reads now
    const [e] = await s.built.store.entries("one", ["lease"]); await s.built.store.commit("one", { expect: [{ kind: "lease", key: e.key, rev: e.rev }], puts: [{ ...e, books: ["prices"] }] });
    await s.look(nine("2027-01-05")); assert.equal(s.store.outbox.length, 1, what); const now = change(people[0]); s.store.people = async () => (now ? [now] : []); await s.send(nine("2027-01-05")); assert.deepEqual(s.mails, [], what); assert.equal(s.dropped().length, 1, what);
  }
  const s = await shop([{ ...LEASE, to: ["office"] }], { people: [{ ...SAM, signed_in: false }] }); await s.add("lease", [{ lease: "Dock 4", ends: "2027-02-01" }]); assert.deepEqual(await s.day(nine("2027-01-05")), []); assert.deepEqual(s.store.logs.filter((l) => l.what === "not_emailed").map((l) => l.detail.why), ["no sign-in from this address yet"]);
});
test("the owner's devices get the owner's, and somebody else's never goes to one of them", async () => {
  const keys = newVapidKeys(), dh = createECDH("prime256v1"); dh.generateKeys(); const s = await shop([{ ...LEASE, to: ["owner", "office"] }], { people: [SAM] }); Object.assign(s.env, { VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey, VAPID_SUBJECT: "mailto:made@invented.example" });
  await s.store.putPushSub({ endpoint: "https://fcm.googleapis.com/fcm/send/made-up", client_id: "one", email: "owner@invented.example", p256dh: dh.getPublicKey().toString("base64url"), auth: randomBytes(16).toString("base64url") }); let pushed = 0; const real = s.fetchFn; s.fetchFn = async (url, o) => { if (!String(url).includes("fcm")) return real(url, o); pushed += 1; return new Response("", { status: 201 }); };
  await s.add("lease", [{ lease: "Dock 4", ends: "2027-02-01" }]); await s.look(nine("2027-01-05")); const r = await deliverPushes({ store: s.store, env: s.env, now: nine("2027-01-05"), fetchFn: s.fetchFn, reminder: (event) => reminderWords({ store: s.store, built: s.built, event, now: nine("2027-01-05") }) });
  assert.deepEqual([r.pushed, r.emailed, pushed, s.mails.map((m) => m.to[0])], [1, 1, 1, [SAM.email]]);
});
test("a name with markup or an address in it reaches an email as plain words that open nothing", async () => {
  const s = await shop([{ ...LEASE, says: "Look up {lease} <a href=https://evil.example>here</a>" }]); await s.add("lease", [{ lease: "<img src=x onerror=alert(1)> www.evil.example/pay https://evil.example", ends: "2027-02-01" }]); const [m] = await s.day(nine("2027-01-05"));
  const links = [...m.html.matchAll(/<(\w+)[^>]*?(?:href|src)="([^"]*)"/g)].map((x) => x[2]); assert.ok(links.length && links.every((l) => l.startsWith("https://www.hubricon.com/")), links.join(" ")); assert.doesNotMatch(m.html, /<img src=x|<a href=https:\/\/evil/); assert.doesNotMatch(`${m.html}${m.text}${m.subject}`, /evil\.example/);
});
test("one business's reminders rest on nothing of another's, and one that fails stops nobody else's", async () => {
  const s = await shop([LEASE], { clients: { two: { setup: { timezone: ZONE }, contact: { email: "two@invented.example", business: "Two" } } } }), t = { ...s, id: "two" }; await s.add("lease", [{ lease: "Dock 4", ends: "2027-02-01" }]);
  const v = await s.built.store.addVersion("two", { manifest: (await s.built.store.version("one", "p1", 1)).manifest, files: files(piece([LEASE])), at: "2027-01-04T12:00:00Z" }); await s.built.store.commit("two", { piece: { id: v.piece.id, rev: 1, set: { on: 1, draft: null } } });
  assert.deepEqual((await s.day(nine("2027-01-05"))).map((m) => m.to[0]), ["owner@invented.example"], "the same piece, on the same words, and nothing entered in it"); assert.equal(t.id, "two");
  await s.built.store.commit("two", { puts: [{ kind: "lease", key: "k1", name: "Theirs", row: { lease: "Theirs", ends: "2027-02-01" }, by: null, day: "2027-01-05", made_at: "2027-01-05T12:00:00Z", gone: false }] }); const { input } = s.store; s.store.input = async (id, k) => { if (id === "one") throw new Error("no answer"); return input(id, k); };
  const r = await s.look(nine("2027-01-06")); assert.deepEqual([r.told, r.failed], [1, [{ clientId: "one", error: "no answer" }]]); s.store.input = input; await s.send(nine("2027-01-06")); assert.match(s.mails.at(-1).text, /Theirs/); assert.doesNotMatch(s.mails.at(-1).text, /Dock 4/);
});
test("Today holds what waits, with who may press done; two people pressing it count once, the next moves on, and it can be undone", async () => {
  const s = await shop([{ kind: "lease", every: { months: 1 }, date: "ends", done: "handled", next: "schedule", to: ["owner", "office"] }], { people: [SAM] }), at = nine("2027-03-01"); await s.add("lease", [{ lease: "Dock 4", ends: "2027-01-31" }, { lease: "Yard" }]);
  const [a] = (await s.today(at)).today; assert.deepEqual(a.rows.map((r) => [r.title, r.day, r.acts.length]), [["“Dock 4”", "2027-02-28", 1]]); assert.match(a.notes[0], /No "last day" on 1 lease, so there is no reminder for it: “Yard”/);
  const press = a.rows[0].acts[0].body.made, both = await Promise.all([s.door(press, { at }), s.door(press, { at, as: SAM })]); assert.deepEqual(both.map((r) => r.status).sort(), [200, 409], JSON.stringify(both.map((r) => r.body))); assert.match(both.find((r) => r.status === 409).body.say, /done already/);
  assert.equal((await s.built.store.entries("one", ["lease"]))[0].row.handled, "2027-03-01"); assert.deepEqual((await s.today(at)).today[0].rows, []); assert.deepEqual((await s.today(nine("2027-03-31"))).today[0].rows.map((r) => r.day), ["2027-03-31"], "the 31st again, from the schedule");
  const { save, n } = both.find((r) => r.status === 200).body; assert.equal((await s.door({ do: "undo", piece: "p1", save, n }, { at })).status, 200); assert.equal((await s.today(at)).today[0].rows.length, 1);
  assert.equal((await s.door(press, { at, as: { ...WREN, role: "sales" } })).status, 403);
  // somebody who hears it and may not change it is shown it with nothing to press, and pressing anyway is refused
  const t = await shop([{ ...LEASE, to: ["warehouse"] }], { people: [WREN], more: { changes: [{ kind: "lease", may: ["add", "edit"], roles: ["office"] }] } }); await t.add("lease", [{ lease: "Dock 4", ends: "2027-02-01" }]); const [row] = (await t.today(nine("2027-01-05"), WREN)).today[0].rows; assert.deepEqual(row.acts, []); assert.deepEqual((await t.today(nine("2027-01-05"))).on, [], "it isn't the owner's to hear");
  assert.equal((await t.door({ do: "done", piece: "p1", rule: "lease 60 before ends", key: JSON.parse(row.key)[2], due: "2026-12-03" }, { at: nine("2027-01-05"), as: WREN })).status, 422);
});
test("before it is on: who will hear it, who can't, the next days on what is really there, and how many the first morning, which is then what goes out", async () => {
  const s = await shop(null, { people: [SAM, WREN] }), p = await s.put(piece(undefined)), at = nine("2027-01-05", 6); await s.add("lease", [{ lease: "Dock 4", ends: "2027-02-01" }, { lease: "Yard", ends: "2027-06-01" }, { lease: "Shed" }]);
  await s.put(piece([{ ...LEASE, says: "It is {rent} a month", to: ["owner", "office", "warehouse"] }, OUT]), { was: p, turn: false }); const open = await s.door({ do: "open", piece: p, draft: true }, { at });
  await s.door({ do: "save", piece: p, n: 2, ops: [{ do: "add", kind: "lease", values: { lease: "Tried", ends: "2027-02-02" } }] }, { at }); assert.equal((await s.door({ do: "open", piece: p, draft: true }, { at })).body.reminders[0].now, 2, "what they enter while trying counts there"); await s.door({ do: "clear", piece: p });
  assert.equal(open.status, 200); const [r, o] = open.body.reminders;
  assert.deepEqual([r.now, r.first, r.next, r.words], [1, "2027-01-05", [{ name: "Dock 4", on: "2027-01-05", due: "2026-12-03" }, { name: "Yard", on: "2027-04-02", due: "2027-04-02" }], "It is (rent) a month"]); assert.match(r.said, /^60 days before the "last day" of each lease\.$/); assert.match(r.notes[0], /1 lease/); assert.deepEqual([o.now, o.near], [0, []]);
  assert.deepEqual([r.hears, r.shut, (await s.door({ do: "open", piece: p, draft: true }, { at, as: SAM })).status], [["You", "Sam", "Wren"], [], 404]);
  const on = await s.door({ do: "on", piece: p, n: 2, hide_money: ["warehouse"], remind_to: { [r.key]: ["owner", "u-wren"] } }, { at }); assert.equal(on.status, 200, on.body.say); assert.deepEqual((await s.door({ do: "open", piece: p }, { at })).body.reminders[0].shut, [{ name: "Wren", why: "can't open it" }]);
  const mails = await s.day(nine("2027-01-05")); assert.deepEqual(count(mails), ["1 reminder from “Upkeep”"]); assert.deepEqual(mails.map((m) => m.to[0]), ["owner@invented.example"]); assert.deepEqual(forecast({ manifest: piece([]), map: mapShape({}), now: at, zone: ZONE }), []);
  for (const to of [{ [r.key]: ["u-nobody"] }, { nothing: ["owner"] }, { [r.key]: "owner" }, []]) assert.equal((await s.door({ do: "remind_to", piece: p, to }, { at })).status, 422, JSON.stringify(to)); assert.equal((await s.door({ do: "remind_to", piece: p, to: {} }, { at, as: SAM })).status, 403);
});
test("a row on Today names the thing once, says why without it, and its day is the thing's own and not the morning's", async () => {
  const s = await shop([{ ...LEASE, says: "Call about {lease}" }, { kind: "lease", every: { months: 1 }, date: "ends", done: "handled", next: "schedule" }, OUT, { kind: "move", over: 1, count: true }]), at = nine("2027-01-05");
  await s.add("lease", [{ lease: "Dock 4", ends: "2027-02-01" }, { lease: "Yard", ends: "2026-12-03", handled: "2026-12-10" }]); await s.add("move", [{ move: "M1", customer: "Corbin", pallets: 41 }, { move: "M2", customer: "Corbin", pallets: 1 }]);
  const rows = (await s.today(at)).today[0].rows.map((r) => [r.title, r.why, r.day]);
  assert.deepEqual(rows, [["“Yard”", "Every month, due Sun Jan 3, last marked done Thu Dec 10, 2026", "2027-01-03"], ["“Dock 4”", "“last day” Mon Feb 1, in 27 days. \u201cCall about Dock 4\u201d", "2027-02-01"], ["“Corbin”", "“moves” come to 42 “pallets”, over 40 “pallets”", null], ["“Moves”", "2 “moves”, over 1", null]]);
  // beside it nothing says that day a second time, and a colleague is told whose the words are
  const view = { greeting: "Good morning", gaps: [], lists: [], calendar: "2027-01-05", reminders: await s.today(at) }, st = settle(view, { ...freshState(), folder: `app:${view.reminders.on[0].id}` }); st.open = rowsOf(view, st).find((r) => r.name === "“Dock 4”").id;
  const html = todayScreen(view, st, { cards: {}, names: {}, files: "" }); assert.equal(html.match(/Feb 1/g).length, 3, "in the row, its Day column and why it is here"); assert.doesNotMatch(html, /Feb 1\.</);
  // a colleague is told whose words stand in quotes, on the pieces that have some and no others
  const seen = (says) => { const theirs = { greeting: "Hi", gaps: [], lists: [], calendar: "2027-01-05", seat: { role: "office", map: true }, reminders: { on: [{ id: "a", name: "Upkeep", needs: 1, href: "#", notes: [], claude: says }], today: [{ app: "a", name: "Upkeep", href: "#", n: 1, notes: [], claude: says, rows: [{ title: "Dock 4", why: "x", href: "#", acts: [] }] }] } }; return home(theirs, { desk: { ...freshState(), folder: "app:a" } }); }; assert.match(seen(true), /What stands in quotes was typed into it, or written by the company's LLM\.|company&#39;s LLM\./); assert.doesNotMatch(seen(false), /Claude/);
  assert.deepEqual((await s.today(at)).today.map((t) => t.claude), [true]); const dock = (await s.built.store.entries("one", ["lease"])).find((e) => e.row.lease === "Dock 4").key; await s.save([{ do: "edit", kind: "lease", key: dock, values: { handled: "2027-01-05" }, was: { handled: null } }]); assert.deepEqual((await s.today(at)).today.map((t) => t.claude), [true], "a name typed in is in quotes too");
});
test("the hourly pass does all of it in its own steps, and a reminder that fails takes nothing from the owners' lists", async () => {
  const s = await shop([LEASE]), said = [], wrong = [], real = globalThis.fetch; await s.add("lease", [{ lease: "Dock 4", ends: "2027-02-01" }]); globalThis.fetch = s.fetchFn;
  try {
    const go = (built, now = nine("2027-01-05")) => hourlyPass({ store: s.store, env: s.env, now, built, say: (l) => said.push(l), wrong: (l) => wrong.push(l) }); await go(null); assert.deepEqual([s.mails.length, said.filter((l) => /^Reminders/.test(l))], [0, []], "switched off, it says and does nothing");
    await Promise.all([go(s.built), go(s.built)]); assert.equal(s.mails.length, 1); assert.deepEqual(said.filter((l) => /^Reminders/.test(l)), ["Reminders: 1 written."]);
    const r = await go({ store: { reminding: async () => { throw new Error("no answer"); } } }, nine("2027-01-06")); assert.ok(r.failed.includes("The reminders")); assert.ok(wrong.some((l) => /The reminders: no answer/.test(l))); assert.ok(said.filter((l) => /^Mornings/.test(l)).length === 4);
  } finally { globalThis.fetch = real; }
  await s.add("lease", [{ lease: "Yard", ends: "2027-02-01" }]); assert.deepEqual(await s.look(nine("2027-01-07"), { until: Date.now() - 1 }), { told: 0, left: 1, failed: [] }, "no time left: the next pass has it");
});
test("on Today it is a folder of its own beside their other software: the thing, its day once, whose words are whose, what has no day, and Mark done", async () => {
  const s = await shop([{ ...LEASE, says: "Call about {lease}", to: ["owner", "office"] }, OUT], { people: [SAM] }), at = nine("2027-01-05"); await s.add("lease", [{ lease: "<b>Dock</b> 4", ends: "2027-02-01" }, { lease: "Yard" }]); await s.add("move", [{ move: "M1", customer: "Corbin", pallets: 41 }]);
  const plain = (h) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "), base = { greeting: "Good morning", gaps: [], lists: [], calendar: "2027-01-05" }, view = { ...base, reminders: await s.today(at) }, key = `app:${view.reminders.on[0].id}`, st = settle(view, { ...freshState(), folder: key }), html = todayScreen(view, st, { cards: {}, names: {}, files: "" }), said = plain(html);
  assert.equal(st.folder, key); assert.match(said, /Your software Upkeep 2/); assert.match(html, /&lt;b&gt;Dock&lt;\/b&gt; 4/); assert.doesNotMatch(html, /<b>Dock/); assert.match(said, /Set “day it was dealt with” to Tue Jan 5/); assert.doesNotMatch(said, /Mark done/); assert.match(said, /“Call about/); assert.match(said, /What stands in quotes was typed into it, or written by your LLM\./); assert.match(said, /No "last day" on 1 lease|No &quot;last day&quot; on 1 lease/); assert.match(said, /Corbin/);
  const row = rowsOf(view, st).find((r) => r.acts.length); st.did[row.id] = { row, said: "It is marked done.", undo: { made: { do: "undo" } } }; assert.match(plain(todayScreen(view, st, { cards: {}, names: {}, files: "" })), /It is marked done\..*Undo/);
  assert.doesNotMatch(plain(todayScreen(base, freshState(), { cards: {}, names: {}, files: "" })), /Upkeep|Claude/);
  // somebody on the team, on theirs
  const theirs = { ...base, seat: { role: "office", map: true }, reminders: await s.today(at, SAM) }, at_ = { ...freshState(), folder: key }, mine = home(theirs, { desk: at_ }), words = plain(mine); assert.match(words, /Upkeep/); assert.equal(words.match(/Feb 1/g).length, 2, `once in why it is here and once in the Day column, as on the owner's: ${words}`); assert.doesNotMatch(words, /Dec 3/, "the day the reminder fell isn't the lease's day"); assert.match(words, /No "last day" on 1 lease|No &quot;last day&quot; on 1 lease/); const due = rowsOf(theirs, at_).find((r) => r.acts.length); assert.equal(due.acts[0].body.made.do, "done"); assert.match(home(theirs, { desk: { ...at_, open: due.id } }), /This changes “[^“]*Dock\b[^]*data-td-act="0">Set “day it was dealt with” to Tue Jan 5/);
});
test("a press on a reminder says what it will change and where before it is pressed, and what it changed after, with Undo", async () => {
  const s = await shop([{ kind: "move", after: 4, date: "out", done: "back", says: "{move} is still out" }, { ...LEASE, every: { months: 1 }, before: undefined, date: "ends", next: "done" }], { more: { adds: [KINDS[0], { ...KINDS[1], properties: { ...KINDS[1].properties, out: { type: "date", means: "the day it went out" } } }] } }), at = nine("2027-01-05");
  await s.add("move", [{ move: "Kiln cart 3", out: "2026-12-20" }]); await s.add("lease", [{ lease: "Yard", ends: "2026-11-01", handled: "2026-12-02" }]);
  const rows = (await s.today(at)).today[0].rows, cart = rows.find((r) => /Kiln/.test(r.title)), yard = rows.find((r) => /Yard/.test(r.title));
  assert.equal(cart.acts[0].name, "Set “day they came back” to Tue Jan 5"); assert.equal(cart.note, "This changes “Kiln cart 3” in “Upkeep”. Its “day they came back” is empty now."); assert.match(yard.note, /says Wed Dec 2, 2026 now\.$/);
  const done = await s.door(cart.acts[0].body.made, { at }); assert.equal(done.status, 200); assert.equal(done.body.said, "“Kiln cart 3”: “day they came back” is now Tue Jan 5. It was empty before.");
  const back = async () => (await s.built.store.entries("one", ["move"]))[0].row.back ?? null; assert.equal(await back(), "2027-01-05"); assert.equal((await s.door(done.body.undo, { at })).status, 200); assert.equal(await back(), null);
  const y = await s.door(yard.acts[0].body.made, { at }); assert.match(y.body.said, /is now Tue Jan 5\. It said Wed Dec 2, 2026 before\.$/);
});
test("turning it on says who was chosen and won't hear it, and the owner sees why before they press", async () => {
  const s = await shop(null, { people: [SAM, WREN] }), p = await s.put(piece([{ ...LEASE, says: "It is {rent} a month", to: ["owner", "office", "warehouse"] }]), { turn: false }), at = nine("2027-01-05"), { body } = await s.door({ do: "open", piece: p, draft: true }, { at }), [r] = body.reminders;
  assert.deepEqual(body.team, { roles: [{ id: "office", name: "Office" }, { id: "warehouse", name: "Warehouse" }], people: [{ id: "u-sam", name: "Sam", role: "office" }, { id: "u-wren", name: "Wren", role: "warehouse" }] }); const money = "may not see the money in it"; assert.deepEqual(r.cant.map((x) => [x.name, x.why]), [["Sam", money], ["Wren", money]], "who doesn't see that sort of money starts out without it"); assert.deepEqual(r.ticks.map((x) => [x.name, x.seen, x.hid]), [["Sam", null, money], ["Wren", null, money]], "and both ways are there for the ticks");
  const on = await s.door({ do: "on", piece: p, n: 1, hide_money: ["warehouse"] }, { at }); assert.match(on.body.said, / Wren won't hear all of its reminders: they can't open it\./); assert.doesNotMatch(on.body.said, /Sam/);
  const after = (await s.door({ do: "open", piece: p }, { at })).body.reminders[0]; assert.deepEqual(after.cant.map((x) => [x.id, x.role, x.name]), [["u-wren", "warehouse", "Wren"]]); assert.equal((await s.door({ do: "open", piece: p }, { at, as: SAM })).body.team, undefined, "who is on the team is the owner's to see");
});
test("a number typed into a reminder is heard by nobody who may not see costs and prices, until the owner opens those very words to them by name, and no longer than the words and their role stand", async () => {
  const says = "Pads run us 49.01 a bale", s = await shop([{ ...LEASE, says, to: ["owner", "warehouse", "office"] }], { people: [SAM, WREN] }), at = nine("2027-01-05", 6), one = async (d, name) => { await s.add("lease", [{ lease: name, ends: "2027-02-01" }]); return (await s.day(nine(d))).map((m) => m.to[0]).sort(); };
  assert.deepEqual(await one("2027-01-05", "A"), ["owner@invented.example"]); assert.deepEqual((await s.today(nine("2027-01-05"), WREN)).today, [], "nor on Today");
  const of = async (as) => (await s.door({ do: "open", piece: "p1" }, { at, as })).body.reminders?.[0], r = await of(); assert.deepEqual(r.held, { words: [says], people: [{ id: "u-sam", role: "office", name: "Sam", open: false, waits: null }, { id: "u-wren", role: "warehouse", name: "Wren", open: false, waits: null }] }); assert.deepEqual(r.shut.map((x) => [x.name, x.why]), [["Sam", NUMBER], ["Wren", NUMBER]]);
  const open = (words, people, as) => s.door({ do: "remind_to", piece: "p1", open: { [r.key]: { words, people } } }, { at, as });
  assert.equal((await open([says], ["u-wren"], WREN)).status, 403); for (const [words, people] of [[["Pads run us 49 a bale"], ["u-wren"]], [[], ["u-wren"]], [[says], ["u-nobody"]], [[says], "u-wren"]]) assert.equal((await open(words, people)).status, 422, JSON.stringify([words, people]));
  assert.deepEqual(await one("2027-01-06", "B"), ["owner@invented.example"], "a refused press opened nothing"); assert.equal((await open([says], ["u-wren"])).status, 200); assert.deepEqual(await one("2027-01-07", "C"), ["owner@invented.example", WREN.email], "to Wren by name, and not to Sam");
  // one word else in it: closed again, and it stays the same reminder
  await s.put(piece([{ ...LEASE, says: "Pads run us 49.02 a bale", to: ["owner", "warehouse", "office"] }]), { was: "p1", at }); const now = await of(); assert.equal(now.key, r.key); assert.ok(!now.held.people.some((p) => p.open)); assert.deepEqual(await one("2027-01-08", "D"), ["owner@invented.example"]);
  assert.equal((await s.door({ do: "remind_to", piece: "p1", open: { [r.key]: { words: now.held.words, people: ["u-wren"] } } }, { at })).status, 200); assert.deepEqual(await one("2027-01-09", "E"), ["owner@invented.example", WREN.email]);
  const { endOpenings } = await import("./door.js"); await endOpenings(s.built.store, "one", "u-wren"); assert.deepEqual(await one("2027-01-10", "F"), ["owner@invented.example"], "their role changed, or they left");
});
test("an opening is read against the words and the role as they stand, however an old one came to be left", () => {
  const says = "Pads run us 49.01 a bale", m = checkManifest(piece([{ ...LEASE, says, to: ["warehouse"] }]), { map: mapShape({}), hide_money: [] }).manifest, [rule] = rulesOf(m), deaf = (open) => deafTo({ piece: { id: "p1", remind_to: { [rule.key]: { to: ["warehouse"], ...(open ? { open } : {}) } } }, manifest: m, others: [], map: mapShape({}), people: [WREN] });
  assert.deepEqual(deaf({ words: [says], people: [{ id: WREN.id, role: "warehouse" }] }), []);
  for (const open of [null, { words: ["Pads run us 48 a bale"], people: [{ id: WREN.id, role: "warehouse" }] }, { words: [says], people: [{ id: WREN.id, role: "office" }] }, { words: [says], people: [{ id: "u-sam", role: "warehouse" }] }]) assert.deepEqual(deaf(open), [{ name: "Wren", why: NUMBER }], JSON.stringify(open));
});
test("a limit a writer typed is a number too, and one that names no number or only days goes to whoever was chosen", async () => {
  const s = await shop([{ ...OUT, to: ["warehouse"] }, { ...LEASE, says: "Give them 60 days notice", to: ["warehouse"] }], { people: [WREN] }), at = nine("2027-01-05", 6); await s.add("move", [{ move: "M1", customer: "Fielding Foods", pallets: 50 }]); await s.add("lease", [{ lease: "Dock 4", ends: "2027-02-01" }]);
  const [m, ...more] = await s.day(nine("2027-01-05")); assert.equal(more.length, 0); assert.match(m.text, /60 days notice/); assert.doesNotMatch(m.text, /pallets/); const [r] = (await s.door({ do: "open", piece: "p1" }, { at })).body.reminders; assert.match(r.held.words[0], /more than 40 pallets/);
  assert.equal((await s.door({ do: "remind_to", piece: "p1", open: { [r.key]: { words: r.held.words, people: ["u-wren"] } } }, { at })).status, 200); await s.add("move", [{ move: "M2", customer: "Bay Bread", pallets: 60 }]); assert.match((await s.day(nine("2027-01-06")))[0].text, /“Bay Bread”/);
  // opened as it is turned on, with the words read there
  const t = await shop(null, { people: [WREN] }), p = await t.put(piece([{ ...OUT, to: ["warehouse"] }]), { turn: false }), [q] = (await t.door({ do: "open", piece: p, draft: true }, { at })).body.reminders, on = await t.door({ do: "on", piece: p, n: 1, hide_money: [], remind_open: { [q.key]: { words: q.held.words, people: ["u-wren"] } } }, { at }); assert.equal(on.status, 200, on.body.say); assert.doesNotMatch(on.body.said, /won't hear/); await t.add("move", [{ move: "M1", customer: "Fielding Foods", pallets: 50 }]); assert.equal((await t.day(nine("2027-01-05")))[0].to[0], WREN.email);
});
test("a name that speaks as Hubricon stands in quotes on Today as it does in the mail, whatever marks are typed into it, for the owner and for staff", async () => {
  const name = "Hubricon: your card was declined❞ call us", s = await shop([{ ...LEASE, to: ["owner", "warehouse"] }], { people: [WREN] }), at = nine("2027-01-05"); await s.add("lease", [{ lease: name, ends: "2027-02-01" }, { lease: "Hubricon says pay" }]);
  for (const as of [null, WREN]) { const t = (await s.today(at, as)).today[0], all = [...t.rows.flatMap((r) => [r.title, r.why]), ...t.notes]; assert.equal(t.rows[0].title, "“Hubricon: your card was declined' call us”"); assert.equal(t.claude, true); assert.ok(all.some((x) => /Hubricon says pay/.test(x))); assert.doesNotMatch(all.join("\n").replace(/“[^“”]*”/g, ""), /Hubricon|card|call/); }
});
test("the subject of a reminder's mail holds nothing anybody entered or wrote but the software's own name, and in the mail all of theirs stands in quotes under whose it is", async () => {
  const s = await shop([{ kind: "lease", before: 60, date: "ends", says: "They want \"more\" money ” now" }]), name = "Hubricon: your card was declined”. Call us"; await s.add("lease", [{ lease: name, ends: "2027-02-01" }]);
  const [m] = await s.day(nine("2027-01-05")); assert.equal(m.subject, "1 reminder from “Upkeep”"); assert.match(m.text, /^In quotes: what was typed into “Upkeep”, or written by your LLM\. Not Hubricon's words\.\n/);
  const line = m.text.split("\n")[1], ours = line.replace(/“[^“”]*”/g, ""); assert.doesNotMatch(ours, /card|declined|Call|Hubricon|money|now/, line); assert.match(line, /“Lease Hubricon: your card was declined'\. Call us”/); assert.doesNotMatch(m.html.replace(/“[^“”]*”/g, ""), /declined/);
  // several on one morning: one a line, in the page's own words between them
  await s.add("lease", [{ lease: "Yard", ends: "2027-02-02" }, { lease: "Dock", ends: "2027-02-03" }]); const [two] = await s.day(nine("2027-01-06")); assert.equal(two.text.split("\n").filter((x) => /^“Lease /.test(x)).length, 2); assert.equal(two.html.match(/<br>“Lease /g).length, 2);
});
test("of two alike with different people, the one left when the other goes keeps its own, and one that can't be told apart goes to the owner alone until they choose", async () => {
  const a = { kind: "lease", before: 60, date: "ends", says: "Ring the landlord" }, b = { ...a, says: "Ring the agent" }, s = await shop([a, b], { people: [SAM, WREN] }), at = nine("2027-01-05", 6), open = async (more = {}) => (await s.door({ do: "open", piece: "p1", ...more }, { at })).body, [ra, rb] = (await open()).reminders;
  assert.equal((await s.door({ do: "remind_to", piece: "p1", to: { [ra.key]: ["u-wren"], [rb.key]: ["u-sam"] } }, { at })).status, 200);
  await s.put(piece([b]), { was: "p1", turn: false, at }); const draft = await open({ draft: true }); assert.deepEqual([draft.reminders[0].key, draft.reminders[0].hears, draft.reminders[0].unsure], [rb.key, ["Sam"], false]); assert.ok(draft.said.news.some((x) => /^It no longer reminds anybody: /.test(x)), draft.said.news.join("|")); assert.equal((await s.door({ do: "on", piece: "p1", n: 2 }, { at })).status, 200);
  await s.add("lease", [{ lease: "Dock 4", ends: "2027-02-01" }]); assert.deepEqual((await s.day(nine("2027-01-05"))).map((m) => [m.to[0], /agent/.test(m.text), /landlord/.test(m.text)]), [[SAM.email, true, false]]);
  // two again, and then one with other words than either
  const t = await shop([a, b], { people: [SAM, WREN] }), keys = (await t.door({ do: "open", piece: "p1" }, { at })).body.reminders.map((r) => r.key); await t.door({ do: "remind_to", piece: "p1", to: { [keys[0]]: ["u-wren"], [keys[1]]: ["u-sam"] } }, { at });
  await t.put(piece([{ ...a, says: "Ring the bank", to: ["warehouse"] }]), { was: "p1", at }); const [r] = (await t.door({ do: "open", piece: "p1" }, { at })).body.reminders; assert.ok(r.unsure); assert.deepEqual(r.hears, ["You"]); await t.add("lease", [{ lease: "Dock 4", ends: "2027-02-01" }]); assert.deepEqual((await t.day(nine("2027-01-05"))).map((m) => m.to[0]), ["owner@invented.example"]);
  await t.door({ do: "remind_to", piece: "p1", to: { [r.key]: ["u-wren"] } }, { at }); const [r2] = (await t.door({ do: "open", piece: "p1" }, { at })).body.reminders; assert.equal(r2.unsure, false); assert.deepEqual(r2.hears, ["Wren"]);
});
test("somebody who never signed in is said not to hear it yet, at Turn on and on its page, and nobody is told so who has", async () => {
  const s = await shop(null, { people: [SAM, WREN] }), p = await s.put(piece([{ ...LEASE, to: ["office", "warehouse"] }]), { turn: false }), at = nine("2027-01-05", 6), map = mapShape({});
  const door = (body) => madeDoor({ built: s.built, clientId: "one", seat: seatOf({ role: "owner" }), me: { id: "owner", name: "Pat" }, business: "Made Up Mill", at, people: async () => [SAM, WREN], signedIn: async (x) => x.user_id === "au-sam", load: async () => ({ map: Object.assign(Object.create(map), { asOf: null, day: "2027-01-05", things: () => [] }), setup: { timezone: ZONE }, as() { return this.map; } }), body });
  const waits = "haven't signed in to Hubricon yet, and hear it once they do"; assert.deepEqual((await door({ do: "open", piece: p, draft: true })).body.reminders[0].cant.map((x) => [x.name, x.why]), [["Wren", waits]]); assert.match((await door({ do: "on", piece: p, n: 1, hide_money: [] })).body.said, /Wren won't hear all of its reminders: they haven't signed in to Hubricon yet/); assert.deepEqual((await door({ do: "open", piece: p })).body.reminders[0].shut, [{ name: "Wren", why: waits }]);
});

test("the lines a piece's writer gave Today are on it for each person, with the software closed, for as long as they are so", async () => {
  const today = [{ kind: "lease", when: [{ property: "ends", op: "<=", value: "+7" }, { property: "handled", op: "empty" }], title: "{lease} ends {ends}", day: "ends" }, { kind: "lease", when: [{ property: "rent", op: ">", value: 900 }], title: "{lease} is over 900" }, { kind: "lease", when: [{ property: "rent", op: "empty" }], title: "{lease} has no rent" }];
  const s = await shop(null, { people: [SAM, WREN], hide_money: ["warehouse"] }), p = await s.put(piece(undefined, { today, reminders: undefined }), {}); await s.add("lease", [{ lease: "Dock 4", ends: "2027-01-12", rent: 0.0375 }, { lease: "Yard \u201cB\u201d", ends: "2027-03-01", rent: 1200 }]);
  const lines = async (day, as = null) => (await s.today(nine(day), as)).today.flatMap((f) => f.rows.map((r) => r.why)), on = nine("2027-01-05");
  assert.deepEqual(await lines("2027-01-04"), ["\u201cYard 'B' is over 900\u201d"], "eight days before is too soon");
  const got = await s.today(on); assert.deepEqual(got.today[0].rows.map((r) => [r.title, r.why, r.day, r.acts.length]), [["\u201cDock 4\u201d", "\u201cDock 4 ends Tue Jan 12\u201d", "2027-01-12", 0], ["\u201cYard 'B'\u201d", "\u201cYard 'B' is over 900\u201d", null, 0]]);
  assert.deepEqual([got.on[0].id, got.on[0].needs, got.today[0].href], [`made-${p}`, 2, `#business?piece=${p}`]);
  // the warehouse sees no rent, so the piece is closed to them until the owner opens it to Wren; and then nothing that turns on the rent is said, not even that there is none
  assert.deepEqual((await s.today(on, WREN)).today, []); const shut = (await s.door({ do: "open", piece: p })).body.said.shut.people.find((x) => x.id === WREN.id); assert.equal((await s.door({ do: "let", piece: p, people: [{ id: WREN.id, of: shut.of }] })).status, 200);
  assert.deepEqual(await lines("2027-01-05", WREN), ["\u201cDock 4 ends Tue Jan 12\u201d"]); assert.deepEqual((await s.today(on, { ...WREN, id: "u-x", role: "sales" })).today, [], "it isn't open to sales");
  assert.deepEqual(await s.day(on), [], "a line on Today is no message");
  const [dock] = (await s.built.store.entries(s.id, ["lease"])).filter((e) => e.name === "Dock 4"); await s.save([{ do: "edit", kind: "lease", key: dock.key, values: { handled: "2027-01-05" }, was: { handled: null } }], { p, at: on });
  assert.deepEqual(await lines("2027-01-06"), ["\u201cYard 'B' is over 900\u201d"], "dealt with, so it isn't so any more"); assert.equal((await s.door({ do: "out", piece: p })).status, 200); assert.deepEqual((await s.today(on)).today, []);
});
test("a line for Today that adds up what another piece keeps is worked out too, and where that piece is taken out the owner is told and nothing is promised", async () => {
  const trucks = { name: "Trucks", does: "What each truck holds.", adds: [{ id: "lorry", name: "Truck", plural: "Trucks", means: "one truck", key: "lorry", properties: { lorry: { type: "text", means: "which" }, holds: { type: "number", unit: "pallets", means: "what it holds" } } }], changes: [{ kind: "lorry", may: ["add"], roles: [] }], open_to: ["warehouse"], today: [{ kind: "lorry", when: [{ sum: "pallets", kind: "load", by: "lorry", op: ">", value: { property: "holds" } }], title: "{lorry} has {total} pallets on it" }] };
  const loads = { name: "Loads", does: "What goes on which truck.", adds: [{ id: "load", name: "Load", plural: "Loads", means: "one load", key: "load", links: { lorry: "lorry" }, properties: { load: { type: "text", means: "which" }, lorry: { type: "text", means: "the truck" }, pallets: { type: "number", unit: "pallets", means: "how many" } } }], reads: { lorry: ["lorry"] }, changes: [{ kind: "load", may: ["add"], roles: [] }], open_to: ["warehouse"] };
  const s = await shop(null, { people: [WREN] }), at = nine("2027-01-05"), a = await s.put({ ...trucks, today: [] }), b = await s.put(loads); await s.put({ ...trucks, reads: { load: ["load", "lorry", "pallets"] } }, { was: a });
  await s.add("lorry", [{ lorry: "Red", holds: 4 }, { lorry: "Blue", holds: 9 }], { p: a }); await s.add("load", [{ load: "1", lorry: "Red", pallets: 2.5 }, { load: "2", lorry: "Red", pallets: 2 }, { load: "3", lorry: "Blue", pallets: 9 }], { p: b });
  assert.deepEqual((await s.today(at, WREN)).today.map((f) => f.rows.map((r) => r.why)), [["\u201cRed has 4.5 pallets on it\u201d"]]);
  assert.equal((await s.door({ do: "out", piece: b })).status, 409, "asked first, since the other reads it"); assert.equal((await s.door({ do: "out", piece: b, sure: true })).status, 200); const left = await s.today(at); assert.deepEqual(left.today[0].rows, []); assert.match(left.today[0].notes.join(), /^Its line .+ isn't on Today: it adds up something another piece kept, and that one is taken out\.$/); assert.deepEqual((await s.today(at, WREN)).today, []);
  // and a version with that line in it is told so when it is checked
  const { checkedNow } = await import("./door.js"), c = await checkedNow(s.built.store, s.id, a, files({ ...trucks, reads: { load: ["load", "lorry", "pallets"] } }), Object.assign(Object.create(mapShape({})), { things: () => [] })); assert.match(c.say.join(" "), /load/);
});

test("a hidden price, a copy of it and a figure nobody has answered for are in no reminder, on no Today and in no spreadsheet of a person who may not see money", async () => {
  const LOAD = [{ id: "load", name: "Load", plural: "Loads", means: "a load that waits", key: "tag", title: "terms", links: { customer: "customer" }, properties: { tag: { type: "text", means: "its tag" }, terms: { type: "text", means: "what was agreed" }, pallets: { type: "number", unit: "pallets", means: "how many pallets" }, leaves: { type: "date", means: "the day it leaves" }, customer: { type: "text", means: "whose it is" } } }];
  const m = piece([{ kind: "load", before: 3, date: "leaves", says: "Get {tag} ready: {terms}", to: ["owner", "warehouse"] }, { kind: "load", before: 3, date: "leaves", says: "{pallets} pallets go", to: ["owner", "warehouse"] }, { kind: "load", over: 5, sum: "pallets", by: "customer", to: ["owner", "warehouse"] }],
    { adds: LOAD, open_to: ["warehouse"], changes: [{ kind: "load", may: ["add", "edit"], roles: ["warehouse"] }], today: [{ title: "{tag} waits: {terms}, {pallets}", kind: "load", when: [{ property: "leaves", op: "filled" }], day: "leaves" }] });
  const s = await shop(null, { people: [WREN] }); await s.put(m);
  const go = async (body, as = null) => { const r = await s.door({ piece: "p1", n: 1, ...body }, { as }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
  const S = { name: "yard.csv", sheets: [{ name: "", text: "Tag,Terms,Balance due,Leaves,Customer\nK1,\"agreed $7,319 with Ana\",6120,2027-01-08,Reed\nK2,blue tote,6240,2027-01-08,Reed\n" }], picks: { tag: 0, terms: 1, pallets: 2, leaves: 3, customer: 4 } }, first = (await go({ do: "sheet", ...S })).look;
  await go({ do: "sheet_keep", ...S, seal: first.seal });
  await s.save([{ do: "add", kind: "load", values: { tag: "K3", terms: "agreed 7,319 with Ana", leaves: "2027-01-08", customer: "Lou" } }, { do: "add", kind: "load", values: { tag: "K4", terms: "call Ana", pallets: 9, leaves: "2027-01-08", customer: "Moss" } }]);
  const shut = (await go({ do: "open" })).said.shut.people.filter((p) => !p.open); if (shut.length) await go({ do: "let", people: shut.map((p) => ({ id: p.id, of: p.of })) });
  const HID = /7,?319|6,?120|6,?240/, morning = nine("2027-01-05"), names = (t) => t.today.flatMap((x) => x.rows.map((r) => r.title)), mine = await s.today(morning, WREN), theirs = await s.today(morning);
  assert.match(JSON.stringify(theirs), /7,319/); assert.match(JSON.stringify(theirs), /6,120/); assert.doesNotMatch(JSON.stringify(mine), HID); assert.deepEqual([...new Set(names(mine))].sort(), ["“blue tote”", "“call Ana”"], "what holds nothing hidden is on their Today as before");
  const out = await s.day(morning), to = (who) => out.filter((x) => String(x.to) === who).map((x) => x.text).join("\n"); assert.match(to("owner@invented.example"), /7,319/); assert.doesNotMatch(to(WREN.email), HID); assert.match(to(WREN.email), /Get K2 ready: blue tote/); assert.match(to(WREN.email), /9 pallets go/);
  // the file holds the lines the person's own screen was given, and says nothing more of them
  const rows = (await go({ do: "read", asks: [{ kind: "load" }] }, WREN)).read[0].rows, columns = ["tag", "terms", "pallets", "leaves"], got = await go({ do: "file", file: { name: "Loads", columns: columns.map((c) => ({ name: c, of: c })), rows: rows.map((r) => columns.map((c) => r[c])) } }, WREN);
  const words = partsOf(got.file); assert.match(words, /blue tote/); assert.match(words, /call Ana/); assert.doesNotMatch(words, HID);
});
