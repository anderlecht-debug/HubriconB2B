/**
 * What a business that keeps many tools waits for: Today and Hubris, the morning's look and the hourly check on the
 * larger of the invented companies (scripts/trial/companies.mjs), with 12 and with as many tools as Build holds. The
 * tools are the recipe book's and ones composed by hand, each asked of another number so no two are the same.
 *
 *   node scripts/trial/kept_bench.mjs [how many ...]
 */
import { fileURLToPath } from "node:url";
import { listHealth } from "../../lib/argo.js";
import { MAX_OWN, ownResult, readOwn } from "../../lib/own.js";
import { ownerView } from "../../lib/owner.js";
import { newOnLists } from "../../lib/owner_mornings.js";
import { builtRoom } from "../../lib/owner_page.js";
import { RECIPES } from "../../lib/tool_recipes.js";
import { appOf } from "./serve.mjs";

/** n kept tools that show something on these files, each its own. */
export function manyTools(inputs, asOf, n) {
  const out = [], ids = Object.keys(RECIPES).filter((id) => !Object.values(RECIPES[id].inputs).some((s) => s.required));
  const linked = (i) => ({ name: "t", of: "customer", where: [{ property: "lately_usd", op: ">", value: 100 * i }], filters: [], blocks: [
    { id: "sum", block: "calculation", name: "lately_usd", unit: "$", formula: { sum: { path: ["places"], property: "total_usd", where: [{ property: "date", op: ">=", value: `${30 + i} days ago` }] } } },
    { id: "rows", block: "table", show: ["account", "lately_usd", "last_order"], sort: [{ by: "lately_usd", dir: "desc" }] }] });
  const lines = (i) => ({ name: "t", of: "item", where: [{ property: "sold", op: ">", value: i }], filters: [], blocks: [
    { id: "sum", block: "calculation", name: "sold", unit: "count", formula: { count: { path: ["on_lines"], where: [{ property: "date", op: ">=", value: `${60 + i} days ago` }] } } },
    { id: "rows", block: "table", show: ["item", "sold"], sort: [{ by: "sold", dir: "desc" }] }] });
  for (let i = 0; out.length < n && i < n * 4; i++) {
    const raw = i < ids.length ? { recipe: ids[i], inputs: {} } : { tool: i % 2 ? linked(i) : lines(i) };
    const r = readOwn({ name: `Tool ${i + 1}`, asked: `What does tool ${i + 1} show?`, every: "day", ...raw }, { rows: inputs.rows });
    if (r.own && ownResult(r.own, inputs, asOf, { max: 1 }).total) out.push({ ...r.own, made_at: "2026-06-01T00:00:00Z" });
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { app: _a, ...rest } = await appOf({ key: "ashgrove", day: 12, lists: true }), store = rest.store, whole = await store.inputs(rest.id);
  const asOf = whole.rows.reduce((m, r) => (r.when > m ? r.when : m), ""), now = new Date(`${asOf}T13:00:00Z`);
  const setup = { ...whole.setup, steps: { ...whole.setup.steps, opened_at: "2026-06-01T00:00:00Z" } };
  console.log(`${whole.rows.length} invoice lines, ${whole.bills?.length ?? 0} bill lines, files to ${asOf}`);
  for (const n of process.argv.slice(2).map(Number).concat(process.argv.length > 2 ? [] : [12, MAX_OWN])) {
    const own = manyTools(whole, asOf, n), ms = {};
    // each as a visit does it: files freshly read, nothing worked out before
    const run = (name, work) => { const ts = [0, 1, 2, 3, 4].map(() => { const inputs = { ...whole, setup, own }, t = performance.now(); work(inputs); return performance.now() - t; }).sort((a, b) => a - b); ms[name] = `${Math.round(ts[2])} ms`; };
    run("Today and Hubris", (inputs) => builtRoom(ownerView({ inputs, owner: { name: "Marcus", business: "x" }, now })));
    run("the morning's look", (inputs) => newOnLists({ inputs, now }));
    run("the hourly check", (inputs) => listHealth(own, inputs, asOf));
    console.log(`${own.length} tools (${Math.round(JSON.stringify(own).length / 1024)} KB):`, Object.entries(ms).map(([k, v]) => `${k} ${v}`).join(", "));
  }
  process.exit(0);
}
