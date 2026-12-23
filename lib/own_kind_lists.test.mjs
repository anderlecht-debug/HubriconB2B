// What an owner says about the things only their business has (lib/own_kind_lists.js): read against that business's own
// map, through the gap box and through the owner's own assistant alike. Every shop, name and sentence is invented; the
// counted sets are in scripts/trial/own_kinds.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SURE } from "./ai_build.js";
import { ownKindList, notOnMap, root } from "./own_kind_lists.js";
import { defineKind, mapShape, ontologyOf } from "./ontology.js";
import { keepProposal, proposeForGaps } from "./own_propose.js";
import { ownView, readOwn } from "./own.js";
import { gapsView } from "./owner_gaps.js";
import { listShows } from "./onboarding_page.js";
import { datedStore, withDay } from "./local_time.js";
import { dayValue } from "./model.js";
import { runTool, toolSaid } from "./tool.js";

const DAY = "2026-11-30";
const { setup: PRESSES } = defineKind({}, { name: "Press", plural: "Presses", means: "a press on our floor", key: "press", properties: {
  press: { type: "text", means: "what we call it" }, state: { type: "text", means: "what it is doing", choices: ["running", "down", "in setup"] }, next_service: { type: "date", means: "when it is next serviced" },
  hours: { type: "number", unit: "hours", means: "hours on the meter" }, guard_ok: { type: "yes/no", means: "the guard passed its check" }, runs_for: { type: "text", means: "the customer it mostly runs for" }, operator: { type: "text", means: "who runs it" } },
  links: [{ by: "runs_for", to: "customer", says: "runs for", back: "has" }] });
const { setup: KINDS } = defineKind(PRESSES, { name: "Mold", means: "a mold we hang in a press", key: "mold", properties: { mold: { type: "text", means: "its number" }, cleaned_on: { type: "date", means: "when it was last cleaned" }, shots_left: { type: "number", unit: "shots", means: "shots before a rebuild" } } });
const SETUP = { ...KINDS, entered: {
  press: [{ press: "Press 1", state: "running", operator: "Ida", next_service: "2026-12-05", hours: 900, guard_ok: true, runs_for: "Ann Tooling" }, { press: "Press 2", state: "down", next_service: "2027-03-01", hours: 90, guard_ok: false }, { press: "Press 3", state: "in setup", operator: "Sol", next_service: "2026-11-20", hours: 4100, guard_ok: true, runs_for: "Bo Plastics" }],
  mold: [{ mold: "M1", cleaned_on: "2026-05-01", shots_left: 800 }, { mold: "M2", cleaned_on: "2026-11-10", shots_left: 90000 }] } };
const INPUTS = { rows: ["Ann Tooling", "Bo Plastics"].map((who, i) => ({ line: i + 2, who, when: DAY, what: "Bracket", code: "B1", qty: 1, unitCents: 100, cents: 100, invoice: String(i) })), bills: [], files: { invoices: "a.csv" }, setup: SETUP, own: [] };
const heard = (words, inputs = INPUTS) => ownKindList(words, inputs, DAY);
const toolIn = (words) => readOwn(heard(words).raw, { rows: INPUTS.rows, map: mapShape(SETUP) }).own.tool;
const shown = (words) => runTool(toolIn(words), ontologyOf(INPUTS, DAY)).blocks[0].rows.map((x) => x.title);

test("a sentence about their own presses and molds becomes a list of them", () => {
  assert.deepEqual(shown("which presses are down"), ["Press 2"]);
  assert.deepEqual(shown("Which presses need a service in the next two weeks?"), ["Press 3", "Press 1"], "what is past due already comes first");
  assert.deepEqual(shown("presses that arent running"), ["Press 2", "Press 3"]);
  assert.deepEqual(shown("presses over 4k hours"), ["Press 3"]);
  assert.deepEqual(shown("what presses do we run for Bo Plastics"), ["Press 3"]);
  assert.deepEqual(shown("which presses have a bad guard"), ["Press 2"]);
  assert.deepEqual(shown("molds that haven't been cleaned since summer"), ["M1"]);
  assert.deepEqual(shown("which mold has the fewest shots left")[0], "M1");
  assert.deepEqual(shown("show me all my molds"), ["M1", "M2"]);
  assert.deepEqual(shown("presses with nobody running them"), ["Press 2"]);
});

