import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";
import { supabaseStore } from "../lib/agent_store.js";
import { argoRows, forestRows, logRows, moneyRows } from "../lib/forest_data.js";
import { supabaseFounderStore } from "../lib/founder_push.js";
import { supabaseCaller } from "../lib/caller_data.js";
import { handleForest } from "../lib/forest_route.js";
import { stripeKey } from "../lib/test_mode.js";

/**
 * The Forest's door (lib/forest_route.js): Hagen's view of the whole business. The database decides
 * who may open it (public.forest_access(), asked with the session's own token); the service role reads
 * only after it says yes. Cash comes from Stripe's test key while TEST_MODE is on.
 */
const deps = () => {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { env: process.env };
  const db = createClient(url, key, { auth: { persistSession: false } });
  const access = async (token) => {
    // the session's own token, so auth.uid() and its second factor are the signed-in user's
    const asUser = createClient(url, key, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data, error } = await asUser.rpc("forest_access");
    if (error) return /jwt|token|expired|401/i.test(`${error.code} ${error.message}`) ? "expired" : null;
    return data;
  };
  const sk = stripeKey(process.env);
  return { env: process.env, access, rows: (now) => forestRows(db, { now, stripe: sk ? new Stripe(sk) : null }),
    money: (now) => moneyRows(db, { now }), log: (now) => logRows(db, { now }), argo: (now) => argoRows(db, { now }), makeStore: () => supabaseStore(db),
    devices: supabaseFounderStore(db), caller: supabaseCaller(db) };
};
export const GET = (request) => handleForest(request, deps());
export const POST = (request) => handleForest(request, deps());
