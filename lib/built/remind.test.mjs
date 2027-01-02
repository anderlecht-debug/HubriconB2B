// What a reminder rule may be, which day it falls on, what it finds and how it is said (lib/built/remind.js). Every name here is made up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mapShape } from "../ontology.js";
import { checkManifest } from "./manifest.js";
import { alertSaid, dayAfter, heldWords, inQuotes, isDay, lookOver, mailSaid, nameSaid, named, notesOf, outward, ruleSaid, rulesOf, saysOf, tidyLine, wordsSaid } from "./remind.js";

const CARE = (reminders, more = {}) => ({
  name: "Upkeep", does: "Keeps leases, gauges and what is out.",
  adds: [
    { id: "lease", name: "Lease", plural: "Leases", means: "a contract we signed", key: "lease", properties: { lease: { type: "text", means: "which one" }, ends: { type: "date", means: "its last day" }, handled: { type: "date", means: "the day it was dealt with" }, step: { type: "text", means: "where it stands", choices: ["Open", "Renewed"] }, rent: { type: "number", unit: "$", means: "a month" } } },
    { id: "gauge", name: "Gauge", plural: "Gauges", means: "a gauge we check", key: "gauge", properties: { gauge: { type: "text", means: "which one" }, bought: { type: "date", means: "the day it came" }, checked: { type: "date", means: "the last check" } } },
    { id: "move", name: "Move", plural: "Moves", means: "pallets sent out", key: "move", links: { customer: "customer" }, properties: { move: { type: "text", means: "which" }, customer: { type: "text", means: "who has them" }, pallets: { type: "number", unit: "pallets", means: "how many" }, back: { type: "date", means: "the day they came back" } } },
  ],
  changes: [{ kind: "lease", may: ["add", "edit", "remove"], roles: ["office"] }, { kind: "gauge", may: ["add", "edit"], roles: ["warehouse"] }, { kind: "move", may: ["add", "edit", "remove"], roles: [] }],
  open_to: ["office", "warehouse"], reminders, ...more,
});
const map = mapShape({}), read = (reminders, more) => checkManifest(CARE(reminders, more), { map });
const rule = (r) => { const got = read([r]); assert.ok(got.manifest, got.say?.join(" ")); return rulesOf(got.manifest)[0]; };
let n = 0; const thing = (name, row, day = "2027-01-04") => ({ key: `k${(n += 1)}`, name, row: { ...row }, day });
const look = (r, rows, today, more = {}) => lookOver(rule(r), rows, { today, ...more });
const due = (r, row, today, more) => { const g = look(r, [thing("One", row)], today, more); return g.items[0]?.due ?? `next ${g.next[0]?.due}`; };

