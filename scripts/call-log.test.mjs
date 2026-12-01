// The call log page: written only into leads/ (gitignored, never served), sends nothing anywhere,
// and a list put in it cannot break out of its script. Every list here is MADE UP.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { inlineLib, pageHtml } from "../lib/call_log_page.js";
import { build } from "./call-log.mjs";

const root = resolve(import.meta.dirname, "..");
const libSource = readFileSync(join(root, "lib/call_log.js"), "utf8");
const scriptOf = (html) => html.slice(html.indexOf("<script>") + 8, html.lastIndexOf("</script>"));

test("the page inlines the log's code as a plain script that parses, and sends nothing anywhere", () => {
  const html = pageHtml({ libSource });
  const js = scriptOf(html);
  assert.doesNotMatch(inlineLib(libSource), /^export\s/m);
  assert.doesNotThrow(() => new Function(js), "the page's script parses");
  assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|sendBeacon|new WebSocket|navigator\.share|FormData|method:\s*["']POST|<form/);
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  // no list given: no number in the page
  assert.doesNotMatch(html, /\b\d{3}[-.)\s]*\d{3}[-.\s]\d{4}\b/);
  assert.match(js, /const EMBEDDED = null;/);
});

test("a list put in the page stays data: a closing script tag inside it cannot end the script", () => {
  const evil = "Business Name,Phone\nMADE-UP </script><script>alert(1)</script>,214-555-0101\n";
  const html = pageHtml({ libSource, listCsv: evil, listName: "MADE-UP.csv" });
  assert.equal(html.split("</script>").length, 2, "only the page's own closing tag");
  assert.doesNotThrow(() => new Function(scriptOf(html)));
  assert.match(html, /MADE-UP \\u003c\/script>/);
});

test("the page and its list live only in leads/, which git ignores", () => {
  assert.match(readFileSync(join(root, ".gitignore"), "utf8"), /^leads\/$/m);
  const outside = mkdtempSync(join(tmpdir(), "calllog-"));
  try {
    const list = join(outside, "MADE-UP.csv");
    writeFileSync(list, "Business Name,Phone\nMADE-UP A,214-555-0101\n");
    assert.throws(() => build(list), /The list must be in leads\/ \(gitignored\)/);
    assert.throws(() => build(null, { out: join(outside, "call-log.html") }), /written only into leads\//);
  } finally { rmSync(outside, { recursive: true, force: true }); }
  const dir = join(root, "leads", "made-up-test-" + process.pid);
  mkdirSync(dir, { recursive: true });
  try {
    const list = join(dir, "MADE-UP.csv");
    writeFileSync(list, "Business Name,Phone\nMADE-UP A,214-555-0101\nMADE-UP B,\n");
    const { out, note } = build(list, { out: join(dir, "call-log.html") });
    assert.equal(note, "1 leads from MADE-UP.csv, 1 rows with no 10-digit number left out");
    assert.match(readFileSync(out, "utf8"), /MADE-UP A,214-555-0101/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
