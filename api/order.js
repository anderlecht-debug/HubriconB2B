import { createClient } from "@supabase/supabase-js";
import { supabaseStore } from "../lib/agent_store.js";
import { handleOrder } from "../lib/order_route.js";
import { deliverOrders } from "../lib/order_mail.js";

/**
 * The buyer ordering page's door (lib/order_route.js): one account's usuals at its own prices, and the orders
 * it places. No sign-in: the signed link in the page's "#" is the key. Without the database's keys every
 * answer is the phone-number fallback, never an error.
 */
const deps = () => {
  const db = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }) : null;
  return {
    env: process.env,
    makeStore: db ? () => supabaseStore(db) : null,
    // the Forest reads funnel_events (lib/forest_data.js FUNNEL_KINDS): order_placed, and ordering_fallback as an alert
    report: async (e) => { if (!db) throw new Error("no database"); const { error } = await db.from("funnel_events").insert(e); if (error) throw new Error(error.message); },
    deliver: ({ store, clientId, now }) => deliverOrders({ store, env: process.env, clientId, now }),
  };
};
export const POST = (request) => handleOrder(request, deps());
export const GET = (request) => handleOrder(request, deps());
