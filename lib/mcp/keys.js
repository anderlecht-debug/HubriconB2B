/**
 * A client's MCP key: what their AI app sends to prove whose Record it may read.
 *
 * A key is `hbr_mcp_` and 32 random characters (192 bits). It is shown once, when it is issued
 * (scripts/mcp-key.mjs), and stored only as its SHA-256, in the same table and the same way as an
 * upload link (private.intake_tokens, purpose 'mcp': migration 20261130000001_mcp_connector.sql),
 * so a copy of the table cannot be replayed as keys. Issuing a new key revokes the old one.
 *
 * The app sends it one of two ways:
 *   Authorization: Bearer hbr_mcp_...       Claude Code, Cursor, VS Code, anything that sets a header
 *   https://www.hubricon.com/mcp/hbr_mcp_...   the link pasted into Claude or ChatGPT as a custom
 *                                            connector, which take a link and no header
 */
import { createHash, randomBytes } from "node:crypto";

export const PREFIX = "hbr_mcp_";
const BODY = /^[A-Za-z0-9_-]{32}$/;

export const newKey = () => PREFIX + randomBytes(24).toString("base64url");
export const hashKey = (key) => createHash("sha256").update(key).digest("hex");
export const looksLikeKey = (s) => typeof s === "string" && s.startsWith(PREFIX) && BODY.test(s.slice(PREFIX.length));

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

/** The connect steps a client is sent with a new key: every app, one place. */
export function connectSteps(key, base = "https://www.hubricon.com") {
  const url = `${base}/mcp`;
  const link = `${url}/${key}`;
  return {
    url, link,
    claude: `In Claude (claude.ai or the desktop app): Settings → Connectors → Add custom connector. Name it Hubricon and paste this link: ${link}`,
    chatgpt: `In ChatGPT, add a custom connector (developer mode) and paste the same link: ${link}`,
    claudeCode: `claude mcp add --transport http hubricon ${url} --header "Authorization: Bearer ${key}"`,
    cursor: JSON.stringify({ mcpServers: { hubricon: { url, headers: { Authorization: `Bearer ${key}` } } } }, null, 2),
    vscode: JSON.stringify({ servers: { hubricon: { type: "http", url, headers: { Authorization: `Bearer ${key}` } } } }, null, 2),
    keep: "The link and the key are a password to your Record: anyone holding them can read it. Keep them to yourself. "
      + "If one is shared by mistake, reply to any Hubricon email for a new one: the old one stops working the moment the new one is issued.",
  };
}
