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
 *   stands(c)     with first: whether the rules' answer stands without asking (a reader that must be sure of itself); left out,
 *                 every answer the rules give stands
 *   cases()       [{ id, group, said, ... }], every one invented. unseen: true keeps a sentence out of what a run
 *                 prints, so nobody changes the step to suit it
 *   request(c)    everything the model is sent for a case, so a changed prompt, part or case is a changed step
 *   settings()    the model and its caps, for the same reason
 *   instructions()  left out, any change to what is sent makes the score stale. Given, only a change to these, the
 *                 settings or the cases does: a new property in a long list of parts only ages the score
 *   ask(c, anthropic)  the product's own function on the case -> { answer, usage, error }
 *   today(c)      what the product answers with no model: the line to beat. null when it answers nothing
 *   best(c)       a right answer written by hand, which proves the marking can say right
 *   grade(c, a)   "right", "wrong" (the owner is shown something they did not ask for) or "missed" (nothing came back
 *                 and something could have)
 *   worst(c)      the most one ask of the case can cost, in dollars
 *   cost(usage)   what an ask did cost
 *
 *   fingerprint(step)                        a digest of what makes a score stale: it stands only while this is the same
 *   sent(step)                               a digest of everything the model is sent
 *   baseline(step)                           { right, wrong, missed, marks } for today's product, with no model
 *   ceiling(step)                            the same, were the model right every time it is asked
 *   scoreStep(step, { anthropic, runs, maxUsd })   the model's marks: { score } or { say } when it may not be recorded
 *   standing(step, score)                    { asked, model, was, product, unsteady }: the model and the product without
 *                                            it, on the cases the product asks the model about today; then the whole
 *                                            product on every case
 *   gate(step, score)                        { state: "pass" | "aged" | "never" | "stale" | "below", say }
 *
 * The model is put to every case, but it is judged on the ones the product would ask it about. Which those are is read
 * from the product each time and not kept with the score, so better rules never cost a new run.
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

const digest = (x) => createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 16);
export const sent = (step) => digest([step.settings(), step.cases().map((c) => [c.id, step.request(c)])]);
export const fingerprint = (step) => (step.instructions ? digest([step.settings(), step.instructions(), step.cases().map((c) => [c.id, c.said])]) : sent(step));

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

/**
 * Asks round by round, every case once in each. A run that reaches its limit keeps the rounds it finished, so money
 * spent is never lost to the last few asks; one that finishes no round records nothing.
 */
export async function scoreStep(step, { anthropic, runs = 3, maxUsd, onCase = () => {} }) {
  if (!(maxUsd > 0)) return { say: "No limit was given, so nothing was asked.", usd: 0 };
  const cases = step.cases(), rounds = [];
  let usd = 0, errors = 0, stopped = null;
  while (rounds.length < runs && !stopped) {
    const round = {};
    for (const c of cases) {
      // the limit is a ceiling: an ask starts only when its worst case still fits
      if (usd + step.worst(c) > maxUsd) { stopped = `Stopped at $${usd.toFixed(2)}: one more ask might pass the $${maxUsd} limit.`; break; }
      const r = await step.ask(c, anthropic);
      usd += step.cost(r.usage);
      if (r.error) errors++;
      round[c.id] = r.error ? "missed" : step.grade(c, r.answer);
      onCase(c, round[c.id], r);
      if (errors > Math.max(2, cases.length * runs * MAX_ERRORS)) return { say: `${errors} asks failed (the last: ${r.error}). Nothing recorded.`, usd };
    }
    if (!stopped) rounds.push(round);
  }
  if (!rounds.length) return { say: `${stopped} Nothing recorded.`, usd };
  const asks = cases.length * rounds.length;
  if (errors > asks * MAX_ERRORS) return { say: `${errors} asks failed in ${asks}. Nothing recorded.`, usd };
  const marks = Object.fromEntries(cases.map((c) => [c.id, rounds.map((r) => r[c.id])]));
  return { usd, ...(stopped ? { stopped: `${stopped} ${rounds.length} of ${runs} rounds were finished and are kept.` } : {}),
    score: { fingerprint: fingerprint(step), sent: sent(step), model: step.settings().model, cases: cases.length, runs: rounds.length, errors, ...tally(Object.values(marks).flat()), usd: Math.round(usd * 100) / 100, marks } };
}

export function standing(step, score) {
  const cases = step.cases(), asked = cases.filter((c) => !settled(step, c)), was = baseline(step).marks, of = (list) => list.flatMap((c) => score.marks[c.id]);
  return { asked: asked.length, model: tally(of(asked)), was: tally(asked.map((c) => was[c.id])),
    product: tally(cases.flatMap((c) => (settled(step, c) ? score.marks[c.id].map(() => was[c.id]) : score.marks[c.id]))),
    // a case that is not marked the same every time is one the owner could get either way
    unsteady: asked.filter((c) => new Set(score.marks[c.id]).size > 1).length };
}

const pct = (x) => `${Math.round(x * 100)}%`;
export function gate(step, score) {
  if (!score) return { state: "never", say: "no model has been scored on it" };
  if (score.fingerprint !== fingerprint(step)) return { state: "stale", say: `the model, its instructions or its cases have changed since it was scored. Score it again: node scripts/trial/ai_score.mjs --run ${step.id}` };
  const { model, was, asked } = standing(step, score), said = `right ${pct(model.right)}, wrong ${pct(model.wrong)} on the ${asked} cases it is asked about`;
  if (model.right < step.bar.right || model.wrong > step.bar.wrong) return { state: "below", say: `${said}; the bar is right ${pct(step.bar.right)} or more and wrong ${pct(step.bar.wrong)} or less` };
  if (model.right <= was.right) return { state: "below", say: `${said}; with no model the product is right on ${pct(was.right)} of them, so the model adds nothing` };
  if (score.sent !== sent(step)) return { state: "aged", say: `${said}; the parts the model may use have changed since. Score it again before it is switched on` };
  return { state: "pass", say: said };
}

/** The ways a file asks a model for something: Anthropic's own calls, another provider's, an SDK's, or embeddings. */
const CALLS = /\bmessages\s*\.\s*(?:create|stream|parse|batches)\b|\bembeddings\s*\.\s*create\b|\b(?:toolRunner|tool_runner|generateText|generateObject|streamText|embedMany)\s*\(|api\.(?:anthropic|openai|voyageai|cohere)\.com|generativelanguage\.googleapis\.com|ai-gateway\.vercel\.sh/;
/** Comments are left out, so a file that only writes about a model call does not count as making one. */
export const callsAModel = (source) => CALLS.test(source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*(?:\/\/|#).*$/gm, ""));
