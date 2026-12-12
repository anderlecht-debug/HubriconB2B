#!/usr/bin/env node
// Is `npm run t` still missing nothing? Break a few files one at a time (a throw or raise at the top of a module,
// an empty page, a JSON file that no longer parses), ask t.mjs what it would run, then run every OTHER test file
// in both suites. Any of those failing is a test `npm run t` would have skipped: a miss. Nothing is left changed.
//   node scripts/fast/mutate.mjs [count=3] [seed=today]   (needs the map: `npm run t -- --all` first)
//   node scripts/fast/mutate.mjs --files lib/meet.js engine/src/hubricon_engine/seal.py
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { testFiles } from "./t.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const git = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8" });
const tracked = git("ls-files").split("\n").filter(Boolean);

/** Files worth breaking: the code and data the product runs on, never a test or this loop. */
export const candidates = (files) => files.filter((f) =>
  (/^lib\/[^/]+\.js$/.test(f) || /^engine\/src\/hubricon_engine\/.+\.py$/.test(f) || /^data\/[^/]+\.json$/.test(f) || /^[a-z-]+\.html$/.test(f))
  && !/\.test\./.test(f) && !f.endsWith("__init__.py"));

/** A small, seeded pick, so a night's run can be repeated exactly. */
export function pick(list, count, seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const out = [], pool = [...list];
  while (out.length < count && pool.length) { h = Math.imul(h ^ (h >>> 13), 1597334677) >>> 0; out.push(pool.splice(h % pool.length, 1)[0]); }
  return out;
}

export function broken(file, text) {
  if (file.endsWith(".py")) return `raise RuntimeError("mutant")\n${text}`;
  if (file.endsWith(".js")) return `throw new Error("mutant");\n${text}`;
  if (file.endsWith(".json")) return "not json\n";
  return "";
}

function main(argv) {
  const fi = argv.indexOf("--files");
  const files = fi >= 0 ? argv.slice(fi + 1) : pick(candidates(tracked), Number(argv[0] ?? 3), argv[1] ?? new Date().toISOString().slice(0, 10));
  const all = testFiles(tracked);
  // test files already failing before anything was broken (written by `npm run t -- --all`): not misses
  const was = path.join(ROOT, ".cache/fast/failing.json");
  const before = existsSync(was) ? JSON.parse(readFileSync(was, "utf8")) : [];
  if (before.length) console.log(`mutate: ${before.length} test file(s) already failing, not counted: ${before.join(", ")}`);
  const misses = [];
  for (const f of files) {
    const p = path.join(ROOT, f), orig = readFileSync(p, "utf8");
    writeFileSync(p, broken(f, orig));
    try {
      const dry = spawnSync(process.execPath, ["scripts/fast/t.mjs", "--base", "HEAD", "--dry"], { cwd: ROOT, encoding: "utf8" }).stdout;
      const sel = new Set([...dry.matchAll(/^ {3}(\S+\.(?:m?js|py))\b/gm)].map((m) => m[1]));
      const restNode = all.node.filter((t) => !sel.has(t)), restEng = all.engine.filter((t) => !sel.has(t)).map((t) => t.replace(/^engine\//, ""));
      const missed = [];
      if (restNode.length) {
        const r = spawnSync(process.execPath, ["--test", "--import", "./scripts/fast/no-network.mjs", ...restNode], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
        missed.push(...[...r.stdout.matchAll(/^not ok \d+ - (\S+\.test\.m?js)$/gm)].map((m) => m[1]));
        if (r.status !== 0 && !missed.length) missed.push(`Node (exit ${r.status})`);
      }
      if (restEng.length) {
        const r = spawnSync("uv", ["run", "pytest", "-q", "-n", "auto", "-p", "no:cacheprovider", ...restEng], { cwd: path.join(ROOT, "engine"), encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, OMP_NUM_THREADS: "1", OPENBLAS_NUM_THREADS: "1" } });
        missed.push(...new Set([...r.stdout.matchAll(/^FAILED (tests\/\S+?\.py)/gm)].map((m) => `engine/${m[1]}`)));
        if (r.status !== 0 && r.status !== 5 && !/FAILED/.test(r.stdout)) missed.push(`engine (exit ${r.status})`);
      }
      for (const t of before) { const i = missed.indexOf(t); if (i >= 0) missed.splice(i, 1); }
      console.log(`${f}: ${sel.size} test file(s) picked, ${missed.length ? `MISSED ${missed.join(", ")}` : "nothing missed"}`);
      if (missed.length) misses.push({ file: f, missed });
    } finally {
      writeFileSync(p, orig);
    }
  }
  if (misses.length) { console.log(`mutate: npm run t would have skipped a failing test for ${misses.length} of ${files.length} broken file(s).`); return 1; }
  console.log(`mutate: ${files.length} of ${files.length} broken file(s), every failing test picked.`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
