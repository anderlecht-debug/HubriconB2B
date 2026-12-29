/**
 * Have their files changed since? One number for all the lines a business holds, the same for the same lines
 * (lib/mcp/lists.js keeps it with a list an AI tried, lib/ai_draft.js sets it beside today's). Pure.
 *   filesMark(inputs) -> 3021977415
 */
const HELD = ["rows", "bills", "pos", "sheet", "owed", "statement"];
export function filesMark(inputs) {
  let h = 2166136261;
  // a line is known by its values in one order, whatever order it came back in; what a paper adds is worked out again each time
  for (const k of HELD) for (const r of inputs?.[k] ?? []) {
    if (r.paper || r.made) continue;
    const s = k + Object.keys(r).sort().map((x) => (r[x] == null || typeof r[x] === "object" ? "" : `${x}=${r[x]}`)).join("|");
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}
