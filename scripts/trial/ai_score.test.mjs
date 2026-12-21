// Argo's scored tests of the AI (docs/build/AI_TESTS.md). No model is called here: a fake client answers as the API
// would. What these hold: no product file calls a model without a scored test, the marking can say both right and
// wrong, and a recorded score is of what the product sends today. Every company and sentence is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { costOf, usageRows } from "../../lib/ai_budget.js";
import { STEPS } from "./ai/steps.mjs";
import { BUILDER } from "./ai/builder.mjs";
import { baseline, callsAModel, ceiling, gate, scoreStep } from "./ai/score.mjs";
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
    assert.ok(g.state === "pass" || g.state === "never", `${step.id}: ${g.say}`);
  });
}

test("the builder's marking says wrong to another need's list, a line drawn the wrong way, the wrong day, and a list where no part fits", () => {
  const cases = BUILDER.cases(), of = (id) => cases.find((c) => c.id === id);
  const taken = [];
  for (const c of cases) for (const d of cases) if (c !== d && d.spec && c.company === d.company && BUILDER.grade(c, BUILDER.best(d)) === "right") taken.push(`${c.id} takes ${d.id}`);
  // both are fair answers: two months with no order is who has not ordered lately, and a month past due is paying late
  assert.deepEqual(taken, ["ashgrove.quiet takes ashgrove.two_months", "corvale.late_payers takes corvale.month_past_due"]);
  for (const c of cases.filter((x) => x.spec?.measure)) assert.equal(BUILDER.grade(c, { ...BUILDER.best(c), op: c.spec.op === "over" ? "under" : "over" }), "wrong", c.id);
  assert.equal(BUILDER.grade(of("ashgrove.fifth_less_friday"), { ...BUILDER.best(of("ashgrove.fifth_less_friday")), every: 1 }), "wrong");
  assert.equal(BUILDER.grade(of("corvale.overtime"), BUILDER.best(of("corvale.stopped"))), "wrong");
});

test("the line to beat, as docs/build/AI_TESTS.md says it: with no model 14 of 40 right, 6 wrong and 20 missed, and the word rules' 6 stay wrong however good the model is", () => {
  const count = (marks) => ["right", "wrong", "missed"].map((m) => Object.values(marks).filter((x) => x === m).length);
  assert.deepEqual(count(baseline(BUILDER).marks), [14, 6, 20]);
  assert.deepEqual(count(ceiling(BUILDER).marks), [34, 6, 0]);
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

test("a model that is always right scores 100%, and in the product no more than the word rules leave it", async () => {
  const { score } = await scoreStep(BUILDER, { anthropic: model((c) => c.spec), runs: 1, maxUsd: 5 });
  assert.deepEqual([score.right, score.wrong, score.missed, score.unsteady, score.errors], [1, 0, 0, 0, 0]);
  assert.deepEqual([score.product.right, score.product.wrong], [0.85, 0.15]);
  assert.equal(score.usd, Math.round(40 * costOf(usageRows(USAGE, BUILDER.settings().model)) * 100) / 100, "every ask is counted at the step's own prices");
  assert.equal(gate(BUILDER, score).state, "pass");
  // the same score, once anything the model is sent, or how it is asked, has changed
  assert.equal(gate(BUILDER, { ...score, fingerprint: "0" }).state, "stale");
  assert.equal(gate({ ...BUILDER, settings: () => ({ ...BUILDER.settings(), effort: "high" }) }, score).state, "stale");
});

test("a model that builds one list for everything, or nothing for anything, is below the bar", async () => {
  const eager = await scoreStep(BUILDER, { anthropic: model(() => ({ name: "Late", measure: "days_past_usual", op: "over", value: 7 })), runs: 1, maxUsd: 5 });
  assert.ok(eager.score.wrong > 0.8, String(eager.score.wrong));
  assert.equal(gate(BUILDER, eager.score).state, "below");
  const shy = await scoreStep(BUILDER, { anthropic: model(() => null), runs: 1, maxUsd: 5 });
  assert.equal(shy.score.wrong, 0);
  assert.equal(gate(BUILDER, shy.score).state, "below");
});

test("a case marked one way and then another is counted as unsteady", async () => {
  let n = 0;
  const { score } = await scoreStep(BUILDER, { anthropic: model((c) => (c.id === "corvale.rises" && n++ ? null : c.spec)), runs: 2, maxUsd: 5 });
  assert.deepEqual([score.unsteady, score.marks["corvale.rises"]], [1, ["right", "missed"]]);
});

test("a run with failing asks, or one that might pass its limit, records nothing", async () => {
  const down = await scoreStep(BUILDER, { anthropic: { messages: { create: async () => { throw new Error("401 bad key"); } } }, runs: 1, maxUsd: 5 });
  assert.equal(down.score, undefined);
  assert.match(down.say, /401 bad key/);
  let asks = 0;
  const m = model((c) => c.spec), counted = { messages: { create: (r) => { asks++; return m.messages.create(r); } } };
  const capped = await scoreStep(BUILDER, { anthropic: counted, runs: 3, maxUsd: 0.3 });
  assert.equal(capped.score, undefined);
  assert.ok(asks > 0 && capped.usd <= 0.3, `${asks} asks, $${capped.usd}`);
  asks = 0;
  assert.match((await scoreStep(BUILDER, { anthropic: counted, runs: 1 })).say, /No limit/);
  assert.equal(asks, 0);
});

test("a paid run never starts without a named step, a limit said out loud and a key", () => {
  const key = { ANTHROPIC_API_KEY: "made-up" };
  assert.match(runOf(["--run", "nothing", "--max-usd", "5"], key).say, /builder/);
  assert.match(runOf(["--run", "builder"], key).say, /--max-usd/);
  assert.match(runOf(["--run", "builder", "--max-usd", "5"], {}).say, /nothing was spent/);
  assert.deepEqual([runOf(["--run", "builder", "--max-usd", "5"], key).maxUsd, runOf(["--run", "builder", "--max-usd", "5"], key).runs], [5, 3]);
});
