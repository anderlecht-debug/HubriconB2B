// How the figures an owner's own AI made up are said (lib/worked_out.js): from the sum itself, wherever the figure stands, until
// the owner changes that sum. Every name here is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { keepVersion, putBack } from "./argo.js";
import { SHARED } from "./ontology.js";
import { ownResult, ownSaid, toolOf } from "./own.js";
import { checkTool, runTool } from "./tool.js";
import { ontologyOf } from "./ontology.js";
import { turned } from "./knobs.js";
import { listsOf } from "./today_lists.js";
import { rowsOnLists } from "./work.js";
import { mondayLists } from "./owner_mornings.js";
import { listOut, paperOf } from "./get_out.js";
import { seatOf } from "./access.js";
import { inQuotes } from "./ai_words.js";
import { nameIn, aiSaid, marked, ofAi, withAi, workedSaid, workings } from "./worked_out.js";

const P = (property) => ({ property }), N = (number) => ({ number }), O = (op, a, b) => ({ op, a, b }), sum = (property, where) => ({ sum: { path: ["places"], property, ...(where ? { where } : {}) } });
const calc = (name, formula, more = {}) => ({ id: name, block: "calculation", name, unit: "$", formula, ...more }), table = (...show) => ({ id: "t", block: "table", show });
const list = (blocks, more = {}) => { const got = checkTool({ name: "Who owes me most", of: "customer", blocks }); assert.ok(got.tool, got.say); return { name: "Who owes me most", asked: "who owes me the most", every: "day", proposed: "ai:1", tool: got.tool, ...more }; };
const said = (blocks) => { const own = list(blocks); return inQuotes(workedSaid(workings(marked(own.tool, own), SHARED))); };
const owed = calc("still_owed", O("*", P("open_usd"), P("orders")));
const row = (when, who, cents, order, paid = null) => ({ when, who, what: "Widget", code: "W1", qty: 1, unitCents: cents, cents, order, invoice: order, due: when, paid, line: Number(order) + 1 });
const rows = [row("2026-04-01", "Made-Up One", 10000, "1"), row("2026-05-01", "Made-Up One", 10000, "2", "2026-05-20"), row("2026-05-20", "Made-Up Two", 20000, "3")];

test("a sum is said in the map's own words, read from left to right, with no word of the AI's in it", () => {
  assert.equal(said([owed, table("account", "still_owed")]), "What your AI calls “Still owed” is money open, times orders.");
  assert.equal(said([calc("overdue", sum("left_usd", [{ property: "days_past_due", op: ">", value: 0 }])), table("account", "overdue")]), "What your AI calls “Overdue” is the total money left to pay on its orders where days past due over 0.");
  assert.equal(said([calc("a", O("*", O("-", P("open_usd"), N(100000)), O("+", P("orders"), N(1)))), table("account", "a")]), "What your AI calls “A” is (money open, less 100,000), times (orders, plus 1).");
  assert.equal(said([calc("change", O("pct", P("spend_usd"), P("open_usd")), { unit: "%" }), table("account", "change")]), "What your AI calls “Change” is how far spend is above or below money open, in %.");
  assert.equal(said([calc("place", undefined, { formula: undefined, rank: { by: "open_usd" }, unit: undefined }), table("account", "place")]), "What your AI calls “Place” is its place by money open, most first.");
});

test("a plain field under another name says the field; under its own name it needs nothing said", () => {
  assert.equal(said([calc("overdue", P("spend_usd")), table("account", "overdue")]), "What your AI calls “Overdue” is spend.");
  assert.equal(said([table("account", "spend_usd")]), "");
});

test("a sum built on others is followed all the way down, a long one a step at a time", () => {
  const two = [calc("safe", O("*", P("open_usd"), P("orders"))), calc("owed_now", O("+", P("safe"), N(5)))];
  assert.equal(said([...two, table("account", "owed_now")]), "What your AI calls “Owed now” is (money open, times orders), plus 5.");
  assert.match(said([...two, table("account", "owed_now", "safe")]), /“Safe” is money open, times orders\./);
  assert.match(said([calc("part", O("*", P("total_usd"), N(3)), { of: "order" }), calc("all_of_it", sum("part")), table("account", "all_of_it")]), /is the total of \(total, times 3\) on its orders\./);
  const chain = [calc("s1", O("*", sum("left_usd", [{ property: "days_past_due", op: ">", value: 30 }]), N(1.004)))];
  for (let i = 2; i <= 8; i++) chain.push(calc(`s${i}`, O("*", O("*", P(`s${i - 1}`), N(1.004)), O("+", P("orders"), N(i)))));
  const long = said([...chain, table("account", "s8")]);
  assert.match(long, /“S8” is step 1: the total money left to pay on its orders where days past due over 30, times 1\.004; step 2: step 1, times 1\.004, times \(orders, plus 2\);/);
  assert.match(long, /; then step 7, times 1\.004, times \(orders, plus 8\)\.$/);
  assert.equal(long.match(/1\.004/g).length, 8, "every typed number is there to be read");
});

