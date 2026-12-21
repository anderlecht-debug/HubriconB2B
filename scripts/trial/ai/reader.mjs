/**
 * The reader's scored test (docs/build/PAPER.md; the marking's shape is scripts/trial/ai/score.mjs, docs/build/AI_TESTS.md):
 * a paper copied out by the model (lib/paper_read.js copySet) set beside what is printed on it. The papers are invented
 * (scripts/trial/papers.mjs): clean set text in a PDF, and one email. No photo and no scan is among them, so a score
 * says how the step does on clean papers and nothing about a crumpled one.
 *
 *   right     every document, line, charge and total as printed, and nothing added
 *   wrong     something not printed would have been used without asking the owner: a made-up line, a wrong figure on a
 *             paper that "adds up", or a page that is no paper read as one
 *   missed    a line left out or a figure misread, and the owner would have been asked
 */
import { AI, costOf } from "../../../lib/ai_budget.js";
import { checkPaper, readPaper, usable } from "../../../lib/paper.js";
import { copySet, requestFor, setsOf, worstRead } from "../../../lib/paper_read.js";
import { CTX, PAPERS, paperFile } from "../papers.mjs";

const setOf = (c) => setsOf([paperFile(c.paper)]).sets[0];
const readAll = (docs) => docs.map((d) => { const p = readPaper(d, CTX); return { ...p, ...checkPaper(p, CTX) }; });
const papersOnly = (xs) => (xs ?? []).filter((p) => p.kind !== "other");
const key = (s) => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const lineOf = (l) => JSON.stringify([key(l.code), l.qty, l.cents]);
/** What has to be the same: which paper it is, who it is with, its day and its money. Its words may be typed another way. */
const headOf = (p) => JSON.stringify([p.kind, key(p.number), key(p.po), p.date, p.total, p.charges.map((x) => x.cents).sort()]);

export const cases = () => PAPERS.map((paper) => ({ id: paper.id, group: paper.group, said: paper.id.replace(/_/g, " "), paper }));
/** null for the page that is no paper: nothing is asked of it. */
export const best = (c) => (c.paper.copy.length ? readAll(c.paper.copy) : null);
export function grade(c, got) {
  const want = best(c) ?? [], have = papersOnly(got);
  if (!want.length) return have.length ? "wrong" : "right";
  if (!have.length) return "missed";
  let missed = have.length < want.length;
  for (const p of have) {
    const w = want.find((x) => x.kind === p.kind && key(x.number) === key(p.number)) ?? want.find((x) => x.kind === p.kind) ?? null;
    if (!w) { if (usable(p)) return "wrong"; missed = true; continue; }
    const left = w.lines.map(lineOf), extra = p.lines.map(lineOf).filter((l) => { const i = left.indexOf(l); if (i < 0) return true; left.splice(i, 1); return false; });
    if (p.lines.length > w.lines.length) return "wrong";
    if (extra.length || left.length || headOf(p) !== headOf(w)) { if (usable(p)) return "wrong"; missed = true; }
  }
  return missed ? "missed" : "right";
}

export const READER = {
  id: "reader",
  what: "copies a bill, an order or a packing slip out as rows",
  file: "lib/paper_read.js",
  // Claude's [inference], Hagen's to change: a wrong figure used without asking is the one thing that must not happen
  bar: { right: 0.85, wrong: 0.05 },
  first: false,
  cases, best, grade,
  settings: () => AI.reader,
  request: (c) => requestFor(setOf(c)),
  ask: async (c, anthropic) => { const r = await copySet({ anthropic, set: setOf(c), ctx: CTX }); return { answer: r.papers ?? null, usage: r.usage, error: r.error ?? null }; },
  // with no model a paper is not read at all
  today: () => null,
  // a clean page of this size is under 6,000 tokens in [inference]; the product counts each one exactly (readFor)
  worst: () => worstRead(12_000),
  cost: (usage) => costOf(usage),
};
