#!/usr/bin/env node
// The hourly pass over every client (lib/hourly.js), from GitHub Actions or by hand. Vercel's schedule (api/hourly.js)
// keeps the hour; this one is the backup. Files are run the moment they arrive (api/hubris.js).
//   node --env-file=.env scripts/hubris-catchup.mjs
// Exits 1 when any client's run failed, after every client has had its run; each failure is in that
// client's log and the private page's outbox.
import { createClient } from "@supabase/supabase-js";
import { supabaseStore } from "../lib/agent_store.js";
import { supabaseFounderStore } from "../lib/founder_push.js";
import { hourlyPass } from "../lib/hourly.js";

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("hubris-catchup: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are needed.");
  process.exit(1);
}
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const res = await hourlyPass({ store: supabaseStore(db), founder: supabaseFounderStore(db), db, env: process.env, say: (l) => console.log(l), wrong: (l) => console.error(l) });
process.exit(res.failed.length ? 1 : 0);
