/**
 * A list the owner said no to is not put in front of them again for thirty days, whatever it is called the next time
 * (docs/build/TOGETHER.md). The database knows the same request word for word; this knows the same list, by what it is: what
 * it reads, which things are on it, how each figure is worked out, what it shows and when. Its name, the owner's words, its
 * labels and the names a figure goes by are left out, since those are what an assistant writes afresh each time.
 *
 *   whatItIs(own)                  a short mark of that. The same recipe and the tool it stands for are one list
 *   withNo(setup, own, at)         the setup with this no in it, and those older than thirty days gone
 *   noTo(setup, own, now)          the day the owner said no to this very list, or null
 *
 * A list that differs in any of it (over 30 days, not over 14; a board, not a table) is another list, and may be asked. Pure.
 */
import { createHash } from "node:crypto";
import { toolOf } from "./own.js";

export const DAYS_OF_NO = 30;
const MOST = 300, DAY = 86400000;
const mark = (x) => createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 16);
/** Words, and what only holds a tool together. `line` is the owner's own figure on a measure, not words. */
const WORDS = new Set(["name", "asked", "words", "label", "id", "item_named", "made_at", "changed_at", "proposed", "group", "versions", "ai"]);
/** Where the order says nothing: every condition holds, or any one of them does, whichever comes first. */
const ANY_ORDER = new Set(["where", "any", "filters"]);

function plain(x, calls = new Map(), key = "") {
  if (typeof x === "string") return calls.get(x) ?? x.trim().toLowerCase();
  if (Array.isArray(x)) { const xs = x.map((v) => plain(v, calls)); return ANY_ORDER.has(key) ? xs.sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1)) : xs; }
  if (!x || typeof x !== "object") return x;
  const out = Object.keys(x).sort().filter((k) => !WORDS.has(k)).map((k) => [k, plain(x[k], calls, k)]).filter(([, v]) => v != null && !(typeof v === "object" && !Object.keys(v).length));
  const o = Object.fromEntries(out);
  if ((o.op === "+" || o.op === "*") && JSON.stringify(o.b) < JSON.stringify(o.a)) [o.a, o.b] = [o.b, o.a];   // a + b is b + a
  return o;
}
/** A tool with each figure it works out set down as the sum itself wherever the figure is used, so its name counts for nothing. */
function sums(tool) {
  const calls = new Map(), blocks = [];
  for (const b of tool.blocks ?? []) {
    if (b?.block !== "calculation") blocks.push(b);
    else { const { name, block: _b, ...sum } = b; calls.set(name, `= ${mark(plain(sum, calls))}`); }
  }
  return plain({ ...tool, blocks }, calls);
}
export function whatItIs(own) {
  let tool = own?.tool ?? null;
  if (own?.recipe) try { tool = toolOf({ recipe: own.recipe, inputs: own.inputs }); } catch { /* read as the recipe it names */ }
  const { every, item, tool: _t, recipe, inputs, ...rest } = own ?? {};
  return mark({ every: every ?? "day", ...(item ? { item: item.code ?? item } : {}), ...(tool ? { tool: sums(tool) } : { recipe, inputs: plain(inputs), ...plain(rest) }) });
}

const still = (setup, now) => (Array.isArray(setup?.ai_refused) ? setup.ai_refused : []).filter((x) => x?.is && Date.parse(x.at) > Date.parse(now) - DAYS_OF_NO * DAY);
export const withNo = (setup, own, at) => ({ ...(setup ?? {}), ai_refused: [...still(setup, at), { is: whatItIs(own), at }].slice(-MOST) });
export const noTo = (setup, own, now) => { const list = still(setup, now); if (!list.length) return null; const is = whatItIs(own); return list.findLast((x) => x.is === is)?.at ?? null; };
