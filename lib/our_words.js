/**
 * Is this a phrase of our own? A list their AI named "Gone quiet" is said to be the AI's where that list is named (lib/worked_out.js),
 * and the same two words in a sentence of ours must stay ours. What we say is what this program's own text holds, so it is
 * looked for there, once for each phrase, and no list of our sentences has to be kept by hand (docs/build/TOGETHER.md).
 *
 *   ourWords(phrase)   true where a sentence, a label or a list of ours has it, whatever its capitals. Where the program's
 *                      text can't be read, false: the phrase is then quoted wherever it stands
 *
 * Read on the server alone, from the files that are running.
 */
import { readdirSync, readFileSync } from "node:fs";

const FROM = ["./", "./mcp/", "../assets/"];
let text = null;
const known = new Map();
function ours() {
  if (text != null) return text;
  const all = [];
  for (const at of FROM) {
    try {
      const dir = new URL(at, import.meta.url);
      for (const f of readdirSync(dir)) if (f.endsWith(".js") && !f.includes(".test.")) all.push(readFileSync(new URL(f, dir), "utf8").replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|\s)\/\/ .*$/gm, " "));
    } catch { /* not beside the program that runs: what is there is read */ }
  }
  return (text = all.join("\n").toLowerCase().replace(/\s+/g, " "));
}
export function ourWords(phrase) {
  const k = String(phrase ?? "").toLowerCase().replace(/\s+/g, " ").trim(), had = known.get(k);
  if (had !== undefined || !k) return Boolean(had);
  const all = ours(), part = /[\p{L}\p{N}]/u;
  let is = false;
  for (let i = all.indexOf(k); i >= 0 && !is; i = all.indexOf(k, i + 1)) is = !part.test(all[i - 1] ?? " ") && !part.test(all[i + k.length] ?? " ");
  if (known.size >= 5000) known.clear();
  known.set(k, is);
  return is;
}
