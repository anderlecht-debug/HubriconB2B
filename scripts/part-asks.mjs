/**
 * What owners asked their own assistant for that no building block does yet (the connector's ask_for_a_part,
 * lib/mcp/drafts.js), in their own words, for Hagen. The one rule (docs/build/FDE.md): a request no part covers is
 * counted and built once, for everyone, never as code for one client.
 *
 *   npm run part-asks                 the last 100 asks, newest first, each with its business and day
 *   npm run part-asks -- --days 30    only the last 30 days
 *
 * Reads public.mcp_part_asks (supabase/migrations/20261212000002_connector_parts.sql, written and not applied: until
 * Hagen applies it, this says so). Writes nothing, sends nothing. Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (.env).
 */
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";

const MIGRATION = "supabase/migrations/20261212000002_connector_parts.sql";

/** The asks, newest first, each with its business's name: { asks } or { error }. */
export async function asks(db, { days = null, now = new Date() } = {}) {
  let q = db.from("mcp_part_asks").select("id, client_id, words, tried, created_at").order("created_at", { ascending: false }).limit(100);
  if (days) q = q.gte("created_at", new Date(now.getTime() - days * 86400000).toISOString());
  const { data, error } = await q;
  if (error && /mcp_part_asks/.test(error.message ?? "") && /exist|find|schema cache/i.test(error.message ?? "")) return { error: `The asks are not switched on: apply ${MIGRATION} first.` };
  if (error) return { error: `Could not read the asks: ${error.message}` };
  const ids = [...new Set((data ?? []).map((a) => a.client_id))];
  const names = {};
  if (ids.length) {
    const { data: clients } = await db.from("clients").select("id, company_name, contact_email").in("id", ids);
    for (const c of clients ?? []) names[c.id] = c.company_name ?? c.contact_email ?? c.id;
  }
  return { asks: (data ?? []).map((a) => ({ ...a, client: names[a.client_id] ?? a.client_id })) };
}

/** The asks as Hagen reads them in the terminal: how many businesses asked, then each ask in the owner's words. */
export function asksText(list) {
  if (!list.length) return "No asks in this window.";
  const by = new Set(list.map((a) => a.client_id)).size;
  return [
    `${list.length} ask${list.length === 1 ? "" : "s"} from ${by} business${by === 1 ? "" : "es"}, newest first:`,
    "",
    ...list.map((a) => [`${String(a.created_at).slice(0, 10)}  ${a.client}`, `  "${a.words}"`, ...(a.tried ? [`  tried: ${a.tried}`] : [])].join("\n")),
  ].join("\n");
}

async function main() {
  const { values: args } = parseArgs({ options: { days: { type: "string" } } });
  const missing = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].filter((k) => !process.env[k]);
  if (missing.length) {
    console.error(`Set ${missing.join(", ")} before running.`);
    process.exit(1);
  }
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const r = await asks(db, { days: args.days ? Number(args.days) : null });
  if (r.error) {
    console.error(r.error);
    process.exit(1);
  }
  console.log(asksText(r.asks));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
