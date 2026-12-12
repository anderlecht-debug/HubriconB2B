#!/usr/bin/env node
// The nightly hunt: every test, run where the code was never meant to run, so a hidden assumption fails here
// before a client meets it. Each hunt is one command; a failing one is a counterexample. The self-running loop
// (docs/build/LOOP.md) runs this every night, files each failure as a GitHub issue labelled `hunt`
// (scripts/hunt/issue.mjs), and a Claude run writes the fix on a branch with a draft pull request.
//
//   npm run hunt                    every hunt (about 15 minutes on four cores)
//   npm run hunt -- --only engine   the hunts whose name contains "engine"
//   npm run hunt -- --list          name each hunt and its command, run nothing
//
// It writes .cache/hunt/report.json (out of git): each hunt's name, command, pass or fail, and its last lines.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const NODE_TESTS = "node --test --import ./scripts/fast/no-network.mjs --import ./scripts/fast/shift-clock.mjs";
const ENGINE_TESTS = "cd engine && OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 uv run pytest -q -n auto --dist worksteal -p no:cacheprovider";

/**
 * Every hunt: a name, the shell command, and the environment it runs in. CI's clock job already covers +400 days
 * at UTC+14 on every pull request; these go further: a month on, a year back, the zones Texas and its buyers sit
 * in (El Paso is Mountain time), half-hour offsets, the last zone to reach a day, and the engine under faketime.
 */
export const HUNTS = [
  { name: "node, 40 days on, El Paso (America/Denver)", cmd: NODE_TESTS, env: { HUBRICON_SHIFT_DAYS: "40", TZ: "America/Denver" } },
  { name: "node, 400 days on, India (UTC+5:30)", cmd: NODE_TESTS, env: { HUBRICON_SHIFT_DAYS: "400", TZ: "Asia/Kolkata" } },
  { name: "node, a year back, Pago Pago (UTC-11)", cmd: NODE_TESTS, env: { HUBRICON_SHIFT_DAYS: "-365", TZ: "Pacific/Pago_Pago" } },
  { name: "engine, 40 days on", cmd: `faketime -f +40d sh -c '${ENGINE_TESTS}'`, env: { FAKETIME_DONT_FAKE_MONOTONIC: "1" }, needs: "faketime" },
  { name: "engine, 400 days on", cmd: `faketime -f +400d sh -c '${ENGINE_TESTS}'`, env: { FAKETIME_DONT_FAKE_MONOTONIC: "1" }, needs: "faketime" },
  { name: "engine, a year back", cmd: `faketime -f -365d sh -c '${ENGINE_TESTS}'`, env: { FAKETIME_DONT_FAKE_MONOTONIC: "1" }, needs: "faketime" },
  { name: "the fast loop misses nothing (three files broken)", cmd: "node scripts/fast/t.mjs --all >/dev/null; node scripts/fast/mutate.mjs 3" },
];

/** The last lines worth reading: failures first, then the tail. */
export function tail(out, n = 120) {
  const lines = out.split("\n");
  const fails = lines.filter((l) => /^not ok |^FAILED |Error|MISSED|assert/i.test(l)).slice(0, 40);
  return [...fails, "…", ...lines.slice(-n)].join("\n");
}

function run(h) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const p = spawn("sh", ["-c", h.cmd], { cwd: ROOT, env: { ...process.env, ...h.env } });
    let out = "";
    p.stdout.on("data", (d) => { out += d; });
    p.stderr.on("data", (d) => { out += d; });
    p.on("close", (code) => resolve({ name: h.name, cmd: h.cmd, env: h.env, ok: code === 0, code, seconds: Math.round((Date.now() - t0) / 1000), tail: tail(out) }));
  });
}

async function main(argv) {
  const oi = argv.indexOf("--only");
  const only = oi >= 0 ? argv[oi + 1] : null;
  const hunts = HUNTS.filter((h) => !only || h.name.includes(only));
  if (argv.includes("--list")) { for (const h of hunts) console.log(`${h.name}\n   ${Object.entries(h.env ?? {}).map(([k, v]) => `${k}=${v} `).join("")}${h.cmd}`); return 0; }
  const results = [];
  for (const h of hunts) {
    if (h.needs && spawnSync("sh", ["-c", `command -v ${h.needs}`]).status !== 0) {
      results.push({ name: h.name, cmd: h.cmd, env: h.env, ok: null, skipped: `${h.needs} is not installed (apt-get install ${h.needs})` });
      console.log(`hunt: ${h.name}: skipped, ${h.needs} is not installed`);
      continue;
    }
    process.stdout.write(`hunt: ${h.name} ... `);
    const r = await run(h);
    console.log(`${r.ok ? "passed" : "FAILED"} (${r.seconds} s)`);
    results.push(r);
  }
  const dir = path.join(ROOT, ".cache/hunt");
  mkdirSync(dir, { recursive: true });
  const sha = spawnSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).stdout.trim();
  writeFileSync(path.join(dir, "report.json"), JSON.stringify({ sha, at: new Date().toISOString(), results }, null, 1) + "\n");
  const failed = results.filter((r) => r.ok === false);
  console.log(`hunt: ${failed.length} of ${results.length} failed. Report: .cache/hunt/report.json`);
  return failed.length ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
