#!/usr/bin/env node
/**
 * node scripts/trial/run.mjs                 every scenario on every company and seed, four at a time (about 15 minutes)
 * node scripts/trial/run.mjs wired           only the scenarios whose name holds the word
 * node scripts/trial/run.mjs --seeds 1,2     other seeds (default 1,2,3)
 *
 * Prints one line a trial and a table a scenario, and writes every result to .cache/trial/results.json (out of git).
 * docs/build/PROVING.md says what the last full run found. Every company is invented and every rate the world
 * answers at is an assumption (scripts/trial/world.mjs PHYSICS).
 */
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import os from "node:os";
import { COMPANIES } from "./companies.mjs";
import { runTrial } from "./trial.mjs";

/** The scenarios: what reaches the buyers, how the world answers, and how much the owner does. */
export const SCENARIOS = {
  "as built": { delivery: "as_built" },
  "owner sends the notes": { delivery: "owner_sends" },
  "notes emailed": { delivery: "wired" },
  "notes emailed, tiers in setup": { delivery: "wired", rebates: true },
  "notes emailed, buyers twice as responsive": { delivery: "wired", physics: "responsive", rebates: true },
  "notes emailed, a busy owner": { delivery: "wired", diligence: 0.25, uploadEvery: 30, rebates: true },
  "nothing works (every credit is false)": { delivery: "wired", physics: "deaf", rebates: true },
};

const here = fileURLToPath(import.meta.url);
const usd = (c) => `${c < 0 ? "-" : ""}$${Math.round(Math.abs(c) / 100).toLocaleString("en-US")}`;

const main = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === here;
if (main && process.argv[2] === "--one") {
  const o = JSON.parse(process.argv[3]);
  const r = await runTrial({ ...o, company: COMPANIES[o.company] });
  process.stdout.write(JSON.stringify({ scenario: o.scenario, ...r }));
} else if (main) {
  const args = process.argv.slice(2), si = args.indexOf("--seeds");
  const seeds = si >= 0 ? args[si + 1].split(",").map(Number) : [1, 2, 3];
  const word = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--seeds");
  const jobs = [];
  for (const [scenario, o] of Object.entries(SCENARIOS)) if (!word || scenario.includes(word)) for (const company of Object.keys(COMPANIES)) for (const seed of seeds) jobs.push({ scenario, company, seed, ...o });
  const results = [];
  const one = (job) => new Promise((done, fail) => {
    const p = spawn(process.execPath, [here, "--one", JSON.stringify(job)], { stdio: ["ignore", "pipe", "inherit"] });
    let out = "";
    p.stdout.on("data", (d) => { out += d; });
    p.on("close", (code) => (code ? fail(new Error(`${job.scenario} on ${job.company} seed ${job.seed} failed`)) : done(JSON.parse(out))));
  });
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(jobs.length, Math.max(1, os.cpus().length)) }, async () => {
    while (next < jobs.length) {
      const r = await one(jobs[next++]);
      results.push(r);
      console.log(`${r.scenario} · ${r.company} · seed ${r.options.seed}: months charged ${r.totals.charged_months} of ${r.months.length - 1}, credited ${usd(r.totals.proven)}, truly brought ${usd(r.totals.truth)}${r.broken.length ? `, BROKEN ${r.broken.length} days` : ""}`);
    }
  }));
  const dir = path.resolve(path.dirname(here), "../../.cache/trial");
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "results.json"), JSON.stringify(results, null, 1));
  console.log("");
  for (const scenario of Object.keys(SCENARIOS)) for (const company of Object.keys(COMPANIES)) {
    const rs = results.filter((r) => r.scenario === scenario && r.company === company);
    if (!rs.length) continue;
    const mean = (f) => rs.reduce((s, r) => s + f(r), 0) / rs.length;
    console.log(`${scenario} · ${company} (${rs.length} seeds): ${mean((r) => r.totals.charged_months).toFixed(1)} of ${rs[0].months.length - 1} months charged; credited ${usd(mean((r) => r.totals.proven))}; truly brought ${usd(mean((r) => r.totals.truth))}; fees ${usd(mean((r) => r.totals.fees))}`);
  }
  console.log(`\nWrote ${path.join(dir, "results.json")}`);
}