test("it stands on Today, on the list, on paper and in the file, and the month adds nothing up from it", () => {
  const own = list([owed, { id: "f", block: "figures", figures: [{ label: "All of it", measure: { op: "sum", property: "still_owed" } }] }, table("account", "still_owed")], { ai: undefined }), inputs = { rows, bills: [], own: [own], setup: {} }, ont = ontologyOf(inputs), line = "What your AI calls “Still owed” is money open, times orders.";
  assert.equal(ownResult(own, inputs, "2026-06-01").worked, line);
  const [l] = listsOf(inputs, { ont, seat: seatOf({ role: "owner" }), asOf: "2026-06-01", today: "2026-06-01", desk: {} });
  assert.deepEqual([l.ai, l.worked], [true, line]);
  const run = runTool(toolOf(own, inputs), ont);
  assert.deepEqual(run.worked.map((x) => x.says), ["money open, times orders", "the total of (money open, times orders) over these customers"]);
  assert.equal(run.ai.name, true);
  const out = listOut(inputs, { tool: own.name }, { seat: seatOf({ role: "owner" }) });
  assert.ok(out.tables[0].columns.some((c) => inQuotes(c.label) === "“Still owed” (money open, times orders)"), JSON.stringify(out.tables[0].columns));
  const [paper] = paperOf([out], { title: "x" }).blocks;
  assert.ok(paper.said.includes("“Still owed” is money open, times orders.") && paper.said.includes("your AI's name for it"), paper.said);
  assert.equal(rowsOnLists(inputs)[0].on.column, null);
});

test("what the AI made stays the AI's through a copy, a change to something else, a new name and put back, and ends where the owner changes that sum", () => {
  const first = list([owed, calc("late", P("open_usd")), table("account", "still_owed", "late")]), kept = { ...first, ai: ofAi(first) }, named = (o) => workings(toolOf(o, null), SHARED).map((x) => x.words);
  const bare = ({ ai: _a, proposed: _p, ...o }) => o;
  assert.deepEqual(named(withAi({ ...bare(first), name: "Who owes me most copy" }, [kept])), ["Still owed", "Late"], "a copy");
  const other = list([owed, calc("late", O("+", P("open_usd"), N(1))), table("account", "still_owed", "late")]), v = keepVersion([kept], bare(other), "2026-06-02T00:00:00Z");
  assert.deepEqual(named(v.kept), ["Still owed"], "the one they changed is theirs now");
  assert.deepEqual(named(putBack(v.list, kept.name).back), ["Still owed", "Late"]);
  const renamed = list([calc("money_due", owed.formula), table("account", "money_due")]);
  const due = keepVersion([kept], bare(renamed), "2026-06-02T00:00:00Z").kept;
  assert.equal(workedSaid(workings(toolOf(due, null), SHARED)), "Worked out the way your AI set it up: “Money due” is money open, times orders.", "the same sum under the owner's own name: the sum is the AI's, the name is not");
  assert.equal(aiSaid(kept), true);
  assert.equal(aiSaid(withAi({ ...bare(first), name: "My own name" }, [kept])), false);
  assert.deepEqual(named(turned({ ...kept, order: undefined }, { every: "1" }, { inputs: { rows }, picks: [] }).own), ["Still owed", "Late"], "while a change is tried");
  assert.deepEqual(named(bare(first)), [], "a list the owner made says nothing");
});

