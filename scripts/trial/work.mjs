/**
 * What the product does for a test company in a month, counted (docs/build/PROVING.md, "What the product does in a
 * month"). Hagen, 2026-12-19: what we build and ship for a business should count toward its month. Before any of
 * it is given a dollar, this counts it: the files read, the accounts watched, the supplier lines checked, the moves
 * found and the notes written, month by month, on the real product run on an invented company (trial.mjs).
 *
 *   node scripts/trial/work.mjs [--seeds 1,2,3]      about 3 minutes; writes .cache/trial/work.json
 *
 * The counts are measured. The minutes beside them (BY_HAND) are assumed, for one worked example only: what each
 * thing would take a person in the office. In the product they would be the owner's own figures, confirmed at setup,
 * as the minutes for an order once were (lib/defense.js hoursSaved).
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runTrial } from "./trial.mjs";
import { COMPANIES } from "./companies.mjs";
import { HELD, moveOf } from "../../lib/agent.js";
import { MONTH_DAYS } from "../../lib/checkout.js";

const DAY = 86400000;

/** Assumed minutes a person would spend on each thing by hand: one worked example, never a measurement. */
export const BY_HAND = {
  account_week: 0.5,      // a look at one account's orders each week: is it late, has it stopped, did it drop an item
  bill_line: 1 / 3,       // one supplier bill line checked against the last price paid
  move: 10,               // one thing found and worked out (a price left behind, a supplier's rise, a slow payer)
  note: 5,                // one note to a buyer written and addressed
  list_week: 10,          // one of the owner's lists rebuilt from the week's invoices in a spreadsheet
};
export const LISTS = 3;   // the lists ready on day one (lib/own.js; Today says "YOURS · 3 READY")

/** The hours a month's counts stand in for, at BY_HAND's minutes. */
export function hoursOf(m, by = BY_HAND) {
  const minutes = m.accounts_ordering * m.uploads * by.account_week + m.bill_lines * by.bill_line + m.moves * by.move + m.notes * by.note + LISTS * m.uploads * by.list_week;
  return Math.round(minutes / 6) / 10;
}

async function one(job) {
  const r = await runTrial({ company: COMPANIES[job.company], seed: job.seed, delivery: "owner_sends" });
  const { calls, store, startedAt } = r.live, T0 = Date.parse(startedAt), inputs = await store.inputs("trial");
  const sends = new Set(store.outbox.filter((e) => e.type === "send").map((e) => e.body.call));
  const months = r.months.map((m) => {
    const start = T0 + (m.k - 1) * MONTH_DAYS * DAY, stop = start + MONTH_DAYS * DAY;
    const inMonth = (iso) => { const t = Date.parse(`${String(iso).slice(0, 10)}T15:00:00Z`); return t >= start && t < stop; };
    const rows = (inputs.rows ?? []).filter((x) => inMonth(x.when));
    const mine = calls.filter((c) => c.state !== HELD && Date.parse(c.issued_at) >= start && Date.parse(c.issued_at) < stop);
    const out = {
      // the days of this month a file came in (trial.mjs sends one every uploadEvery days from day 0)
      k: m.k, uploads: Array.from({ length: MONTH_DAYS }, (_, i) => (m.k - 1) * MONTH_DAYS + i).filter((d) => d % (r.options.uploadEvery ?? 7) === 0).length,
      invoice_lines: rows.length, accounts_ordering: new Set(rows.map((x) => x.who)).size,
      bill_lines: (inputs.bills ?? []).filter((x) => inMonth(x.when)).length,
      statement_lines: (inputs.statement ?? []).filter((x) => inMonth(x.when ?? x.date)).length,
      moves: mine.filter((c) => moveOf(c.find ?? { kind: c.kind }).kind === "internal" || !sends.has(c.id)).length,
      notes: mine.filter((c) => sends.has(c.id)).length,
      held_back: calls.filter((c) => c.state === HELD && Date.parse(c.issued_at) >= start && Date.parse(c.issued_at) < stop).length,
      proven: m.proven,
    };
    return { ...out, hours: hoursOf(out) };
  });
  return { company: job.company, seed: job.seed, accounts: r.dayOne.accounts, months };
}

const here = fileURLToPath(import.meta.url), main = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === here;
if (main && process.argv[2] === "--one") {
  process.stdout.write(JSON.stringify(await one(JSON.parse(process.argv[3]))));
} else if (main) {
  const args = process.argv.slice(2), seeds = (args.includes("--seeds") ? args[args.indexOf("--seeds") + 1] : "1,2,3").split(",").map(Number);
  const jobs = Object.keys(COMPANIES).flatMap((company) => seeds.map((seed) => ({ company, seed })));
  const run = (job) => new Promise((done, fail) => {
    const p = spawn(process.execPath, [here, "--one", JSON.stringify(job)], { stdio: ["ignore", "pipe", "inherit"] });
    let s = ""; p.stdout.on("data", (d) => { s += d; });
    p.on("close", (code) => (code ? fail(new Error(`${job.company} seed ${job.seed} failed`)) : done(JSON.parse(s))));
  });
  const trials = []; let next = 0;
  await Promise.all(Array.from({ length: Math.min(jobs.length, Math.max(1, os.cpus().length)) }, async () => { while (next < jobs.length) trials.push(await run(jobs[next++])); }));
  const dir = path.resolve(path.dirname(here), "../../.cache/trial");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "work.json"), JSON.stringify({ by_hand: BY_HAND, trials }));
  const mean = (xs) => xs.reduce((s, x) => s + x, 0) / (xs.length || 1);
  for (const company of Object.keys(COMPANIES)) {
    const ms = trials.filter((t) => t.company === company).flatMap((t) => t.months);
    const avg = (k) => Math.round(mean(ms.map((m) => m[k])) * 10) / 10;
    console.log(`\n${COMPANIES[company].business}, a month, the mean of ${ms.length} months`);
    for (const k of ["uploads", "invoice_lines", "accounts_ordering", "bill_lines", "statement_lines", "moves", "notes", "held_back", "hours"]) console.log(`  ${k.padEnd(20)} ${avg(k)}`);
    console.log(`  hours, lowest and highest month  ${Math.min(...ms.map((m) => m.hours))} to ${Math.max(...ms.map((m) => m.hours))}`);
  }
}