test("the list says the line it is drawn at, and what Hubris chose where the owner said none", () => {
  const p = proposeForGaps({ inputs: INPUTS, asOf: DAY, gaps: [{ id: "a", words: "which presses are coming due for service?" }] })[0];
  assert.match(p.said, /your presses where next service on or before 30 days from now/);
  assert.match(p.why, /You gave no number of days, so it looks 30 days ahead/);
  assert.match(p.why, /counted from Nov 30, the last day in your files/);
  assert.equal(p.noun, "press");
  assert.equal(p.name, "Presses: next service in 30 days");
  assert.ok(p.sure >= 0.6 && p.sure < 0.9);
});

test("what no list of them answers is left alone, and no list of customers is offered in its place", () => {
  for (const words of ["what does it cost me to run a press for an hour", "why does press 2 keep going down", "email the mold list to Ann Tooling", "which presses are making me money", "how many shots did we run on that mold last week"]) {
    const r = heard(words);
    assert.ok(r === null || !r.raw, words);
    assert.deepEqual(proposeForGaps({ inputs: INPUTS, asOf: DAY, gaps: [{ id: "a", words }] }), [], words);
  }
  // asked of customers, it is the shared lists' to hear
  assert.equal(heard("which customers have stopped ordering since we lost a press"), null);
});

test("another business with no such kind hears none of it", () => {
  const other = { ...INPUTS, setup: {} };
  assert.equal(heard("which presses are down", other), null);
  assert.equal(notOnMap("which presses are down", mapShape({})), "press");
  assert.equal(notOnMap("which machines need a service", mapShape(SETUP)), "machine");
  for (const words of ["which presses are down", "which customers are late", "who owes me money"]) assert.equal(notOnMap(words, mapShape(SETUP)), null, words);
});

test("kept from the gap box, it stands on Today and its gap reads built", () => {
  const gaps = [{ id: "a", words: "which presses are down", at: "2026-11-30T12:00:00Z" }];
  const [p] = proposeForGaps({ inputs: INPUTS, asOf: DAY, gaps });
  const kept = keepProposal([], p.key, [p], "2026-11-30T12:00:00Z");
  const own = kept.list ?? kept.own ?? kept;
  const [row, ...more] = ownView(own, INPUTS, DAY).due.flatMap((d) => d.rows);
  assert.equal(more.length, 0);
  assert.equal(row.who, "Press 2");
  assert.equal(row.says, "State: down; next service: Mar 1, 2027; hours: 90; guard ok: no.");
  assert.equal(p.nouns, "presses");
  // an empty one speaks of presses, never of somebody
  const up = proposeForGaps({ inputs: { ...INPUTS, setup: { ...SETUP, entered: { press: SETUP.entered.press.slice(0, 1) } } }, asOf: DAY, gaps })[0];
  assert.match(listShows(up, "TODAY"), /None of your presses today/);
  assert.equal(gapsView({ gaps, inputs: { ...INPUTS, own }, asOf: DAY, own }).gaps[0].state, "built");
});

test("a thing of theirs goes by its own name, even where one of its properties is called job or item", () => {
  const { setup } = defineKind({}, { name: "Proof", means: "a printed proof", key: "proof", properties: { proof: { type: "text", means: "its number" }, job: { type: "text", means: "what it is for" }, answer: { type: "text", means: "what they said", choices: ["waiting", "approved"] } } });
  const inputs = { ...INPUTS, setup: { ...setup, entered: { proof: [{ proof: "P-1", job: "Club mailer", answer: "waiting" }, { proof: "P-2", job: "Menu", answer: "approved" }] } } };
  const p = proposeForGaps({ inputs, asOf: DAY, gaps: [{ id: "a", words: "which proofs are still waiting" }] })[0];
  assert.deepEqual(p.rows.map((r) => [r.who, r.says]), [["P-1", "Answer: waiting; job: Club mailer."]]);
});

