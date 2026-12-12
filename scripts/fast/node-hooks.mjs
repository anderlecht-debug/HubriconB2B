// The module hook for scripts/fast/node-trace.mjs: every module a traced test process loads, one line each.
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

let out = null;
export function initialize(data) { out = data.out; }
export async function load(url, context, next) {
  if (out && url.startsWith("file:")) appendFileSync(out, `read\t${fileURLToPath(url)}\n`);
  return next(url, context);
}
