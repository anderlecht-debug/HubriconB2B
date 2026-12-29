/**
 * POST /mcp (api/mcp.js): a client's own AI, signed in with their key, talking to Hubricon.
 *
 * Written against what it is handed (the environment, a database client, the clock), so
 * lib/mcp/routes.test.mjs runs every answer with fakes; api/mcp.js hands it the real ones.
 *
 *   401  no key, or a key that is unknown, revoked or expired (WWW-Authenticate: Bearer)
 *   403  the key's plan is not running (churned, declined: anything outside OPEN_STATUSES)
 *   429  more than RATE.limit requests a minute on one key, or IP_RATE.limit from one address
 *   503  the connector is not switched on: no database, or the migration is not applied
 *   413, 415, 400, 405  as lib/mcp/protocol.js says
 *
 * The key is checked by its SHA-256 inside the database (mcp_auth), which also writes one line of
 * mcp_log: the method and the tool's name, never the arguments. What the owner's assistant sends is
 * kept only where a block that writes keeps it (lib/mcp/server.js WRITES): a list proposed, a draft, or the
 * owner's words for a part, each disclosed on /privacy (#llm).
 */
import { SlidingWindow, clientIp } from "../ratelimit.js";
import { isMissingFunction } from "../token.js";
import { siteBase } from "../checkout.js";
import { CONTACT } from "../start.js";
import { hashKey, looksLikeKey, keyOf, SIGNED_IN } from "./keys.js";
import { aiPhrases, asked as askedOf, said, saidData } from "../ai_gate.js";
import { plainWords } from "../ai_words.js";
import { cleanInputs } from "../ai_read_back.js";
import { ourWords } from "../our_words.js";
import { asked, ERR, jsonResponse, preflight, readBody, respond, rpcError, ToolError, versionOf } from "./protocol.js";
import { hubriconServer } from "./server.js";

/** No block takes a file since 2026-12-12: a query, a list, a draft or the owner's words fit well inside this. */
export const MAX_BODY = 256_000;
export const RATE = { limit: 120, windowMs: 60_000 };
/** Per address, across keys: room for an office of AI apps, none for a script rotating made-up keys. */
export const IP_RATE = { limit: 300, windowMs: 60_000 };
/** The plan states a key keeps working in: a client before go-live, live, or with a card that failed. */
export const OPEN_STATUSES = new Set(["pending", "active", "past_due"]);

// Per function instance, like every limit here (lib/ratelimit.js): enough to stop a script, no more.
const keyWindow = new SlidingWindow({ limit: RATE.limit, windowMs: RATE.windowMs });
const ipWindow = new SlidingWindow({ limit: IP_RATE.limit, windowMs: IP_RATE.windowMs });

const HOW = "Add https://www.hubricon.com/mcp to your AI app as a connector and press Allow on the Hubricon page that opens. A key you already have goes on working, sent as \"Authorization: Bearer hbr_mcp_…\".";