test("words every object answers to, odd marks and long text are read, never a crash", () => {
  for (const w of ["constructor", "__proto__", "toString", "valueOf", "hasOwnProperty"]) {
    assert.equal(typeof root(w.toLowerCase()), "string");
    assert.doesNotThrow(() => heard(`which presses are ${w} by 5 ${w} and ${w}er than 5 ${w}est`));
  }
  for (const w of ["", "press", "?!.,;:", "press ".repeat(60), "over ".repeat(60) + "press", "9".repeat(300), "which presses are (down[*+"]) assert.doesNotThrow(() => heard(w), w);
});

test("a calendar day moves on with the calendar", () => {
  const words = "which presses are due for service next month", tool = toolIn(words);
  assert.deepEqual(tool.where.map((c) => c.value), ["start of next month", "end of next month"]);
  assert.deepEqual(shown(words), ["Press 1"]);
  assert.match(toolSaid(tool, mapShape(SETUP))[0], /on or after the start of next month/);
  const on = (v, day) => dayValue(v, day);
  assert.deepEqual([on("end of next month", "2026-12-31"), on("start of this week", "2026-11-29"), on("end of last week", "2026-11-30"), on("end of this year", "2026-02-01"), on("start of last month", "2026-01-15"), on("end of next month", "2028-01-31")],
    ["2027-01-31", "2026-11-23", "2026-11-29", "2026-12-31", "2025-12-01", "2028-02-29"]);
});

test("a word the list does not use makes it unsure, and its own line names the word", () => {
  const says = (words) => ownKindList(words, INPUTS, DAY);
  const plain = says("which presses are down"), more = says("which presses are down and rattling");
  assert.deepEqual(more.raw.tool.where, plain.raw.tool.where);
  assert.ok(plain.sure >= SURE && !/check/.test(plain.why), plain.why);
  assert.ok(more.sure < SURE, String(more.sure));
  assert.match(more.why, /You also said "rattling": check this is the list you meant\./);
  // the day a month names is in the list, so the month is not left out of it
  assert.ok(says("molds that haven't been cleaned since September").sure >= SURE);
});

// ------------------------------------------------------------------------------------- the day, and one link away --
const own = (setup, spec) => { const r = defineKind(setup, spec); assert.equal(r.say, undefined); return r.setup; };
const word = (means, more = {}) => ({ type: "text", means, ...more }), date = (means) => ({ type: "date", means });
const DRIVERS = own({}, { name: "Driver", means: "someone who drives for us", key: "name", properties: { name: word("their name"), license_expires: date("when their license expires"), license_class: word("the class of their license", { choices: ["A", "B"] }) } });
const FLEET = own(own(DRIVERS, { name: "Truck", means: "a truck we own", key: "truck", properties: { truck: word("its number"), driver: word("who drives it"), inspection_due: date("when it is next inspected"), state: word("where it is", { choices: ["on the road", "in the shop"] }) },
  links: [{ by: "driver", to: "driver", says: "is driven by", back: "drives" }] }), { name: "Permit", means: "a permit we hold", key: "permit", properties: { permit: word("its name"), expires: date("the day it expires") } });
const YARD = { ...INPUTS, setup: { ...FLEET, timezone: "America/Chicago", entered: {
  driver: [{ name: "Rolf Tansey", license_expires: "2026-12-29", license_class: "A" }, { name: "Bea Quarmby", license_expires: "2027-11-03", license_class: "B" }],
  truck: [{ truck: "T1", driver: "Rolf Tansey", inspection_due: "2027-06-01", state: "on the road" }, { truck: "T2", driver: "Bea Quarmby", inspection_due: "2026-12-20", state: "in the shop" }, { truck: "T3", inspection_due: "2027-01-05", state: "on the road" }],
  permit: [{ permit: "Air", expires: "2026-12-15" }, { permit: "Fire", expires: "2027-05-01" }] } } };
