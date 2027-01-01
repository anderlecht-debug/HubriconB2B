// The fast loop and the checks that came from past failures (scripts/fast/, `npm run t`).
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readTraces, select, testFiles, WHOLE_SUITE } from "./t.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const read = (p) => readFileSync(path.join(root, p), "utf8");
const tracked = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean);

const tests = { node: ["lib/a.test.mjs", "lib/b.test.mjs", "scripts/c.test.mjs"], engine: ["engine/tests/test_x.py", "engine/tests/test_y.py"] };
const map = {
  node: {
    "lib/a.test.mjs": { read: ["lib/a.test.mjs", "lib/a.js", "data/offer.json"], list: [] },
    "lib/b.test.mjs": { read: ["lib/b.test.mjs", "lib/b.js"], list: [] },
    "scripts/c.test.mjs": { read: ["scripts/c.test.mjs"], list: ["book"] },
  },
  engine: {
    "engine/tests/test_x.py": { read: ["engine/src/x.py", "portal.html"], list: [] },
    "engine/tests/test_y.py": { read: ["engine/src/y.py"], list: [] },
  },
};
// A child `node --test` inside a test reports to its parent unless the runner's own variable is dropped.
const clean = () => { const e = { ...process.env }; delete e.NODE_TEST_CONTEXT; return e; };
const pick = (changed) => { const s = select({ changed, tests, map }); return [...s.node, ...s.engine]; };

test("a changed file runs every test that read it, in either suite, and nothing else", () => {
  assert.deepEqual(pick(["lib/a.js"]), ["lib/a.test.mjs"]);
  assert.deepEqual(pick(["engine/src/y.py"]), ["engine/tests/test_y.py"]);
  assert.deepEqual(pick([]), [], "nothing changed, nothing runs");
});

test("a retired page runs the engine test that still reads it (CI, 2026-12-04: portal.html, task 7g-3)", () => {
  // The site change was pushed with only the Node tests run before it; the engine test that read portal.html
  // failed in CI alone. Selection by what each test read crosses the suites.
  assert.deepEqual(pick(["portal.html"]), ["engine/tests/test_x.py"]);
});

test("a new file in a folder a test lists runs that test", () => {
  assert.deepEqual(pick(["book/new-step.html"]), ["scripts/c.test.mjs"]);
});

test("a changed test runs itself, and a test the map has never seen always runs", () => {
  assert.deepEqual(pick(["lib/b.test.mjs"]), ["lib/b.test.mjs"]);
  const s = select({ changed: ["lib/a.js"], tests: { ...tests, node: [...tests.node, "lib/new.test.mjs"] }, map });
  assert.deepEqual(s.node, ["lib/a.test.mjs", "lib/new.test.mjs"]);
  assert.equal(s.why["lib/new.test.mjs"], "never traced");
});

test("a dependency or the loop itself changed: the whole suite runs", () => {
  assert.deepEqual(select({ changed: ["package-lock.json"], tests, map }).node, tests.node);
  assert.deepEqual(select({ changed: ["package-lock.json"], tests, map }).engine, [], "the engine does not read npm's lock");
  assert.deepEqual(select({ changed: ["engine/uv.lock"], tests, map }).engine, tests.engine);
  assert.deepEqual(select({ changed: ["engine/tests/conftest.py"], tests, map }).engine, tests.engine);
  const self = select({ changed: ["scripts/fast/node-trace.mjs"], tests, map });
  assert.deepEqual([...self.node, ...self.engine], [...tests.node, ...tests.engine]);
  for (const r of [...WHOLE_SUITE.node, ...WHOLE_SUITE.engine]) assert.ok(r instanceof RegExp);
});

test("with no map, nothing is skipped", () => {
  const s = select({ changed: ["lib/a.js"], tests, map: null });
  assert.deepEqual([...s.node, ...s.engine], [...tests.node, ...tests.engine]);
});