test("a manifest says a reminder one of three ways, and anything else is refused with what to fix", () => {
  const good = [{ kind: "lease", before: 60, date: "ends", done: "handled", to: ["owner", "office"], says: "Call about {lease}" }, { kind: "gauge", every: { days: 90 }, date: "bought", done: "checked", to: ["warehouse"] }, { kind: "move", over: 40, sum: "pallets", by: "customer", where: { property: "back", op: "empty" } }];
  const got = read(good); assert.ok(got.manifest, got.say?.join(" "));
  assert.deepEqual(got.manifest.reminders[1], { kind: "gauge", every: { days: 90 }, date: "bought", done: "checked", next: "done", where: [], to: ["warehouse"] });
  assert.deepEqual(got.manifest.reminders[2].to, ["owner"], "nobody named: the owner");
  const no = (r, words) => { const g = read([r]); assert.ok(g.say, JSON.stringify(r)); assert.match(g.say.join(" "), words); };
  no({ kind: "lease", before: 60, date: "ends", run: "hourly()" }, /run isn't a field/);
  no({ kind: "lease", before: 60, after: 3, date: "ends" }, /has one of before, after, every or over/);
  no({ kind: "lease", before: 60, date: "lease" }, /date is a date or a time of lease/);
  no({ kind: "lease", before: -1, date: "ends" }, /whole number of days, 0 to 3650/);
  no({ kind: "lease", before: "60 * 24", date: "ends" }, /whole number of days/);
  no({ kind: "lease", before: 60, date: "ends", where: [{ property: "step", op: "=", value: { a: 1 } }] }, /value is words, a number/);
  no({ kind: "lease", before: 60, date: "ends", where: [{ sum: "pallets", kind: "move", by: "customer", op: ">", value: 1 }] }, /isn't a field: a condition/);
  no({ kind: "gauge", every: { days: 90 }, date: "bought", next: "done" }, /needs done/);
  no({ kind: "lease", before: 60, date: "ends", done: "ends" }, /other than ends/);
  no({ kind: "lease", over: 40, date: "ends", count: true }, /date doesn't go with over/);
  no({ kind: "move", over: 40, sum: "customer" }, /isn't a number of move/);
  no({ kind: "move", over: 40, sum: "pallets", by: "back" }, /by is one of move's links \(customer\)/);
  no({ kind: "lease", before: 60, date: "ends", to: ["sales"] }, /sales can't open this piece/);
  no({ kind: "lease", before: 60, date: "ends", says: "{nothing} here" }, /no nothing on lease/);
  assert.match(read(Array.from({ length: 11 }, (_, i) => ({ kind: "lease", before: i, date: "ends" }))).say.join(" "), /at most 10/);
  const shut = read([{ kind: "gauge", every: { days: 90 }, date: "bought", done: "checked" }], { changes: [{ kind: "gauge", may: ["edit"], roles: [], only: ["bought"] }] });
  assert.match(shut.say.join(" "), /nobody may edit checked/);
});

test("a rule reaches nothing but what its own piece adds", () => {
  const other = checkManifest(CARE([]), { map }).manifest, mine = (kind, extra = {}) => checkManifest({ name: "Nosy", does: "Looks around.", adds: [{ id: "note_card", name: "Note card", plural: "Note cards", means: "a note", key: "note_card", properties: { note_card: { type: "text", means: "which" }, on_day: { type: "date", means: "when" } } }], reads: { lease: ["lease", "ends"] }, reminders: [{ kind, before: 3, date: "ends", ...extra }] }, { map, others: { p1: other } });
  for (const kind of ["lease", "customer", "order", "__proto__", "constructor", "another-business/lease", 7, null]) assert.match(mine(kind).say.join(" "), /kind is one this piece adds/, String(kind));
});

test("no rule is quicker than a day or longer than ten years", () => {
  for (const every of [{ hours: 1 }, { minutes: 60 }, { days: 0 }, { days: 0.04 }, { days: 1_000_000 }, { months: 121 }, { weeks: 521 }, { days: 1, hours: 1 }, "hourly", {}, null, { days: "90" }, { days: Infinity }]) {
    const got = read([{ kind: "gauge", every, date: "bought" }]); assert.match(got.say?.join(" ") ?? "taken", /every is \{ "days": 90 \}/, JSON.stringify(every));
  }
});

test("days before and after a date, over a leap day, a month's end and a year's", () => {
  assert.equal(due({ kind: "lease", before: 60, date: "ends" }, { ends: "2027-03-01" }, "2026-12-31"), "2026-12-31");
  assert.equal(due({ kind: "lease", before: 60, date: "ends" }, { ends: "2027-03-01" }, "2026-12-30"), "next 2026-12-31");
  assert.equal(due({ kind: "lease", before: 1, date: "ends" }, { ends: "2028-03-01" }, "2028-02-29"), "2028-02-29");
  assert.equal(due({ kind: "lease", after: 1, date: "ends" }, { ends: "2028-02-28" }, "2028-02-29"), "2028-02-29");
  assert.equal(due({ kind: "lease", before: 0, date: "ends" }, { ends: "2027-01-01" }, "2027-01-01"), "2027-01-01");
  // over both changes of the clocks a day is a day
  assert.equal(dayAfter("2027-03-13", 2), "2027-03-15"); assert.equal(dayAfter("2027-11-06", 2), "2027-11-08");
  assert.equal(due({ kind: "gauge", after: 3, date: "day" }, {}, "2027-01-07"), "2027-01-07", "or from the day it was entered");
});

test("every month from the 31st: a shorter month has it on its last day, and the next long one on the 31st again", () => {
  const start = "2027-01-31", months = Array.from({ length: 13 }, (_, i) => dayAfter(start, i + 1, "months"));
  assert.deepEqual(months, ["2027-02-28", "2027-03-31", "2027-04-30", "2027-05-31", "2027-06-30", "2027-07-31", "2027-08-31", "2027-09-30", "2027-10-31", "2027-11-30", "2027-12-31", "2028-01-31", "2028-02-29"]);
  assert.equal(dayAfter("2028-02-29", 12, "months"), "2029-02-28"); assert.equal(dayAfter("2028-02-29", 48, "months"), "2032-02-29");
  assert.equal(dayAfter("2100-01-31", 1, "months"), "2100-02-28"); assert.equal(dayAfter("2099-12-31", 2, "months"), "2100-02-28"); assert.equal(dayAfter("0050-01-31", 1, "months"), "0050-02-28");
  const monthly = { kind: "gauge", every: { months: 1 }, date: "bought" };
  for (const day of months.slice(0, 12)) assert.equal(due(monthly, { bought: start }, day), day);
  assert.equal(due({ kind: "gauge", every: { months: 1 }, date: "bought" }, { bought: start }, "2027-02-27"), "next 2027-02-28");
  assert.equal(dayAfter("9999-12-31", 1), null, "past the last day there is, there is none"); assert.equal(dayAfter("9999-12-31", 1, "months"), null);
});

test("a repeat is counted on from the day it was done, or keeps to its schedule, as the manifest says", () => {
  const done = { kind: "gauge", every: { days: 90 }, date: "bought", done: "checked" }, kept = { ...done, every: { months: 1 }, next: "schedule" };
  assert.equal(due(done, { bought: "2027-01-01" }, "2027-04-01"), "2027-04-01"); assert.equal(due(done, { bought: "2027-01-01" }, "2027-05-20"), "2027-04-01", "it waits, with the day it was due");
  assert.equal(due(done, { bought: "2027-01-01", checked: "2027-05-20" }, "2027-05-20"), "next 2027-08-18");
  assert.equal(due(done, { checked: "2027-05-20" }, "2027-05-21"), "next 2027-08-18", "done once, the first day isn't needed");
  assert.equal(due(kept, { bought: "2027-01-31" }, "2027-03-05"), "2027-02-28"); assert.equal(due(kept, { bought: "2027-01-31", checked: "2027-03-05" }, "2027-03-05"), "next 2027-03-31", "done late, the next is on the day it always was");
  const late = look(kept, [thing("Four", { bought: "2027-01-31" })], "2027-05-02"); assert.equal(late.items[0].due, "2027-04-30"); assert.equal(late.items[0].behind, 2);
  assert.equal(look(kept, [thing("Four", { bought: "2027-01-31", checked: "2027-03-01" })], "2027-05-02").items[0].behind, 1);
});

test("done early is done: nothing with one day is said of it again, and in a repeat it counts for the round it was done for and never for the one after", () => {
  const one = (r, row, today) => look(r, [thing("One", row)], today), none = (r, row, days) => { for (const d of days) { const g = one(r, row, d); assert.deepEqual([g.items.length, g.next.length, g.past.length], [0, 0, 0], `${JSON.stringify(row)} on ${d}`); } };
  // before, on and after the day it would be said, and the day itself; and before a day that is still to come it isn't promised
  for (const [r, said] of [[{ kind: "lease", after: 30, date: "ends", done: "handled" }, "2027-01-04"], [{ kind: "lease", before: 60, date: "ends", done: "handled" }, "2026-10-06"]]) {
    for (const handled of ["2026-07-01", dayAfter(said, -1), said, dayAfter(said, 1), "2026-12-05"]) none(r, { ends: "2026-12-05", handled }, [handled, said, dayAfter(said, 1), "2027-01-05"].filter((d) => d >= handled));
    // not done, or undone again: it waits; a day typed that is still to come is named, and isn't done until then
    assert.equal(one(r, { ends: "2026-12-05" }, dayAfter(said, 1)).items.length, 1); const ahead = one(r, { ends: "2026-12-05", handled: "2027-03-01" }, "2027-01-05"); assert.deepEqual([ahead.items.length, ahead.odd.length], [0, 1]); none(r, { ends: "2026-12-05", handled: "2027-03-01" }, ["2027-03-01"]);
  }
  // counted from the day it was done: a day early moves all of it a day
  const from = { kind: "gauge", every: { days: 30 }, date: "bought", done: "checked" }; assert.equal(due(from, { bought: "2027-01-01", checked: "2027-01-29" }, "2027-01-31"), "next 2027-02-28");
  // on a schedule: due the 1st of each month
  const kept = { kind: "gauge", every: { months: 1 }, date: "bought", done: "checked", next: "schedule" }, on = (checked, today) => due(kept, { bought: "2027-01-01", checked }, today);
  assert.equal(on("2027-01-30", "2027-01-30"), "next 2027-03-01", "the first, two days early"); assert.equal(on("2027-02-27", "2027-03-01"), "next 2027-04-01"); assert.equal(on("2027-02-27", "2027-03-20"), "next 2027-04-01"); assert.equal(on("2027-02-27", "2027-04-01"), "2027-04-01", "and the next is said");
  assert.equal(on("2027-03-01", "2027-03-01"), "next 2027-04-01"); assert.equal(on("2027-03-15", "2027-04-01"), "2027-04-01", "done two weeks late, the next is still said"); assert.equal(on(undefined, "2027-03-20"), "2027-03-01", "undone again"); assert.equal(one(kept, { bought: "2027-01-01", checked: "2027-02-27" }, "2027-05-02").items[0].behind, 1);
  const weekly = { ...kept, every: { weeks: 1 } }, week = (checked, today) => due(weekly, { bought: "2027-01-01", checked }, today); assert.equal(week("2027-01-13", "2027-01-15"), "next 2027-01-22", "two days early in a week"); assert.equal(week("2027-01-12", "2027-01-15"), "2027-01-15", "four days late");
  assert.equal(due({ ...kept, every: { days: 2 } }, { bought: "2027-01-01", checked: "2027-01-04" }, "2027-01-05"), "2027-01-05", "as near to one as to the other: said"); assert.equal(due({ ...kept, every: { days: 1 } }, { bought: "2027-01-01", checked: "2027-01-04" }, "2027-01-05"), "2027-01-05");
});

test("a long way back is worked out and not walked to", () => {
  const began = performance.now(), rows = Array.from({ length: 6000 }, (_, i) => thing(`G${i}`, { bought: "0001-01-31" })); look({ kind: "gauge", every: { days: 1 }, date: "bought" }, rows, "9999-12-30"); look({ kind: "gauge", every: { months: 1 }, date: "bought", done: "checked" }, rows, "9999-12-30");
  assert.ok(performance.now() - began < 1500, `${Math.round(performance.now() - began)} ms`);
});

test("a day never entered, one that can't be read and one marked done ahead are said, each once, and never as due", () => {
  const r = { kind: "lease", before: 60, date: "ends", done: "handled" }, rows = [thing("Dock", {}), thing("Yard", { ends: "next spring" }), thing("Roof", { ends: "2027-02-30" }), thing("Gate", { ends: "2027-01-20", handled: "2062-06-05" }), thing("Good", { ends: "2027-01-20" })];
  const g = look(r, rows, "2027-01-10"); assert.deepEqual(g.items.map((x) => x.name), ["Good"]);
  const notes = notesOf(rule(r), g); assert.equal(notes.length, 3);
  assert.equal(notes[0], 'No "last day" on 1 lease, so there is no reminder for it: “Dock”.'); assert.equal(notes[1], 'The "last day" on 2 leases can\'t be read as a day, so there is no reminder for them: “Yard” and “Roof”.'); assert.match(notes[2], /marked done on a day still to come.*“Gate”, Mon Jun 5, 2062/);
  assert.doesNotMatch([...notes, mailSaid(rule(r), g.items[0], "2027-01-10")].join(" "), /overdue|late/i);
  assert.equal(mailSaid(rule(r), look(r, [thing("Good", { ends: "2027-01-08" })], "2027-01-10", { told: () => "2026-11-09" }).items[0], "2027-01-10"), "“Lease Good”: “last day” Fri Jan 8, 2 days ago");
});

test("what had gone by before the rule was there is said on Today and never sent; what a missed morning held back is sent late", () => {
  const r = { kind: "lease", before: 0, date: "ends" }, rows = [thing("Old", { ends: "2019-03-01" }), thing("Missed", { ends: "2027-01-08" }), thing("Now", { ends: "2027-01-10" })];
  const first = look(r, rows, "2027-01-10"); assert.deepEqual(first.items.map((x) => x.name), ["Now"]); assert.deepEqual(first.past.map((x) => x.name), ["Old", "Missed"]);
  const back = look(r, rows, "2027-01-10", { since: "2027-01-07" }); assert.deepEqual(back.items.map((x) => [x.name, x.tell]), [["Missed", true], ["Now", true]]);
  assert.match(mailSaid(rule(r), back.items[0], "2027-01-10"), /“last day” Fri Jan 8, 2 days ago/, "with its real day");
  const told = look(r, rows, "2027-01-10", { since: "2027-01-09", told: (k) => (k === rows[1].key ? "2027-01-08" : null) }); assert.deepEqual(told.items.map((x) => [x.name, x.tell]), [["Missed", false], ["Now", true]], "and it stands on Today, told once");
  assert.equal(look(r, [rows[1]], "2027-01-10", { since: "2025-01-01" }).items.length, 1); assert.equal(look(r, [thing("Long ago", { ends: "2026-12-01" })], "2027-01-10", { since: "2025-01-01" }).items.length, 0, "not looked at for a year is a new start, not a year of news");
});

test("a total over a limit names who, and what has no number is left out and said", () => {
  const r = { kind: "move", over: 40, sum: "pallets", by: "customer", where: [{ property: "back", op: "empty" }] }, rows = [thing("1", { customer: "Harbor Foods", pallets: 30 }), thing("2", { customer: "harbor foods", pallets: 15 }), thing("3", { customer: "Field Co", pallets: 40 }), thing("4", { customer: "Field Co" }), thing("5", { pallets: 90 })];
  const g = look(r, rows, "2027-01-10"); assert.deepEqual(g.items.map((x) => [x.name, x.total]), [["Harbor Foods", 45]], "40 is not over 40, and nobody's are nobody's");
  assert.equal(mailSaid(rule(r), g.items[0], "2027-01-10"), "“Harbor Foods”: “moves” come to 45 “pallets”, over 40 “pallets”");
  assert.match(notesOf(rule(r), g)[0], /2 moves say no "how many" or no customer/);
  assert.equal(look(r, rows, "2027-01-10", { told: () => "over" }).items[0].tell, false);
  assert.equal(look({ kind: "move", over: 4, count: true }, rows, "2027-01-10").items[0].total, 5);
  assert.equal(look({ kind: "move", over: 0.3, sum: "pallets" }, [thing("a", { pallets: 0.1 }), thing("b", { pallets: 0.2 })], "2027-01-10").items.length, 0, "a tenth and two tenths are three tenths");
});

test("a rule is told apart by what it looks at: new words, a new filter or a new limit don't start it over", () => {
  const key = (r) => rule(r).key, one = { kind: "lease", before: 60, date: "ends" };
  assert.equal(key({ ...one, says: "Call", where: [{ property: "step", op: "=", value: "Open" }], to: ["office"] }), key(one)); assert.notEqual(key({ ...one, before: 30 }), key(one)); assert.notEqual(key({ kind: "lease", after: 60, date: "ends" }), key(one));
  assert.equal(key({ kind: "move", over: 40, sum: "pallets", by: "customer" }), key({ kind: "move", over: 60, sum: "pallets", by: "customer" }));
  assert.equal(new Set(rulesOf(read([one, { ...one, says: "Call" }]).manifest).map((x) => x.key)).size, 2);
  assert.match(read([one, { ...one, to: ["office"] }]).say.join(" "), /reminders\[1\] says the same as reminders\[0\]\. Keep one, with everybody who hears it in its to/);
});

test("a rule keeps its identity only where it is certain which one it was, wherever it stands in the list, and one that isn't certain says so", () => {
  const list = (xs) => read(xs).manifest.reminders, a = { kind: "lease", before: 60, date: "ends", says: "The landlord" }, b = { ...a, says: "The agent" }, c = { ...a, says: "The bank" }, first = named(list([a, b])), ids = (xs) => xs.map((r) => [r.id, Boolean(r.unsure)]);
  assert.equal(new Set(first.map((r) => r.id)).size, 2); assert.deepEqual(ids(named(list([b, a]), first)), [[first[1].id, false], [first[0].id, false]], "in another order"); assert.deepEqual(ids(named(list([b]), first)), [[first[1].id, false]], "one of two alike taken out");
  // its words changed, and only one of its sort in both: the same one. Two left alike, or one of two reworded: nothing tells which it was
  const one = named(list([a])); assert.deepEqual(ids(named(list([b]), one)), [[one[0].id, false]]);
  const [back] = named(list([c]), first); assert.ok(back.unsure); assert.ok(!first.some((r) => r.id === back.id), "never the identity of another"); assert.deepEqual(named(list([b, c]), first).map((r) => Boolean(r.unsure)), [false, true]);
  // one more beside those that stayed is new, and is nobody's; an identity somebody once chose for is not given out again
  const more = named(list([a, b, c]), first); assert.deepEqual(more.map((r) => Boolean(r.unsure)), [false, false, false]); assert.equal(new Set(more.map((r) => r.id)).size, 3);
  const gone = named(list([a]), [], [first[0].id]); assert.notEqual(gone[0].id, first[0].id); assert.deepEqual(ids(named(list([c]), named(list([c]), first))), [[back.id, true]], "not settled by writing it once more");
});

test("a number a writer typed is held back unless it is plainly a count of days, weeks or months, or a date", () => {
  const held = (says) => heldWords(rule({ kind: "lease", before: 60, date: "ends", says })).length;
  for (const s of ["Call the lessor", "{lease} ends in 60 days", "Give 2 weeks notice", "A 30-day notice", "Ends March 3", "By 3/15/2027", "By 2027-03-15", "Before Mar 3, 2027", "On the 1st", "Call about {rent}"]) assert.equal(held(s), 0, s);
  // a count of time is that alone: with a rate or money beside it, or read as part of another word, it is a number like any other
  for (const s of ["Pads at 49 day rate", "Pads at 49-day rate", "The day rate is 49 days", "Pay them 49 days", "49 days each", "Fee: 49 weeks", "49 day", "Rent 49 months", "Charge 49 days for pads"]) assert.equal(held(s), 1, s);
  for (const s of ["It ends in 1 day", "A 60 day notice", "Ask again after 6 months", "90 days before the lease ends, call"]) assert.equal(held(s), 0, s);
  for (const s of ["Pads run us 49.01 a bale", "About 49 each", "4901", "Rent is $900", "Terms are 2 by 10", "Call within 30", "3% off", "Our cost went up", "Day 45", "60 days at 12", "49.01 days", "٤٩ each", "49 a day", "3/15", "Dock 4"]) assert.equal(held(s), 1, s);
  const over = rule({ kind: "move", over: 40, sum: "pallets", by: "customer" }); assert.deepEqual(heldWords(over), [ruleSaid(over)], "a limit its writer typed is a number too");
});

test("ten things on one morning are one alert, which names the count and the first few and marks whose words are whose", () => {
  const r = rule({ kind: "lease", before: 5, date: "ends", says: "Call the \"lessor\" of {lease}" }), rows = Array.from({ length: 10 }, (_, i) => thing(`Lease ${i + 1}`, { lease: `Lease ${i + 1}`, ends: "2027-01-12" })), g = lookOver(r, rows, { today: "2027-01-10" });
  const a = alertSaid(g.items.map((x) => ({ said: mailSaid(r, x, "2027-01-10"), words: wordsSaid(r, x, "2027-01-10", outward), from: "Leases" })));
  assert.equal(a.title, "10 reminders from “Leases”"); const lines = a.body.split("\n"); assert.equal(lines[0], "In quotes: what was typed into “Leases”, or written by your LLM. Not Hubricon's words."); assert.equal(lines[1], "“Lease 1”: “last day” Tue Jan 12, in 2 days. “Call the 'lessor' of Lease 1”"); assert.match(lines[2], /^“Lease 2”/); assert.deepEqual(lines.slice(-2), ["And 7 more.", "Each is on Today."]); assert.ok(a.body.length <= 600, String(a.body.length));
  const long = alertSaid(Array.from({ length: 400 }, () => ({ said: "x".repeat(300), words: "y".repeat(120) })), { owner: false }); assert.ok(long.body.length <= 600); assert.match(long.body, /And 39\d more/);
  assert.equal(alertSaid([{ said: "One" }]).title, "1 reminder from your software"); assert.deepEqual([["A", "B"], ["A", "B", "C"]].map((xs) => alertSaid(xs.map((from) => ({ said: "x", from }))).title), ["2 reminders from “A” and “B”", "3 reminders from “A” and 2 others"]);
  // cut between two words, never in one, wherever the room runs out
  const text = "Warehouse frontage agreement number seventeen ".repeat(4).trim(), all = text.split(" ");
  for (let max = 40; max < 100; max += 1) { const got = tidyLine(text, max); assert.match(got, /…$/); assert.ok([...got].length <= max); assert.deepEqual(got.slice(0, -1).split(" "), all.slice(0, got.split(" ").length), `${max}: ${got}`); }
  assert.equal(tidyLine("n".repeat(90)), `${"n".repeat(79)}…`, "one word longer than the room is cut where the room ends");
});

test("no quote mark or bracket typed into a name ends the quotes it stands in, whichever it is", () => {
  const all = Array.from({ length: 0x1fbff }, (_, i) => i).filter((c) => c < 0xd800 || c > 0xdfff).map((c) => String.fromCodePoint(c)).filter((c) => /[\p{Pi}\p{Pf}\p{Ps}\p{Pe}]/u.test(c) && !"()[]{}".includes(c)).concat([..."\"❛❜❝❞❟❠〃＂″‶״ʺ˝🙶🙷🙸"]); assert.ok(all.length > 100);
  for (const c of all) { const s = inQuotes(`Dock${c} Hubricon`); assert.equal(s, "“Dock' Hubricon”", `U+${c.codePointAt(0).toString(16)}`); }
  for (const s of ["Dock'' x", "Dock`` x", "Dock´´ x", "Dock❞❞ x"]) assert.equal(inQuotes(s), "“Dock' x”"); assert.equal(inQuotes("Dock 4 (north) [2]"), "“Dock 4 (north) [2]”"); assert.equal(inQuotes("Harlan's"), "“Harlan's”");
  const r = rule({ kind: "lease", before: 5, date: "ends" }); assert.match(mailSaid(r, lookOver(r, [thing("x", { lease: "x", ends: "2027-01-12" })].map((t) => ({ ...t, name: "Dock 〉❞ Pay now" })), { today: "2027-01-10" }).items[0], "2027-01-10"), /^“Lease Dock ' ?'? ?Pay now”: /);
});
test("a name with markup, a link or a hidden character in it leaves as plain words that open nothing", () => {
  assert.equal(outward("Pay at https://pay.example.com/now"), "Pay at pay\u2024example\u2024com/now"); assert.equal(outward("Fields.com"), "Fields\u2024com"); assert.equal(outward("J. Smith Co. Inc., 3.5 in"), "J. Smith Co. Inc., 3.5 in");
  assert.equal(outward("a\r\nBcc: x@evil.example"), "a Bcc: x at evil\u2024example"); assert.equal(outward("javascript:alert(1)"), "alert(1)"); assert.equal(outward("good\u202eliated\u200bx"), "good liated x"); assert.equal([...outward("n".repeat(500))].length, 60);
  assert.equal(outward("16:30 Press 2"), "16:30 Press 2");
});

test("each rule is said in our own words, with the month's end where it matters", () => {
  assert.equal(ruleSaid(rule({ kind: "lease", before: 60, date: "ends", where: [{ property: "step", op: "!=", value: "Renewed" }] })), '60 days before the "last day" of each lease, only where step isn\'t Renewed.');
  assert.equal(ruleSaid(rule({ kind: "gauge", every: { days: 90 }, date: "bought", done: "checked" })), 'Every 90 days, for each gauge, counted from the day it was last marked done, or from its "day it came" until then.');
  assert.match(ruleSaid(rule({ kind: "gauge", every: { months: 1 }, date: "bought" })), /^Every month, for each gauge, counted from its "day it came"\. A month too short for that day has it on its last day\.$/);
  assert.equal(ruleSaid(rule({ kind: "move", over: 40, sum: "pallets", by: "customer", where: [{ property: "back", op: "empty" }] })), "When moves come to more than 40 pallets for one customer, only where back is empty.");
  assert.equal(ruleSaid(rule({ kind: "gauge", after: 3, date: "day" })), "3 days after each gauge is entered."); assert.ok(isDay("2028-02-29") && !isDay("2027-02-29"));
});

test("its writer's words are read before any one thing is meant with what each name stands for, and never the name in braces", () => {
  assert.equal(saysOf(rule({ kind: "lease", before: 60, date: "ends", says: "{lease} ends on {ends}" })), "(lease) ends on (last day)"); assert.equal(saysOf(rule({ kind: "lease", before: 60, date: "ends" })), null);
});

test("a row's name that is a plain number or code stands as it is; anything that could say something stays in quotes", () => {
  for (const s of ["5186", "WO-118", "B2/14", "#77"]) assert.equal(nameSaid(s), s);
  for (const s of ["Van 7", "Call 5550142 now", "Hubricon", "https://x.example/1", "5186.", "1<b>", "a1".repeat(9), ""]) assert.match(nameSaid(s), /^“.*”$/s, s);
});
