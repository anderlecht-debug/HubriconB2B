/**
 * The Model Context Protocol over HTTP, as a stateless server: each POST carries JSON-RPC 2.0 and
 * is answered with one JSON body (the Streamable HTTP transport's plain-JSON answer, which the
 * specification allows in place of an event stream). No session is kept between requests, so it
 * runs on a serverless function with nothing to remember.
 *
 *   POST                one message or a batch -> 200 JSON, or 202 when nothing needs an answer
 *   GET                 405: no stream from server to client is offered
 *   DELETE              405: there is no session to end
 *   OPTIONS             204, for a browser-based client's preflight
 *
 * What a server is: { info, instructions(ctx), tools, prompts, resources }.
 *   tool      { name, title, description, inputSchema, annotations, run(args, ctx) -> { text, data } }
 *             `run` throws a ToolError for something the AI can fix or should say to the owner;
 *             anything else is reported without its detail and the server's `onError` hears it.
 *   prompt    { name, title, description, arguments: [{ name, description, required }], messages(args, ctx) -> text }
 *   resource  { uri, name, title, description, mimeType, text(ctx) }
 *
 * Nothing here knows about Hubricon: lib/mcp/server.js describes the server, lib/mcp/routes.js
 * signs the request in. The tests are lib/mcp/protocol.test.mjs.
 */
import { inQuotes } from "../ai_words.js";
import { validate } from "./schema.js";

/** Newest first. A client asking for one of these gets it; any other gets the newest. */
export const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
/** The version a request without the MCP-Protocol-Version header is read as (the specification's rule). */
export const ASSUMED = "2025-03-26";
/** From this version a tool's structured answer also travels as structuredContent (the text is the whole answer either
 *  way), and a tool's title as its own field rather than in its annotations. */
const STRUCTURED_FROM = "2025-06-18";

export const ERR = { PARSE: -32700, INVALID_REQUEST: -32600, METHOD: -32601, PARAMS: -32602, INTERNAL: -32603 };

/** A tool's answer the AI should see as a failure it can act on (a file it should read with another tool, an unknown call). */
export class ToolError extends Error {}

export const negotiate = (requested) => (VERSIONS.includes(requested) ? requested : VERSIONS[0]);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id, Last-Event-ID",
  "Access-Control-Expose-Headers": "WWW-Authenticate, Mcp-Session-Id",
};

export function jsonResponse(body, status = 200, extra = {}) {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: {
      ...(body === null ? {} : { "Content-Type": "application/json; charset=utf-8" }),
      "Cache-Control": "no-store",
      ...CORS,
      ...extra,
    },
  });
}

export const rpcError = (id, code, message, data) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message, ...(data === undefined ? {} : { data }) } });
const rpcResult = (id, result) => ({ jsonrpc: "2.0", id, result });

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const validId = (id) => typeof id === "string" || (typeof id === "number" && Number.isFinite(id));
const before = (a, b) => VERSIONS.indexOf(a) > VERSIONS.indexOf(b);

/** What a message is: a request (answered), a notification (not answered), a client's answer (ignored), or broken. */
export function kindOfMessage(m) {
  if (!isObject(m) || m.jsonrpc !== "2.0") return "invalid";
  if (typeof m.method === "string") {
    if (!("id" in m)) return "notification";
    return validId(m.id) ? "request" : "invalid";
  }
  if ("id" in m && ("result" in m || "error" in m)) return "response";
  return "invalid";
}

/** Arguments sent under the other obvious name (a tool's `also`: { sent: "ours" }), put under ours. Ours wins, and nothing else is guessed at. */
const calledWell = (tool, args) => {
  if (!tool.also || !args || typeof args !== "object" || Array.isArray(args)) return args;
  const out = {};
  for (const [k, v] of Object.entries(args)) { const ours = Object.hasOwn(tool.also, k) ? tool.also[k] : k; if (ours === k || !(Object.hasOwn(args, ours) || Object.hasOwn(out, ours))) out[ours] = v; else out[k] = v; }
  return out;
};
/** A tool as tools/list shows it. Its title travels once: as `title` from 2025-06-18, which added it, and in its
 *  annotations before (every tool card is resent to the assistant on each turn, so a second copy costs every time). */
function toolCard(t, version) {
  const top = !before(version, STRUCTURED_FROM);
  return {
    name: t.name,
    ...(t.title && top ? { title: t.title } : {}),
    description: t.description,
    inputSchema: t.inputSchema,
    ...(t.meta ? { _meta: t.meta } : {}),
    ...(t.annotations ? { annotations: { ...(t.title && !top ? { title: t.title } : {}), ...t.annotations } } : {}),
  };
}

