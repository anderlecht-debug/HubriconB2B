import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";
import Anthropic from "@anthropic-ai/sdk";
import { AI } from "../lib/ai_budget.js";
import { supabaseStore } from "../lib/agent_store.js";
import { supabaseLiveStore } from "../lib/live_store.js";
import { handleOwner } from "../lib/owner_route.js";
import { liveBuilt } from "../lib/built/live.js";
import { deliverToHagenQuietly, supabaseFounderStore } from "../lib/founder_push.js";
import { stripeEnv, stripeKey } from "../lib/test_mode.js";

// a long paper read twice takes most of two minutes (lib/paper_read.js; its own deadline is in data/ai.json)
export const config = { maxDuration: 120 };

/**
 * The owner app's door (lib/owner_route.js): Home for the signed-in owner's business, file uploads,
 * and The Wiring's plan (a new card, a pause, a cancel), through Stripe's test key while TEST_MODE is on.
 */
const deps = async () => {
  // without its keys the route answers 503 before it touches the database
  const db = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }) : null;
  const key = stripeKey(process.env);
  // the AI that reads a paper (lib/paper_read.js) runs on Hagen's own key only when HUBRIS_BUILDER is exactly "on": the key alone
  // may already be set for other work, and nothing spends without his yes
  const aiKey = process.env.HUBRIS_BUILDER === "on" ? process.env.ANTHROPIC_API_KEY : null;
  // the AI that says which column is which (lib/ai_columns.js) has a switch of its own, off until it has been scored
  const readKey = process.env.HUBRIS_COLUMNS === "on" ? process.env.ANTHROPIC_API_KEY : null;
  return { env: stripeEnv(process.env), db, built: await liveBuilt({ env: process.env, db }), makeStore: () => supabaseStore(db), makeLive: () => supabaseLiveStore(db), makeStripe: key ? () => new Stripe(key) : null,
    makeAnthropic: aiKey ? () => new Anthropic({ apiKey: aiKey, timeout: AI.builder.timeout_ms, maxRetries: 0 }) : null,
    makeReader: readKey ? () => new Anthropic({ apiKey: readKey, timeout: AI.reader.timeout_ms, maxRetries: 0 }) : null,
    hagen: db ? (now) => deliverToHagenQuietly({ store: supabaseFounderStore(db), env: process.env, now }) : null };
};
export const GET = async (request) => handleOwner(request, await deps());
export const POST = async (request) => handleOwner(request, await deps());
