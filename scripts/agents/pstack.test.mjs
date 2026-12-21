// The agent setup holds together: the copy of pstack is the one that was read and pinned, every file our own skills
// send an agent to exists, and every script they name runs from package.json.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { DEST, LEFT_OUT, MANIFEST, fingerprint } from "./sync-pstack.mjs";

const root = path.resolve(DEST, "../..");
const read = (p) => readFileSync(path.join(root, p), "utf8");
const OURS = [".claude/skills/hubricon-mode/SKILL.md", ".claude/skills/hubricon-mode/worker.md", ".claude/skills/verify-hubricon/SKILL.md"];

test("the copy of pstack is word for word the pinned one: our rules go in hubricon-mode, never in the copy", () => {
  const source = JSON.parse(read(`.claude/pstack/${MANIFEST}`));
  assert.match(source.commit, /^[0-9a-f]{40}$/);
  assert.equal(fingerprint(DEST), source.sha256, "a file in .claude/pstack/ was edited: undo it, or run node scripts/agents/sync-pstack.mjs");
  assert.match(read(".claude/pstack/LICENSE"), /MIT License[\s\S]*Lauren Tan/);
  for (const name of Object.keys(LEFT_OUT)) assert.ok(!existsSync(path.join(DEST, "skills", name)), `${name} is left out on purpose`);
});

test("every playbook, skill, file and command our skills name is there", () => {
  const scripts = JSON.parse(read("package.json")).scripts;
  for (const file of OURS) {
    const text = read(file);
    for (const [, p] of text.matchAll(/`((?:\.claude|scripts|docs|tools)\/[^`<> ]+)`/g)) assert.ok(existsSync(path.join(root, p)), `${file} names ${p}`);
    for (const [, p] of text.matchAll(/`([a-z-]+\.md)`/g)) assert.ok(existsSync(path.join(DEST, "skills/poteto-mode/playbooks", p)), `${file} names the playbook ${p}`);
    for (const [, s] of text.matchAll(/npm run ([a-z:]+)/g)) assert.ok(scripts[s], `${file} names npm run ${s}`);
  }
  for (const s of ["swarm", "arena", "interrogate", "correct", "figure-it-out", "show-me-your-work"]) assert.ok(existsSync(path.join(DEST, "skills", s, "SKILL.md")), s);
});

test("each of our skills has the name and the one-line description that make it load", () => {
  for (const file of OURS.filter((f) => f.endsWith("SKILL.md"))) {
    const [, head] = read(file).match(/^---\n([\s\S]*?)\n---\n/);
    assert.equal(head.match(/^name: (.+)$/m)[1], path.basename(path.dirname(file)));
    assert.ok(head.match(/^description: (.+)$/m)[1].length < 1024);
    assert.equal(head.split("\n").length, 2);
  }
});
