#!/usr/bin/env node
/**
 * The connector from the command line, asked the way the owner's Claude asks it, for trying what it says and what it builds.
 *
 *   node scripts/trial/serve.mjs --port 4267 --mcp-key       prints the app's address, then a connector link
 *   node scripts/trial/mcp.mjs <link>                        lists the tools (--full: with what each takes)
 *   node scripts/trial/mcp.mjs <link> <tool> [args.json]     calls one, with its arguments from a file, or "-" for what is typed in
 *   node scripts/trial/mcp.mjs <link> software_write args.json --files <folder>
 *                                                            the same, with that folder's files put in as files, so none is escaped by hand
 *
 * It ends with 1 when the tool refused. It asks no model and spends nothing.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { FILES } from "../../lib/built/manifest.js";
import { assistant } from "./connector.mjs";

const args = process.argv.slice(2), at = args.indexOf("--files"), folder = at < 0 ? null : args.splice(at, 2)[1], full = args.includes("--full"), [link, tool, from] = args.filter((a) => a !== "--full");
if (!/^http:\/\/127\.0\.0\.1:\d+\/mcp\//.test(link ?? "")) { console.error("Give it the link serve.mjs --mcp-key printed: http://127.0.0.1:<port>/mcp/<key>"); process.exit(2); }
const ai = assistant(link);
const started = await ai.start();
if (!tool) {
  console.log(started.instructions, "\n");
  for (const t of await ai.tools()) console.log(`${t.name}: ${t.description}${full ? `\n  ${JSON.stringify(t.inputSchema)}` : ""}`);
} else {
  const given = from ? JSON.parse(readFileSync(from === "-" ? 0 : from, "utf8")) : {};
  if (folder) given.files = Object.fromEntries(FILES.filter((f) => existsSync(path.join(folder, f))).map((f) => [f, readFileSync(path.join(folder, f), "utf8")]));
  const r = await ai.use(tool, given);
  console.log(r.says);
  if (!r.ok) process.exitCode = 1;
}
