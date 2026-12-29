// Argo's scored tests of the AI (docs/build/AI_TESTS.md). No model is called here: a fake client answers as the API
// would. What these hold: no product file calls a model without a scored test, the marking can say both right and
// wrong, and a recorded score is of what the product sends today. Every company and sentence is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { AI, costOf, usageRows } from "../../lib/ai_budget.js";
import { STEPS } from "./ai/steps.mjs";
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

// ── a run, on a step made up here, with a fake model ──
const USAGE = { input_tokens: 500, output_tokens: 300 };
const SETTINGS = { model: AI.reader.model, max_tokens: 300 };
/** Fourteen questions with a number for an answer: the made-up rules get four right, one wrong and make nothing of the rest. */
const FEW = {
  id: "few", what: "answers a number", file: "none", bar: { right: 0.85, wrong: 0.07 }, first: true,
  cases: () => Array.from({ length: 14 }, (_, i) => ({ id: `n${i}`, said: `question ${i}.`, answer: i })),
  settings: () => SETTINGS, instructions: () => ["Answer with the number."],
  request: (c) => ({ messages: [{ role: "user", content: c.said }] }),
  ask: async (c, anthropic) => {
    try { const r = await anthropic.messages.create({ ...SETTINGS, ...FEW.request(c) }); return { answer: r.answer, usage: r.usage, error: null }; }
    catch (e) { return { answer: null, usage: null, error: e.message }; }
  },
  today: (c) => (c.answer < 4 ? c.answer : c.answer === 4 ? 99 : null), stands: (c) => c.answer < 5,
  best: (c) => c.answer, grade: (c, a) => (a === c.answer ? "right" : a == null ? "missed" : "wrong"),
  worst: () => 0.02, cost: (usage) => (usage ? costOf(usageRows(usage, SETTINGS.model)) : 0),
};
/** A model that answers each question with `say(case)`, or null for no answer. */
const model = (say) => ({ messages: { create: async (req) => ({ usage: USAGE, answer: say(FEW.cases().find((c) => c.said === req.messages[0].content)) }) } });
const N = FEW.cases().length;

test("a model that is always right scores 100% where it is asked, and the product is right wherever its own rules are", async () => {
  const { score } = await scoreStep(FEW, { anthropic: model((c) => c.answer), runs: 1, maxUsd: 50 }), now = standing(FEW, score);
  assert.deepEqual([score.right, score.wrong, score.missed, score.errors, score.cases], [1, 0, 0, 0, N]);
  assert.ok(now.asked > 0 && now.asked < N, `${now.asked} of ${N}`);
  assert.deepEqual([now.model.right, now.unsteady, now.product.right], [1, 0, ceiling(FEW).right]);
  assert.equal(score.usd, Math.round(N * costOf(usageRows(USAGE, SETTINGS.model)) * 100) / 100, "every ask is counted at the step's own prices");
  assert.equal(gate(FEW, score).state, "pass");
  // the same score, once anything the model is sent, or how it is asked, has changed
  assert.equal(gate(FEW, { ...score, fingerprint: "0" }).state, "stale");
  assert.equal(gate({ ...FEW, settings: () => ({ ...FEW.settings(), effort: "high" }) }, score).state, "stale");
  // a part added to the list of them ages a score; other instructions, or other cases, make it stale
  const grown = { ...FEW, request: (c) => ({ ...FEW.request(c), more: "a new property" }) };
  assert.equal(gate(grown, score).state, "aged");
  assert.equal(gate({ ...grown, bar: { right: 1.1, wrong: 0 } }, score).state, "below");
  assert.equal(gate({ ...grown, instructions: undefined }, { ...score, fingerprint: sent(FEW) }).state, "stale");
  assert.equal(gate({ ...FEW, instructions: () => ["Answer anything."] }, score).state, "stale");
  assert.equal(gate({ ...FEW, cases: () => FEW.cases().slice(1) }, score).state, "stale");
  // rules that grow surer change what is asked, and need no new run
  const sure = { ...FEW, stands: (c) => c.answer < 6, today: (c) => (c.answer === 5 ? 5 : FEW.today(c)) };
  assert.notEqual(gate(sure, score).state, "stale");
  assert.ok(standing(sure, score).asked < now.asked);
});

