/**
 * Argo's scored test for an AI step (docs/build/AI_TESTS.md): how it is marked, and when a score still stands. A step
 * is one place the product asks a model for something. scripts/trial/ai/steps.mjs lists them all, and each is put to
 * cases on invented companies whose right answer is known.
 *
 * A step is:
 *   id, what      its name, and what it does for an owner in one line
 *   file          the product file that calls the model
 *   bar           { right, wrong }: the least share of cases right, and the most share wrong, it may ship with
 *   first         true when the product's own rules answer first and the model is asked only where they make nothing
 *   stands(c)     with first: whether the rules' answer stands without asking (the builder's ear must be sure); left out,
 *                 every answer the rules give stands
 *   cases()       [{ id, group, said, ... }], every one invented
 *   request(c)    everything the model is sent for a case, so a changed prompt, part or case is a changed step
 *   settings()    the model and its caps, for the same reason
 *   ask(c, anthropic)  the product's own function on the case -> { answer, usage, error }
 *   today(c)      what the product answers with no model: the line to beat. null when it answers nothing
 *   best(c)       a right answer written by hand, which proves the marking can say right
 *   grade(c, a)   "right", "wrong" (the owner is shown something they did not ask for) or "missed" (nothing came back
 *                 and something could have)
 *   worst(c)      the most one ask of the case can cost, in dollars
 *   cost(usage)   what an ask did cost
 *
 *   fingerprint(step)                        a digest of all the model is sent: a score stands only while it is the same
 *   baseline(step)                           { right, wrong, missed, marks } for today's product, with no model
 *   ceiling(step)                            the same, were the model right every time it is asked
 *   scoreStep(step, { anthropic, runs, maxUsd })   the model's marks: { score } or { say } when it may not be recorded
 *   gate(step, score)                        { state: "pass" | "never" | "stale" | "below", say }
 *   callsAModel(source)                      whether a file's source calls a model
 */
import { createHash } from "node:crypto";

export const MARKS = ["right", "wrong", "missed"];
/** Past this share of asks failing (a bad key, an outage), a run says nothing about the step and is not recorded. */
export const MAX_ERRORS = 0.05;

const share = (n, of) => (of ? Math.round((n / of) * 1000) / 1000 : 0);
function tally(marks) {
  const n = (m) => marks.filter((x) => x === m).length;
  return { right: share(n("right"), marks.length), wrong: share(n("wrong"), marks.length), missed: share(n("missed"), marks.length) };
}

export const fingerprint = (step) => createHash("sha256")
  .update(JSON.stringify([step.settings(), step.cases().map((c) => [c.id, step.request(c)])])).digest("hex").slice(0, 16);

export function baseline(step) {
  const marks = Object.fromEntries(step.cases().map((c) => [c.id, step.grade(c, step.today(c))]));
  return { ...tally(Object.values(marks)), marks };
}

/** What the product shows without asking the model: the rules' answer where it stands, else null. */
const settled = (step, c) => (step.first && (step.stands?.(c) ?? true) ? step.today(c) : null);

/** Where the rules' answer stands, the model never sees what they got wrong: the most the product could reach. */
export function ceiling(step) {
  const marks = Object.fromEntries(step.cases().map((c) => { const t = settled(step, c); return [c.id, t ? step.grade(c, t) : "right"]; }));
  return { ...tally(Object.values(marks)), marks };
}

export async function scoreStep(step, { anthropic, runs = 3, maxUsd, onCase = () => {} }) {
  if (!(maxUsd > 0)) return { say: "No limit was given, so nothing was asked.", usd: 0 };
  const cases = step.cases(), marks = {}, product = [], all = [];
  let usd = 0, errors = 0;
  for (const c of cases) {
    const t = settled(step, c);
    marks[c.id] = [];
    for (let i = 0; i < runs; i++) {
      // the limit is a ceiling: an ask starts only when its worst case still fits
      if (usd + step.worst(c) > maxUsd) return { say: `Stopped at $${usd.toFixed(2)}: one more ask might pass the $${maxUsd} limit. Nothing recorded.`, usd };
      const r = await step.ask(c, anthropic);
      usd += step.cost(r.usage);
      if (r.error) errors++;
      const mark = r.error ? "missed" : step.grade(c, r.answer);
      marks[c.id].push(mark); all.push(mark); product.push(t ? step.grade(c, t) : mark);
      onCase(c, mark, r);
      if (errors > Math.max(2, cases.length * runs * MAX_ERRORS)) return { say: `${errors} asks failed (the last: ${r.error}). Nothing recorded.`, usd };
    }
  }
  if (errors > cases.length * runs * MAX_ERRORS) return { say: `${errors} of ${all.length} asks failed. Nothing recorded.`, usd };
  // a case that is not marked the same every time is one the owner could get either way
  const unsteady = Object.values(marks).filter((m) => new Set(m).size > 1).length;
  return { score: { fingerprint: fingerprint(step), model: step.settings().model, cases: cases.length, runs, errors, ...tally(all), unsteady, product: tally(product), usd: Math.round(usd * 100) / 100, marks } };
}

const pct = (x) => `${Math.round(x * 100)}%`;
export function gate(step, score) {
  if (!score) return { state: "never", say: "no model has been scored on it" };
  if (score.fingerprint !== fingerprint(step)) return { state: "stale", say: `what the model is sent has changed since it was scored. Score it again: node scripts/trial/ai_score.mjs --run ${step.id}` };
  const was = baseline(step), said = `right ${pct(score.right)}, wrong ${pct(score.wrong)}`;
  if (score.right < step.bar.right || score.wrong > step.bar.wrong) return { state: "below", say: `${said}; the bar is right ${pct(step.bar.right)} or more and wrong ${pct(step.bar.wrong)} or less` };
  if (score.right <= was.right) return { state: "below", say: `${said}; with no model the product is right ${pct(was.right)}, so the model adds nothing` };
  return { state: "pass", say: said };
}

/** The ways a file asks a model for something: Anthropic's own calls, another provider's, an SDK's, or embeddings. */
const CALLS = /\bmessages\s*\.\s*(?:create|stream|parse|batches)\b|\bembeddings\s*\.\s*create\b|\b(?:toolRunner|tool_runner|generateText|generateObject|streamText|embedMany)\s*\(|api\.(?:anthropic|openai|voyageai|cohere)\.com|generativelanguage\.googleapis\.com|ai-gateway\.vercel\.sh/;
/** Comments are left out, so a file that only writes about a model call does not count as making one. */
export const callsAModel = (source) => CALLS.test(source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*(?:\/\/|#).*$/gm, ""));
