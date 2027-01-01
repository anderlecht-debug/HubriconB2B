import { createClient } from "@supabase/supabase-js";
import { supabaseStore } from "../lib/agent_store.js";
import { supabaseCaller } from "../lib/caller_data.js";
import { supabaseFounderStore } from "../lib/founder_push.js";
import { hourlyPass } from "../lib/hourly.js";
import { remind } from "../lib/book_reminders.js";

// Vercel's schedule runs this at 47 minutes past each hour (vercel.json "schedules"). Its trigger makes it private: it
// has no public address, so no secret has to be set. The check below holds should that trigger ever be taken out.
export const config = { maxDuration: 800 };

export async function POST(request) {
  if (request.headers.get("ce-type") !== "com.vercel.schedule.v1beta") return new Response(null, { status: 404 });
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) { console.error("hourly: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are needed."); return new Response(null, { status: 503 }); }
  const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const res = await hourlyPass({
    store: supabaseStore(db), founder: supabaseFounderStore(db), db, env: process.env,
    say: (line) => console.log(line), wrong: (line) => console.error(line),
    remind: ({ until }) => remind({ store: supabaseCaller(db), until }),
  });
  return new Response(null, { status: res.failed.length ? 500 : 200 });
}