test("every test file in the tree is one the loop knows how to find", () => {
  const t = testFiles(tracked);
  const node = tracked.filter((f) => /\.test\.m?js$/.test(f) && !f.startsWith("engine/"));
  assert.deepEqual(t.node, node);
  const engine = tracked.filter((f) => /^engine\/tests\/.*test_[^/]+\.py$/.test(f));
  assert.ok(engine.length > 8, "the engine's tests are in the tree");  // 11 since the sealed proof left on 2026-12-21
  assert.deepEqual(t.engine, engine);
  assert.deepEqual(testFiles(["scripts/fast/fast.test.mjs", "engine/tests/cold/test_z.py", "node_modules/x/a.test.js"]),
    { node: ["scripts/fast/fast.test.mjs"], engine: ["engine/tests/cold/test_z.py"] });
});

// CI, 2026-11-28 (ship/gate): scripts/learn/note.mjs imported @supabase/supabase-js, which this machine had on
// disk and package.json did not name until the same day, so only a clean clone in CI failed. Now a test does.
test("every package the code imports is named in package.json", () => {
  const pkg = JSON.parse(read("package.json"));
  const named = new Set([...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {})]);
  const missing = new Set();
  const spec = /^\s*(?:import|export)\b[^;]*?\bfrom\s*["']([^"']+)["']|^\s*import\s*["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/gm;
  for (const f of tracked.filter((p) => /^(lib|api|scripts|tools)\/.*\.m?js$/.test(p))) {
    for (const m of read(f).matchAll(spec)) {
      const s = m[1] ?? m[2] ?? m[3];
      if (!/^[@a-z]/.test(s) || s.startsWith("node:")) continue;
      const name = s.startsWith("@") ? s.split("/").slice(0, 2).join("/") : s.split("/")[0];
      if (!named.has(name)) missing.add(`${name} (${f})`);
    }
  }
  assert.deepEqual([...missing], []);
});

test("no Node test reaches past this machine; loopback stays open (scripts/fast/no-network.mjs)", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "no-network-"));
  const probe = path.join(dir, "probe.test.mjs");
  writeFileSync(probe, `import { test } from "node:test"; import assert from "node:assert/strict"; import https from "node:https"; import http from "node:http";
test("out", async () => { await assert.rejects(async () => fetch("https://example.com/x"), /tried to reach https:\\/\\/example.com\\/x/);
  assert.throws(() => https.get("https://example.com"), /tried to reach example.com/); });
test("loopback", async () => { const s = http.createServer((q, r) => r.end("ok")); await new Promise((r) => s.listen(0, "127.0.0.1", r));
  const t = await (await fetch("http://127.0.0.1:" + s.address().port + "/")).text(); s.close(); assert.equal(t, "ok"); });\n`);
  const out = execFileSync(process.execPath, ["--import", path.join(root, "scripts/fast/no-network.mjs"), "--test", probe], { encoding: "utf8", env: { ...clean(), NODE_OPTIONS: "" } });
  assert.match(out, /# pass 2/);
  assert.match(read("package.json"), /"test": "node --test --import \.\/scripts\/fast\/no-network\.mjs"/, "npm test loads the guard");
  assert.match(read(".github/workflows/ci.yml"), /node --test --import \.\/scripts\/fast\/no-network\.mjs/, "and so does CI");
});

test("the clock job's shift moves every clock a test reads, and only when asked", () => {
  const code = 'console.log(JSON.stringify([Date.now(), new Date().getTime(), new Date("2026-01-01T00:00:00Z").getTime()]))';
  const run = (days) => JSON.parse(execFileSync(process.execPath, ["--import", path.join(root, "scripts/fast/shift-clock.mjs"), "-e", code],
    { encoding: "utf8", env: { ...clean(), NODE_OPTIONS: "", HUBRICON_SHIFT_DAYS: days } }));
  const [n0, d0, fixed0] = run("0"), [n1, d1, fixed1] = run("400");
  const day = 86400000;
  assert.ok(Math.abs(n1 - n0 - 400 * day) < 60000 && Math.abs(d1 - d0 - 400 * day) < 60000, "now moves 400 days");
  assert.equal(fixed1, fixed0, "a pinned day stays pinned");
  assert.match(read(".github/workflows/ci.yml"), /HUBRICON_SHIFT_DAYS: "400"/);
  assert.match(read(".github/workflows/ci.yml"), /TZ: Pacific\/Kiritimati/);
});

