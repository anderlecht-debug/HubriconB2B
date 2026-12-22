import { createClient } from "@supabase/supabase-js";
import { supabaseCaller } from "../lib/caller_data.js";
import { supabaseClosers } from "../lib/closers.js";
import { linksOf, supabaseTeams } from "../lib/team_data.js";
import { linkSecret } from "../lib/team_link.js";
import { handleTeam } from "../lib/team_route.js";

/** A team lead's, a rep's and a closer's door (lib/team_route.js): their private link says who they are, the service role reads. */
const deps = (request) => {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY, secret = linkSecret(process.env);
  if (!url || !key || !secret) return {};
  const db = createClient(url, key, { auth: { persistSession: false } });
  return { store: supabaseTeams(db), caller: supabaseCaller(db), closers: supabaseClosers(db), secret, links: linksOf(secret, new URL(request.url).origin) };
};
export const GET = (request) => handleTeam(request, deps(request));
export const POST = (request) => handleTeam(request, deps(request));
