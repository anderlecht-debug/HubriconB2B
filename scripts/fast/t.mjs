#!/usr/bin/env node
// `npm run t`: run only the tests that touch what you changed, Node and engine at once.
//
// Every run writes down, for each test file it runs, every file that test loaded, read or listed (the Node
// tracer scripts/fast/node-trace.mjs, the pytest plugin scripts/fast/pytest_trace.py). That record is the map
// in .cache/fast/map.json, kept out of git. A change then runs the test files whose record holds a changed
// file, any test file changed itself, and any test file the map has never seen. The first run, or `--all`,
// runs everything and writes the whole map.
//
//   npm run t                 what changed since the build branch, committed or not
//   npm run t -- --all        everything, and a fresh map
//   npm run t -- --dry        say what would run, run nothing
//   npm run t -- --base main  changes since another ref
//
// It is the fast loop, never the gate. CI (.github/workflows/ci.yml) still runs every suite on every pull
// request, so a test this skips by mistake is caught there; scripts/fast/fast.test.mjs holds the rules.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MAP = path.join(ROOT, ".cache/fast/map.json");

/** A change to one of these can change what any test in that suite does, so the whole suite runs. */
export const WHOLE_SUITE = {
  node: [/^package(-lock)?\.json$/, /^scripts\/fast\//],
  engine: [/^engine\/pyproject\.toml$/, /^engine\/uv\.lock$/, /^engine\/tests\/conftest\.py$/, /^scripts\/fast\//, /^engine\/\.python-version$/],
};

const git = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const lines = (s) => s.split("\n").map((l) => l.trim()).filter(Boolean);

/** Every test file in the tree, per suite, as repo-relative paths. Node's own rule: `node --test` with no folders. */
export function testFiles(files) {
  return {
    node: files.filter((f) => /(^|\/)[^/]*\.test\.m?js$/.test(f) && !f.startsWith("node_modules/") && !f.startsWith("engine/")),
    engine: files.filter((f) => /^engine\/tests\/(.*\/)?test_[^/]*\.py$/.test(f)),
  };
}

/** The ref changes are measured from: the build branch where it exists, else main. */
function baseRef(asked) {
  if (asked) return asked;
  for (const r of ["origin/build/hubris-distributors", "origin/main", "main"]) {
    try { git("rev-parse", "--verify", "-q", r); return r; } catch { /* next */ }
  }
  return null;
}

/** Everything that differs from the base: committed on this branch, staged, unstaged and untracked. */
function changedFiles(base) {
  const out = new Set();
  if (base) { try { for (const f of lines(git("diff", "--name-only", "--no-renames", `${base}...HEAD`))) out.add(f); } catch { /* no merge base */ } }
  for (const f of lines(git("diff", "--name-only", "--no-renames", "HEAD"))) out.add(f);
  for (const f of lines(git("ls-files", "--others", "--exclude-standard"))) out.add(f);
  return [...out];
}

/**
 * Does a test's record hold this changed file? It read the file, or it listed the folder the file is in. For a
 * file in a folder that is itself new, the folder a walking test would have listed is the nearest one that
 * exists, so that one counts.
 */
export function touches(rec, f, exists = (d) => existsSync(path.join(ROOT, d))) {
  if (rec.read.includes(f) || rec.list.includes("*")) return true; // "*": it asked git for the whole tree
  let d = path.posix.dirname(f);
  while (d !== "." && !exists(d)) d = path.posix.dirname(d);
  return rec.list.includes(d);
}

/**
 * Which test files to run. Pure, so scripts/fast/fast.test.mjs can hold every rule.
 * map: { [suite]: { [testFile]: { read: [paths], list: [dirs] } } }, paths repo-relative.
 */
export function select({ changed, tests, map }) {
  const picked = { node: new Set(), engine: new Set() };
  const why = {};
  const covered = new Set();
  for (const suite of ["node", "engine"]) {
    const whole = changed.find((f) => WHOLE_SUITE[suite].some((r) => r.test(f)));
    for (const t of tests[suite]) {
      const rec = map?.[suite]?.[t];
      let reason = null;
      if (whole) reason = `${whole} changed: the whole suite`;
      else if (changed.includes(t)) reason = "changed";
      else if (!rec) reason = "never traced";
      else {
        const hit = changed.find((f) => touches(rec, f));
        if (hit) reason = hit;
      }
      if (reason) { picked[suite].add(t); why[t] = reason; }
    }
    for (const f of changed) {
      if (whole || tests[suite].includes(f)) covered.add(f);
      for (const [t, rec] of Object.entries(map?.[suite] ?? {})) {
        if (touches(rec, f)) { covered.add(f); if (tests[suite].includes(t)) { picked[suite].add(t); why[t] ??= f; } }
      }
    }
  }
  // A changed file no record holds yet (new, or read in a way no traced run reached): any test file that names it.
  const loose = changed.filter((f) => !covered.has(f) && existsSync(path.join(ROOT, f)));
  for (const f of loose) {
    const stem = path.posix.basename(f).replace(/\.(m?js|py|json|html|csv|md)$/, "");
    if (stem.length < 4) continue;
    for (const suite of ["node", "engine"]) {
      for (const t of tests[suite]) {
        if (picked[suite].has(t)) continue;
        let src = "";
        try { src = readFileSync(path.join(ROOT, t), "utf8"); } catch { continue; }
        if (src.includes(stem)) { picked[suite].add(t); why[t] = `names ${f}`; covered.add(f); }
      }
    }
  }
  const untested = changed.filter((f) => !covered.has(f) && ![...picked.node, ...picked.engine].some((t) => why[t] === `names ${f}`));
  return { node: [...picked.node].sort(), engine: [...picked.engine].sort(), why, untested };
}

/** Turn trace files into map entries: { suite, test, read:Set, list:Set }, repo-relative, inside the repo only. */
export function readTraces(dir) {
  const rel = (p) => {
    if (p === "*") return "*";
    const r = path.relative(ROOT, p).split(path.sep).join("/");
    // An installed package is what the lock file says it is, so a read inside one depends on the lock.
    if (r.startsWith("node_modules/")) return "package-lock.json";
    if (r.startsWith("engine/.venv/")) return "engine/uv.lock";
    return r.startsWith("..") || r.includes("/.venv/") || r.includes("__pycache__") || r.startsWith(".cache/") ? null : r;
  };
  const recs = {};
  const owns = {};
  const rec = (test) => {
    const t = rel(test);
    if (!t) return null;
    const suite = t.startsWith("engine/") ? "engine" : "node";
    return (recs[`${suite}\0${t}`] ??= { suite, test: t, read: new Set(), list: new Set() });
  };
  for (const f of readdirSync(dir)) {
    const text = readFileSync(path.join(dir, f), "utf8");
    if (f.startsWith("node-")) {
      let r = null;
      for (const l of lines(text)) {
        const [kind, p] = l.split("\t");
        if (kind === "test") { r = rec(p); continue; }
        const q = rel(p);
        if (r && q !== null) (kind === "list" ? r.list : r.read).add(q || ".");
      }
    } else {
      for (const l of lines(text)) {
        const [kind, p, test] = l.split("\t");
        if (kind === "owns") { const d = rel(p), m = rel(test); if (d && m) (owns[m] ??= new Set()).add(d); continue; }
        const r = rec(test), q = rel(p);
        if (r && q !== null) (kind === "list" ? r.list : r.read).add(q === "" ? "." : q);
      }
    }
  }
  // A module that read data when it was imported: every engine test that reaches the module reads that data too.
  for (const r of Object.values(recs)) {
    if (r.suite !== "engine") continue;
    for (const f of [...r.read]) for (const d of owns[f] ?? []) r.read.add(d);
  }
  return Object.values(recs);
}

function run(cmd, args, opts) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const p = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"], ...opts });
    let out = "";
    p.stdout.on("data", (d) => { out += d; });
    p.stderr.on("data", (d) => { out += d; });
    p.on("close", (code) => resolve({ code, out, ms: Date.now() - t0 }));
    p.on("error", (e) => resolve({ code: 1, out: String(e), ms: Date.now() - t0 }));
  });
}

