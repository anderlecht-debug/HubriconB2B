import { createClient } from "@supabase/supabase-js";
import { supabaseStore } from "../lib/agent_store.js";
import { handleAgentPost } from "../lib/agent_route.js";

/**
 * A file or an order arrived: run that client's agent at once (lib/agent_route.js, lib/agent.js).
 * The hourly pass (scripts/hubris-catchup.mjs) is only the catch-up.
 */
export function POST(request) {
  return handleAgentPost(request, {
    env: process.env,
    makeStore: () => supabaseStore(createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })),
  });
}
