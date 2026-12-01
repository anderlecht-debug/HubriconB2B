// Writes Hagen's call log page to leads/call-log.html: one file, opened in the browser, that dials,
// logs each call at the stage it reached and shows the evening funnel (lib/call_log.js, lib/call_log_page.js).
// leads/ is gitignored and never served, so the page and any list in it stay on this machine.
//
//   npm run call-log                           the page; pick the call list in it
//   npm run call-log -- leads/dfw-ac-<date>.csv  the page with that list already in it
//
// The list must sit in leads/: a call list names real people and their numbers.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { pageHtml } from "../lib/call_log_page.js";
import { readList } from "../lib/call_log.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const leadsDir = resolve(root, "leads");
// outside leads/ when the path climbs out, or sits on another drive (relative() is then absolute)
const outsideLeads = (p) => { const r = relative(leadsDir, p); return r.startsWith("..") || isAbsolute(r); };

export function build(listPath = null, { out = resolve(leadsDir, "call-log.html") } = {}) {
  const libSource = readFileSync(resolve(root, "lib/call_log.js"), "utf8");
  let listCsv = null, note = "no list in it: pick one on the page";
  if (listPath) {
    const p = resolve(listPath);
    if (outsideLeads(p)) throw new Error(`The list must be in leads/ (gitignored): ${listPath}`);
    listCsv = readFileSync(p, "utf8");
    const r = readList(listCsv);
    note = `${r.leads.length} leads from ${basename(p)}${r.skipped ? `, ${r.skipped} rows with no 10-digit number left out` : ""}`;
  }
  if (outsideLeads(out)) throw new Error("The page is written only into leads/ (gitignored).");
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, pageHtml({ libSource, listCsv, listName: listPath ? basename(listPath) : null }));
  return { out, note };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { out, note } = build(process.argv[2] ?? null);
    console.log(`Wrote ${relative(root, out)} (${note}). Open it in your browser; the log stays in that browser, so export it each evening.`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
