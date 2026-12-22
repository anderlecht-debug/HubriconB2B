/**
 * The builder's second scored test (scripts/trial/ai/score.mjs; docs/build/AI_TESTS.md): the same buildGap, for a
 * business that set up kinds of its own, such as looms, rental hoists or cheese wheels. The model is told of those
 * kinds only then, and none of the cases in builder.mjs has any, so a score there says nothing about these. It is a
 * step of its own so that a weak score here cannot hide behind a strong one there.
 *
 * The shops are invented ones of the bench (scripts/trial/own_kinds.json). The sentences are held back
 * and come from two writers, `kinds.` and `round.` (own_kinds_kept.json says how each set was written). A list is right when it shows the things a sensible person would
 * want and no others, whichever parts made it. For a most or a least the first shown is the answer, in a list that is
 * put in order or is that one thing alone.
 */
import { readFileSync } from "node:fs";
import { DAY, SETS, filesOf } from "../own_kinds.mjs";
import { AI, costOf, worstCase } from "../../../lib/ai_budget.js";
import { INSTRUCTIONS, SURE, buildGap, buildPrompt } from "../../../lib/ai_build.js";
import { ontologyOf, mapShape } from "../../../lib/ontology.js";
import { readOwn } from "../../../lib/own.js";
import { proposeForGaps } from "../../../lib/own_propose.js";
import { runTool } from "../../../lib/tool.js";

const KEPT = JSON.parse(readFileSync(new URL("./own_kinds_kept.json", import.meta.url), "utf8"));
const shops = new Map([...SETS.last.businesses, ...SETS.practice.businesses].map((b) => [b.id, filesOf(b)]));
const inputsOf = (c) => shops.get(c.company);

const specOf = (said, of, where, sort, title) => ({ name: "Hand written", asked: said, tool: { name: "Hand written", of,
  where: where.map(([property, op, value]) => ({ property, op, ...(value === undefined ? {} : { value }) })),
  blocks: [{ id: "rows", block: "table", show: [title, ...(sort && sort[0] !== title ? [sort[0]] : [])], ...(sort ? { sort: [{ by: sort[0], dir: sort[1] }] } : {}) }] } });

const caseOf = (id, company, said, want, of, where, sort) => ({ id, company, group: want ? "own kinds" : "no part", unseen: true, said, want, most: Boolean(sort),
  spec: want && specOf(said, of, where, sort, shops.get(company).setup.kinds[of].title) });

let made = null;
export function cases() {
  return (made ??= [
    ...KEPT.sentences.map(([company, said, ...rest], i) => caseOf(`kinds.${i + 1}`, company, said, ...rest)),
    ...KEPT.roundabout.map(([at, ...how]) => { const [company, said, want] = SETS.roundabout.sentences[at]; return caseOf(`round.${at}`, company, said, want, ...how); }),
  ]);
}

export const best = (c) => (c.spec ? readOwn(c.spec, { rows: inputsOf(c).rows, map: mapShape(inputsOf(c).setup) }).own : null);

const same = (list) => list.map((x) => String(x).toLowerCase()).sort().join("|");
export function grade(c, own) {
  if (!own) return c.want ? "missed" : "right";
  const inputs = inputsOf(c);
  if (!c.want || !inputs.setup.kinds[own.tool?.of]) return "wrong";
  const got = (runTool(own.tool, ontologyOf(inputs, DAY)).blocks.find((b) => b.block === "table")?.rows ?? []).map((r) => r.title);
  if (c.most && got.length > 1 && !own.tool.blocks.some((b) => b.block === "table" && b.sort?.length)) return "wrong";
  return same(c.most ? got.slice(0, 1) : got) === same(c.want) ? "right" : "wrong";
}

const promptOf = (c) => buildPrompt({ words: c.said, inputs: inputsOf(c), asOf: DAY });
const heard = new Map();
/** The list the product's own reader makes with no model (lib/own_kind_lists.js), and how sure it is. */
const ready = (c) => {
  if (!heard.has(c.id)) heard.set(c.id, proposeForGaps({ inputs: inputsOf(c), asOf: DAY, gaps: [{ id: c.id, words: c.said }] })[0] ?? null);
  return heard.get(c.id);
};

export const OWN_KINDS = {
  id: "own_kinds",
  what: "the builder, for a business that keeps kinds of its own",
  file: "lib/ai_build.js",
  bar: { right: 0.8, wrong: 0.1 },
  first: true,
  stands: (c) => (ready(c)?.sure ?? 0) >= SURE,
  cases,
  settings: () => AI.builder,
  instructions: () => INSTRUCTIONS,
  request: (c) => { const { system, tools, messages } = promptOf(c); return { system, tools, messages }; },
  ask: async (c, anthropic) => {
    const r = await buildGap({ anthropic, words: c.said, inputs: inputsOf(c), asOf: DAY });
    return { answer: r.own ?? null, usage: r.usage, error: r.error ?? null, why: r.none ?? null };
  },
  today: (c) => ready(c)?.own ?? null,
  best,
  grade,
  worst: (c) => worstCase({ inputChars: promptOf(c).inputChars }),
  cost: (usage) => costOf(usage),
};