test("a model that gives one answer to everything, or none to anything, is below the bar", async () => {
  const eager = await scoreStep(FEW, { anthropic: model(() => 50), runs: 1, maxUsd: 50 });
  assert.ok(eager.score.wrong > 0.6, String(eager.score.wrong));
  assert.equal(gate(FEW, eager.score).state, "below");
  const shy = await scoreStep(FEW, { anthropic: model(() => null), runs: 1, maxUsd: 50 });
  assert.equal(shy.score.wrong, 0);
  assert.equal(gate(FEW, shy.score).state, "below");
});

test("a case marked one way and then another is counted as unsteady", async () => {
  let n = 0;
  const { score } = await scoreStep(FEW, { anthropic: model((c) => (c.id === "n7" && n++ ? null : c.answer)), runs: 2, maxUsd: 50 });
  assert.deepEqual([standing(FEW, score).unsteady, score.marks["n7"]], [1, ["right", "missed"]]);
});

test("a run with failing asks, or one whose limit is reached before every case was asked once, records nothing", async () => {
  const down = await scoreStep(FEW, { anthropic: { messages: { create: async () => { throw new Error("401 bad key"); } } }, runs: 1, maxUsd: 50 });
  assert.equal(down.score, undefined);
  assert.match(down.say, /401 bad key/);
  let asks = 0;
  const m = model((c) => c.answer), counted = { messages: { create: (r) => { asks++; return m.messages.create(r); } } };
  const worst = Math.max(...FEW.cases().map(FEW.worst)), each = costOf(usageRows(USAGE, SETTINGS.model));
  const capped = await scoreStep(FEW, { anthropic: counted, runs: 3, maxUsd: worst + each * 3 });
  assert.equal(capped.score, undefined);
  assert.ok(asks > 0 && asks < N && capped.usd <= worst + each * 3, `${asks} asks, $${capped.usd}`);
  asks = 0;
  assert.match((await scoreStep(FEW, { anthropic: counted, runs: 1 })).say, /No limit/);
  assert.equal(asks, 0);
});

test("a run whose limit is reached later keeps the rounds it finished, and never passes the limit", async () => {
  const worst = Math.max(...FEW.cases().map(FEW.worst)), each = costOf(usageRows(USAGE, SETTINGS.model)), maxUsd = worst + each * N * 2.5;
  const r = await scoreStep(FEW, { anthropic: model((c) => c.answer), runs: 3, maxUsd });
  assert.equal(r.score.runs, 2);
  assert.ok(Object.values(r.score.marks).every((m) => m.length === 2));
  assert.ok(r.usd > each * N * 2 && r.usd <= maxUsd);
  assert.match(r.stopped, /2 of 3 rounds/);
});

test("a paid run never starts without a named step, a limit said out loud and a key", () => {
  const key = { ANTHROPIC_API_KEY: "made-up" };
  assert.match(runOf(["--run", "nothing", "--max-usd", "5"], key).say, /columns/);
  // typed by hand on GitHub on 2026-12-22, "Columns" stopped a run
  assert.equal(runOf(["--run", " Columns", "--max-usd", "1"], key).step?.id, "columns");
  assert.equal(readFileSync(path.join(root, ".github/workflows/ai-score.yml"), "utf8").match(/options: \[(.*)\]/)[1], STEPS.map((s) => s.id).join(", "), "GitHub offers every step to pick from");
  assert.match(runOf(["--run", "columns"], key).say, /--max-usd/);
  assert.match(runOf(["--run", "columns", "--max-usd", "5"], {}).say, /nothing was spent/);
  assert.deepEqual([runOf(["--run", "columns", "--max-usd", "5"], key).maxUsd, runOf(["--run", "columns", "--max-usd", "5"], key).runs], [5, 3]);
});
