#!/usr/bin/env node
/**
 * Argo's scored tests of the AI (docs/build/AI_TESTS.md; the marking is scripts/trial/ai/score.mjs, the steps are
 * scripts/trial/ai/steps.mjs). scripts/trial/ai_score.test.mjs holds the record on every push.
 *
 *   node scripts/trial/ai_score.mjs                    where each step stands, and what the product does with no model.
 *                                                      Free: no model is called
 *   node scripts/trial/ai_score.mjs --cases            the same, and every case with its mark
 *   node scripts/trial/ai_score.mjs --run builder      asks the model every case and records the score. It spends on
 *                                                      ANTHROPIC_API_KEY, so it waits for Hagen's yes
 *        --max-usd 5     required with --run: the most it may spend. An ask starts only when its worst case still fits
 *        --runs 3        how many times each case is asked (a model does not answer the same way every time). A run that
 *                        reaches its limit keeps the whole rounds it finished
 *
 * A run is recorded in scripts/fixtures/ai/scores.json only when it finishes. Every company and sentence is invented.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { STEPS } from "./ai/steps.mjs";
import { baseline, ceiling, gate, scoreStep, standing } from "./ai/score.mjs";

const here = fileURLToPath(import.meta.url);
export const RECORD = path.join(path.dirname(here), "..", "fixtures", "ai", "scores.json");
export const readScores = () => JSON.parse(readFileSync(RECORD, "utf8"));

/** What a run was asked for, or { say } when it may not start. */
export function runOf(args, env) {
  const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
  const step = STEPS.find((s) => s.id === opt("--run")?.trim().toLowerCase()), runs = Number(opt("--runs") ?? 3), maxUsd = Number(opt("--max-usd"));
  if (!step) return { say: `--run takes one of: ${STEPS.map((s) => s.id).join(", ")}.` };
  if (!(maxUsd > 0)) return { say: "Say the most it may spend, in dollars: --max-usd 5." };
  if (!Number.isInteger(runs) || runs < 1) return { say: "--runs is a whole number from 1." };
  if (!env.ANTHROPIC_API_KEY) return { say: "ANTHROPIC_API_KEY is not set: no model was asked and nothing was spent." };
  return { step, runs, maxUsd };
}

const pct = (x) => `${Math.round(x * 100)}%`;
const line = (t) => `right ${pct(t.right)}, wrong ${pct(t.wrong)}, missed ${pct(t.missed)}`;

function show(step, score, withCases) {
  const g = gate(step, score), was = baseline(step), cases = step.cases(), now = score && g.state !== "stale" ? standing(step, score) : null;
  console.log(`\n${step.id}: ${step.what} (${step.file}), ${cases.length} cases`);
  console.log(`  the model, on all:  ${score ? `${line(score)}; each case asked ${score.runs} times; ${score.model}, $${score.usd}` : "never scored"}`);
  if (now) console.log(`  where it is asked:  ${line(now.model)}, on ${now.asked} cases, ${now.unsteady} not marked the same every time; with no model, ${line(now.was)}`);
  if (now) console.log(`  in the product:     ${line(now.product)}`);
  console.log(`  today, no model:    ${line(was)}`);
  if (step.first) console.log(`  the most it can be: ${line(ceiling(step))}, because the product's own rules answer first where they are sure`);
  console.log(`  ${g.state.toUpperCase()}: ${g.say}`);
  if (withCases) for (const c of cases) console.log(`    ${c.id} [${c.group}] today ${was.marks[c.id]}${score?.marks[c.id] ? `, the model ${score.marks[c.id].join(" ")}` : ""}${c.unseen ? "" : ` · "${c.said}"`}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === here) {
  const args = process.argv.slice(2), record = readScores();
  if (args.includes("--run")) {
    const { say, step, runs, maxUsd } = runOf(args, process.env);
    if (say) { console.error(say); process.exit(1); }
    const { default: Anthropic } = await import("@anthropic-ai/sdk");
    // a key made for one workspace is refused unless each call names it
    const workspace = process.env.ANTHROPIC_WORKSPACE_ID;
    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: step.settings().timeout_ms, maxRetries: 0,
      ...(workspace ? { defaultHeaders: { "anthropic-workspace-id": workspace } } : {}) });
    const r = await scoreStep(step, { anthropic, runs, maxUsd,
      // an answer that is not right is printed whole, so what went wrong can be read from the run
      onCase: (c, mark, a) => console.log(`${mark}\t${c.id}\t${mark === "right" ? a.answer?.name ?? "" : JSON.stringify((a.answer && { ...a.answer, asked: undefined }) ?? a.why ?? a.error ?? null)}`) });
    if (r.say) { console.error(`\n${r.say} Spent $${r.usd.toFixed(2)}.`); process.exit(1); }
    if (r.stopped) console.log(`\n${r.stopped}`);
    record.steps[step.id] = r.score;
    writeFileSync(RECORD, JSON.stringify(record, null, 1) + "\n");
    console.log(`\nscore\t${JSON.stringify(r.score)}`);
  }
  for (const s of STEPS) show(s, record.steps[s.id], args.includes("--cases"));
}
