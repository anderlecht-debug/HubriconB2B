// Questions about what only one shop keeps (lib/ask_own.js), asked of sheets that came in as files. A piano workshop: every name, number and day is invented.
import assert from "node:assert/strict";
import test from "node:test";
import { ROLES, seatOf, veil } from "./access.js";
import { ask, examples } from "./ask.js";
import { answerCard } from "./ask_page.js";
import { ontologyOf } from "./ontology.js";
import { ownFrom, sortPile } from "./pile.js";
import { keepLists } from "./pile_keep.js";
import { readAnyFile } from "./owner_route.js";

const TODAY = "2026-06-10", WHO = ["Ash Hall", "Bay Chapel", "Cy Ready Rooms"];
const sales = Array.from({ length: 12 }, (_, i) => ({ when: `2026-0${1 + (i % 5)}-1${i % 9}`, order: `${900 + i}`, who: WHO[i % 3], what: "Tuning", qty: 1, unitCents: 9000, cents: 9000, kind: null, status: "paid", due: null }));
const SHEETS = {
  "Restorations.csv": `Job no,Customer,Came in,Promised,Stage,Who,Quote,Went out,Notes
P-1,Ash Hall,2026-02-03,2026-03-20,Done - delivered,Ines,1800,2026-03-18,
P-2,Bay Chapel,2026-03-02,2026-04-15,Done - collected,Otto,950,2026-04-20,
P-3,Cy Ready Rooms,2026-04-06,2026-05-20,Waiting on strings,Ines,2400,,
P-4,Ash Hall,2026-05-04,2026-06-25,Waiting on strings,Otto,,,
P-5,Bay Chapel,2026-05-11,2026-06-05,Quoted - waiting on OK,Ines,700,,
P-6,Ash Hall,2026-05-18,2026-07-01,On the bench,Otto,3100,,ask about strings
P-7,Cy Ready Rooms,2026-06-01,,Ready to collect,Ines,400,,
P-8,Ash Hall,2026-06-02,2026-07-10,Not started,Otto,520,,
`,
  "Loan pianos.csv": `Loan no,Piano,Where is it,Went out,Due back,Came back
L-1,Upright 48,Ash Hall,2026-04-01,2026-05-01,2026-04-29
L-2,Upright 52,Bay Chapel,2026-04-20,2026-06-01,
L-3,Baby grand,Cy Ready Rooms,2026-05-10,2026-06-17,
L-4,Spinet,,,,
L-5,Studio,Ash Hall,2026-05-30,2026-07-30,
`,
};
const inputs = (() => {
  const files = Object.entries(SHEETS).map(([name, text]) => ({ name, at: null, sheets: [{ name: "", text, marks: {} }] })), { tables } = sortPile(files, { read: readAnyFile }), was = ontologyOf({ rows: sales, setup: {} });
  const { setup } = keepLists({}, ownFrom(tables, { ont: was }).kinds, { at: `${TODAY}T12:00:00.000Z`, day: TODAY }); return { rows: sales, setup, files: {}, today: TODAY };
})();
const ont = ontologyOf(inputs), put = (q, map = ont) => ask(q, { inputs, ont: map, day: TODAY }), said = (a) => [a.say].flat().map((x) => x?.t ?? x).join(""), which = (a) => a.rows.map((r) => r.cells[0]);

test("things of the shop's own are counted and listed by the words that stand on their sheet", () => {
  for (const [q, want] of [["How many restorations are waiting on strings", ["P-3", "P-4"]], ["which restorations are on the bench?", ["P-6"]], ["Which restorations are for Bay Chapel", ["P-2", "P-5"]],
    ["which restorations came in last month", ["P-4", "P-5", "P-6"]], ["which restorations haven't gone out", ["P-3", "P-4", "P-5", "P-6", "P-7", "P-8"]], ["restorations with no quote", ["P-4"]], ["which restorations have a quote over 2000", ["P-3", "P-6"]],
    ["which restorations are not started", ["P-8"]], ["which restorations are late", ["P-3", "P-5"]], ["which restorations are ready", ["P-7"]], ["which restorations is Otto waiting on strings", ["P-4"]]]) {
    const a = put(q); assert.equal(a.state, "answer", `${q}: ${said(a)}`); assert.deepEqual(which(a).sort(), want, q); assert.equal(a.total, want.length); assert.match(a.from, /^Restorations\.csv, sent Jun 10, 2026$/);
  }
  assert.match(said(put("how many restorations are waiting on strings")), /^2 restorations have “Waiting on strings” under Stage\.$/);
  assert.ok(put("how many restorations are waiting on strings").notes.some((x) => /“Quoted - waiting on OK”/.test(x)), "what is like it and was not counted is said");
  assert.deepEqual(put("how many restorations by who").rows.map((r) => r.cells), [["Ines", 4], ["Otto", 4]]);
});

test("what was lent: out, not back and late are three things, and one that came back or never left is in none", () => {
  for (const q of ["Which loan pianos are not back yet", "which loan pianos haven't come back", "which loan pianos are out"]) assert.deepEqual(which(put(q)), ["L-2", "L-3", "L-5"], q);
  assert.deepEqual(which(put("which loan pianos are late")), ["L-2"]); assert.deepEqual(which(put("which loan pianos are overdue")), ["L-2"]);
  assert.deepEqual(which(put("which loan pianos are due back next week")), ["L-3"]);
  const a = put("which loan pianos does Ash Hall have"); assert.equal(a.total, 2); assert.match(said(a), /1 of them is out now/, "the one that came back is not with them");
});

test("a word it can't place, a day that could be either, or words half there: it says so and counts nothing", () => {
  for (const [q, why] of [["how many restorations are waiting on felt", /“waiting on felt”.*Under Stage they say/], ["which restorations are urgent", /“urgent”/], ["which restorations are in", /“in”/], ["which restorations are not waiting on strings", /“not”/],
    ["how many restorations last month", /Came in, Promised and Went out/], ["which restorations were open last month", /can't put last month together with what is open/], ["which loan pianos are finished", /no column that says/], ["which loan pianos are due", /Say by when/],
    ["which restorations did Ines do", /“do”/], ["which restorations are due by july", /“by”/], ["which loans are late", /./], ["oldest restorations by Ines?", /./]]) {
    const a = put(q); assert.equal(a.state, "unsure", `${q}: ${said(a)}`); assert.match(said(a), why, q); for (const o of a.offers) assert.equal(put(o).state, "answer", `${q} offers ${o}`);
  }
});

test("the invoices still answer what is theirs, a name alone is a search, and one question of their own is offered", () => {
  assert.match(said(put("how much did we sell in may")), /^You sold \$/); assert.equal(put("restorations").state, "none");
  const own = examples(ont, { inputs, day: TODAY }); assert.ok(own.some((q) => /loan pianos|restorations/.test(q)), own.join(" | "));
  const html = answerCard(put("how many restorations are waiting on strings"), { href: (p) => `#${p.thing}/${p.key}` }); assert.match(html, /href="#restoration\/[^"]+">P-3</);
});

test("a kind or a column a role may not see is never counted for them", () => {
  for (const role of Object.keys(ROLES)) {
    const map = veil(ont, seatOf(role)), a = put("which restorations have a quote over 2000", map);
    if (map.hides?.("restoration") || map.hides?.("restoration", "quote")) assert.notEqual(a.state, "answer", role); else assert.equal(a.total, 2, role);
  }
  const shut = Object.assign(Object.create(ont), { hides: (k, p = null) => k === "restoration" || p === "quote" });
  assert.equal(put("how many restorations are waiting on strings", shut).state, "hidden");
});
