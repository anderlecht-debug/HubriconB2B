/**
 * Candidate rules for grading come-back notes, scored on the proving ground (docs/build/PROVING.md, "How a come-back
 * note is graded"). Nothing here changes the product: the shipped rule (lib/agent.js settleCohorts) grades each trial
 * as it runs, and each candidate is worked out afterwards from what every measured call kept (what the account
 * ordered, its usual 30 days, what its state orders with no note, on average and at the cautious end, and its noise).
 *
 *   node scripts/trial/grades.mjs [--seeds 1,2,3]      about 8 minutes on four cores; writes .cache/trial/grades.json
 *
 * A rule is scored by the months it would charge (the month's other calls as the product credited them, plus the
 * rule's credit for the month's come-back calls, at $1,000 or more) and by how many of those months truly brought
 * under $1,000, in every scenario and above all in the one where nothing the product does works.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runTrial } from "./trial.mjs";
import { COMPANIES } from "./companies.mjs";
import { SCENARIOS } from "./run.mjs";
import { COHORT_KINDS, HELD, capOf } from "../../lib/agent.js";
import { CAUTIOUS_Z } from "../../lib/attack.js";
import { MONTH_DAYS, MONTH_DECIDED_DAY } from "../../lib/checkout.js";
import { PROVEN_CENTS } from "../../lib/owner_month.js";

const DAY = 86400000;
const sum = (xs) => xs.reduce((s, x) => s + x, 0);
const root = (cs) => Math.sqrt(sum(cs.map((c) => c.noise ** 2)));

/**
 * The rules. Each takes one month's measured calls of one kind and returns the cents it credits them together.
 * A call: { actual, usual, share, expected, noise, cap }, where `expected` is what the shipped rule takes off (the
 * cautious share of its usual 30 days) and `share` is the plain average with no note.
 */
const plain = (c) => (c.share == null || c.usual == null ? c.actual - c.expected : c.actual - Math.ceil(c.share * c.usual));
export const RULES = {
  // as shipped: each call less the cautious baseline, capped, and then the low end of the total's range as well
  "as shipped (cautious twice)": (cs) => Math.max(0, sum(cs.map((c) => Math.min(c.actual - c.expected, c.cap))) - CAUTIOUS_Z * root(cs)),
  // caution once, on the total: each call less the average with no note, capped, then the low end of the total's range
  "cautious once, on the month's total": (cs) => Math.max(0, sum(cs.map((c) => Math.min(plain(c), c.cap))) - CAUTIOUS_Z * root(cs)),
  // caution once, on the baseline: each call less the cautious baseline, capped; no second deduction
  "cautious once, on the baseline": (cs) => Math.max(0, sum(cs.map((c) => Math.min(c.actual - c.expected, c.cap)))),
  // no caution: each call less the average with no note, capped
  "no caution (the plain average)": (cs) => Math.max(0, sum(cs.map((c) => Math.min(plain(c), c.cap)))),  // against the accounts held back, the plain difference: what the accounts that got a note ordered, as a share of
  // their usual 30 days, less the same share among the accounts of the kind held back by the draw (all measured so far)
  "against the held-back accounts": (cs, held) => versusHeld(cs, held, 0),
  // the same, at the low end of the difference's 90% range
  "against the held-back, cautious": (cs, held) => versusHeld(cs, held, CAUTIOUS_Z),
};
// the same again, over every call of the kind so far and not this month's alone: a month is credited what the running
// total has risen above what earlier months were credited, so a poor month is carried forward, never forgotten
const RUNNING = "against the held-back, cautious, as a running total";
RULES[RUNNING] = (cs, held) => versusHeld(cs, held, CAUTIOUS_Z);
/** A month's calls of a kind against the held-back accounts of that kind: nothing until five are measured (HOLD_BACK.minHeld). */
export const MIN_HELD = 5;
function versusHeld(cs, held, z) {
  const xs = cs.filter((c) => c.usual > 0).map((c) => Math.min(c.actual, c.usual + c.cap) / c.usual), ys = held;
  if (xs.length < 2 || ys.length < MIN_HELD) return 0;
  const mean = (v) => sum(v) / v.length, variance = (v) => { const m = mean(v); return sum(v.map((x) => (x - m) ** 2)) / (v.length - 1); };
  const diff = mean(xs) - mean(ys), se = Math.sqrt(variance(xs) / xs.length + variance(ys) / ys.length);
  return Math.max(0, (diff - z * se) * sum(cs.filter((c) => c.usual > 0).map((c) => c.usual)));
}

