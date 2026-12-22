import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";
import { supabaseStore } from "../lib/agent_store.js";
import { adminRows, argoRows, founderSession, logRows, meetRows, moneyRows } from "../lib/admin_data.js";
import { supabaseFounderStore } from "../lib/founder_push.js";
import { supabaseCaller } from "../lib/caller_data.js";
import { handleAdmin } from "../lib/admin_route.js";
import { supabaseSignInStore } from "../lib/sign_in_server.js";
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
  const sk = stripeKey(process.env), secret = linkSecret(process.env);
  return { env: process.env, access: (request, now) => founderSession(db, supabaseSignInStore(db), request, now),
    rows: (now) => adminRows(db, { now, stripe: sk ? new Stripe(sk) : null }), money: (now) => moneyRows(db, { now }), meets: (now) => meetRows(db, { now }),
    log: (now) => logRows(db, { now }), argo: (now) => argoRows(db, { now }), makeStore: () => supabaseStore(db),
    devices: supabaseFounderStore(db), caller: supabaseCaller(db),
    teams: supabaseTeams(db), links: secret ? linksOf(secret, new URL(incoming.url).origin) : null };
};
export const GET = (request) => handleAdmin(request, deps(request));
export const POST = (request) => handleAdmin(request, deps(request));
