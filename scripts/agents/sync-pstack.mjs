#!/usr/bin/env node
// Copies the parts of pstack this repo uses into .claude/pstack/, word for word, at one pinned commit.
// pstack is Lauren Tan's open-source agent toolkit (MIT, https://github.com/cursor/plugins). It is kept here as files
// because a cloud session never installs a plugin a repository names, and because an update to somebody else's
// instructions should be read before our agents follow it. Our own rules live in .claude/skills/hubricon-mode/, never
// in the copy: scripts/agents/pstack.test.mjs fails a copy that was edited by hand.
//
//   node scripts/agents/sync-pstack.mjs              copy again at the pinned commit
//   node scripts/agents/sync-pstack.mjs <commit>     move the pin, then read the diff before committing
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const DEST = path.join(root, ".claude", "pstack");
export const MANIFEST = "SOURCE.json";
const REPO = "https://github.com/cursor/plugins.git";
const FROM = "harness/pstack/claude-code";

/** What is left out, and why: each is for another tool, another language, or a machine our sessions do not have. */
export const LEFT_OUT = {
  "automate-me": "mines old chats on one computer; hubricon-mode is ours, written by hand",
  "bro": "restates a message; the house style already asks for plain words",
  "create-formal-verification-skill": "needs a model checker this repo does not run",
  "maintain-formal-verification-skill": "needs a model checker this repo does not run",
  "ketchup-video": "makes a video of a status report",
  "make-bot-ui": "for Grok bots",
  "poteto-help": "a guide for people new to pstack",
  "recall": "reads old chats on one computer",
  "setup-pstack": "writes a model file for one computer; the models are in hubricon-mode",
  "statechart": "needs TLA+ and Lean",
  "typescript-best-practices": "this repo is JavaScript and Python",
};

export function filesUnder(dir, base = dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? filesUnder(full, base) : [path.relative(base, full).split(path.sep).join("/")];
  }).sort();
}

/** One fingerprint for the whole copy: every file's path and bytes, the manifest aside. */
export function fingerprint(dir) {
  const h = createHash("sha256");
  for (const f of filesUnder(dir).filter((x) => x !== MANIFEST)) h.update(`${f}\0`).update(readFileSync(path.join(dir, f))).update("\0");
  return h.digest("hex");
}

function sync(commit) {
  const tmp = mkdtempSync(path.join(tmpdir(), "pstack-"));
  try {
    const git = (...a) => execFileSync("git", ["-C", tmp, ...a], { stdio: ["ignore", "pipe", "inherit"] });
    git("init", "-q");
    git("fetch", "-q", "--depth", "1", REPO, commit);
    git("checkout", "-q", "FETCH_HEAD");
    const src = path.join(tmp, FROM);
    rmSync(DEST, { recursive: true, force: true });
    mkdirSync(DEST, { recursive: true });
    cpSync(path.join(src, "LICENSE"), path.join(DEST, "LICENSE"));
    cpSync(path.join(src, "docs", "harness"), path.join(DEST, "docs", "harness"), { recursive: true });
    for (const name of readdirSync(path.join(src, "skills")).filter((n) => !(n in LEFT_OUT)))
      cpSync(path.join(src, "skills", name), path.join(DEST, "skills", name), { recursive: true, filter: (f) => !f.includes(`${path.sep}watch-pr`) && !/bun\.lock$|bootstrap\.ts$/.test(f) });
    const log = path.join(DEST, "skills", "show-me-your-work", "scripts", "log.sh");
    if (existsSync(log)) chmodSync(log, 0o755);
    const { version } = JSON.parse(readFileSync(path.join(src, "plugin.json"), "utf8"));
    writeFileSync(path.join(DEST, MANIFEST), `${JSON.stringify({ name: "pstack", author: "Lauren Tan", license: "MIT", repository: REPO, path: FROM, version, commit, sha256: fingerprint(DEST) }, null, 2)}\n`);
    console.log(`pstack ${version} at ${commit.slice(0, 12)}: ${filesUnder(DEST).length} files in .claude/pstack/`);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const pinned = existsSync(path.join(DEST, MANIFEST)) ? JSON.parse(readFileSync(path.join(DEST, MANIFEST), "utf8")).commit : null;
  const commit = process.argv[2] ?? pinned;
  if (!/^[0-9a-f]{40}$/.test(commit ?? "")) { console.error("Name the full 40-character commit of cursor/plugins to copy."); process.exit(1); }
  sync(commit);
}