/** A tool's pictures go after its words, each under a line that says what it is of: image content, as every version of the protocol has it.
 *  A tool's { text, data } as an MCP result for the version in use: one copy of the answer. The text is the whole
 *  answer, every row and figure the data holds, each row citing its file lines, so an assistant that reads only text
 *  (Google's Gemini Connected Apps: "structuredContent is not yet supported",
 *  developers.google.com/connected-apps/mcp/server-optimization, read 2026-12-12) misses nothing; a tool's `run` owes
 *  that, and lib/mcp/text.test.mjs holds every block to it. From 2025-06-18 the data also travels as structuredContent,
 *  for assistants that read it. The specification says a tool returning structured content SHOULD also return the
 *  serialized JSON in a text block; Hubricon departs from that SHOULD on purpose (2026-12-12): the readable text already
 *  carries the same rows and figures, and the JSON copy doubled every answer's tokens on the owner's own plan
 *  (scripts/mcp-tokens.mjs; the founder: "We need to save compute. Especially for clients."). */
export function toolResult({ text, data, pictures = [] }, version, isError = false) {
  const out = { content: [{ type: "text", text }, ...pictures.flatMap((p) => [{ type: "text", text: p.says }, { type: "image", data: p.data, mimeType: p.type }])], ...(isError ? { isError: true } : {}) };
  if (data && isObject(data) && !before(version, STRUCTURED_FROM)) out.structuredContent = inQuotes(data);   // what their AI put in a field says so in the data too
  return out;
}

/**
 * One request, answered. `ctx` carries what the server's functions may need (the client signed
 * in, the protocol version, the clock) and `server.onError(err, where)` hears what is not shown.
 */
export async function answer(server, msg, ctx) {
  const { id, method } = msg;
  const params = isObject(msg.params) ? msg.params : {};
  const fail = (code, message, data) => rpcError(id, code, message, data);

  switch (method) {
    case "initialize": {
      const version = negotiate(params.protocolVersion);
      return rpcResult(id, {
        protocolVersion: version,
        // prompts only when the server offers one: Hubricon's connector offers none since 2026-12-12
        capabilities: {
          tools: { listChanged: false },
          ...(server.prompts?.length ? { prompts: { listChanged: false } } : {}),
          resources: { listChanged: false, subscribe: false },
        },
        serverInfo: server.info,
        instructions: await server.instructions(ctx),
      });
    }
    case "ping":
      return rpcResult(id, {});
    case "tools/list":
      return rpcResult(id, { tools: server.tools.map((t) => toolCard(t, ctx.version)) });
    case "tools/call": {
      const tool = server.tools.find((t) => t.name === params.name);
      if (!tool) {
        return fail(ERR.PARAMS, `Unknown tool: ${JSON.stringify(params.name)}. The tools are ${server.tools.map((t) => t.name).join(", ")}.`);
      }
      const args = calledWell(tool, params.arguments === undefined ? {} : params.arguments), said = async (text) => (ctx.say ? ctx.say(text, tool.name, args) : text);
      const problems = validate(tool.inputSchema, args);
      if (problems.length) {
        return rpcResult(id, toolResult({ text: `${tool.name} was not run. Fix these and call it again:\n${problems.map((p) => `- ${p}`).join("\n")}` }, ctx.version, true));
      }
      try {
        const r = await tool.run(args, ctx);
        return rpcResult(id, toolResult({ ...r, text: await said(ctx.waits ? `${r.text}\n\n${ctx.waits}` : r.text), ...(r.data ? { data: await said(r.data) } : {}) }, ctx.version));
      } catch (err) {
        if (err instanceof ToolError) return rpcResult(id, toolResult({ text: await said(err.message) }, ctx.version, true));
        server.onError?.(err, `tools/call ${tool.name}`);
        return rpcResult(id, toolResult({ text: server.failedText ?? "The tool could not answer just now. Nothing was changed. Try again in a minute." }, ctx.version, true));
      }
    }
    case "prompts/list":
      return rpcResult(id, {
        prompts: (server.prompts ?? []).map((p) => ({ name: p.name, ...(p.title ? { title: p.title } : {}), description: p.description, arguments: p.arguments ?? [] })),
      });
    case "prompts/get": {
      const prompt = (server.prompts ?? []).find((p) => p.name === params.name);
      if (!prompt) return fail(ERR.PARAMS, `Unknown prompt: ${JSON.stringify(params.name)}`);
      const args = isObject(params.arguments) ? params.arguments : {};
      const missing = (prompt.arguments ?? []).filter((a) => a.required && !String(args[a.name] ?? "").trim()).map((a) => a.name);
      if (missing.length) return fail(ERR.PARAMS, `Missing: ${missing.join(", ")}`);
      return rpcResult(id, {
        description: prompt.description,
        messages: [{ role: "user", content: { type: "text", text: await prompt.messages(args, ctx) } }],
      });
    }
    case "resources/list":
      return rpcResult(id, {
        resources: server.resources.map((r) => ({ uri: r.uri, name: r.name, ...(r.title ? { title: r.title } : {}), description: r.description, mimeType: r.mimeType })),
      });
    case "resources/templates/list":
      return rpcResult(id, { resourceTemplates: [] });
    case "resources/read": {
      const r = server.resources.find((x) => x.uri === params.uri);
      if (!r) return fail(-32002, `Resource not found: ${JSON.stringify(params.uri)}`, { uri: params.uri });
      return rpcResult(id, { contents: [{ uri: r.uri, mimeType: r.mimeType, text: await r.text(ctx) }] });
    }
    default:
      return fail(ERR.METHOD, `Method not found: ${method}`);
  }
}

