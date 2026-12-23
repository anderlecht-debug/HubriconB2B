/**
 * The agent: Hubris's job on each new file or order. One run, for one client, in this order:
 *
 *   1. read    the client's own files (invoices, supplier bills, bank statement, setup)
 *   2. find    what the readings show in them (lib/attack.js, lib/defense.js), ranked.
 *              Nothing found is sent or charged as a move of Hubris's own (Hagen, 2026-12-19: "Only what owners
 *              name or keep"): it is offered in Build as a list to keep (lib/own_propose.js, from "found")
 *   3. check   Argo's reported state: each kept list worked out on these files under this release, logged as names,
 *              states and counts (lib/argo.js listHealth), so a list the release cannot work out shows in the private page
 *              Work on a row of a list that these files settled closes here too, and opens again when it is back (lib/work.js)
 *   4. tell    every step writes the log (the private page's activity log) and emits what others show: the tree's account
 *              states, and anything broken
 *
 * Nothing it finds is sealed, graded or counted in dollars: the proof that counted a month toward a fee went with the
 * guarantee (Hagen, 2026-12-21).
 *
 * It is triggered at once when a file or an order arrives (handleArrival, called by the function that received it),
 * and by the hourly catch-up pass (runAll), which runs every client on its own so one client's failure never stops
 * another's. It never sends a message, charges a card or touches another client's data: a run reads and writes only
 * its own client's rows through the store.
 *
 * The store (lib/agent_store.js) is the only thing that touches storage:
 *   clients() -> [clientId]          inputs(id) -> { setup, rows, bills, statement, files, own }
 *   log(entry)                       emit(event)
 */
import { attack } from "./attack.js";
import { defense } from "./defense.js";
import { isDeepStrictEqual } from "node:util";
import { listHealth } from "./argo.js";
import { datedStore } from "./local_time.js";
import { settleWork } from "./work.js";
import { keepRules } from "./rule_book.js";
import { keepMonth } from "./month.js";
import { lastDay } from "./last_day.js";

/** The release this code is (Argo's reported state, docs/build/ARGO.md): the commit Vercel built, or the one the hourly job checked out. */
export const releaseOf = (env = {}) => String(env.VERCEL_GIT_COMMIT_SHA || env.GITHUB_SHA || "").slice(0, 7) || "local";

/** What starts a run: a file or an order arriving, the owner's yes, the hourly catch-up, or the daily check. */
export const TRIGGERS = ["file", "order", "answer", "catch_up", "daily"];

const iso = (t) => new Date(t).toISOString();
const dayOf = (t) => iso(t).slice(0, 10);

/** Every find, one per account and kind (the larger kept; a rebate, one per supplier and quarter), largest first. */
export function rank(finds) {
  const best = new Map();
  for (const f of finds) {
    const k = `${f.kind}:${f.who}${f.quarter ? `:${f.quarter}` : ""}`;
    const was = best.get(k);
    if (!was || f.stakeCents > was.stakeCents) best.set(k, f);
  }
  return [...best.values()].sort((a, b) => b.stakeCents - a.stakeCents || (a.who < b.who ? -1 : 1));
}

/** Everything the modules find in the client's own files, ranked. */
export function findAll(inputs, asOf) {
  const { rows = [], bills = null, setup = null, files = {} } = inputs;
  const file = files.invoices ?? "your invoices";
  const a = rows.length ? attack({ rows, setup, asOf, file }) : { finds: [], states: {} };
  const d = rows.length ? defense({ rows, bills, setup, asOf, today: inputs.today, file, billsFile: files.bills ?? "your supplier bills" }) : { finds: [] };
  return { finds: rank([...a.finds, ...d.finds]), states: a.states };
}

