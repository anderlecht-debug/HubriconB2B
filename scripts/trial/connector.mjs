/**
 * The connector's side of the trial (scripts/trial/serve.mjs): the functions the connector asks the database for, answered over the
 * invented company's own store, so an MCP client on this machine signs in with the key made in the app and talks to
 * the real lib/mcp/routes.js handleMcp. Nothing here is asked for by the product.
 *
 *   connectorDb({ db, store, id, business, now })   -> { rpc }, as Supabase's client answers one
 *
 *   assistant(link)                                 -> { start(), tools(), use(tool, args) }: an MCP client with nothing behind it,
 *        speaking the protocol over HTTP to the link the app gave. use resolves to { ok, says, images }: what the tool answered
 *
 * What it answers follows the migrations: the key by its hash (mcp_auth, with the line it writes in the log), the files
 * (mcp_hubris), a change proposed (mcp_change_propose, with its limits, its one-at-a-time and its thirty days), a
 * draft and a part asked for. Any other function is not there.
 */
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

const DAY = 86400000, KINDS = ["invoices", "bills", "statement", "stock_count", "purchase_orders", "receivables", "own"];

export function connectorDb({ db, store, id, business, now }) {
  const known = (hash) => (db.store.intake_tokens ?? []).find((t) => t.token_hash === hash && t.purpose === "mcp" && !t.revoked_at);
  const same = (a, b) => a.action === b.action && a.target.kind === b.target.kind && a.target.key === b.target.key && isDeepStrictEqual(a.args, b.args);
  const answers = {
    async mcp_auth({ p_method, p_tool }) {
      store.mcpLog.push({ client_id: id, at: now().toISOString(), method: p_method, tool: p_tool });
      return [{ client_id: id, company_name: business, status: "active", key_id: "invented" }];
    },
    async mcp_hubris() {
      const c = store.inputsOf[id] ?? {}, held = c.setup ? await store.inputs(id).catch(() => ({})) : {};   // as the database answers it: with no file in, an empty list
      const inputs = KINDS.filter((k) => c[k]).map((kind) => ({ kind, name: c[kind].name ?? null, rows: c[kind].rows, updated_at: c[kind].at ?? null }));
      if (c.setup) inputs.push({ kind: "setup", name: null, rows: c.setup, updated_at: held.setupAt ?? null });
      return structuredClone({ client_id: id, inputs, orders: [] });
    },
    async mcp_change_propose({ p_change }) {
      const at = now().toISOString(), mine = store.proposed.filter((p) => p.client_id === id), of = mine.filter((p) => same(p.change, p_change));
      const waits = of.findLast((p) => p.status === "waiting"), no = of.findLast((p) => p.status === "refused" && Date.parse(p.decided_at) > Date.parse(at) - 30 * DAY);
      if (waits) return { id: waits.id, status: "waiting", created_at: waits.created_at, already: true };
      if (no) return { refused: "said_no", decided_at: no.decided_at };
      if (mine.filter((p) => p.status === "waiting").length >= 20) return { refused: "full", cap: 20 };
      if (mine.filter((p) => Date.parse(p.created_at) > Date.parse(at) - DAY).length >= 30) return { refused: "daily_cap", cap: 30 };
      const row = { id: randomUUID(), client_id: id, change: structuredClone(p_change), status: "waiting", created_at: at };
      store.proposed.push(row);
      return { id: row.id, status: row.status, created_at: at };
    },
    async mcp_draft({ p_kind, p_draft }) {
      const row = { id: randomUUID(), client_id: id, status: "waiting", created_at: now().toISOString(), kind: p_kind, draft: structuredClone(p_draft) };
      store.draftsKept.push(row);
      return { id: row.id, status: row.status, created_at: row.created_at };
    },
    async mcp_part_ask() { return { id: randomUUID(), created_at: now().toISOString() }; },
  };
  return {
    async rpc(name, args) {
      if (!Object.hasOwn(answers, name)) return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${name}` } };
      if (!known(args.p_token_hash)) return { data: name === "mcp_auth" ? [] : null, error: null };
      return { data: await answers[name](args), error: null };
    },
  };
}

export function assistant(link) {
  let n = 0, session = null;
  const send = async (method, params, note = false) => {
    const res = await fetch(link, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18", ...(session ? { "mcp-session-id": session } : {}) }, body: JSON.stringify({ jsonrpc: "2.0", ...(note ? {} : { id: ++n }), method, params }) });
    session = res.headers.get("mcp-session-id") ?? session;
    const text = await res.text();
    if (note) return null;
    const line = text.startsWith("{") ? text : text.split("\n").findLast((l) => l.startsWith("data:"))?.slice(5) ?? "{}";
    const said = JSON.parse(line);
    if (said.error || !said.result) throw new Error(`${res.status} ${said.error?.message ?? text.slice(0, 200)}`);
    return said.result;
  };
  return {
    async start() { const r = await send("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "invented-assistant", version: "1" } }); await send("notifications/initialized", {}, true); return r; },
    async tools() { return (await send("tools/list", {})).tools; },
    async use(name, args = {}) { const r = await send("tools/call", { name, arguments: args }); return { ok: !r.isError, says: r.content?.filter((c) => c.type === "text").map((c) => c.text).join("\n") ?? "", images: r.content?.filter((c) => c.type === "image") ?? [] }; },
  };
}
