/**
 * The owner's own LLM, from the owner app's side (docs/build/SIGN_IN.md, "Their LLM signs in"). It connects by signing in at one address, /mcp, with
 * nothing made or copied here (lib/connect.js, the panel in lib/owner_page.js mcpDialog). What is left here is turning everything off, and a key made
 * by hand for an app that sends one in a header, which no screen offers since 2026-12-29.
 *
 *   mcpAnswer({ db, store, clientId, body, env, now, makeKey })  -> { status, body }
 *     body.do "off": every LLM turned off, however it was connected (mcp_revoke_keys)
 *     body.do "key": a new key, replacing one made by hand before (mcp_issue_key); an LLM that signed in stays connected
 *
 * A key is stored only as its SHA-256 (supabase/migrations/20261130000001_mcp_connector.sql) and reaches only its own client's data. Nothing an
 * assistant sends through it sends to a buyer or a supplier, charges, or changes the owner's books (lib/mcp/server.js WRITES).
 */
import { connectSteps, hashKey, newKey } from "./mcp/keys.js";
import { siteBase } from "./checkout.js";
import { isMissingFunction } from "./token.js";

// the panel's two phrases: kept in a file with no server code, because the page shows them in a browser
export { LABEL, UNDER } from "./owner_mcp_words.js";
const said = (status, body) => ({ status, body });

export async function mcpAnswer({ db, store = null, clientId, body = {}, env = {}, now = new Date(), makeKey = newKey }) {
  const at = now.toISOString();
  if (body.do === "key") {
    const key = makeKey();
    const { error } = await db.rpc("mcp_issue_key", { p_client_id: clientId, p_token_hash: hashKey(key), p_label: "owner app" });
    if (isMissingFunction(error)) return said(503, { say: "Asking from your own assistant isn't switched on here yet. We'll tell you when it is." });
    if (error) throw new Error(`mcp_issue_key: ${error.message}`);
    await store?.log({ client_id: clientId, at, trigger: "owner", what: "mcp_key", detail: {} });
    const steps = connectSteps(key, siteBase(env));
    return said(200, { mcp: { code: steps.code, link: steps.link, url: steps.url, said: "Your key is made. It shows here once. Making another turns this one off." } });
  }
  if (body.do === "off") {
    const { data, error } = await db.rpc("mcp_revoke_keys", { p_client_id: clientId });
    if (isMissingFunction(error)) return said(503, { say: "Asking from your own assistant isn't switched on here yet. We'll tell you when it is." });
    if (error) throw new Error(`mcp_revoke_keys: ${error.message}`);
    await store?.log({ client_id: clientId, at, trigger: "owner", what: "mcp_off", detail: { keys: Number(data ?? 0) } });
    return said(200, { mcp: { said: Number(data ?? 0) ? "Turned off. No LLM can read your business until you connect one again." : "Nothing was connected." } });
  }
  return said(400, { say: "Not here." });
}
