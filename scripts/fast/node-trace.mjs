// Loaded with --import into every test process when HUBRICON_TRACE names a folder (scripts/fast/t.mjs sets it).
// It writes down every file the test file's process loads, reads, stats or lists, one line each, so that
// `npm run t` can later run only the test files that touch what changed. Without HUBRICON_TRACE it does nothing.
import fs from "node:fs";
import cp from "node:child_process";
import path from "node:path";
import { register, syncBuiltinESMExports } from "node:module";
import { promisify } from "node:util";

const dir = process.env.HUBRICON_TRACE;
// A test file's own process names itself; anything it starts (a script run with execFileSync, say) inherits the
// name through the environment, so a child's reads count for the test that started it. The engine's pytest plugin
// (scripts/fast/pytest_trace.py) names its test file the same way for the node it starts.
const own = process.argv[1] && /\.test\.m?js$/.test(process.argv[1]) ? path.resolve(process.argv[1]) : null;
const file = own ?? process.env.HUBRICON_TRACE_TEST;
if (own) process.env.HUBRICON_TRACE_TEST = own;
if (dir && file) {
  const out = path.join(dir, `node-${process.pid}.txt`);
  const seen = new Set();
  const append = fs.appendFileSync;
  const note = (kind, p) => {
    if (typeof p !== "string" && !(p instanceof URL)) return;
    let s = p instanceof URL ? (p.protocol === "file:" ? p.pathname : null) : p.startsWith("file:") ? new URL(p).pathname : p;
    if (!s) return;
    s = path.resolve(decodeURIComponent(s));
    const key = kind + s;
    if (seen.has(key)) return;
    seen.add(key);
    append(out, `${kind}\t${s}\n`);
  };
  append(out, `test\t${file}\n`);
  for (const name of ["readFileSync", "existsSync", "statSync", "lstatSync", "openSync", "accessSync", "realpathSync", "copyFileSync", "createReadStream",
    "readFile", "stat", "lstat", "access", "open", "copyFile"]) {
    const real = fs[name];
    fs[name] = function (p, ...rest) { note("read", p); return real.call(this, p, ...rest); };
  }
  for (const name of ["readdirSync", "opendirSync", "readdir", "opendir", "cpSync"]) {
    const real = fs[name];
    fs[name] = function (p, ...rest) { note("list", p); return real.call(this, p, ...rest); };
  }
  for (const name of ["readFile", "stat", "readdir", "access", "open"]) {
    const real = fs.promises[name];
    fs.promises[name] = function (p, ...rest) { note(name === "readdir" ? "list" : "read", p); return real.call(this, p, ...rest); };
  }
  // A test that asks git for the file list (git ls-files) depends on every file added, deleted or renamed: "*".
  const asksGit = (c, rest) => {
    const words = [c, ...(Array.isArray(rest[0]) ? rest[0] : [])].join(" ");
    if (/^\s*git\b.*\b(ls-files|ls-tree|status|diff)\b/.test(words)) append(out, "list\t*\n");
  };
  for (const name of ["execSync", "execFileSync", "spawnSync", "spawn", "exec", "execFile"]) {
    const real = cp[name];
    cp[name] = function (c, ...rest) {
      asksGit(c, rest);
      return real.call(this, c, ...rest);
    };
    // exec and execFile answer { stdout, stderr } when promisified, by a function they carry: without it a traced test
    // gets stdout alone, and fails here while it passes everywhere else
    if (real[promisify.custom]) cp[name][promisify.custom] = (c, ...rest) => { asksGit(c, rest); return real[promisify.custom](c, ...rest); };
  }
  syncBuiltinESMExports();
  register(new URL("./node-hooks.mjs", import.meta.url), { data: { out } });
}
