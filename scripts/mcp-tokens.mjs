#!/usr/bin/env node
/**
 * What the MCP connector costs an owner's AI in tokens, measured in-process on Henderson Supply's made-up files
 * (lib/mcp/fixtures.mjs), with no network: the connector's server description (tools/list and the instructions) and
 * the answers to a fixed set of calls that mirror the live test of 2026-12-12 (one owner request, seven tool calls,
 * 100,084 input tokens on the Anthropic API's MCP connector).
 *
 *   node scripts/mcp-tokens.mjs          the table
 *   node scripts/mcp-tokens.mjs --json   the same as JSON
 *
 * Tokens are approximate: characters / 4, the usual rule of thumb for English and JSON [inference]; a real tokenizer
 * gives somewhat different counts, the same way before and after. What is counted for an answer is what an assistant
 * reads: the text of every content block. structuredContent (sent from protocol 2025-06-18) is counted separately,
 * because whether an assistant also puts it in front of the model is up to the assistant.
 *
 * The session line is a model of one owner question [inference]: every turn resends tools/list and the
 * instructions, and every answer before it; turns = calls + 1 (the last turn writes the reply). Measured once
 * against the live test: see docs/history/PROGRESS.md.
 */
import { pathToFileURL } from "node:url";
import { handleMcp } from "../lib/mcp/routes.js";
import { SlidingWindow } from "../lib/ratelimit.js";
import { ENV, KEY_A, fakeDb } from "../lib/mcp/fixtures.mjs";

const VERSION = "2025-06-18";
const NOW = () => new Date("2026-11-30T18:00:00Z");

/** The calls of the live test, in its order; the two that tried and proposed a list went with them on 2026-12-29. */
export const CALLS = [
  ["describe", {}],
  ["query", { table: "items", where: [{ field: "item", op: "contains", value: "fryer" }] }],
  ["query", { table: "invoice_lines", where: [{ field: "item", op: "contains", value: "fryer oil" }], group_by: ["account"], measures: [{ op: "max", field: "date" }] }],
  ["query", { table: "accounts", where: [{ field: "account", op: "=", value: "Blue Door Catering" }] }],
  ["readings", { which: ["gaps"] }],
  ["ask_for_a_part", { words: "Text me the moment a fryer oil account goes two weeks without ordering", tried: "query gives who hasn't ordered; nothing sends a text" }],
];

export const tokens = (s) => Math.ceil(String(s ?? "").length / 4);

/** Runs the connector in-process and returns every figure the table prints. */
export async function measure() {
  const db = fakeDb();
  let id = 0;
  const rpc = async (method, params) => {
    const res = await handleMcp(new Request("https://www.hubricon.com/api/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": VERSION, authorization: `Bearer ${KEY_A}` },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, ...(params ? { params } : {}) }),
    }), { env: ENV, makeDb: () => db, now: NOW, limiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }),
      ipLimiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }), onError: (err) => { throw err; } });
    const json = await res.json();
    if (json.error) throw new Error(`${method}: ${json.error.message}`);
    return json.result;
  };
  const init = await rpc("initialize", { protocolVersion: VERSION, capabilities: {}, clientInfo: { name: "mcp-tokens", version: "1" } });
  const list = await rpc("tools/list");
  const calls = [];
  for (const [name, args] of CALLS) {
    const r = await rpc("tools/call", { name, arguments: args });
    if (r.isError) throw new Error(`${name} failed: ${r.content[0].text}`);
    const text = r.content.map((c) => c.text ?? "").join("\n");
    calls.push({ call: `${name} ${JSON.stringify(args).slice(0, 60)}`, name, blocks: r.content.length, text: tokens(text), structured: r.structuredContent ? tokens(JSON.stringify(r.structuredContent)) : 0 });
  }
  const toolsList = tokens(JSON.stringify(list.tools));
  const instructions = tokens(init.instructions);
  const answers = calls.reduce((s, c) => s + c.text, 0);
  // the session model: turn k (0..n) resends the server description and every answer before it
  let session = 0, before = 0;
  for (let k = 0; k <= calls.length; k++) { session += toolsList + instructions + before; before += calls[k]?.text ?? 0; }
  return { method: "characters / 4", version: VERSION, tools_list: toolsList, instructions, calls, answers, total: toolsList + instructions + answers, session };
}

function print(m) {
  const n = (x) => x.toLocaleString("en-US").padStart(7);
  const out = [
    `Approximate tokens (${m.method}), protocol ${m.version}, Henderson Supply's made-up files`,
    "",
    `${n(m.tools_list)}  tools/list`,
    `${n(m.instructions)}  the server instructions`,
    ...m.calls.map((c) => `${n(c.text)}  ${c.call}${c.blocks > 1 ? ` (${c.blocks} text blocks)` : ""}${c.structured ? `  [+${c.structured.toLocaleString("en-US")} structuredContent]` : ""}`),
    "",
    `${n(m.answers)}  the seven answers`,
    `${n(m.total)}  total: tools/list + instructions + answers, each once`,
    `${n(m.session)}  one question as a session (every turn resends tools/list, instructions and every answer before it; ${m.calls.length + 1} turns) [inference]`,
  ];
  console.log(out.join("\n"));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const m = await measure();
  if (process.argv.includes("--json")) console.log(JSON.stringify(m, null, 2));
  else print(m);
}
