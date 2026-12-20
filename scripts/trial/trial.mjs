/**
 * The proving ground: does the offer hold on a company that answers back?
 *
 * One trial signs an invented company (scripts/trial/companies.mjs) on day 0 and runs the product on it for months,
 * exactly as production would: the owner's exports go through the importers, the agent runs on every file and once a
 * day between them (lib/agent.js handleArrival, runAgent), the owner answers what waits for a yes, and whatever the
 * product puts out reaches the world only by a road that exists. Then the offer is read off the calls as the charge
 * reads it (engine golive.py month_proof; lib/owner_month.js): a month after the first is charged when the calls
 * made in it prove $1,000 by its day 75.
 *
 * What makes it a test: the world is run again without each month's moves, on the same draws, so what those moves
 * truly brought is known, and the dollars the product credited are set beside it.
 *
 *   runTrial({ company, seed, physics, delivery, diligence, uploadEvery, format, months, rebates })
 *     delivery   "as_built"     a note that "goes out" is written to the outbox, which nothing delivers (the product today)
 *                "owner_sends"  the owner sends each note from their own phone, as often as they act on anything
 *                "wired"        each note is emailed to the buyer when the account has an address
 *     diligence  how often the owner acts on what the product shows them, 0 to 1
 *     rebates    true when the suppliers' tiers were written into setup by hand (the product's setup has no field)
 *   -> { company, options, dayOne, months: [{ k, proven, charged, truth, calls }], totals: { proven, truth, truthByKind, .. }, detection, kinds, broken }
 */
import { World, PHYSICS, SIGNUP, dateOf } from "./world.mjs";
import { importInvoices } from "../../lib/importer.js";
import { importBills } from "../../lib/bill_import.js";
import { readStatement } from "../../lib/bank.js";
import { memoryStore } from "../../lib/agent_store.js";
import { findAll, handleArrival, runAgent, HELD } from "../../lib/agent.js";
import { answerCall } from "../../lib/owner_calls.js";
import { monthOf, PROVEN_CENTS } from "../../lib/owner_month.js";
import { MONTH_DAYS, MONTH_DECIDED_DAY } from "../../lib/checkout.js";

const DAY = 86400000;
const T0 = Date.parse(`${SIGNUP}T15:00:00Z`);
const NOTE = { slipping: "note_late", lapsed: "note_late", item_stopped: "note_item", cross_sell: "note_cross", stale_price: "note_price", slow_payer: "chase" };

