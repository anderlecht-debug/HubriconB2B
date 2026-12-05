// What a served page's scripts load in a browser: the pages, each one's module scripts, and the whole graph of what
// those import, with every reason a browser could not fetch one of them. Read by scripts/browser-graph.test.mjs
// (held in CI) and scripts/pages-open.mjs (the same pages opened in a real browser).
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { posix } from "node:path";

const ROOT = new URL("../", import.meta.url);
export const read = (p) => readFileSync(new URL(p, ROOT), "utf8");
const exists = (p) => existsSync(new URL(p, ROOT)) && statSync(new URL(p, ROOT)).isFile();

// what Vercel does not deploy (.vercelignore): a plain name or "/name" is a top-level folder or file left out
const unserved = new Set(read(".vercelignore").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#") && !/[*!]/.test(l)).map((l) => l.replace(/^\/|\/$/g, "")));
export const served = (p) => !unserved.has(p.split("/")[0]) && !unserved.has(p);

/** Every page the site serves: the .html files, outside what is not deployed and what is not the site. */
export function pages(dir = "") {
  const out = [];
  for (const name of readdirSync(new URL(dir || ".", ROOT))) {
    const p = dir ? `${dir}/${name}` : name;
    if (name.startsWith(".") || name === "node_modules" || !served(p)) continue;
    if (statSync(new URL(p, ROOT)).isDirectory()) { if (!["docs", "agents", "tools", "data", "runs", "brands", "api", "lib"].includes(p)) out.push(...pages(p)); }
    else if (name.endsWith(".html")) out.push(p);
  }
  return out;
}

/** What a module's text imports: static imports and re-exports, an import for its effect alone, and import("…"). */
export function importsOf(src) {
  const found = [];
  for (const [, s] of src.matchAll(/(?:^|\n)[ \t]*(?:import|export)\b[^;"'`]*?\bfrom\s*["']([^"']+)["']/g)) found.push({ spec: s, later: false });
  for (const [, s] of src.matchAll(/(?:^|\n)[ \t]*import\s*["']([^"']+)["']/g)) found.push({ spec: s, later: false });
  for (const [, s] of src.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) found.push({ spec: s, later: true });
  return found;
}

/** A specifier, as the browser resolves it from the file that names it: a path in the repo, or why it cannot be loaded. */
export function resolve(spec, from) {
  if (/^https:\/\//.test(spec)) return { external: spec };
  if (spec.startsWith("/")) return { path: spec.slice(1).split(/[?#]/)[0] };
  if (spec.startsWith("./") || spec.startsWith("../")) return { path: posix.join(posix.dirname(from), spec).split(/[?#]/)[0] };
  return { cannot: spec.startsWith("node:") ? `${spec} is Node's own: no browser has it` : `"${spec}" is a package name: a browser needs an address` };
}

/** The scripts a page starts with: its module scripts' files, and what its inline module scripts import. */
export function entries(page) {
  const html = read(page);
  const out = [];
  for (const [, attrs, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (!/\btype="module"/.test(attrs)) continue;
    const src = attrs.match(/\bsrc="([^"]+)"/)?.[1];
    if (src) out.push({ spec: src, later: false });
    else out.push(...importsOf(body));
  }
  for (const [, href] of html.matchAll(/<link rel="modulepreload" href="([^"]+)"/g)) out.push({ spec: href, later: false });
  return out;
}

/** Walk a page's graph. Answers the modules it reaches and every reason one of them cannot be loaded, with its path. */
export function graphOf(page) {
  const seen = new Set(), problems = [];
  const walk = (spec, from, via) => {
    const r = resolve(spec, from);
    if (r.external) return;
    if (r.cannot) return void problems.push(`${r.cannot} (${[...via, from].join(" > ")})`);
    if (seen.has(r.path)) return;
    seen.add(r.path);
    if (!exists(r.path)) return void problems.push(`${r.path} is not a file (${[...via, from].join(" > ")})`);
    if (!served(r.path)) return void problems.push(`${r.path} is not deployed: .vercelignore leaves it out (${[...via, from].join(" > ")})`);
    for (const next of importsOf(read(r.path))) walk(next.spec, r.path, [...via, from]);
  };
  for (const e of entries(page)) walk(e.spec, page, []);
  return { modules: [...seen].sort(), problems };
}
