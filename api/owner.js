import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";
import { supabaseStore } from "../lib/agent_store.js";
import { handleOwner } from "../lib/owner_route.js";
import { deliverToHagenQuietly, supabaseFounderStore } from "../lib/founder_push.js";
import { stripeEnv, stripeKey } from "../lib/test_mode.js";

/**
 * The owner app's door (lib/owner_route.js): Home for the signed-in owner's business, file uploads,
 * and The Wiring's plan (a new card, a pause, a cancel), through Stripe's test key while TEST_MODE is on.
 */
const deps = () => {
  // without its keys the route answers 503 before it touches the database
  const db = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }) : null;
  const key = stripeKey(process.env);
  return { env: stripeEnv(process.env), db, makeStore: () => supabaseStore(db), makeStripe: key ? () => new Stripe(key) : null,
    hagen: db ? (now) => deliverToHagenQuietly({ store: supabaseFounderStore(db), env: process.env, now }) : null };
};
export const GET = (request) => handleOwner(request, deps());
export const POST = (request) => handleOwner(request, deps());
