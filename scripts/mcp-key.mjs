/**
 * A client's MCP key: issue one (replacing any they had) or revoke theirs.
 *
 *   npm run mcp-key -- --client <client email, id or id prefix>            issue, and print the connect steps
 *   npm run mcp-key -- --client <client email, id or id prefix> --revoke   revoke every live key
 *
 * Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (from .env), and migration
 * 20261130000001_mcp_connector.sql applied. The key is printed once and stored only as its
 * SHA-256; issuing a new one revokes the old one at once. Nothing is emailed: the connect steps
 * are printed for Hagen to send (docs/mcp/PLAN.md, step 4, sends them at go-live).
 */
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { findClients } from "./invite-user.mjs";
import { connectSteps, hashKey, newKey } from "../lib/mcp/keys.js";
import { isMissingFunction } from "../lib/token.js";

export const MIGRATION = "supabase/migrations/20261130000001_mcp_connector.sql";
/** Until step 4 of docs/mcp/PLAN.md ships, /privacy and /terms do not describe the connector. */
export const TEST_ONLY = "Test clients only, until docs/mcp/PLAN.md step 4 ships: /privacy and /terms do not describe the connector yet, and its reading tools read a file on Hubricon's server (in memory, never stored), not in the browser.";

/** One client from a reference, or the reason there is not exactly one. */
export async function oneClient(db, ref) {
  const { clients, error } = await findClients(db, ref);
  if (error) return { error: `Could not look the client up: ${error.message}` };
  if (clients.length === 0) return { error: `No client matches ${JSON.stringify(ref)}.` };
  if (clients.length > 1) return { error: `${clients.length} clients match ${JSON.stringify(ref)}: ${clients.map((c) => `${c.id} (${c.company_name ?? c.contact_email})`).join(", ")}. Give more of the id.` };
  return { client: clients[0] };
}

/** Issues a key: { key, client, steps } or { error }. */
export async function issue(db, ref, { base = "https://www.hubricon.com", makeKey = newKey } = {}) {
  const found = await oneClient(db, ref);
  if (found.error) return found;
  const key = makeKey();
  const { error } = await db.rpc("mcp_issue_key", { p_client_id: found.client.id, p_token_hash: hashKey(key), p_label: "mcp key" });
  if (isMissingFunction(error)) return { error: `The connector is not switched on: apply ${MIGRATION} first. No key was issued.` };
  if (error) return { error: `No key was issued: ${error.message}` };
  return { key, client: found.client, steps: connectSteps(key, base) };
}

/** Revokes every live key: { client, revoked } or { error }. */
export async function revoke(db, ref) {
  const found = await oneClient(db, ref);
  if (found.error) return found;
  const { data, error } = await db.rpc("mcp_revoke_keys", { p_client_id: found.client.id });
  if (isMissingFunction(error)) return { error: `The connector is not switched on: apply ${MIGRATION} first.` };
  if (error) return { error: `Nothing was revoked: ${error.message}` };
  return { client: found.client, revoked: Number(data ?? 0) };
}

/** What Hagen sends the client, as plain text: Claude Code first, then one line an assistant. */
export function message({ client, steps }) {
  return [
    `Your Hubricon connector${client.company_name ? ` for ${client.company_name}` : ""}: your own AI assistant can now build on your business as Hubricon holds it, from your own files.`,
    "",
    "In Claude Code, paste this in a terminal, once:",
    `  ${steps.code.add}`,
    `Then check it (it should say Connected): ${steps.code.check}`,
    "",
    "Or add it as a custom connector, with the link:",
    `  Claude: ${steps.claude}`,
    `  ChatGPT: ${steps.chatgpt}`,
    `  Gemini: ${steps.gemini}`,
    `  Another assistant: ${steps.other}`,
    "",
    "Then ask it: \"What does Hubricon hold for my business?\" or \"Which of my accounts are slipping?\"",
    "",
    steps.keep,
  ].join("\n");
}

async function main() {
  const { values: args } = parseArgs({ options: { client: { type: "string" }, revoke: { type: "boolean", default: false }, base: { type: "string" } } });
  if (!args.client) {
    console.error("Usage: npm run mcp-key -- --client <client email, id or id prefix> [--revoke]");
    process.exit(1);
  }
  const missing = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].filter((k) => !process.env[k]);
  if (missing.length) {
    console.error(`Set ${missing.join(", ")} before running.`);
    process.exit(1);
  }
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  if (args.revoke) {
    const r = await revoke(db, args.client);
    if (r.error) { console.error(r.error); process.exit(1); }
    console.log(`Revoked ${r.revoked} key${r.revoked === 1 ? "" : "s"} for ${r.client.company_name ?? r.client.contact_email}.`);
    return;
  }
  const r = await issue(db, args.client, { base: args.base });
  if (r.error) { console.error(r.error); process.exit(1); }
  console.log(`Issued a key for ${r.client.company_name ?? r.client.contact_email}. Shown once; any earlier key stopped working just now.\n`);
  console.log(`${TEST_ONLY}\n`);
  console.log(message(r));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