test("CI's machines share out every test file between them, and no part is left out", () => {
  const ci = read(".github/workflows/ci.yml"), parts = [...ci.matchAll(/part: \[([\d, ]+)\]/g)].map((m) => m[1].split(",").map(Number)), of = [...ci.matchAll(/--test-shard=\$\{\{ matrix\.part \}\}\/(\d+)/g)].map((m) => Number(m[1]));
  assert.equal(of.length, 2, "the Node tests, and the same on another day");
  assert.deepEqual(parts, of.map((n) => Array.from({ length: n }, (_, i) => i + 1)));
});

test("the pre-push hook runs the affected tests of both suites, and everything on the way to main", () => {
  const hook = read(".githooks/pre-push");
  assert.match(hook, /node scripts\/fast\/t\.mjs/);
  assert.match(hook, /npm run test:engine/);
});

// Red team, 2026-12-11: four changes that broke a test `npm run t` did not select.
test("a test that asks git for the file list runs on any change (visuals.test.mjs: git ls-files)", () => {
  const m = { ...map, node: { ...map.node, "lib/b.test.mjs": { read: ["lib/b.test.mjs"], list: ["*"] } } };
  assert.deepEqual(select({ changed: ["assets/new.css"], tests, map: m }).node, ["lib/b.test.mjs"]);
  const dir = mkdtempSync(path.join(os.tmpdir(), "git-trace-"));
  const probe = path.join(dir, "g.test.mjs");
  writeFileSync(probe, `import { execSync } from "node:child_process"; execSync("git ls-files", { cwd: ${JSON.stringify(root)} });\n`);
  execFileSync(process.execPath, ["--import", path.join(root, "scripts/fast/node-trace.mjs"), probe], { env: { ...clean(), NODE_OPTIONS: "", HUBRICON_TRACE: dir } });
  assert.match(execFileSync("cat", [execFileSync("sh", ["-c", `ls ${dir}/node-*.txt`], { encoding: "utf8" }).trim()], { encoding: "utf8" }), /^list\t\*$/m);
});

test("a program run and waited for answers the same traced as not: { stdout, stderr }", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "exec-trace-"));
  const probe = path.join(dir, "probe.test.mjs");
  writeFileSync(probe, 'import { execFile } from "node:child_process"; import { promisify } from "node:util"; const got = await promisify(execFile)(process.execPath, ["-p", "7"]); process.stdout.write(String(got.stdout));');
  const said = execFileSync(process.execPath, ["--import", path.join(root, "scripts/fast/node-trace.mjs"), probe], { env: { ...clean(), NODE_OPTIONS: "", HUBRICON_TRACE: dir }, encoding: "utf8" });
  assert.equal(said.trim(), "7");
});

test("a rename counts its old path too: git diff runs with --no-renames", () => {
  assert.equal(read("scripts/fast/t.mjs").match(/"diff", "--name-only", "--no-renames"/g)?.length, 2);
});

test("a read inside node_modules depends on package-lock.json (engine test_billing reads stripe's apiVersion.js)", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "nm-trace-"));
  writeFileSync(path.join(dir, "py-main-1.txt"), `read\t${path.join(root, "node_modules/stripe/cjs/apiVersion.js")}\t${path.join(root, "engine/tests/test_x.py")}\n`);
  assert.deepEqual([...readTraces(dir)[0].read], ["package-lock.json"]);
});

test("an import inside a test of a module an earlier test imported still counts (test_notify.py: issue.py)", { skip: !existsSync(path.join(root, "engine/.venv/bin/python")) }, () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "py-trace-"));
  const code = `import os, sys; sys.path.insert(0, ${JSON.stringify(path.join(root, "scripts/fast"))})
import hubricon_engine.dates
import pytest_trace as pt
pt.pytest_configure(None); pt._set(${JSON.stringify(path.join(root, "engine/tests/test_probe.py"))})
from hubricon_engine.dates import re
pt._out[0].flush()`;
  execFileSync(path.join(root, "engine/.venv/bin/python"), ["-c", code], { env: { ...clean(), HUBRICON_TRACE: dir } });
  const recs = readTraces(dir);
  assert.ok(recs[0].read.has("engine/src/hubricon_engine/dates.py"));
});
