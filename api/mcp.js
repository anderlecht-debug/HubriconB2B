import { createClient } from "@supabase/supabase-js";
import { handleMcp } from "../lib/mcp/routes.js";

/**
 * Hubricon's MCP server: a card client's own AI (Claude, ChatGPT, Cursor, VS Code) reads their
 * Record and runs the /start maths on their files. docs/mcp/PLAN.md says what it is for.
 *
 *   POST https://www.hubricon.com/mcp            Authorization: Bearer hbr_mcp_…
 *   POST https://www.hubricon.com/mcp/hbr_mcp_…  the same, with the key in the link
 *                                                (vercel.json rewrites both here)
 *
 * The logic and its tests live in lib/mcp/. Every tool is read-only.
 */
const deps = () => ({
  env: process.env,
  makeDb: () => createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  }),
});

export const POST = (request) => handleMcp(request, deps());
export const GET = (request) => handleMcp(request, deps());
export const DELETE = (request) => handleMcp(request, deps());
export const OPTIONS = (request) => handleMcp(request, deps());
