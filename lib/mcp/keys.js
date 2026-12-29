/**
 * A client's MCP key: what their AI assistant sends to prove whose business it may read.
 *
 * A key is `hbr_mcp_` and 32 random characters (192 bits). It is shown once, when it is issued
 * (the owner app's Settings, lib/owner_mcp.js; or scripts/mcp-key.mjs), and stored only as its SHA-256, in the same
 * table and the same way as an upload link (private.intake_tokens, purpose 'mcp': migration
 * 20261130000001_mcp_connector.sql), so a copy of the table cannot be replayed as keys. Issuing a new key revokes the
 * old one.
 *
 * The assistant sends it one of two ways:
 *   https://www.hubricon.com/mcp/hbr_mcp_...   the link pasted into Claude, ChatGPT, Gemini or another assistant as a
 *                                            custom connector, which take a link and no header
 *   Authorization: Bearer hbr_mcp_...       an app that sets a header instead, with the address /mcp
 *
 * Since 2026-12-29 an owner's LLM signs in instead (lib/connect.js), and nobody sees or copies a key. What it is given is `hbr_app_` and 32
 * characters, kept the same way beside the others, and taken in the header only: never in an address.
 */
import { createHash, createHmac, randomBytes } from "node:crypto";

export const PREFIX = "hbr_mcp_";
const BODY = /^[A-Za-z0-9_-]{32}$/;

export const newKey = () => PREFIX + randomBytes(24).toString("base64url");
export const hashKey = (key) => createHash("sha256").update(key).digest("hex");
export const looksLikeKey = (s) => typeof s === "string" && [PREFIX, SIGNED_IN].some((p) => s.startsWith(p) && BODY.test(s.slice(p.length)));
/** The key an app that signed in is given: worked out from its code, which is used once, and a secret of ours. Neither gives it alone. */
export const SIGNED_IN = "hbr_app_";
export const signedInKey = (ours, code) => SIGNED_IN + createHmac("sha256", ours).update(`connector key:${code}`).digest("base64url").slice(0, 32);

/** The key a request carries, from its Authorization header or its link: { key } or { key: null, how }. */
export function keyOf(request) {
  const auth = request.headers.get("authorization") || "";
  const bearer = /^Bearer\s+(\S+)\s*$/i.exec(auth);
  if (bearer) return { key: bearer[1], how: "header" };
  const url = new URL(request.url);
  const fromLink = url.searchParams.get("k");
  if (fromLink) return { key: fromLink, how: "link" };
  return { key: null, how: null };
}

/**
 * The connect steps an owner sees with a new key, one line an assistant, each ending with the link (an assistant takes
 * the line's last word). The flows as each maker documents them, read 2026-12-12: Claude, Customize → Connectors → + →
 * Add custom connector, and its Free plan allows one custom connector; ChatGPT on the web, Plugins → + → Add custom MCP
 * server, on the plans OpenAI's help names (Business, Enterprise and Edu); the Gemini app, Settings → Connected Apps →
 * Add a custom app, with a personal Google account, in the US, 18 or over, in English.
 *
 * code: Claude Code, the first way (Hagen, 2026-12-24): one line to paste in a terminal, with the key in a request header and
 * never in the address, one line that checks it, and the line that takes an older key off first, since adding a name twice is
 * refused. From code.claude.com/docs/en/mcp, and run on version 2.1.358, both 2026-12-24. The key is theirs; we never hold their sign-in.
 */
export function connectSteps(key, base = "https://www.hubricon.com") {
  const url = `${base}/mcp`;
  const link = `${url}/${key}`;
  return {
    url, link,
    code: {
      add: `claude mcp add --transport http --scope user hubricon ${url} --header "Authorization: Bearer ${key}"`,
      check: "claude mcp get hubricon",
      before: "claude mcp remove hubricon --scope user",
    },
    claude: `In Claude (claude.ai or the desktop app): Customize → Connectors → + → Add custom connector, name it Hubricon, and paste this link (Claude's Free plan allows one custom connector): ${link}`,
    chatgpt: `In ChatGPT on the web, on plans that allow custom connectors (OpenAI names Business, Enterprise and Edu): go to chatgpt.com, then Plugins → + → Add custom MCP server, name it Hubricon, and paste this link: ${link}`,
    gemini: `In the Gemini app, with a personal Google account, in the US, 18 or over, in English: Settings → Connected Apps → Add a custom app, and paste this link: ${link}`,
    other: `In any other assistant that takes a custom connector (a remote MCP server): add one named Hubricon and paste this link: ${link}`,
    keep: "The link and the key are a password to your business: anyone holding them can read it. Keep them to yourself. "
      + "If one is shared by mistake, reply to any Hubricon email for a new one: the old one stops working the moment the new one is issued.",
  };
}
