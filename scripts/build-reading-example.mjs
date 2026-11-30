#!/usr/bin/env node
/**
 * node scripts/build-reading-example.mjs [--check]
 *
 * Writes reading-example.html: the owner's page (lib/reading_page.js) for the made-up A/C shop's
 * Chase file (scripts/fixtures/bank/MADE-UP-chase-checking.csv), read on a fixed day, 1 July 2026,
 * the day after the file ends, so the page never changes with the clock. Labelled an invented example.
 * Hagen opens it on a call, or texts it, to show an owner what his own page will look like.
 * --check exits 1 when the file on disk is not what the code would write (scripts/reading.test.mjs).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { analyseStatement, readStatement } from "../lib/bank.js";
import { buildReading } from "../lib/reading.js";
import { renderReading } from "../lib/reading_page.js";

const root = new URL("../", import.meta.url);
export const EXAMPLE_DAY = new Date("2026-07-01T12:00:00Z");
export const EXAMPLE_OWNER = "Ray";

export function exampleSnapshot() {
  const read = readStatement(readFileSync(new URL("scripts/fixtures/bank/MADE-UP-chase-checking.csv", root), "utf8"));
  return buildReading({ read, analysis: analyseStatement(read), today: EXAMPLE_DAY, owner: EXAMPLE_OWNER, file: "the made-up shop's Chase business checking" });
}

export const exampleHtml = () => renderReading(exampleSnapshot(), { example: true });

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop())) {
  const out = new URL("reading-example.html", root);
  const html = exampleHtml();
  if (process.argv.includes("--check")) {
    const same = readFileSync(out, "utf8") === html;
    console.log(same ? "reading-example.html is current" : "reading-example.html is stale: run node scripts/build-reading-example.mjs");
    process.exit(same ? 0 : 1);
  }
  writeFileSync(out, html);
  console.log("wrote reading-example.html");
}
