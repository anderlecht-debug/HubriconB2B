// Argo's scored tests of the AI (docs/build/AI_TESTS.md). No model is called here: a fake client answers as the API
// would. What these hold: no product file calls a model without a scored test, the marking can say both right and
// wrong, and a recorded score is of what the product sends today. Every company and sentence is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { costOf, usageRows } from "../../lib/ai_budget.js";
import { readOwn } from "../../lib/own.js";
import { STEPS } from "./ai/steps.mjs";
import { BUILDER } from "./ai/builder.mjs";
import { OWN_KINDS } from "./ai/own_kinds.mjs";
import { baseline, callsAModel, ceiling, gate, scoreStep, sent, standing } from "./ai/score.mjs";
import { readScores, runOf } from "./ai_score.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const product = ["lib", "api", "scripts", "engine/src"].flatMap((dir) => readdirSync(path.join(root, dir), { recursive: true })
  .map((f) => path.posix.join(dir, String(f).split(path.sep).join("/"))))
  .filter((f) => /\.(js|mjs|ts|py)$/.test(f) && !/\.test\.mjs$|(^|\/)test_|^scripts\/trial\/ai/.test(f));

test("every file that calls a model has a scored test, and every scored test names a file that calls one", () => {
  const calling = product.filter((f) => callsAModel(readFileSync(path.join(root, f), "utf8"))).sort();
  assert.deepEqual(calling, [...new Set(STEPS.map((s) => s.file))].sort(),
    "an AI step needs a scored test before it ships: add it to scripts/trial/ai/steps.mjs (docs/build/AI_TESTS.md says how)");
});

test("a model call is found in code, and not in a comment about one", () => {
  for (const s of ["await anthropic.messages.create({})", "client.messages.stream(", "await generateText({", 'fetch("https://api.openai.com/v1")']) assert.ok(callsAModel(s), s);
  for (const s of ["// anthropic.messages.create({})", "/* api.openai.com */ x()", "# client.messages.create", "store.messages.list()"]) assert.ok(!callsAModel(s), s);
});

for (const step of STEPS) {
  test(`${step.id}: the marking says right to a right answer on every case, and missed to nothing where something was asked`, () => {
    const ids = step.cases().map((c) => c.id);
    assert.equal(new Set(ids).size, ids.length, "every case has its own id");
    for (const c of step.cases()) {
      assert.equal(step.grade(c, step.best(c)), "right", c.id);
      if (step.best(c)) assert.equal(step.grade(c, null), "missed", c.id);
    }
  });

  test(`${step.id}: a recorded score is of what the model is sent today, and passes its bar`, () => {
    const g = gate(step, readScores().steps[step.id]);
    assert.ok(["pass", "aged", "never"].includes(g.state), `${step.id}: ${g.say}`);
  });
}

test("the builder's marking says wrong to another need's list, a line drawn the wrong way, the wrong day, and a list where no part fits", () => {
  const cases = BUILDER.cases().filter((c) => !c.unseen), of = (id) => cases.find((c) => c.id === id);
  const taken = [];
  for (const c of cases) for (const d of cases) if (c !== d && d.spec && c.company === d.company && BUILDER.grade(c, BUILDER.best(d)) === "right") taken.push(`${c.id} takes ${d.id}`);
  // both are fair answers: two months with no order is who has not ordered lately, and a month past due is paying late
  assert.deepEqual(taken, ["ashgrove.quiet takes ashgrove.two_months", "corvale.late_payers takes corvale.month_past_due"]);
  for (const c of cases.filter((x) => x.spec?.measure)) assert.equal(BUILDER.grade(c, { ...BUILDER.best(c), op: c.spec.op === "over" ? "under" : "over" }), "wrong", c.id);
  assert.equal(BUILDER.grade(of("ashgrove.fifth_less_friday"), { ...BUILDER.best(of("ashgrove.fifth_less_friday")), every: 1 }), "wrong");
  assert.equal(BUILDER.grade(of("corvale.overtime"), BUILDER.best(of("corvale.stopped"))), "wrong");
});

test("an unseen sentence takes any list of the kind it asks for, and no other kind", () => {
  const unseen = BUILDER.cases().filter((c) => c.unseen), kinds = [...new Map(unseen.filter((c) => c.spec).map((c) => [c.meant, c])).values()];
  assert.equal(kinds.length, 12);
  const taken = [];
  for (const c of kinds) for (const d of kinds) if (c !== d && BUILDER.grade(c, BUILDER.best(d)) === "right") taken.push(`${c.meant} takes ${d.meant}`);
  assert.deepEqual(taken, ["material takes stock"], "a list of all that runs low shows the materials too");
  // the same list built from another part is as right
  const own = (kind, spec) => BUILDER.grade(kinds.find((c) => c.meant === kind), readOwn({ name: "x", asked: "x", ...spec }).own);
  const owed = (op) => ({ query: { table: "orders", where: [{ field: "open", op: "=", value: "yes" }, { field: "days_past_due", op, value: "0" }], fields: ["order", "account", "days_past_due"] } });
  assert.deepEqual([own("late", owed(">")), own("late", owed("<")), own("less", { measure: "spend_change_pct", op: "over", value: 25 }), own("quiet", { reading: "slipping" })], ["right", "wrong", "wrong", "right"]);
  for (const c of unseen.filter((x) => !x.spec)) assert.equal(BUILDER.grade(c, BUILDER.best(kinds[0])), "wrong", c.id);
});