export async function runTrial({ company, seed = 1, physics = "typical", delivery = "as_built", diligence = 0.8, uploadEvery = 7, format = "full", months = 6, rebates = false, days = null } = {}) {
  const world = new World(company, { seed, physics: PHYSICS[physics] });
  const id = "trial", startedAt = new Date(T0).toISOString();
  world.advanceTo(-1);
  const setup = { business: company.business, owner: company.owner, time_zone: "America/Chicago", label: "An invented example",
    tools: company.tools.map((t) => ({ name: t.name, monthly_usd: t.monthly_usd })), ...(rebates ? { rebates: world.rebateSetup() } : {}) };
  const store = memoryStore({ clients: { [id]: { setup, contact: { name: company.owner, business: company.business, started_at: startedAt } } } });
  // `days` stops a trial early, for a look at the product on that day (scripts/trial/still.mjs)
  const end = days ?? months * MONTH_DAYS + MONTH_DECIDED_DAY + 1;
  const done = [], broken = [], seen = new Set(), answered = new Set(), asked = [], atSeal = new Map();
  const monthK = (iso) => monthOf(new Date(iso), startedAt).k;
  const act = (x, call) => { const m = { ...x, id: call.id, month: monthK(call.issued_at), kind: call.kind }; done.push(m); world.intervene(m); };
  let cursor = 0, dayOne = null, nudged = false;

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
    } else if (d % uploadEvery <= 2 || nudged) {
      // production runs every hour; between files nothing changes but the clock and the owner's answers, so the trial
      // runs the two days after each file (the stop window passes, the moves go out) and the day after any answer
      nudged = false;
      res = { ok: true, ...(await runAgent({ store, clientId: id, trigger: "catch_up", now }).catch((e) => ({ ok: false, error: String(e?.message ?? e) }))) };
    } else continue;
    if (res.ok === false) broken.push({ day: d, error: res.error });

    const calls = await store.calls(id), byId = new Map(calls.map((c) => [c.id, c]));
    // what the product put out since yesterday
    for (const e of store.outbox.slice(cursor)) {
      if (e.type !== "send") continue;
      const c = byId.get(e.body.call), a = world.accounts.find((x) => x.name === e.body.to), type = NOTE[c?.kind];
      if (!c || !type) continue;
      const reaches = delivery === "wired" ? Boolean(a?.email) : delivery === "owner_sends" ? world.u("owner", "sends", c.id) < diligence : false;
      if (reaches) act({ day: d + 1, type, who: e.body.to, item: c.find?.item, codes: c.find?.codes }, c);
    }
    cursor = store.outbox.length;
    // the owner, that evening
    for (const c of calls) {
      if (!atSeal.has(c.id)) { const acct = world.accounts.find((x) => x.name === c.evidence?.account); atSeal.set(c.id, { state: acct?.state ?? null, dropped: Boolean(acct?.basket.find((y) => y.code === c.find?.item)?.dropped) }); }
      const u = (tag) => world.u("owner", tag, c.id);
      const a = world.accounts.find((x) => x.name === c.evidence?.account);
      const onPurpose = c.kind === "stale_price" && a && (c.find?.codes ?? []).some((k) => a.onPurpose[world.group(k)]);
      if ((c.state === "needs_yes" && !c.approved_at || c.state === "coming_up") && !answered.has(c.id)) {
        // a price left behind on purpose is the owner's to refuse, when they look; anything else waiting gets a yes
        if (u("looks") >= diligence) { if (c.state === "needs_yes") answered.add(c.id); continue; }
        const next = c.state === "coming_up" ? (onPurpose ? answerCall(c, "stop", now.toISOString()) : null) : answerCall(c, onPurpose ? "no" : "yes", now.toISOString());
        answered.add(c.id);
        if (next) { await store.putCall(next); nudged = true; }
        continue;
      }
      if (c.state !== "out" || seen.has(c.id)) continue;
      seen.add(c.id);
      // what only the owner can do once a call is out: change a price in their own system, ask a supplier
      if (c.kind === "stale_price" && !onPurpose && u("price") < (c.approved_at ? diligence : diligence * 0.5)) act({ day: d + 1 + Math.floor(u("delay") * 3), type: "price_applied", who: c.evidence.account, codes: c.find?.codes }, c);
      if (c.kind === "rebate" && u("claim") < diligence) act({ day: d + 1 + Math.floor(u("delay") * 4), type: "rebate_claimed", who: String(c.find.who).toUpperCase() }, c);
      if (c.kind === "price_creep" && u("push") < diligence) act({ day: d + 1 + Math.floor(u("delay") * 4), type: "pushback", who: c.find.who, item: c.find.code }, c);
    }
  }
  world.advanceTo(end);

  // the offer, read off the calls as the charge reads it
  const calls = await store.calls(id);
  const replay = (keep) => { const w = new World(company, { seed, physics: PHYSICS[physics] }); for (const x of done.filter(keep)) w.intervene(x); return w.advanceTo(end); };
  const none = replay(() => false);
  const out = [];
  for (let k = 1; k <= months; k++) {
    const start = T0 + (k - 1) * MONTH_DAYS * DAY, stop = start + MONTH_DAYS * DAY, decided = start + MONTH_DECIDED_DAY * DAY;
    const mine = calls.filter((c) => c.state !== HELD && Date.parse(c.issued_at) >= start && Date.parse(c.issued_at) < stop);
    const landed = mine.filter((c) => c.state === "landed" && (c.credited_cents ?? 0) > 0);
    const proven = landed.filter((c) => Date.parse(c.measured.at) <= decided).reduce((s, c) => s + c.credited_cents, 0);
    const late = landed.filter((c) => Date.parse(c.measured.at) > decided).reduce((s, c) => s + c.credited_cents, 0);
    const from = (k - 1) * MONTH_DAYS, to = from + MONTH_DECIDED_DAY;
    const withK = replay((x) => x.month <= k), before = replay((x) => x.month < k);
    const truth = withK.sales(from, to) + withK.saved(from, to) - before.sales(from, to) - before.saved(from, to);
    const byKind = {};
    for (const c of mine) { const b = (byKind[c.kind] ??= { calls: 0, landed: 0, credited: 0, open: 0 }); b.calls++; b.landed += c.state === "landed"; b.credited += c.credited_cents ?? 0; b.open += !["landed", "missed", "stopped"].includes(c.state); }
    out.push({ k, proven, late, charged: k > 1 && proven >= PROVEN_CENTS, truth, calls: mine.length, reached: done.filter((x) => x.month === k).length,
      open: mine.filter((c) => !["landed", "missed", "stopped"].includes(c.state)).length, byKind });
  }
  // what each kind of move truly brought over the whole run: the world with everything, less the world without that kind
  const all = replay(() => true), whole = (w) => w.sales(0, end) + w.saved(0, end);
  const truthByKind = Object.fromEntries([...new Set(done.map((x) => x.kind))].map((kind) => [kind, whole(all) - whole(replay((x) => x.kind !== kind))]));
  const paid = out.filter((m) => m.charged).length;
  const totals = {
    proven: out.reduce((s, m) => s + m.proven, 0), truth: world.sales(0, end) + world.saved(0, end) - none.sales(0, end) - none.saved(0, end),
    charged_months: paid, fees: (1 + paid) * PROVEN_CENTS,
    sales_a_year: Math.round((none.sales(-365, 0))), reached: done.length, truthByKind,
  };

  // did it see what was truly happening? Each note about an account going quiet, against what the account really was
  const quiet = calls.filter((c) => c.kind === "slipping" || c.kind === "lapsed");
  const was = { drifting: 0, gone: 0, paused: 0, loyal: 0 };
  for (const c of quiet) was[atSeal.get(c.id)?.state ?? "loyal"]++;
  const itemCalls = calls.filter((c) => c.kind === "item_stopped");
  const items = { calls: itemCalls.length, truly_dropped: itemCalls.filter((c) => atSeal.get(c.id)?.dropped).length,
    account_gone_or_paused: itemCalls.filter((c) => !atSeal.get(c.id)?.dropped && ["gone", "paused", "drifting"].includes(atSeal.get(c.id)?.state)).length };
  const left = [...world.truth].filter(([, t]) => t.some(([d, s]) => s === "gone" && d >= 0 && d < months * MONTH_DAYS));
  const caught = left.filter(([who, t]) => { const g = t.find(([d, s]) => s === "gone" && d >= 0)[0]; return quiet.some((c) => c.evidence.account === who && (Date.parse(c.issued_at) - T0) / DAY <= g); });
  const detection = { quiet_calls: quiet.length, quiet_accounts: new Set(quiet.map((c) => c.evidence.account)).size, was, items, left: left.length, flagged_before_gone: caught.length, held_back: calls.filter((c) => c.state === HELD).length };

  const kinds = {};
  for (const c of calls) { const b = (kinds[c.kind] ??= { calls: 0, held: 0, out: 0, landed: 0, missed: 0, stopped: 0, credited: 0 }); b.calls++; b.held += c.state === HELD; b.out += Boolean(c.out_at) && c.state !== HELD; b.landed += c.state === "landed"; b.missed += c.state === "missed"; b.stopped += c.state === "stopped"; b.credited += c.credited_cents ?? 0; }
  const result = { company: company.key, options: { seed, physics, delivery, diligence, uploadEvery, format, months, rebates }, dayOne, months: out, totals, detection, kinds, broken, asked };
  // `live` is the trial's own world, store and calls, for whoever wants to look inside; it is not part of the result
  Object.defineProperty(result, "live", { value: { world, store, calls, done, setup, startedAt }, enumerable: false });
  return result;
}