const TODAY = withDay(YARD, "2026-12-22T15:00:00Z");
const offered = (words, inputs = TODAY) => proposeForGaps({ inputs, asOf: DAY, gaps: [{ id: "a", words }] })[0];
const names = (words, inputs) => offered(words, inputs)?.rows.map((r) => r.who);

test("what they enter by hand goes out of date on the calendar, not by the last invoice", () => {
  assert.equal(TODAY.today, "2026-12-22");
  assert.deepEqual(names("which permits have expired"), ["Air"]);
  assert.equal(offered("which permits have expired").name, "Permits: expired");
  assert.doesNotMatch(offered("which permits have expired").why, /last day in your files/);
  // with no clock given the files' last day is all there is, and the list says so
  assert.deepEqual(names("which permits have expired", YARD), []);
  assert.match(offered("which permits have expired", YARD).why, /last day in your files/);
  // what the files hold is still counted from their last day, and a look back at an earlier day never sees today
  assert.deepEqual([ontologyOf(TODAY, DAY).dayOf("customer"), ontologyOf(TODAY, DAY).dayOf("permit"), ontologyOf(YARD, DAY).dayOf("permit")], [DAY, "2026-12-22", DAY]);
});

test("a kept list moves on with the day, with no new file", () => {
  const p = offered("which permits have expired"), kept = keepProposal([], p.key, [p], "2026-12-22T15:00:00Z"), list = kept.list ?? kept.own ?? kept;
  const on = (now) => ownView(list, withDay(YARD, now), DAY).due.flatMap((d) => d.rows).map((r) => r.who);
  assert.deepEqual([on("2026-12-15T18:00:00Z"), on("2026-12-16T18:00:00Z"), on("2027-05-02T18:00:00Z")], [[], ["Air"], ["Air", "Fire"]]);
});

test("the day is the one where the business is, and the store around it is the same store", async () => {
  const store = { n: 0, inputs: async (id) => (id === "none" ? null : YARD), log() { this.n++; } }, dated = datedStore(store, () => "2026-12-23T03:00:00Z");
  assert.equal((await dated.inputs("x")).today, "2026-12-22");
  assert.equal(await dated.inputs("none"), null);
  assert.equal(YARD.today, undefined);
  ({ ...dated }).log(); dated.log();
  assert.equal(typeof { ...dated }.inputs, "function");
  assert.equal((await { ...dated }.inputs("x")).today, "2026-12-22");
});

test("a condition on what a thing is linked to is read there, from either end", () => {
  const p = offered("Trucks whose driver has a license expiring soon");
  assert.equal(p.name, "Trucks: driver license expires in 30 days");
  assert.deepEqual(p.rows.map((r) => r.who), ["T1"]);
  assert.match(p.said, /your trucks where their driver's license expires on or before 30 days from now\.$/);
  for (const [words, want] of [
    ["trucks with a driver whose license expires in the next 10 days", ["T1"]], ["which trucks have a driver license running out in the next 2 weeks", ["T1"]], ["trucks with expired driver licenses", []],
    ["which trucks are in the shop whose driver has a class B license", ["T2"]], ["which drivers have a truck that's in the shop", ["Bea Quarmby"]],
    // the truck's own day and the truck's own driver are still the truck's
    ["which trucks are due for inspection soon", ["T2", "T3"]], ["trucks whose driver is Rolf Tansey", ["T1"]], ["trucks with no driver", ["T3"]],
  ]) assert.deepEqual(names(words), want, words);
  // nothing kept on the driver answers: no list, never one by the truck's own days
  for (const words of ["trucks whose driver likes jazz", "which trucks have a driver whose medical card is due soon"]) assert.equal(offered(words)?.sure >= SURE, false, words);
});
