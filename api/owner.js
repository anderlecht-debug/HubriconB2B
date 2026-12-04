import { createClient } from "@supabase/supabase-js";
import { supabaseStore } from "../lib/agent_store.js";
import { handleOwner } from "../lib/owner_route.js";

/** The owner app's door (lib/owner_route.js): Home for the signed-in owner's business, and file uploads. */
const deps = () => {
  // without its keys the route answers 503 before it touches the database
  const db = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }) : null;
  return { env: process.env, db, makeStore: () => supabaseStore(db) };
};
export const GET = (request) => handleOwner(request, deps());
export const POST = (request) => handleOwner(request, deps());
