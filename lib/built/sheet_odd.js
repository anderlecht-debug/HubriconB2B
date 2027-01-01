/**
 * The values of a sheet that don't belong with the rest of their column (docs/build/BUILDER.md, section 9). Under "Lives at" stand drawers and benches, and
 * once "lost??". Read like the others it is one more place, and what the owner said in it goes unsaid from there on. What gives one away is that it differs
 * from its own column: a question mark where nobody else asks, capitals where the others have none, words among numbers and days, a sentence among names
 * that come again and again. What a word means only adds to that.
 *
 *   oddIn(table, marks, steps)   [{ line, i, heading, words, why }] in the order of the lines. steps: by column, the choices of what that column fills,
 *                         folded: one of those is never odd, however seldom it stands there. i and heading: the column, null where it is the whole line that is
 *                         crossed out or colored
 * Pure.
 */
import { dayIn, fold } from "../ontology.js";
import { NOTHING } from "../own_sheet.js";
import { dayAfter, halfDay, letterOf, unitOf } from "./sheet_parts.js";

const oneLine = (c) => String(c ?? "").replace(/\s+/g, " ").trim(), wordsIn = (s) => s.split(/\s+/).filter((w) => /\p{L}/u.test(w)).length;
const FIGURE = /^[-$(+]*\d[\d,./:\s-]*%?\)?$/, SHOUT = /(?<![\p{L}\d-])\p{Lu}{3,}(?![\p{L}\d-])/gu, STATE = /\b(?:lost|missing|loan(?:ed)?|lent|borrowed|hold|held|dead|broken?|scrap(?:ped)?|stolen|gone|wrong|bad|void|cancell?ed|worn|damaged|quarantined?|recalled|retired|do(?:es)? ?n[o']t|not|never|ask|check with|who|unsure|maybe|don'?t know)\b/i;
/** What a value is, whatever it says. A day with "done" before it is still a day. */
const sortOf = (v) => (dayIn(v, null) || dayAfter(v) || halfDay(v, { years: ["2024"] }) ? "day" : FIGURE.test(v) || letterOf(v) || unitOf(v) ? "figure" : /\d/.test(v) && wordsIn(v) < 2 ? "code" : "words");
/** An item's code that has no figure in it ("FLT-MEDIA"), in a column of codes: capitals joined by a dash is how a code is written, never words. */
const CODED = /^[\p{Lu}\d]+(?:[-\/._][\p{Lu}\d]+)+$/u;
const YES = /^(?:y|yes|n|no|x|\u2713|\u2714|true|false)$/i, plural = { day: "days", figure: "numbers", code: "codes" };

export function oddIn(t, marks = {}, steps = new Map()) {
  const body = t.body, out = [], width = Math.max(0, t.heads.length, ...body.map((r) => r.cells.length)), put = (r, i, words, why) => out.push({ line: r.line, i, heading: t.heads[i] || null, words, why });
  const keys = new Map(body.map((r) => [fold(oneLine(r.cells.find(Boolean))), r.line]));
  for (let i = 0; i < width; i += 1) {
    if (t.place && Object.values(t.place).includes(i)) continue;
    const all = body.map((r) => ({ r, v: oneLine(r.cells[i]) })).filter((x) => x.v && !NOTHING.test(x.v)); if (!all.length) continue;
    // a remark beside one line or two, in a column nobody headed
    if (!t.heads[i] && !t.bare) { if (body.length > 2 && all.length * 3 <= body.length) for (const x of all) put(x.r, i, x.v, "stands beside the line, under no heading"); continue; }
    if (all.length < 4) { for (const x of all) if (/\?/.test(x.v)) put(x.r, i, x.v, "has a question mark"); continue; }
    const seen = new Map(), sorts = new Map(), asks = all.filter((x) => /\?|!!/.test(x.v)).length, louds = all.filter((x) => x.v.match(SHOUT)).length, states = all.filter((x) => STATE.test(x.v)).length;
    for (const x of all) { x.k = fold(x.v); x.sort = sortOf(x.v); seen.set(x.k, (seen.get(x.k) ?? 0) + 1); sorts.set(x.sort, (sorts.get(x.sort) ?? 0) + 1); }
    if ((sorts.get("code") ?? 0) * 2 > all.length) for (const x of all) if (x.sort === "words" && CODED.test(x.v)) { x.sort = "code"; sorts.set("words", sorts.get("words") - 1); sorts.set("code", sorts.get("code") + 1); }
    const [main, many] = [...sorts].sort((a, b) => b[1] - a[1])[0], rare = (n) => n <= Math.max(1, all.length * 0.12), again = all.filter((x) => seen.get(x.k) > 1), listed = again.length * 2 > all.length, most = Math.max(0, ...again.map((x) => wordsIn(x.v))), longest = Math.max(0, ...again.map((x) => x.v.length)), marked = again.some((x) => /[,;"()]/.test(x.v)), few = all.length * 10 < body.length * 7, sure = again.length * 5 >= all.length * 4, ticks = all.filter((x) => YES.test(x.v)).length;
    for (const x of all) {
      if (steps.get(i)?.has(x.k)) continue;
      const { v } = x, alone = seen.get(x.k) === 1, loud = v.match(SHOUT) ?? [], by = [];
      if (/\?|!!/.test(v) && rare(asks)) by.push([3, /\?/.test(v) ? "has a question mark" : "is marked"]);
      if (x.sort !== main && rare(all.length - many)) { if (main !== "words" && x.sort === "words") by.push([3, `is words where the others are ${plural[main]}`]); else if (main === "words" && x.sort === "figure") by.push([3, "is a number where the others are words"]); else if (main === "words" && x.sort === "day") by.push([3, "is a day where the others are words"]); }
      if (ticks > 3 && !YES.test(v) && rare(all.length - ticks)) by.push([3, "is neither a yes nor a no"]);
      if (loud.length && rare(louds)) by.push([loud.join("").length < 4 ? 0.5 : loud.join(" ").length === v.length && loud.length < 2 ? 1 : 2, "is in capitals where the others aren't"]);
      if (STATE.test(v) && rare(states)) { const name = new RegExp(`^(?:\\p{Lu}[\\p{L}'&.]*\\s*){2,}$`, "u").test(v); by.push([name ? 0 : few || listed || main !== "words" ? 2 : 1, listed ? "is unlike the others in its column" : "says something is not as usual"]); }
      if (alone && listed) by.push([sure ? 1 : 0.5, "is unlike the others in its column"], [!marked && /[,;"()]/.test(v) ? 1 : 0, ""], [wordsIn(v) > Math.max(most, 2) || (v.includes(" ") && v.length > longest * 2.5) ? 1 : 0, ""], [again.some((y) => x.k.startsWith(`${y.k} `)) ? 1 : 0, ""], [v.split(/[\s,;()]+/).some((w) => /\d/.test(w) && w.length > 2 && keys.has(fold(w)) && keys.get(fold(w)) !== x.r.line) ? 1 : 0, ""]);
      if (by.reduce((a, [n]) => a + n, 0) >= 2) put(x.r, i, v, by.filter(([, w]) => w).sort((a, b) => b[0] - a[0])[0][1]);
    }
  }
  const under = new Map(body.map((r) => [r.line, r])), whole = (lines, why) => { const xs = (lines ?? []).filter((l) => under.has(l)); if (xs.length && xs.length * 3 <= body.length) for (const l of xs) out.push({ line: l, i: null, heading: null, words: under.get(l).cells.filter(Boolean).map(oneLine).join(", ").slice(0, 200), why }); };
  whole(marks.struck, "is crossed out"); whole(marks.colored, "is colored where the others aren't");
  for (const [l, c] of marks.struck_cells ?? []) { const v = oneLine(under.get(l)?.cells[c]); if (v && !(marks.struck ?? []).includes(l)) put(under.get(l), c, v, "is crossed out"); }
  return out.sort((a, b) => a.line - b.line || (a.i ?? -1) - (b.i ?? -1));
}
