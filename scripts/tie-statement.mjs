#!/usr/bin/env node
/**
 * node scripts/tie-statement.mjs <copied.csv> --from YYYY-MM-DD --to YYYY-MM-DD --opening 0.00 --closing 0.00 [--out upload.csv]
 *
 * A bank statement copied out from a photo or a PDF (Date,Description,Amount, money out below zero),
 * checked against the balances printed on it (lib/photo_statement.js). Only a file that ties is
 * written out, in the one form the client's upload link accepts: lib/bank.js rewrite, three columns,
 * every long number masked to its last 4. Exits 1, writing nothing, when it does not tie.
 *
 * The copied file and the photos are client data: keep them under brands/<code>/ (gitignored).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { readStatement, rewrite } from "../lib/bank.js";
import { summary, tieOut } from "../lib/photo_statement.js";

const USAGE = "usage: node scripts/tie-statement.mjs <copied.csv> --from YYYY-MM-DD --to YYYY-MM-DD --opening AMOUNT --closing AMOUNT [--out FILE]";

export function main(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) args[a.slice(2)] = argv[++i];
    else args._.push(a);
  }
  const file = args._[0];
  if (!file || !args.from || !args.to || args.opening == null || args.closing == null) return { code: 2, lines: [USAGE] };
  let read;
  try { read = readStatement(readFileSync(file, "utf8")); }
  catch (e) { return { code: 1, lines: [`Not read: ${e.message}`] }; }
  const result = tieOut(read, { opening: args.opening, closing: args.closing, from: args.from, to: args.to });
  const lines = [summary(read, result), ...read.notes.map((n) => `note: ${n}`)];
  for (const p of result.problems) lines.push(`problem: ${p}`);
  for (const c of result.checks) lines.push(`check: ${c}`);
  if (!result.ok) return { code: 1, lines: [...lines, "Nothing written. Read the photo again where the problems point."] };
  const out = args.out || file.replace(/(\.csv)?$/i, ".upload.csv");
  writeFileSync(out, rewrite(read));
  return { code: 0, lines: [...lines, `Written: ${out} (send it on the client's upload link as their bank statement).`] };
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, "/").replace(/^(?=[A-Za-z]:)/, "/")}`) {
  const { code, lines } = main(process.argv.slice(2));
  for (const l of lines) (code ? console.error : console.log)(l);
  process.exit(code);
}
