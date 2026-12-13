/**
 * The moves clients' own AIs proposed through the MCP connector (propose_move), for Hagen. propose_move left the
 * connector on 2026-12-12 (docs/build/FDE.md, "The connector's building blocks"); this still reads and marks the
 * proposals already stored.
 *
 *   npm run mcp-proposals                                   every proposal waiting, oldest first
 *   npm run mcp-proposals -- --write <dir>                  also writes each as <dir>/<ref>.move.json
 *   npm run mcp-proposals -- --mark <ref> called [--directive <id>] [--note "..."]
 *   npm run mcp-proposals -- --mark <ref> declined --note "Why, in words the owner reads"
 *   npm run mcp-proposals -- --mark <ref> withdrawn
 *
 * A proposal is never a call. To call one: write it out, read it, then
 *   cd engine && uv run hubricon call <client> --file <dir>/<ref>.move.json
 * which checks it again, seals it, emails it and marks it delivered (referee.py). Then mark the
 * proposal called with the directive the call became, so the client's AI shows where it stands.
 * A note on a declined proposal is shown to the client's AI as Hagen's word: write it for the owner.
 * Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (.env).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";

export const STATUSES = ["called", "declined", "withdrawn"];
const ref = (id) => String(id).slice(0, 8);

/** Every waiting proposal with its client's name, oldest first. */
export async function waiting(db) {
  const { data, error } = await db.from("mcp_proposals").select("id, client_id, move, source, status, created_at")
    .eq("status", "waiting").order("created_at", { ascending: true }).limit(500);
  if (error) return { error: `Could not read proposals: ${error.message}` };
  const ids = [...new Set((data ?? []).map((p) => p.client_id))];
  const names = {};
  if (ids.length) {
    const { data: clients } = await db.from("clients").select("id, company_name, contact_email").in("id", ids);
    for (const c of clients ?? []) names[c.id] = c.company_name ?? c.contact_email ?? c.id;
  }
  return { proposals: (data ?? []).map((p) => ({ ...p, client: names[p.client_id] ?? p.client_id })) };
}

/** One proposal as Hagen reads it in the terminal. */
export function describe(p) {
  const m = p.move ?? {};
  const per = m.per === "month" ? " a month" : ", once";
  return [
    `${ref(p.id)}  ${p.client}  (sent ${String(p.created_at).slice(0, 10)}${p.source ? `, advised by ${p.source}` : ""})`,
    `  ${m.kind}: ${m.move}`,
    `  expected $${m.expected_usd}${per}, range $${m.low_usd} to $${m.high_usd}${per}`,
    `  graded ${m.grade?.kind} on ${m.grade?.on}, by ${m.grade?.by}`,
    ...(m.rests_on ?? []).map((r) => `  rests on ${r.file}${r.lines ? ` lines ${r.lines.join(", ")}` : ""}: ${r.says}`),
  ].join("\n");
}

/** The move file `hubricon call --file` takes: the move exactly as it was checked and stored. */
export const moveFile = (p) => `${JSON.stringify(p.move, null, 2)}\n`;

/** Marks one proposal by its reference: { proposal } or { error }. Only a waiting proposal is decided. */
export async function mark(db, refOrId, status, { note = null, directive = null, now = new Date() } = {}) {
  if (!STATUSES.includes(status)) return { error: `Mark it ${STATUSES.join(", ")}.` };
  if (status === "declined" && !note) return { error: "A declined proposal needs --note: the client's AI shows it as your word." };
  const { data, error } = await db.from("mcp_proposals").select("id, status").eq("status", "waiting").limit(1000);
  if (error) return { error: `Could not read proposals: ${error.message}` };
  const hits = (data ?? []).filter((p) => String(p.id).startsWith(String(refOrId).toLowerCase()));
  if (hits.length !== 1) return { error: `${hits.length} waiting proposals start with ${JSON.stringify(refOrId)}; give more of it.` };
  const patch = { status, decided_at: now.toISOString(), ...(note ? { note: String(note).slice(0, 1000) } : {}), ...(directive ? { directive_id: directive } : {}) };
  const { error: upd } = await db.from("mcp_proposals").update(patch).eq("id", hits[0].id).eq("status", "waiting");
  if (upd) return { error: `Not marked: ${upd.message}` };
  return { proposal: { id: hits[0].id, ...patch } };
}

async function main() {
  const { values: a } = parseArgs({ options: { write: { type: "string" }, mark: { type: "string" }, note: { type: "string" }, directive: { type: "string" } }, allowPositionals: true });
  const missing = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].filter((k) => !process.env[k]);
  if (missing.length) { console.error(`Set ${missing.join(", ")} before running.`); process.exit(1); }
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  if (a.mark) {
    const status = process.argv.slice(2).find((x) => STATUSES.includes(x));
    const r = await mark(db, a.mark, status, { note: a.note, directive: a.directive });
    if (r.error) { console.error(r.error); process.exit(1); }
    console.log(`Marked ${ref(r.proposal.id)} ${status}.`);
    return;
  }
  const r = await waiting(db);
  if (r.error) { console.error(r.error); process.exit(1); }
  if (!r.proposals.length) { console.log("No proposals waiting."); return; }
  if (a.write) mkdirSync(a.write, { recursive: true });
  for (const p of r.proposals) {
    console.log(`${describe(p)}\n`);
    if (a.write) writeFileSync(join(a.write, `${ref(p.id)}.move.json`), moveFile(p));
  }
  console.log(`${r.proposals.length} waiting.${a.write ? ` Move files in ${a.write}; call one with: cd engine && uv run hubricon call <client> --file <file>` : " Add --write <dir> for the move files."}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
