/**
 * The proving ground: the product, run on a company that answers back.
 *
 * One trial signs an invented company (scripts/trial/companies.mjs) on day 0 and runs the product on it for days,
 * exactly as production would: the owner's exports go through the importers, and the agent runs on every file and on
 * the two days after it (lib/agent.js handleArrival, runAgent). What the owner then does with the lists they keep is
 * scripts/trial/worth.mjs; what the product builds from the gaps they name is scripts/trial/gaps.mjs. This is the
 * product on a given day, for a look at it (scripts/trial/serve.mjs, scripts/trial/still.mjs).
 *
 *   runTrial({ company, seed, physics, uploadEvery, format, months, days, rebates })
 *     rebates    true when the suppliers' tiers were written into setup by hand (the product's setup has no field)
 *   -> { company, options, dayOne, broken, asked }, and `live`: { world, store, calls, setup, startedAt }
 */
import { World, PHYSICS, SIGNUP } from "./world.mjs";
import { importInvoices } from "../../lib/importer.js";
import { importBills } from "../../lib/bill_import.js";
import { readStatement } from "../../lib/bank.js";
import { memoryStore } from "../../lib/agent_store.js";
import { findAll, handleArrival, runAgent } from "../../lib/agent.js";
import { MONTH_DAYS } from "../../lib/checkout.js";
// how far past a month's start the run goes on reading it: the day the proof step decided a month by, until 2026-12-21
const READ_TO_DAY = 75;

const DAY = 86400000;
const T0 = Date.parse(`${SIGNUP}T15:00:00Z`);

export async function runTrial({ company, seed = 1, physics = "typical", uploadEvery = 7, format = "full", months = 6, rebates = false, days = null } = {}) {
  const world = new World(company, { seed, physics: PHYSICS[physics] });
  const id = "trial", startedAt = new Date(T0).toISOString();
  world.advanceTo(-1);
  const setup = { business: company.business, owner: company.owner, time_zone: "America/Chicago", label: "An invented example",
    tools: company.tools.map((t) => ({ name: t.name, monthly_usd: t.monthly_usd })), ...(rebates ? { rebates: world.rebateSetup() } : {}) };
  const store = memoryStore({ clients: { [id]: { setup, contact: { name: company.owner, business: company.business, started_at: startedAt } } } });
  // `days` stops a trial early, for a look at the product on that day
  const end = days ?? months * MONTH_DAYS + READ_TO_DAY + 1;
  const broken = [], asked = [];
  let dayOne = null;

  for (let d = 0; d <= end; d++) {
    const now = new Date(T0 + d * DAY);
    world.advanceTo(d - 1);
    let res;
    if (d % uploadEvery === 0) {
      const f = world.files(d, format), at = now.toISOString();
      const inv = importInvoices(f.invoices), bills = importBills(f.bills), st = readStatement(f.statement);
      for (const [what, r] of [["invoices", inv], ["bills", bills], ["statement", st]]) if (r.ask) asked.push({ day: d, file: what, ask: r.ask });
      await store.putInput(id, "invoices", { name: "sales.csv", rows: inv.rows, at });
      await store.putInput(id, "bills", { name: "bills.csv", rows: bills.rows, at });
      await store.putInput(id, "statement", { name: "statement.csv", rows: st.rows, at });
      if (d === 0) {
        const t = performance.now(), inputs = await store.inputs(id), found = findAll(inputs, inv.rows.at(-1)?.when);
        const by = {};
        for (const x of found.finds) (by[x.kind] ??= { n: 0, low: 0, high: 0 }), by[x.kind].n++, by[x.kind].low += x.worth.low, by[x.kind].high += x.worth.high;
        dayOne = { invoice_lines: inv.rows.length, bill_lines: bills.rows.length, statement_lines: st.rows.length, accounts: new Set(inv.rows.map((r) => r.who)).size,
          asks: asked.map((a) => a.ask), notes: inv.notes ?? [], finds: found.finds.length, by, ms: Math.round(performance.now() - t) };
      }
      res = await handleArrival({ store, clientId: id, kind: "file", now });
    } else if (d % uploadEvery <= 2) {
      // production runs every hour; between files nothing changes but the clock, so the trial runs the two days after each
      res = { ok: true, ...(await runAgent({ store, clientId: id, trigger: "catch_up", now }).catch((e) => ({ ok: false, error: String(e?.message ?? e) }))) };
    } else continue;
    if (res.ok === false) broken.push({ day: d, error: res.error });
  }
  world.advanceTo(end);

  const calls = await store.calls(id);
  const result = { company: company.key, options: { seed, physics, uploadEvery, format, months, rebates }, dayOne, broken, asked };
  // `live` is the trial's own world, store and calls, for whoever wants to look inside; it is not part of the result
  Object.defineProperty(result, "live", { value: { world, store, calls, setup, startedAt }, enumerable: false });
  return result;
}
