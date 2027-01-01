/**
 * What is missing in a business, as one list with one way on: "Build it", which hands that gap to the owner's own LLM (lib/built_page.js giveClaude). A gap is
 * one of two things and nothing else (docs/build/GAPS.md, Hagen, 2026-12-31): what the owner said is missing, in their own words (lib/onboarding.js saidOf, always
 * first), and what stands here: a list the business keeps by hand on a spreadsheet, one gap for each (lib/by_hand.js). Nothing here is about a customer, a
 * payment or a price.
 *
 *   gapsNow({ inputs, ont, today, held })   -> [{ id, icon, title, says, facts, about: { kind, title }, hits, short, lines, words, asked }]
 *        held: what their software that is on keeps (lib/built/on_map.js heldIn): a list one of those keeps is no gap any more
 *        asked: the id its words are kept under, once Build it was pressed (setup.gaps, `of`)
 *   gapNamed(id, { inputs, ont, held })     -> that one as it stands on their files now, or null
 *   requestOf(gap)                          -> what their LLM is given: the list, its columns and what the sheet says, in whole sentences, MAX_WORDS at most
 *   askedOf(setup)                          -> Map of a gap's id to the id its words are kept under
 *
 * Pure: no clock, no storage. Server only.
 */
import { byHand } from "./by_hand.js";
import { MAX_WORDS } from "./owner_gaps.js";

export const askedOf = (setup) => new Map((Array.isArray(setup?.gaps) ? setup.gaps : []).filter((g) => typeof g?.of === "string" && typeof g.id === "string").map((g) => [g.of, g.id]));

export function gapsNow({ inputs, ont, today = null, held = [] }) {
  const asked = askedOf(inputs?.setup);
  return byHand({ inputs, ont, today, held }).map((g) => ({ ...g, asked: asked.get(g.id) ?? null }));
}
export const gapNamed = (id, { inputs, ont, today = null, held = [] }) => byHand({ inputs, ont, today, held }).find((g) => g.id === id) ?? null;

export function requestOf(g) {
  let out = "";
  for (const s of g.words) for (const x of s.split(/(?<=[.?])\s+(?=[A-Z0-9$])/)) if (`${out} ${x}`.length <= MAX_WORDS) out += `${out ? " " : ""}${x}`;
  return out.slice(0, MAX_WORDS);
}
