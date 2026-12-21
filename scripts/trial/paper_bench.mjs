#!/usr/bin/env node
/**
 * The paper reader's bench (docs/build/PAPER.md): what gets through when a page is misread? It takes invented bills
 * whose every figure is known, puts one misread into each the way a reader of paper makes them, and counts how many
 * lib/paper.js stops and asks the owner about, and how many it would have used. No model is called: this tests the
 * check, and says nothing about how often a model misreads. That is the reader's scored test (scripts/trial/ai/reader.mjs).
 *
 *   node scripts/trial/paper_bench.mjs        (about 10 seconds)
 *
 * Writes .cache/trial/paper_bench.json (out of git). Every business, item and number is invented.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { checkPaper, readPaper } from "../../lib/paper.js";
import { CTX, manyBills, rngOf } from "./papers.mjs";

const here = fileURLToPath(import.meta.url);
/** One digit of a printed number read as another. */
const digit = (s, r) => { const at = [...s].map((c, i) => (/\d/.test(c) ? i : -1)).filter((i) => i >= 0), i = at[Math.floor(r() * at.length)]; return s.slice(0, i) + String((Number(s[i]) + 1 + Math.floor(r() * 9)) % 10) + s.slice(i + 1); };
const swap = (s) => { const i = [...s].findIndex((c, k) => /\d/.test(c) && /\d/.test(s[k + 1] ?? "") && c !== s[k + 1]); return i < 0 ? null : s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2); };
const on = (k, f) => (c, r) => { const l = c.lines[Math.floor(r() * c.lines.length)], v = f(l[k], r); if (v == null || v === l[k]) return false; l[k] = v; return true; };
export const MISREADS = {
  "a digit in an amount": on("amount", digit),
  "a digit in a quantity": on("qty", digit),
  "a digit in a price": on("unit_price", digit),
  "two digits swapped in an amount": on("amount", swap),
  "a line left out": (c, r) => { c.lines.splice(Math.floor(r() * c.lines.length), 1); return true; },
  "a line read twice": (c, r) => { const i = Math.floor(r() * c.lines.length); c.lines.splice(i, 0, { ...c.lines[i] }); return true; },
  "amounts slipped down a row": (c) => { if (c.lines.length < 2 || c.lines.every((l) => l.amount === c.lines[0].amount)) return false; const last = c.lines.at(-1).amount; for (let i = c.lines.length - 1; i > 0; i--) c.lines[i].amount = c.lines[i - 1].amount; c.lines[0].amount = last; return true; },
  "freight left off": (c) => { if (!c.charges.length) return false; c.charges = []; return true; },
  "a digit in the total": (c, r) => { c.total = digit(c.total, r); return true; },
  "a code read one character off": (c, r) => { const l = c.lines[Math.floor(r() * c.lines.length)]; l.code = l.code.replace(/\d/, (d) => (d === "1" ? "I" : d === "0" ? "O" : d === "5" ? "S" : d === "8" ? "B" : String((Number(d) + 1) % 10))); return true; },
  "the wrong month in its date": (c, r) => { const m = Number(c.date.slice(5, 7)); c.date = `${c.date.slice(0, 5)}${String((m % 11) + 1).padStart(2, "0")}${c.date.slice(7)}`; return true; },
};

export function runPaperBench({ n = 400, seed = 11 } = {}) {
  const bills = manyBills(n, seed), codes = [...new Set(bills.flatMap((b) => b.lines.map((l) => l.code)))], ctx = { ...CTX, codes, suppliers: [...CTX.suppliers, "Odell Gage & Tool"] };
  const asks = (c) => { const p = readPaper(c, ctx); return checkPaper(p, ctx).state === "asks"; };
  const out = { bills: n, clean_asked: bills.filter(asks).length, misreads: {} };
  for (const [name, put] of Object.entries(MISREADS)) {
    const r = rngOf(seed * 31 + name.length);
    let tried = 0, caught = 0;
    for (const b of bills) { const c = structuredClone(b); if (!put(c, r)) continue; tried++; if (asks(c)) caught++; }
    out.misreads[name] = { tried, caught, through: tried - caught };
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === here) {
  const out = runPaperBench(), pct = (a, b) => `${((100 * a) / b).toFixed(1)}%`;
  console.log(`${out.bills} invented bills read right: ${out.clean_asked} asked about for nothing.\n\nOne misread put into each:`);
  for (const [k, v] of Object.entries(out.misreads)) console.log(`  ${k.padEnd(34)} ${String(v.caught).padStart(4)} of ${String(v.tried).padStart(4)} stopped  ${pct(v.caught, v.tried).padStart(6)}   ${v.through} got through`);
  const dir = path.join(path.dirname(here), "../../.cache/trial");
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "paper_bench.json"), JSON.stringify(out, null, 2));
}