test("the line to beat, as docs/build/AI_TESTS.md says it: what the product gets right with no model, and the most it could with one", () => {
  const count = (marks, ids) => ["right", "wrong", "missed"].map((m) => ids.filter((id) => marks[id] === m).length);
  const was = baseline(BUILDER).marks, top = ceiling(BUILDER).marks, of = (unseen) => BUILDER.cases().filter((c) => Boolean(c.unseen) === unseen).map((c) => c.id);
  assert.deepEqual([count(was, of(false)), count(top, of(false))], [[36, 2, 2], [40, 0, 0]]);
  assert.deepEqual([count(was, of(true)), count(top, of(true))], [[73, 8, 19], [99, 1, 0]]);
});

test("the marking of a business's own kinds says wrong to another list of the same shop, one row too many or too few, and any list where nothing kept answers", () => {
  const cases = OWN_KINDS.cases(), taken = [];
  for (const c of cases) for (const d of cases) if (c !== d && d.spec && c.company === d.company && OWN_KINDS.grade(c, OWN_KINDS.best(d)) === "right") taken.push(`${c.id} takes ${d.id}`);
  assert.deepEqual(taken, []);
  for (const c of cases.filter((x) => x.spec && !x.most)) {
    const own = OWN_KINDS.best(c);
    assert.equal(OWN_KINDS.grade(c, { ...own, tool: { ...own.tool, where: [] } }), "wrong", `${c.id}: everything of the kind`);
  }
  assert.equal(OWN_KINDS.grade(cases.find((c) => c.want), { measure: "days_since_order", op: "over", value: 30 }), "wrong", "a list of the shared parts");
  // what docs/build/AI_TESTS.md says of them: right, wrong and missed with no model, then were the model always right
  const was = baseline(OWN_KINDS).marks, top = ceiling(OWN_KINDS).marks;
  const count = (marks, from, asks) => ["right", "wrong", "missed"].map((m) => cases.filter((c) => c.id.startsWith(from) && Boolean(c.want) === asks && marks[c.id] === m).length);
  assert.deepEqual([count(was, "kinds.", true), count(top, "kinds.", true), count(was, "kinds.", false)], [[11, 10, 19], [39, 1, 0], [9, 0, 0]]);
  assert.deepEqual([count(was, "round.", true), count(top, "round.", true), count(was, "round.", false)], [[1, 10, 29], [38, 2, 0], [5, 0, 0]]);
});

// ── a run, with a fake model behind the product's own buildGap ──
const USAGE = { input_tokens: 500, output_tokens: 300 };
const reply = (name, input) => ({ model: BUILDER.settings().model, stop_reason: "tool_use", usage: USAGE, content: [{ type: "tool_use", id: "tu", name, input }] });
/** A model that answers each of the owner's sentences with `say(case)`: a list's spec, or null for cannot_build. */
const model = (say) => ({ messages: { create: async (req) => {
  const text = req.messages[0].content, spec = say(BUILDER.cases().find((x) => text.includes(`<owner_words>${x.said}</owner_words>`)));
  if (!spec) return reply("cannot_build", { why: "No part." });
  const { asked, ...input } = spec;
  return reply("propose_list", input);
} } });

// fourteen of the sentences, some the product is sure of and some it is not, so a pretend run is quick
const FEW = { ...BUILDER, cases: () => BUILDER.cases().filter((c, i) => i % 10 === 0 || c.id === "corvale.rises") };
const N = FEW.cases().length;

