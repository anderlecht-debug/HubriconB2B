#!/usr/bin/env node
// The agent's hourly catch-up (docs/history/SPEC.md section 7.8): every client with files, each on its
// own, so one client's failure never stops another's (lib/agent.js runAll). Files are run
// the moment they arrive (api/hubris.js); this pass only catches what that missed.
//   node --env-file=.env scripts/hubris-catchup.mjs
// Exits 1 when any client's run failed, after every client has had its run; each failure is in that
// client's log and the private page's outbox.
import { createClient } from "@supabase/supabase-js";
import { runAll, runSaid } from "../lib/agent.js";
import { supabaseStore } from "../lib/agent_store.js";
import { deliverPushes } from "../lib/owner_push.js";
import { morningPushes } from "../lib/owner_mornings.js";
import { readyHomes } from "../lib/home_kept.js";
import { homeReady } from "../lib/owner_route.js";
import { deliverToHagen, supabaseFounderStore } from "../lib/founder_push.js";

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("hubris-catchup: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are needed.");
  process.exit(1);
}
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const store = supabaseStore(db);
// the live connections first, so the pass below runs on what they brought (docs/build/LIVE.md); off unless Hagen says yes
if (process.env.HUBRIS_LIVE === "on") {
  try {
    const [{ readLive }, { supabaseLiveStore }, { readAnyFile }] = await Promise.all([import("../lib/live_run.js"), import("../lib/live_store.js"), import("../lib/owner_route.js")]);
    const read = await readLive({ store, live: supabaseLiveStore(db), key: process.env.LIVE_KEY, env: process.env, read: readAnyFile });
    console.log(`Live connections: ${read.length} read, ${read.filter((r) => Object.keys(r.changed).length).length} with something new, ${read.filter((r) => !r.ok).length} failed.`);
  } catch (err) {
    console.error(`The live connections weren't read: ${err?.message ?? err}`);
  }
}
const res = await runAll({ store, trigger: "catch_up" });
for (const r of res.results) console.log(runSaid(r));
console.log(`${res.ran} client(s) run, ${res.failed.length} failed.`);
// the first morning after Today opens, each Monday's kept lists, and who is new on one: written to the outbox here, sent just below (lib/owner_mornings.js)
const mornings = await morningPushes({ store });
console.log(`Mornings: ${mornings.first} first-morning, ${mornings.monday} Monday, ${mornings.report} weekly report, ${mornings.fresh} with somebody new${mornings.failed.length ? `, ${mornings.failed.length} client(s) failed` : ""}.`);
for (const f of mornings.failed) console.error(`${f.clientId}: mornings FAILED: ${f.error}`);
// every push nobody has had yet, from these runs or ones that couldn't go out before (lib/owner_push.js)
const sent = await deliverPushes({ store, env: process.env });
console.log(`Alerts: ${sent.pushed} pushed, ${sent.emailed} by email, ${sent.waiting} still waiting.`);
// Hagen's own (lib/founder_push.js): a Meet booked, a card saved, a broken run, a pause or a
// cancel, from the last two days, each sent once
try {
  const mine = await deliverToHagen({ store: supabaseFounderStore(db), env: process.env });
  console.log(`Hagen's alerts: ${mine.pushed} pushed, ${mine.emailed} by email, ${mine.waiting} still waiting.`);
} catch (err) {
  console.error(`Hagen's alerts didn't go out: ${err?.message ?? err}`);
}
// last, Home made ready for whoever opened it lately, so the first look of the day waits on nothing (lib/home_kept.js)
const homes = await readyHomes({ store, open: homeReady({ store }) }).catch((err) => ({ ready: 0, failed: [{ clientId: "all", error: String(err?.message ?? err) }] }));
console.log(`Home: ${homes.ready} ready${homes.failed.length ? `, ${homes.failed.length} not` : ""}.`);
for (const f of homes.failed) console.error(`${f.clientId}: Home not made ready: ${f.error}`);
process.exit(res.failed.length ? 1 : 0);