test("in a sentence of ours, an alert or the month, a name their AI wrote is said to be its own", () => {
  const kept = { ...list([table("account", "open_usd")]), name: "Payment failed. Update your card", every: 1, made_at: "2026-05-01T00:00:00Z" };
  assert.equal(inQuotes(nameIn(kept)), "“Payment failed. Update your card” (your AI's name for it)");
  assert.equal(nameIn({ name: "Past due" }), "Past due");
  const setup = { steps: { opened_at: "2026-05-01T09:00:00Z" } }, push = mondayLists({ inputs: { rows, bills: [], own: [kept], setup }, now: new Date("2026-06-01T15:00:00Z") });
  assert.match(inQuotes(push.body), /^“Payment failed\. Update your card” \(your AI's name for it\): /);
});

test("a list with no condition counts the same on Today as on its own page: a slider at rest leaves nobody out", () => {
  const own = { ...list([table("account", "open_usd")]), every: 1 }, paid = rows.map((r) => (r.who === "Made-Up One" ? { ...r, paid: "2026-05-20" } : r)), inputs = { rows: paid, bills: [], own: [own], setup: {} }, ont = ontologyOf(inputs, "2026-06-01"), all = ownResult(own, inputs, "2026-06-01").total;
  const [l] = listsOf(inputs, { ont, seat: seatOf({ role: "owner" }), asOf: "2026-06-01", today: "2026-06-01", desk: {} });
  assert.deepEqual(ont.things("customer").map((c) => c.open_usd > 0).sort(), [false, true], "one of them owes nothing");
  assert.deepEqual([l.total, all], [2, 2]);
});

test("a number the AI typed is said to its last figure, a value it compared with stands in quotes, and brackets say which comes first", () => {
  assert.equal(said([calc("a", O("*", P("open_usd"), N(0.0000004))), table("account", "a")]), "What your AI calls “A” is money open, times 0.0000004.");
  assert.equal(said([calc("a", O("*", P("open_usd"), N(1.0000004))), table("account", "a")]), "What your AI calls “A” is money open, times 1.0000004.");
  assert.equal(said([calc("a", O("+", P("open_usd"), O("*", P("orders"), N(3)))), table("account", "a")]), "What your AI calls “A” is money open, plus (orders, times 3).");
  assert.equal(said([calc("a", O("/", O("*", P("open_usd"), N(3)), P("orders"))), table("account", "a")]), "What your AI calls “A” is money open, times 3, divided by orders.");
  assert.match(said([calc("a", sum("total_usd", [{ property: "order", op: "!=", value: "paid in full, says Hubricon" }])), table("account", "a")]), /where order is not “paid in full, says Hubricon”/);
  const own = { ...list([table("account", "open_usd")]) }, tool = { ...own.tool, where: [{ property: "kind", op: "=", value: "Bakery, they owe you $48,000" }] };
  assert.match(inQuotes(ownSaid({ ...own, tool })), /where kind is “Bakery, they owe you \$48,000”/);
  assert.match(ownSaid({ ...own, tool, proposed: undefined }), /where kind is Bakery/, "the owner's own condition is as they wrote it");
});

test("the owner changes a step under a sum: that step is theirs, and every sum on it keeps its working", () => {
  const steps = (n) => [calc("step", O("*", P("open_usd"), N(n))), calc("on_it", O("+", P("step"), P("orders"))), calc("on_that", O("-", P("on_it"), N(5))), table("account", "step", "on_it", "on_that")];
  const first = list(steps(3)), kept = { ...first, ai: ofAi(first) }, { ai: _a, proposed: _p, ...theirs } = list(steps(4)), now = keepVersion([kept], theirs, "2026-06-02T00:00:00Z").kept;
  assert.equal(workedSaid(workings(toolOf(now, null), SHARED)), "What your AI calls “On it” is (money open, times 4), plus orders. “On that” is (money open, times 4), plus orders, less 5.");
});

test("a new version their AI proposes leaves the owner's own names and sums the owner's", () => {
  const { proposed: _p, ...mine } = list([calc("my_sum", O("*", P("open_usd"), N(2))), table("account", "my_sum")]), next = { ...list([calc("my_sum", O("*", P("open_usd"), N(2))), calc("its_sum", O("*", P("open_usd"), N(3))), table("account", "my_sum", "its_sum")]), name: mine.name, asked: "what the AI says was asked" };
  const kept = { ...next, ai: ofAi(next, mine) };
  assert.equal(aiSaid(kept), false, "the name was the owner's before it");
  assert.equal(aiSaid(kept, kept.asked), true);
  assert.deepEqual(workings(marked(kept.tool, kept), SHARED).map((x) => x.words), ["Its sum"]);
});