test("a model that is always right scores 100% where it is asked, and the product is right wherever its own rules are", async () => {
  const { score } = await scoreStep(FEW, { anthropic: model((c) => c.spec), runs: 1, maxUsd: 50 }), now = standing(FEW, score);
  assert.deepEqual([score.right, score.wrong, score.missed, score.errors, score.cases], [1, 0, 0, 0, N]);
  assert.ok(now.asked > 0 && now.asked < N, `${now.asked} of ${N}`);
  assert.deepEqual([now.model.right, now.unsteady, now.product.right], [1, 0, ceiling(FEW).right]);
  assert.equal(score.usd, Math.round(N * costOf(usageRows(USAGE, BUILDER.settings().model)) * 100) / 100, "every ask is counted at the step's own prices");
  assert.equal(gate(FEW, score).state, "pass");
  // the same score, once anything the model is sent, or how it is asked, has changed
  assert.equal(gate(FEW, { ...score, fingerprint: "0" }).state, "stale");
  assert.equal(gate({ ...FEW, settings: () => ({ ...FEW.settings(), effort: "high" }) }, score).state, "stale");
  // a part added to the list of them ages a score; other instructions, or other cases, make it stale
  const grown = { ...FEW, request: (c) => ({ ...FEW.request(c), more: "a new property" }) };
  assert.equal(gate(grown, score).state, "aged");
  assert.equal(gate({ ...grown, bar: { right: 1.1, wrong: 0 } }, score).state, "below");
  assert.equal(gate({ ...grown, instructions: undefined }, { ...score, fingerprint: sent(FEW) }).state, "stale");
  assert.equal(gate({ ...FEW, instructions: () => ["Build anything."] }, score).state, "stale");
  assert.equal(gate({ ...FEW, cases: () => FEW.cases().slice(1) }, score).state, "stale");
  // rules that grow surer change what is asked, and need no new run
  const sure = { ...FEW, stands: (c) => FEW.stands(c) || FEW.today(c) != null };
  assert.notEqual(gate(sure, score).state, "stale");
  assert.ok(standing(sure, score).asked < now.asked);
});

test("a model that builds one list for everything, or nothing for anything, is below the bar", async () => {
  const eager = await scoreStep(FEW, { anthropic: model(() => ({ name: "Late", measure: "days_past_usual", op: "over", value: 7 })), runs: 1, maxUsd: 50 });
  assert.ok(eager.score.wrong > 0.6, String(eager.score.wrong));
  assert.equal(gate(FEW, eager.score).state, "below");
  const shy = await scoreStep(FEW, { anthropic: model(() => null), runs: 1, maxUsd: 50 });
  assert.equal(shy.score.wrong, 0);
  assert.equal(gate(FEW, shy.score).state, "below");
});

test("a case marked one way and then another is counted as unsteady", async () => {
  let n = 0;
  const { score } = await scoreStep(FEW, { anthropic: model((c) => (c.id === "corvale.rises" && n++ ? null : c.spec)), runs: 2, maxUsd: 50 });
  assert.deepEqual([standing(FEW, score).unsteady, score.marks["corvale.rises"]], [1, ["right", "missed"]]);
});

test("a run with failing asks, or one whose limit is reached before every case was asked once, records nothing", async () => {
  const down = await scoreStep(FEW, { anthropic: { messages: { create: async () => { throw new Error("401 bad key"); } } }, runs: 1, maxUsd: 50 });
  assert.equal(down.score, undefined);
  assert.match(down.say, /401 bad key/);
  let asks = 0;
  const m = model((c) => c.spec), counted = { messages: { create: (r) => { asks++; return m.messages.create(r); } } };
  const worst = Math.max(...FEW.cases().map(FEW.worst)), each = costOf(usageRows(USAGE, BUILDER.settings().model));
  const capped = await scoreStep(FEW, { anthropic: counted, runs: 3, maxUsd: worst + each * 3 });
  assert.equal(capped.score, undefined);
  assert.ok(asks > 0 && asks < N && capped.usd <= worst + each * 3, `${asks} asks, $${capped.usd}`);
  asks = 0;
  assert.match((await scoreStep(FEW, { anthropic: counted, runs: 1 })).say, /No limit/);
  assert.equal(asks, 0);
});

test("a run whose limit is reached later keeps the rounds it finished, and never passes the limit", async () => {
  const worst = Math.max(...FEW.cases().map(FEW.worst)), each = costOf(usageRows(USAGE, BUILDER.settings().model)), maxUsd = worst + each * N * 2.5;
  const r = await scoreStep(FEW, { anthropic: model((c) => c.spec), runs: 3, maxUsd });
  assert.equal(r.score.runs, 2);
  assert.ok(Object.values(r.score.marks).every((m) => m.length === 2));
  assert.ok(r.usd > each * N * 2 && r.usd <= maxUsd);
  assert.match(r.stopped, /2 of 3 rounds/);
});

test("a paid run never starts without a named step, a limit said out loud and a key", () => {
  const key = { ANTHROPIC_API_KEY: "made-up" };
  assert.match(runOf(["--run", "nothing", "--max-usd", "5"], key).say, /builder/);
  // typed by hand on GitHub on 2026-12-22, "Columns" stopped a run
  assert.equal(runOf(["--run", " Columns", "--max-usd", "1"], key).step?.id, "columns");
  assert.equal(readFileSync(path.join(root, ".github/workflows/ai-score.yml"), "utf8").match(/options: \[(.*)\]/)[1], STEPS.map((s) => s.id).join(", "), "GitHub offers every step to pick from");
  assert.match(runOf(["--run", "builder"], key).say, /--max-usd/);
  assert.match(runOf(["--run", "builder", "--max-usd", "5"], {}).say, /nothing was spent/);
  assert.deepEqual([runOf(["--run", "builder", "--max-usd", "5"], key).maxUsd, runOf(["--run", "builder", "--max-usd", "5"], key).runs], [5, 3]);
});
