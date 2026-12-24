import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";
import { supabaseStore } from "../lib/agent_store.js";
import { adminRows, argoRows, callRows, founderSession, logRows, meetRows, moneyRows } from "../lib/admin_data.js";
import { supabaseFounderStore } from "../lib/founder_push.js";
import { supabaseCaller } from "../lib/caller_data.js";
import { softwareState } from "../lib/built/live.js";
import { handleAdmin } from "../lib/admin_route.js";
import { supabaseSignInStore } from "../lib/sign_in_server.js";
import { supabaseClosers } from "../lib/closers.js";
import { linksOf, supabaseTeams } from "../lib/team_data.js";
import { linkSecret } from "../lib/team_link.js";
import { stripeKey } from "../lib/test_mode.js";

/**
 * The private page's door (lib/admin_route.js): Hagen's view of the whole business. Hubricon's own sign-in says who is
 * asking and public.founders says whether they may see it; the service role reads the rest only after both. Cash comes
 * from Stripe's test key while TEST_MODE is on.
 */
const deps = (incoming) => {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { env: process.env };
  const db = createClient(url, key, { auth: { persistSession: false } });
  const sk = stripeKey(process.env), stripe = sk ? new Stripe(sk) : null, secret = linkSecret(process.env);
  return { env: process.env, access: (request, now) => founderSession(db, supabaseSignInStore(db), request, now),
    rows: (now) => adminRows(db, { now, stripe }), money: (now) => moneyRows(db, { now }), meets: (now) => meetRows(db, { now }),
    log: (now) => logRows(db, { now }), argo: (now) => argoRows(db, { now }), calls: (now) => callRows(db, { now }),
    reach: { database: async () => { const r = await db.from("clients").select("id").limit(1); if (r.error) throw new Error(r.error.message); }, stripe: stripe ? () => stripe.balance.retrieve() : null, software: () => softwareState({ env: process.env, db }) },
    makeStore: () => supabaseStore(db),
    devices: supabaseFounderStore(db), caller: supabaseCaller(db),
    closers: supabaseClosers(db), teams: supabaseTeams(db), links: secret ? linksOf(secret, new URL(incoming.url).origin) : null };
};
export const GET = (request) => handleAdmin(request, deps(request));
export const POST = (request) => handleAdmin(request, deps(request));