async function main(argv) {
  const all = argv.includes("--all"), dry = argv.includes("--dry");
  const bi = argv.indexOf("--base");
  const only = argv.includes("--node") ? "node" : argv.includes("--engine") ? "engine" : null;
  const tracked = lines(git("ls-files"));
  const untracked = lines(git("ls-files", "--others", "--exclude-standard"));
  const tests = testFiles([...tracked, ...untracked]);
  const map = existsSync(MAP) ? JSON.parse(readFileSync(MAP, "utf8")) : null;
  let sel;
  if (all || !map) {
    sel = { node: tests.node, engine: tests.engine, why: {}, untested: [] };
    if (!map && !all) console.log("t: no map yet, so everything runs once and the map is written (.cache/fast/map.json).");
  } else {
    const base = baseRef(bi >= 0 ? argv[bi + 1] : null);
    const changed = changedFiles(base);
    sel = select({ changed, tests, map });
    console.log(`t: ${changed.length} file(s) changed since ${base ?? "HEAD"}.`);
  }
  if (only === "node") sel.engine = [];
  if (only === "engine") sel.node = [];
  console.log(`t: ${sel.node.length} of ${tests.node.length} Node test files, ${sel.engine.length} of ${tests.engine.length} engine test files.`);
  for (const t of [...sel.node, ...sel.engine]) if (sel.why[t]) console.log(`   ${t}  (${sel.why[t]})`);
  for (const f of sel.untested) console.log(`   no test reads ${f}`);
  if (dry || (!sel.node.length && !sel.engine.length)) return 0;

  const trace = mkdtempSync(path.join(os.tmpdir(), "hubricon-trace-"));
  const env = { ...process.env, HUBRICON_TRACE: trace, NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --import ${path.join(ROOT, "scripts/fast/no-network.mjs")} --import ${path.join(ROOT, "scripts/fast/node-trace.mjs")}`.trim() };
  const jobs = [];
  if (sel.node.length) jobs.push(run(process.execPath, ["--test", ...sel.node], { cwd: ROOT, env }).then((r) => ({ name: "Node", ...r })));
  if (sel.engine.length) {
    const files = sel.engine.map((f) => f.replace(/^engine\//, ""));
    const par = files.length > 3 ? ["-n", "auto", "--dist", "worksteal"] : [];
    jobs.push(run("uv", ["run", "pytest", "-q", "-p", "pytest_trace", ...par, ...files], {
      cwd: path.join(ROOT, "engine"),
      env: { ...env, PYTHONPATH: path.join(ROOT, "scripts/fast"), OMP_NUM_THREADS: "1", OPENBLAS_NUM_THREADS: "1" },
    }).then((r) => ({ name: "engine", ...r })));
  }
  const results = await Promise.all(jobs);
  let failed = false;
  // A full run notes the test files that fail as things stand, so the mutation check (scripts/fast/mutate.mjs)
  // never counts a failure that was already there as a test this loop skipped.
  if (all) {
    const failing = results.flatMap((r) => r.name === "Node"
      ? [...r.out.matchAll(/^not ok \d+ - (\S+\.test\.m?js)$/gm)].map((m) => m[1])
      : [...new Set([...r.out.matchAll(/^FAILED (tests\/\S+?\.py)/gm)].map((m) => `engine/${m[1]}`))]);
    mkdirSync(path.dirname(MAP), { recursive: true });
    writeFileSync(path.join(path.dirname(MAP), "failing.json"), JSON.stringify(failing) + "\n");
  }
  for (const r of results) {
    const summary = r.name === "Node" ? lines(r.out).filter((l) => /^# (pass|fail) /.test(l)).join(", ") : lines(r.out).filter((l) => /passed|failed|error/.test(l)).pop();
    console.log(`t: ${r.name} ${r.code === 0 ? "passed" : "FAILED"} in ${(r.ms / 1000).toFixed(1)} s (${summary ?? "no summary"})`);
    if (r.code !== 0) { failed = true; console.log(r.out.split("\n").filter((l) => /^not ok|FAILED|Error|assert/i.test(l)).slice(0, 40).join("\n")); }
  }
  // Keep the record of every test file that ran, even a failing one: what it read is still what it depends on.
  const next = map ?? { node: {}, engine: {} };
  for (const r of readTraces(trace)) next[r.suite][r.test] = { read: [...r.read].sort(), list: [...r.list].sort() };
  for (const suite of ["node", "engine"]) for (const t of Object.keys(next[suite])) if (!tests[suite].includes(t)) delete next[suite][t];
  mkdirSync(path.dirname(MAP), { recursive: true });
  writeFileSync(MAP, JSON.stringify(next) + "\n");
  rmSync(trace, { recursive: true, force: true });
  return failed ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
