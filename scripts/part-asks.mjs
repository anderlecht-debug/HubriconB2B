/**
 * What owners asked for that no building block does yet, in their own words, for Hagen. The one rule
 * (docs/build/FDE.md): a request no part covers is counted and built once, for everyone, never as code for one client.
 * Two places an owner says it:
 *
 *   the gaps said in the signed-in app (Your gaps, lib/owner_gaps.js): every gap, with the list made ready from it or
 *   "nothing built". Round three of the proving ground (docs/build/PROVING.md) found the word rules often make another
 *   list than the one meant, so a gap with a list is shown too: read the words beside the list's name.
 *   the asks an owner's own assistant sent through the connector (ask_for_a_part, lib/mcp/drafts.js).
 *
 *   npm run part-asks                 the last 100 of each, newest first, each with its business and day
 *   npm run part-asks -- --days 30    only the last 30 days
 *
 * Reads the gap lines of public.hubris_log (gap_said, gap_dropped) and public.mcp_part_asks
 * (supabase/migrations/20261212000002_connector_parts.sql, written and not applied: until Hagen applies it, this says
 * so). Writes nothing, sends nothing. Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (.env).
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
  const names = await namesOf(db, (data ?? []).map((a) => a.client_id));
  return { asks: (data ?? []).map((a) => ({ ...a, client: names[a.client_id] ?? a.client_id })) };
}

async function namesOf(db, clientIds) {
  const ids = [...new Set(clientIds)], names = {};
  if (ids.length) {
    const { data: clients } = await db.from("clients").select("id, company_name, contact_email").in("id", ids);
    for (const c of clients ?? []) names[c.id] = c.company_name ?? c.contact_email ?? c.id;
  }
  return names;
}

/**
 * The gaps owners said in the app, newest first: { gaps: [{ client_id, client, at, words, built, dropped }] } or
 * { error }. built is the name of the list the word rules made ready from the words, or null when they made none;
 * dropped is true when the owner took the gap out afterwards.
 */
export async function gapsSaid(db, { days = null, now = new Date() } = {}) {
  let q = db.from("hubris_log").select("client_id, at, what, detail").in("what", ["gap_said", "gap_dropped"]).order("at", { ascending: false }).limit(300);
  if (days) q = q.gte("at", new Date(now.getTime() - days * 86400000).toISOString());
  const { data, error } = await q;
  if (error) return { error: `Could not read the gaps: ${error.message}` };
  const rows = data ?? [], key = (r) => `${r.client_id}:${r.detail?.gap?.id}`;
  // newest first, so the first line about a gap says how it stands: one put back is there again, and isn't said twice
  const last = new Map(); for (const r of rows) if (!last.has(key(r))) last.set(key(r), r.what);
  const dropped = new Set([...last].filter(([, what]) => what === "gap_dropped").map(([k]) => k));
  const said = rows.filter((r) => r.what === "gap_said" && !r.detail?.back && typeof r.detail?.gap?.words === "string").slice(0, 100);
  const names = await namesOf(db, said.map((r) => r.client_id));
  return { gaps: said.map((r) => ({ client_id: r.client_id, client: names[r.client_id] ?? r.client_id, at: r.at, words: r.detail.gap.words, built: r.detail.built ?? null, dropped: dropped.has(key(r)) })) };
}

/** The gaps as Hagen reads them in the terminal: how many have nothing built, then each gap in the owner's words. */
export function gapsText(list) {
  if (!list.length) return "No gaps said in the app in this window.";
  const by = new Set(list.map((g) => g.client_id)).size, bare = list.filter((g) => !g.built).length;
  return [
    `${list.length} gap${list.length === 1 ? "" : "s"} said in the app by ${by} business${by === 1 ? "" : "es"}, newest first. Nothing was built from ${bare} of them:`,
    "",
    ...list.map((g) => [`${String(g.at).slice(0, 10)}  ${g.client}`, `  "${g.words}"`, `  ${g.built ? `a list was made ready from it: ${g.built}` : "nothing built"}${g.dropped ? " (the owner took the gap out since)" : ""}`].join("\n")),
  ].join("\n");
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
  const days = args.days ? Number(args.days) : null;
  const g = await gapsSaid(db, { days }), r = await asks(db, { days });
  if (g.error) console.error(g.error);
  else console.log(gapsText(g.gaps));
  console.log("");
  if (r.error) console.error(r.error);
  else console.log(asksText(r.asks));
  if (g.error || r.error) process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
