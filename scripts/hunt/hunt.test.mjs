// The self-running loop's parts: the hunt's list, how a report becomes issues, and the fast loop's mutation check.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { HUNTS, tail } from "./hunt.mjs";
import { bodyOf, plan, titleOf, LABEL } from "./issue.mjs";
import { broken, candidates, pick } from "../fast/mutate.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const read = (p) => readFileSync(path.join(root, p), "utf8");

test("every hunt has its own name and runs files that exist", () => {
  assert.equal(new Set(HUNTS.map((h) => h.name)).size, HUNTS.length);
  for (const h of HUNTS) for (const f of h.cmd.match(/scripts\/[\w/.-]+\.mjs/g) ?? []) assert.ok(existsSync(path.join(root, f)), `${h.name}: ${f}`);
  assert.ok(HUNTS.some((h) => h.env?.TZ === "America/Denver"), "El Paso is on Mountain time");
  assert.ok(HUNTS.some((h) => /faketime -f \+400d/.test(h.cmd)), "the engine runs 400 days on");
  assert.ok(HUNTS.some((h) => /mutate\.mjs/.test(h.cmd)), "the fast loop is checked");
});

test("a failing hunt opens one issue, a repeat failure adds to it, and a pass closes it", () => {
  const sha = "0123456789abcdef";
  const fail = { name: "engine, 40 days on", cmd: "x", env: { A: "1" }, ok: false, tail: "FAILED tests/test_x.py" };
  const pass = { ...fail, ok: true }, skipped = { ...fail, ok: null };
  assert.deepEqual(plan([fail], [], sha).map((a) => [a.do, a.title]), [["open", "Hunt: engine, 40 days on"]]);
  const open = [{ number: 7, title: titleOf(fail.name) }];
  assert.deepEqual(plan([fail], open, sha).map((a) => [a.do, a.number]), [["comment", 7]]);
  assert.deepEqual(plan([pass], open, sha).map((a) => [a.do, a.number]), [["close", 7]]);
  assert.deepEqual(plan([pass], [], sha), [], "a pass with nothing open files nothing");
  assert.deepEqual(plan([skipped], open, sha), [], "a skipped hunt (no faketime) neither opens nor closes");
  const body = bodyOf(fail, sha);
  assert.match(body, /`01234567`/);
  assert.match(body, /A=1 x/, "the command to run it again, with its environment");
  assert.match(body, /FAILED tests\/test_x\.py/);
  assert.match(body, /never the hunt/);
  assert.equal(LABEL, "hunt");
});

test("the tail puts the failures first", () => {
  const t = tail(["ok 1", "not ok 2 - a", ...Array(300).fill("ok"), "# fail 1"].join("\n"), 5);
  assert.match(t.split("\n")[0], /^not ok 2/);
  assert.match(t, /# fail 1$/);
});

test("the mutation check breaks product code only, picks the same files for the same seed, and breaks each kind", () => {
  const c = candidates(["lib/meet.js", "lib/meet.test.mjs", "engine/src/hubricon_engine/seal.py", "engine/src/hubricon_engine/__init__.py",
    "data/offer.json", "index.html", "scripts/fast/t.mjs", "engine/tests/test_seal.py", "learn/x/index.html"]);
  assert.deepEqual(c, ["lib/meet.js", "engine/src/hubricon_engine/seal.py", "data/offer.json", "index.html"]);
  const list = Array.from({ length: 50 }, (_, i) => `lib/f${i}.js`);
  assert.deepEqual(pick(list, 3, "2026-12-12"), pick(list, 3, "2026-12-12"));
  assert.equal(new Set(pick(list, 3, "2026-12-12")).size, 3);
  assert.notDeepEqual(pick(list, 3, "2026-12-12"), pick(list, 3, "2026-12-13"));
  assert.match(broken("a.py", "x = 1\n"), /^raise RuntimeError/);
  assert.match(broken("a.js", "x\n"), /^throw new Error/);
  assert.throws(() => JSON.parse(broken("a.json", "{}")));
  assert.equal(broken("a.html", "<p>"), "");
});

test("the workflow runs the hunt, files the issues even when it fails, and only writes issues", () => {
  const wf = read(".github/workflows/hunt.yml");
  assert.match(wf, /node scripts\/hunt\/hunt\.mjs/);
  assert.match(wf, /if: always\(\)\n\s+env:\n\s+GH_TOKEN/);
  assert.match(wf, /node scripts\/hunt\/issue\.mjs/);
  assert.match(wf, /permissions:\n\s+contents: read\n\s+issues: write\n/);
  assert.match(read("package.json"), /"hunt": "node scripts\/hunt\/hunt\.mjs"/);
});