async function one(job) {
  const r = await runTrial({ company: COMPANIES[job.company], seed: job.seed, ...job.o });
  const { calls, startedAt } = r.live, T0 = Date.parse(startedAt);
  const months = r.months.map((m) => {
    const start = T0 + (m.k - 1) * MONTH_DAYS * DAY, stop = start + MONTH_DAYS * DAY, decided = start + MONTH_DECIDED_DAY * DAY;
    const mine = calls.filter((c) => c.state !== HELD && Date.parse(c.issued_at) >= start && Date.parse(c.issued_at) < stop);
    const inTime = (c) => c.measured?.at && Date.parse(c.measured.at) <= decided;
    const other = sum(mine.filter((c) => !COHORT_KINDS.includes(c.kind) && c.state === "landed" && inTime(c)).map((c) => c.credited_cents ?? 0));
    const shipped = sum(mine.filter((c) => COHORT_KINDS.includes(c.kind) && c.state === "landed" && inTime(c)).map((c) => c.credited_cents ?? 0));
    const cohort = mine.filter((c) => COHORT_KINDS.includes(c.kind) && Number.isFinite(c.excess_cents) && Number.isFinite(c.measured?.basis?.expected_cents) && inTime(c))
      .map((c) => { const b = c.measured.basis; return { kind: c.kind, actual: c.excess_cents + b.expected_cents, expected: b.expected_cents, usual: b.usual_cents ?? null, share: b.usual_cents != null ? b.share ?? null : null, noise: c.noise_cents ?? 0, cap: capOf(c) }; });
    // the held-back accounts measured by the day the month is decided, whatever month they were drawn in
    const held = calls.filter((c) => c.state === HELD && Number.isFinite(c.held_result?.share) && Date.parse(c.measured.at) <= decided).map((c) => ({ kind: c.kind, share: c.held_result.share }));
    return { k: m.k, truth: m.truth, proven: m.proven, other, shipped, cohort, held };
  });
  return { scenario: job.scenario, company: job.company, seed: job.seed, months };
}

export function score(trials) {
  const out = {};
  for (const t of trials) for (const [rule, f] of Object.entries(RULES)) {
    const b = ((out[t.scenario] ??= {})[rule] ??= { months: 0, charged: 0, false: 0, credited: 0, truth: 0, trials: 0 });
    b.trials++;
    const paid = {};
    for (const m of t.months) {
      const pool = rule === RUNNING ? t.months.filter((x) => x.k <= m.k).flatMap((x) => x.cohort) : m.cohort;
      const kinds = [...new Set(pool.map((c) => c.kind))];
      const credit = m.other + sum(kinds.map((k) => {
        const all = Math.floor(f(pool.filter((c) => c.kind === k), (m.held ?? []).filter((h) => h.kind === k).map((h) => h.share)));
        if (rule !== RUNNING) return all;
        const more = Math.max(0, all - (paid[k] ?? 0)); paid[k] = (paid[k] ?? 0) + more; return more;
      }));
      b.credited += credit; b.truth += m.truth;
      if (m.k === 1) continue;                                  // the first month is paid at signing
      b.months++;
      if (credit >= PROVEN_CENTS) { b.charged++; if (m.truth < PROVEN_CENTS) b.false++; }
    }
  }
  return out;
}

const here = fileURLToPath(import.meta.url), main = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === here;
if (main && process.argv[2] === "--one") {
  process.stdout.write(JSON.stringify(await one(JSON.parse(process.argv[3]))));
} else if (main) {
  const args = process.argv.slice(2), seeds = (args.includes("--seeds") ? args[args.indexOf("--seeds") + 1] : "1,2,3").split(",").map(Number);
  const jobs = [];
  for (const [scenario, o] of Object.entries(SCENARIOS)) if (o.delivery !== "as_built") for (const company of Object.keys(COMPANIES)) for (const seed of seeds) jobs.push({ scenario, company, seed, o });
  const trials = [];
  const run = (job) => new Promise((done, fail) => {
    const p = spawn(process.execPath, [here, "--one", JSON.stringify(job)], { stdio: ["ignore", "pipe", "inherit"] });
    let s = ""; p.stdout.on("data", (d) => { s += d; });
    p.on("close", (code) => (code ? fail(new Error(`${job.scenario} on ${job.company} seed ${job.seed} failed`)) : done(JSON.parse(s))));
  });
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(jobs.length, Math.max(1, os.cpus().length)) }, async () => { while (next < jobs.length) trials.push(await run(jobs[next++])); }));
  const scored = score(trials), usd = (c) => `$${Math.round(c / 100).toLocaleString("en-US")}`;
  const dir = path.resolve(path.dirname(here), "../../.cache/trial");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "grades.json"), JSON.stringify({ trials, scored }));
  for (const [scenario, rules] of Object.entries(scored)) {
    console.log(`\n${scenario}`);
    for (const [rule, b] of Object.entries(rules)) console.log(`  ${rule.padEnd(52)} charged ${String(b.charged).padStart(2)} of ${b.months}, with under $1,000 truly brought ${b.false}, credited ${usd(b.credited / b.trials)} a company, truly brought ${usd(b.truth / b.trials)}`);
  }
}
