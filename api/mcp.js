import { createClient } from "@supabase/supabase-js";
import { isOn, liveBuilt } from "../lib/built/live.js";
import { handleMcp } from "../lib/mcp/routes.js";

/**
 * Hubricon's MCP connector: the owner's own AI assistant (Claude, ChatGPT, Gemini or any other) builds on the owner's
 * business as Hubricon holds it, with nine building blocks (docs/build/FDE.md, "The connector's building blocks
 * (2026-12-12)").
 *
 *   POST https://www.hubricon.com/mcp            Authorization: Bearer <key>. An LLM gets its own by the owner's Allow (lib/connect.js)
 *   POST https://www.hubricon.com/mcp/hbr_mcp_…  the same, with a key made by hand in the link: old links go on working
 *                                                (vercel.json rewrites both here)
 *
 * The logic and its tests live in lib/mcp/. Every block only reads but five, which write inside Hubricon only (lib/mcp/server.js
 * WRITES: a list on the owner's Today, a draft for the owner, a change waiting for the owner's yes, the owner's words for a part). None sends to a buyer or a
 * supplier, charges, seals a call or changes the owner's books.
 */
// software_check waits up to 45 seconds for the owner's open screen to answer (lib/mcp/software.js)
export const config = { maxDuration: 60 };

const makeDb = () => createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const deps = async () => ({ env: process.env, makeDb, built: isOn(process.env) && process.env.SUPABASE_URL ? await liveBuilt({ env: process.env, db: makeDb() }) : null });

export const POST = async (request) => handleMcp(request, await deps());
export const GET = async (request) => handleMcp(request, await deps());
export const DELETE = async (request) => handleMcp(request, await deps());
export const OPTIONS = async (request) => handleMcp(request, await deps());
