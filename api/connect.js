import { createClient } from "@supabase/supabase-js";
import { supabaseStore } from "../lib/agent_store.js";
import { handleConnect } from "../lib/connect.js";
import { supabaseSignInStore } from "../lib/sign_in_server.js";

/**
 * An owner's own LLM connects by signing in (lib/connect.js, docs/build/SIGN_IN.md). vercel.json sends /.well-known/oauth-*, /connect/token
 * and /connect/revoke here; the page itself is connect.html.
 */
const deps = () => {
  const db = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }) : null;
  const signIn = db ? supabaseSignInStore(db) : null;
  return { env: process.env, db, signIn, store: db ? supabaseStore(db) : null,
    // read only when the page asks who is signed in: Claude waits ten seconds at most for a key, and this is the whole app's door
    who: async (request, at) => (await import("../lib/owner_route.js")).ownerOfSession(db, signIn, request, at) };
};
export const GET = (request) => handleConnect(request, deps());
export const POST = (request) => handleConnect(request, deps());
