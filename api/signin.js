import { createClient } from "@supabase/supabase-js";
import { handleSignIn, supabaseSignInStore } from "../lib/sign_in_server.js";

/**
 * Hubricon's own sign-in (lib/sign_in_server.js, docs/build/SIGN_IN.md): passkeys, and an emailed code that lets a
 * new device make one. The people and their seats stay in the database; no outside account is asked who anyone is.
 */
const deps = () => {
  const db = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }) : null;
  return { env: process.env, store: db ? supabaseSignInStore(db) : null };
};
export const GET = (request) => handleSignIn(request, deps());
export const POST = (request) => handleSignIn(request, deps());
