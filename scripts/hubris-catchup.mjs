#!/usr/bin/env node
// The agent's hourly catch-up (docs/history/SPEC.md section 7.8): every client with files, each on its
// own, so one client's failure never stops another's (lib/agent.js runAll). Files and orders are run
// the moment they arrive (api/hubris.js); this pass only catches what that missed.
//   node --env-file=.env scripts/hubris-catchup.mjs
// Exits 1 when any client's run failed, after every client has had its run; each failure is in that
// client's log and the Forest's outbox.
import { createClient } from "@supabase/supabase-js";
import { runAll } from "../lib/agent.js";
import { supabaseStore } from "../lib/agent_store.js";
import { deliverPushes } from "../lib/owner_push.js";
import { morningPushes } from "../lib/owner_mornings.js";
import { deliverOrders } from "../lib/order_mail.js";
import { placeStanding } from "../lib/order_place.js";
import { deliverToHagen, supabaseFounderStore } from "../lib/founder_push.js";

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("hubris-catchup: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are needed.");
  process.exit(1);
}
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const store = supabaseStore(db);
const res = await runAll({ store, trigger: "catch_up" });
for (const r of res.results) {
  console.log(r.ok ? `${r.clientId}: ${r.sealed.length} sealed, ${r.called.length} called, ${r.graded.length} graded${r.stopped ? " (another run was sealing)" : ""}`
    : `${r.clientId}: FAILED: ${r.error}`);
}
console.log(`${res.ran} client(s) run, ${res.failed.length} failed.`);
// the first morning after Today opens, and each Monday's kept lists: written to the outbox here, sent just below (lib/owner_mornings.js)
const mornings = await morningPushes({ store });
console.log(`Mornings: ${mornings.first} first-morning, ${mornings.monday} Monday${mornings.failed.length ? `, ${mornings.failed.length} client(s) failed` : ""}.`);
for (const f of mornings.failed) console.error(`${f.clientId}: mornings FAILED: ${f.error}`);
// every push nobody has had yet, from these runs or ones that couldn't go out before (lib/owner_push.js)
const sent = await deliverPushes({ store, env: process.env });
console.log(`Alerts: ${sent.pushed} pushed, ${sent.emailed} by email, ${sent.waiting} still waiting.`);
// each buyer's standing order whose run is due before its cut-off, placed once for its delivery day, a run that
// missed its cut-off said to the owner and the Forest, and a day's reminder to a buyer who left an email (task 15b)
const report = async (e) => { const { error } = await db.from("funnel_events").insert(e); if (error) throw new Error(error.message); };
const standing = await placeStanding({ store, report });
console.log(`Standing orders: ${standing.placed} placed, ${standing.missed} missed, ${standing.nothing} with nothing to place, ${standing.reminded} reminded${standing.failed.length ? `, ${standing.failed.length} client(s) failed` : ""}.`);
for (const f of standing.failed) console.error(`${f.clientId}: standing orders FAILED: ${f.error}`);
// every ordering-page email that couldn't go when it was queued: orders, bookings, standing orders, and the buyers' own (lib/order_mail.js)
const orders = await deliverOrders({ store, env: process.env });
console.log(`Order emails: ${orders.emailed} sent, ${orders.waiting} still waiting.`);
// Hagen's own (lib/founder_push.js): a Meet booked, a card saved, a first $1,000, a broken run, the
// ordering fallback, a pause or a cancel, from the last two days, each sent once
try {
  const mine = await deliverToHagen({ store: supabaseFounderStore(db), env: process.env });
  console.log(`Hagen's alerts: ${mine.pushed} pushed, ${mine.emailed} by email, ${mine.waiting} still waiting.`);
} catch (err) {
  console.error(`Hagen's alerts didn't go out: ${err?.message ?? err}`);
}
process.exit(res.failed.length || standing.failed.length ? 1 : 0);