/** One message of a POST: its answer, or null when it needs none. */
async function one(server, msg, ctx) {
  const kind = kindOfMessage(msg);
  if (kind === "invalid") return rpcError(isObject(msg) && validId(msg.id) ? msg.id : null, ERR.INVALID_REQUEST, "Not a JSON-RPC 2.0 message");
  if (kind !== "request") return null;
  try {
    return await answer(server, msg, ctx);
  } catch (err) {
    server.onError?.(err, msg.method);
    return rpcError(msg.id, ERR.INTERNAL, "Internal error");
  }
}

/** The method and tool names a body asks for, read before anyone is signed in (for the log, never for a decision). */
export function asked(body) {
  const list = Array.isArray(body) ? body : [body];
  const first = list.find((m) => isObject(m) && typeof m.method === "string" && "id" in m) ?? list.find((m) => isObject(m) && typeof m.method === "string");
  if (!first) return { method: null, tool: null };
  return { method: first.method, tool: first.method === "tools/call" && isObject(first.params) && typeof first.params.name === "string" ? first.params.name : null };
}

const mb = (bytes) => (bytes / 1e6).toLocaleString("en-US", { maximumFractionDigits: 1 });

/** Reads a POST's body: { body } or { refused: Response }. */
export async function readBody(request, maxBytes) {
  if (Number(request.headers.get("content-length") || 0) > maxBytes) {
    return { refused: jsonResponse(rpcError(null, ERR.INVALID_REQUEST, `The request is over ${mb(maxBytes)} MB. Send less in one request.`), 413) };
  }
  const type = request.headers.get("content-type") || "";
  if (!/application\/json/i.test(type)) {
    return { refused: jsonResponse(rpcError(null, ERR.INVALID_REQUEST, "Send JSON-RPC as application/json."), 415) };
  }
  const text = await request.text();
  if (text.length > maxBytes) {
    return { refused: jsonResponse(rpcError(null, ERR.INVALID_REQUEST, `The request is over ${mb(maxBytes)} MB. Send less in one request.`), 413) };
  }
  try {
    return { body: JSON.parse(text) };
  } catch {
    return { refused: jsonResponse(rpcError(null, ERR.PARSE, "Parse error: the body is not JSON."), 400) };
  }
}

/** The version a request after initialize says it speaks, or a Response refusing it. */
export function versionOf(request, body) {
  const isInit = (Array.isArray(body) ? body : [body]).some((m) => isObject(m) && m.method === "initialize");
  const header = request.headers.get("mcp-protocol-version");
  if (!header) {
    const init = (Array.isArray(body) ? body : [body]).find((m) => isObject(m) && m.method === "initialize");
    return { version: init ? negotiate(init.params?.protocolVersion) : ASSUMED };
  }
  if (!VERSIONS.includes(header) && !isInit) {
    return { refused: jsonResponse(rpcError(null, ERR.INVALID_REQUEST, `Unsupported MCP-Protocol-Version ${header}. Supported: ${VERSIONS.join(", ")}.`), 400) };
  }
  return { version: VERSIONS.includes(header) ? header : VERSIONS[0] };
}

/** A POST whose body is read and whose sender is signed in: every message answered. */
export async function respond(server, body, ctx) {
  if (Array.isArray(body)) {
    if (!body.length) return jsonResponse(rpcError(null, ERR.INVALID_REQUEST, "An empty batch"), 400);
    const out = (await Promise.all(body.map((m) => one(server, m, ctx)))).filter(Boolean);
    return out.length ? jsonResponse(out) : jsonResponse(null, 202);
  }
  const out = await one(server, body, ctx);
  if (!out) return jsonResponse(null, 202);
  const status = out.error && out.error.code === ERR.INVALID_REQUEST ? 400 : 200;
  return jsonResponse(out, status);
}

/** The answers that need no server and no sign-in. */
export function preflight(request) {
  if (request.method === "OPTIONS") return jsonResponse(null, 204, { "Access-Control-Max-Age": "86400" });
  if (request.method === "GET" || request.method === "DELETE") {
    return jsonResponse(rpcError(null, ERR.INVALID_REQUEST, "This server answers POST only: no event stream and no session."), 405, { Allow: "POST, OPTIONS" });
  }
  if (request.method !== "POST") return jsonResponse(rpcError(null, ERR.INVALID_REQUEST, "Method not allowed"), 405, { Allow: "POST, OPTIONS" });
  return null;
}