/** A header value is bytes: the description goes in plain ASCII, the full sentence in the body. */
const ascii = (s) => s.replace(/…/g, "...").replace(/[“”]/g, "'").replace(/"/g, "'").replace(/[^ -~]/g, "");

/** resource_metadata is where an app finds out how to sign in (lib/connect.js). With no key sent there is no error to name (RFC 6750, 3.1). */
function unauthorized(env, id, message, error = "invalid_token") {
  return jsonResponse(rpcError(id, -32001, message), 401, {
    "WWW-Authenticate": `Bearer realm="Hubricon", ${error ? `error="${error}", error_description="${ascii(message).slice(0, 200)}", ` : ""}resource_metadata="${siteBase(env)}/.well-known/oauth-protected-resource/mcp"`,
  });
}

const firstId = (body) => {
  const m = Array.isArray(body) ? body.find((x) => x && "id" in x) : body;
  return m && (typeof m.id === "string" || typeof m.id === "number") ? m.id : null;
};

/** Never the arguments: a tool's input can be a whole bank statement. */
const defaultOnError = (err, where) => console.error(`mcp: ${where}: ${err?.message ?? err}`);

export async function handleMcp(request, { env = {}, makeDb, now = () => new Date(), limiter = keyWindow, ipLimiter = ipWindow, built = null, more = [], onError = defaultOnError } = {}) {
  const early = preflight(request);
  if (early) return early;

  // Before any body is read or the database is asked: a request without a well-formed key is
  // refused, and each address and each key has a limit. A made-up key in the right shape still
  // costs a read and one lookup, so the address limit is what stops a script rotating them.
  const { key, how } = keyOf(request);
  if (!key) return unauthorized(env, null, `Not signed in. ${HOW}`, null);
  // what an app was given by signing in is never taken from an address, where logs and histories keep it
  if (!looksLikeKey(key) || (how === "link" && key.startsWith(SIGNED_IN))) return unauthorized(env, null, `That is not a Hubricon key. ${HOW}`);
  const keyHash = hashKey(key);

  const t = now().getTime();
  for (const [win, k, who] of [[ipLimiter, `ip:${clientIp(request.headers)}`, "from this address"], [limiter, keyHash, "on this key"]]) {
    const hit = win.hit(k, t);
    if (!hit.ok) {
      return jsonResponse(rpcError(null, -32002, `Too many requests ${who}. Try again in a minute.`), 429, { "Retry-After": String(Math.ceil(hit.retryAfterMs / 1000)) });
    }
  }

  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY || !makeDb) {
    return jsonResponse(rpcError(null, -32003, `The connector is not switched on yet. Write to ${CONTACT}.`), 503);
  }

  const { body, refused } = await readBody(request, MAX_BODY);
  if (refused) return refused;
  const id = firstId(body);

  const db = makeDb();
  const { method, tool } = asked(body);
  let auth;
  try {
    auth = await db.rpc("mcp_auth", { p_token_hash: keyHash, p_method: method, p_tool: tool });
  } catch (err) {
    onError(err, "mcp_auth");
    return jsonResponse(rpcError(id, ERR.INTERNAL, "Hubricon could not check the key just now. Try again in a minute."), 503);
  }
  if (isMissingFunction(auth.error)) {
    return jsonResponse(rpcError(id, -32003, `The connector is not switched on yet. Write to ${CONTACT}.`), 503);
  }
  if (auth.error) {
    onError(auth.error, "mcp_auth");
    return jsonResponse(rpcError(id, ERR.INTERNAL, "Hubricon could not check the key just now. Try again in a minute."), 503);
  }
  const client = Array.isArray(auth.data) ? auth.data[0] : auth.data;
  if (!client?.client_id) return unauthorized(env, id, `This key is not active: it was replaced, revoked or has expired. ${HOW}`);
  if (!OPEN_STATUSES.has(client.status)) {
    return jsonResponse(rpcError(id, -32004, `The plan for ${client.company_name ?? "this business"} is not running, so the connector is off. What Hubris built is yours: write to ${CONTACT}.`), 403);
  }

  const { version, refused: badVersion } = versionOf(request, body);
  if (badVersion) return badVersion;

  let hubrisOnce = null;
  const ctx = {
    version,
    client,
    now,
    // the owner's files, as Hubris holds them (lib/mcp/data.js hubrisOf)
    hubris: () => (hubrisOnce ??= call("mcp_hubris")),
    // a word only an assistant wrote is quoted in every answer, so none reads its own words back as the owner's (lib/ai_gate.js)
    say: async (text, tool, args) => {
      // the code of software they write, and what running it said, must reach them exactly as it is kept: they change it by its exact text
      if (tool === "build_guide" || tool.startsWith("software_")) return text;
      const byKind = cleanInputs(Object.fromEntries(((await hubrisOnce?.catch(() => null))?.inputs ?? []).map((x) => [x.kind, x]))), rows = Object.fromEntries(Object.entries(byKind).map(([k, x]) => [{ invoices: "rows", purchase_orders: "pos", stock_count: "sheet" }[k] ?? k, x.rows]));
      const words = aiPhrases([...askedOf(tool, plainWords(args)), ["inputs", rows]], { ours: ourWords });
      return typeof text === "string" ? said(text, words, { straight: true }) : saidData(text, words);
    },
    // the stores, inside Hubricon only. Since 2026-12-22 there is none for the owner's lists: a list waits for their yes
    // like any other change (lib/mcp/lists.js), so mcp_own_swap and mcp_own_save are asked by nothing.
    // A draft for the owner and the owner's words for a part no block covers (20261212000002_connector_parts.sql)
    saveDraft: (kind, draft) => call("mcp_draft", { p_kind: kind, p_draft: draft }),
    // a change to the owner's map, or a list to take out, waiting for the owner's yes (20261221000002_connector_proposals.sql)
    saveProposal: (change) => call("mcp_change_propose", { p_change: change }),
    // the software the owner's Claude writes (lib/mcp/software.js): null until it is switched on, and then no tool of it is offered
    built: built?.store ?? null,
    site: siteBase(env),
    askForPart: (words, tried) => call("mcp_part_ask", { p_words: words, p_tried: tried ?? null }),
  };
  /** One database function for this key; a function the database does not have yet is said plainly. */
  async function call(name, extra = {}) {
    const { data, error } = await db.rpc(name, { p_token_hash: keyHash, ...extra });
    if (isMissingFunction(error)) throw new ToolError(`This part of Hubricon's connector is not switched on yet. Write to ${CONTACT}.`);
    if (error) throw new Error(`${name}: ${error.message}`);
    return data;
  }
  return respond(hubriconServer({ onError, software: Boolean(ctx.built), more }), body, ctx);
}
