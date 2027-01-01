// A board or a calendar asked for in the owner's own words (lib/board_views.js viewAsked): the very list the kind's own
// page offers, or nothing where the words ask for more, less or something else. Every business and sentence is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { viewAsked, viewKey, viewProposals } from "./board_views.js";
import { checkKind } from "./ontology.js";
import { sameList } from "./own.js";
import { keepProposal, proposeForGaps } from "./own_propose.js";
import { businessScreen } from "./owner_business.js";

const DAY = "2026-10-21";
const kind = (name, properties, more = {}) => { const c = checkKind({ name, means: `Each ${name.toLowerCase()} we have.`, properties, ...more }); assert.ok(c.kind, c.say); return c.kind.spec; };
const text = (means) => ({ type: "text", means }), day = (means) => ({ type: "date", means }), oneOf = (means, choices) => ({ type: "text", means, choices });
const KINDS = {
  machine: kind("Machine", { machine: text("its name"), state: oneOf("how it stands", ["Running", "Waiting on parts", "Down"]), leased: { type: "yes/no", means: "whether it is leased" }, last_service: day("when it was last serviced"), next_service: day("when it is serviced next"), bay: text("where it stands") }),
  permit: kind("Permit", { permit: text("its number"), city: text("who gave it"), expires: day("the day it runs out"), posted: { type: "yes/no", means: "whether it is on the wall" } }),
  mold: kind("Mold", { mold: text("its number"), color: oneOf("the color of its tag", ["red", "green"]), finish: oneOf("its finish", ["matte", "gloss"]), cleaned_on: day("when it was cleaned") }),
};
const rowsOf = (what) => ["Harlow Machine", "Borden Tool"].map((who, i) => ({ line: i + 2, who, invoice: `A${i}`, when: `2026-10-0${i + 1}`, what, code: "HB-8", qty: 2, unitCents: 100, cents: 200 }));
const inputsOf = (kinds, what = "Hex bolt") => ({ rows: rowsOf(what), bills: [], own: [], files: { invoices: "MADE-UP-sales.csv" }, setup: { kinds, entered: {
  machine: [{ machine: "Press 1", state: "Running", next_service: "2026-10-25" }, { machine: "Lathe 3", state: "Down" }], permit: [{ permit: "P-1", expires: "2026-11-02" }],
  job: [{ job: "J-1", account: "Harlow Machine", what: "Brackets", due: "2026-10-28", status: "open" }], quote: [{ quote: "Q-1", account: "Harlow Machine", date: "2026-10-03", what: "Gate", total_usd: 300, status: "open" }] } } });
const IN = inputsOf(KINDS);
const gap = (words, inputs = IN) => proposeForGaps({ inputs, asOf: DAY, gaps: [{ id: "g", words }] })[0] ?? null;
/** The key of the view a sentence was given, by what the list shows, through the path a gap takes. */
const got = (words, inputs = IN) => { const p = gap(words, inputs); return p && p.own.tool ? viewProposals(inputs).find((v) => sameList(v.own, p.own))?.key ?? null : null; };

const ASKS = [
  ["put my machines on a board by state", "view:board:machine:state"],
  ["Put my machines on a board by stage.", "view:board:machine:state"],
  ["can you put every machine on a board?", "view:board:machine:state"],
  ["I'd like a board of our machines by status", "view:board:machine:state"],
  ["a kanban of my machines", "view:board:machine:state"],
  ["show me the machines on a kanban board, a column for each state", "view:board:machine:state"],
  ["put the machines on a board by leased", "view:board:machine:leased"],
  ["molds on a board by color", "view:board:mold:color"],
  ["show my permits on a calendar", "view:calendar:permit:expires"],
  ["I want to see my permits on a calendar by when they run out", "view:calendar:permit:expires"],
  ["set up a calendar of permit renewals", "view:calendar:permit:expires"],
  ["we need a permit calendar", "view:calendar:permit:expires"],
  ["show me my machines on a calendar by next service", "view:calendar:machine:next_service"],
  ["a calendar for the machines by last service please", "view:calendar:machine:last_service"],
  ["put my jobs on a board", "view:board:job:status"],
  ["give us a job board by status", "view:board:job:status"],
  ["show all our jobs on a calendar by due date", "view:calendar:job:due"],
  ["when are jobs due, on a calendar", "view:calendar:job:due"],
  ["can we see our quotes on a board", "view:board:quote:status"],
  ["lay out the quotes in a status board", "view:board:quote:status"],
];
test("a board or a calendar asked for in many ways is the one the kind's page offers, and Hubris is sure", () => {
  for (const [words, key] of ASKS) { assert.equal(got(words), key, words); assert.equal(gap(words).sure, 0.95, words); assert.equal(gap(words).asked, words); }
  assert.equal(gap(ASKS[0][0]).why, "Your machines on a board by state, the same one the page of your machines opens.");
  assert.equal(gap("my permits on a calendar").when, viewProposals(IN).find((p) => p.key === "view:calendar:permit:expires").when);
});