/** One run for one client. Returns { clientId, trigger, finds }: how many things its readings found. look(stage, what) is told the map and the lists as they are worked out. */
export async function runAgent({ store, clientId, trigger = "catch_up", now = new Date(), look = null }) {
  if (!TRIGGERS.includes(trigger)) throw new Error(`unknown trigger: ${trigger}`);
  const at = iso(now), today = dayOf(now);
  const log = (what, detail = {}) => store.log({ client_id: clientId, at, trigger, what, detail });

  const dated = datedStore(store, () => now), read = await dated.inputs(clientId);
  // who is watching sees the map as this pass builds it, and then what moved on each list (lib/passage.js); no pass waits on it
  const show = async (stage, x) => { try { await look?.(stage, x); } catch (err) { console.error(`agent: ${stage} not shown: ${err?.message ?? err}`); } };
  await show("map", { inputs: read });
  // work on a row these files settled closes, and one that came back opens again (lib/work.js), whoever sent the file
  const settled = await settleWork({ store: dated, clientId, inputs: read, at });
  // then the rules the owner set, on what is new (lib/rule_book.js): one that breaks never stops the pass
  const { inputs } = await keepRules({ store: dated, clientId, inputs: settled, at, trigger }).catch((err) => { console.error(`agent: rules not run: ${err?.message ?? err}`); return { inputs: settled }; });
  const rows = inputs.rows ?? [];
  const asOf = lastDay(rows, inputs.today) || today;
  await log("read", { invoice_lines: rows.length, bills: inputs.bills?.length ?? 0, statement_lines: inputs.statement?.length ?? 0 });

  // what moved on each kept list, for the month's page (lib/month.js); a line lost is written on the next pass
  const moved = await keepMonth({ store, clientId, inputs, at }).catch((err) => void console.error(`agent: the month's rows were not kept: ${err?.message ?? err}`));
  const { finds, states } = findAll(inputs, asOf);
  await log("found", { finds: finds.length });
  // Argo's reported state: how each kept list stands on these files under this release, names and counts only. Written
  // once a day and whenever it changes, so an hourly pass that finds nothing new does not bury the log
  const state = { release: releaseOf(process.env), ...listHealth(inputs.own, inputs, asOf), files_to: rows.length ? asOf : null };
  await show("lists", { moved, lists: state.lists, inputs });
  const last = (await store.recent(clientId, 120)).filter((l) => l.what === "argo").at(-1);
  if (!last || dayOf(last.at) !== today || !isDeepStrictEqual(last.detail, state)) await log("argo", state);
  if (Object.keys(states ?? {}).length) await store.emit({ client_id: clientId, at, type: "tree", body: { states } });
  await log("done", { finds: finds.length });
  return { clientId, trigger, finds: finds.length };
}

/** A file or an order arrived: run that client's agent at once. A failure is reported, never thrown. */
export async function handleArrival({ store, clientId, kind, now = new Date(), look = null }) {
  if (kind !== "file" && kind !== "order" && kind !== "answer") return { ok: false, error: `unknown arrival: ${kind}` };
  return runOne(store, clientId, kind, now, look);
}

async function runOne(store, clientId, trigger, now, look = null) {
  try {
    return { ok: true, ...(await runAgent({ store, clientId, trigger, now, look })) };
  } catch (err) {
    const message = String(err?.message ?? err);
    // reported to the private page; a store that cannot even log this leaves it in the returned result
    try {
      await store.log({ client_id: clientId, at: iso(now), trigger, what: "broken", detail: { error: message } });
      await store.emit({ client_id: clientId, at: iso(now), type: "founder", body: { broken: message } });
    } catch { /* the result below still says it */ }
    return { ok: false, clientId, trigger, error: message };
  }
}

/** The hourly catch-up (or the daily check): every client, each on its own, so one failure stops no other. */
export async function runAll({ store, trigger = "catch_up", now = new Date() }) {
  const results = [];
  for (const id of await store.clients()) results.push(await runOne(store, id, trigger, now));
  return { ran: results.length, failed: results.filter((r) => !r.ok).map((r) => ({ clientId: r.clientId, error: r.error })), results };
}

/** One client's run, in a line for the hourly job's output (scripts/hubris-catchup.mjs). */
export const runSaid = (r) => (r.ok ? `${r.clientId}: ${r.finds} found` : `${r.clientId}: FAILED: ${r.error}`);