const NOT = [
  // words left over: a view would leave out part of what was asked
  "put my late machines on a board by state", "show permits for Harlow Machine on a calendar", "show my jobs over $500 on a board", "put the machines that are down on a board", "show my permits on a calendar for next month",
  "put my machines on a board by bay", "show open jobs on a board", "put Press 1 on a board by state",
  // no view, more than one, or none of that sort
  "put my machines on a calendar", "put my machines on a calendar by service", "put my molds on a board", "put my molds on a board by stage", "put my machines and permits on a board", "show my jobs on a board and a calendar", "show my quotes on a calendar", "put my customers on a board",
  // a board or a calendar that is not a view
  "put my machines on a circuit board", "which jobs need a cutting board", "how many board feet are in our jobs", "get my jobs on board", "show our jobs to the board of directors", "a board of directors for my jobs", "show permits by calendar year", "show me my calendar jobs",
  // told, refused, or one thing to do
  "we put our jobs on a board by status", "our permits are on a calendar", "I don't want my machines on a board", "put this job on the board", "put a permit on the calendar", "take my jobs off the calendar", "put my permits on my calendar", "put my permits on my google calendar", "email me a calendar of my permits",
];
test("what is not plainly one whole view is left to the rest of the ear, and never becomes a board or a calendar", () => {
  for (const words of NOT) {
    assert.equal(viewAsked(words, IN), null, words);
    const p = gap(words);
    assert.ok(!p?.own.tool?.blocks.some((b) => b.block === "board" || b.block === "calendar"), words);
  }
  for (const words of ["", null, undefined, "board", "a board by", "calendar"]) assert.equal(viewAsked(words, IN), null);
});

test("where boards or calendars are what they sell or keep, only a sentence that cannot mean those is a view", () => {
  const yard = inputsOf(KINDS, "Pine board 1x6"), printer = inputsOf(KINDS, "Wall calendar 2027");
  assert.equal(viewAsked("show my jobs on a board", yard), null);
  assert.equal(viewAsked("a calendar for my jobs", printer), null);
  assert.equal(got("show my jobs on a board by status", yard), "view:board:job:status");
  assert.equal(got("put my jobs on a kanban board", yard), "view:board:job:status");
  assert.equal(got("show my jobs on a calendar", printer), "view:calendar:job:due");
  const decks = inputsOf({ ...KINDS, board: kind("Board", { board: text("its number"), stage: oneOf("how far along it is", ["cut", "glued"]) }) });
  assert.equal(viewAsked("show me my board by stage", decks), null);
  assert.equal(viewAsked("show my jobs on a board", decks), null);
  assert.equal(got("put my boards on a board by stage", decks), "view:board:board:stage");
});

test("a kind is known by the word it ends on only where no other ends on it", () => {
  const own = kind("Countertop job", { job_no: text("its number"), stage: oneOf("how far along it is", ["cut", "polished"]) });
  const shop = inputsOf({ countertop_job: own, sewing_machine: kind("Sewing machine", { machine: text("its name"), condition: oneOf("how it is", ["good", "worn"]) }) });
  assert.equal(viewAsked("put my jobs on a board by stage", shop), null, "their countertop jobs or the jobs logged in Hubris");
  assert.equal(got("put my countertop jobs on a board by stage", shop), "view:board:countertop_job:stage");
  assert.equal(got("put my machines on a board", shop), "view:board:sewing_machine:condition");
});

test("kept from the owner's words, it is the one the kind's page says is kept, and no other view is", () => {
  const p = gap("put my machines on a board by state"), key = viewKey("machine", { view: "board", by: "state" });
  const { list } = keepProposal([], p.key, [p], "2026-10-21T09:00:00Z"), inputs = { ...IN, own: list };
  assert.equal(list[0].proposed, "g:g");
  const page = (by, own) => businessScreen(own, { thing: "machine", view: "board", by }, { day: DAY });
  assert.match(page("state", inputs), /You have this one on/);
  assert.ok(!page("state", inputs).includes(`data-own-keep="${key}"`));
  assert.ok(page("state", IN).includes(`data-own-keep="${key}"`));
  assert.match(page("leased", inputs), /data-own-keep="view:board:machine:leased"/);
});
