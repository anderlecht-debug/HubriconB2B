/**
 * What an owner may still do by hand, beside the box in Build: up to three jobs said the way an owner says them, each one
 * their own files show something for today (docs/build/BUILD.md). They are work to hand over, not questions for the search box.
 *
 *   triesFor({ inputs, asOf, gaps })  -> ["I go through every supplier bill to see what went up.", ...]
 *
 * Each is put through the same reading as the owner's own words (lib/own_propose.js proposeForGaps) before it is
 * offered, so a tap never ends at "I can't build that". None is offered that they have said, or that would build a list they keep.
 *
 * Pure: no clock, no storage, no network.
 */
import { proposeForGaps } from "./own_propose.js";
import { sameList } from "./own.js";
import { fold } from "./own_intents.js";

export const MAX_TRIES = 3;

/** Our own words, so each is tested for the list it opens (lib/covers.test.mjs). */
export const BY_HAND = [
  "I go through every supplier bill to see what went up.",
  "I go through the invoices every Friday to see who hasn't paid.",
  "I try to remember which customers haven't ordered in a while.",
  "I check by hand who is still on an old price.",
  "I check by hand whether a cost went up and my price didn't.",
  "I walk the shelves to see what's running low.",
  "I keep track in my head of who always pays late.",
  "I flip through old quotes to see which ones to call back.",
];

export function triesFor({ inputs = null, asOf = null, gaps = [] } = {}) {
  const rows = inputs?.rows ?? [];
  if (!rows.length || !asOf) return [];
  const said = new Set((Array.isArray(gaps) ? gaps : []).map((g) => fold(g?.words))), kept = Array.isArray(inputs.own) ? inputs.own : [], out = [];
  for (const words of BY_HAND) {
    if (out.length === MAX_TRIES) break;
    if (said.has(fold(words))) continue;
    const [p] = proposeForGaps({ inputs, asOf, gaps: [{ id: "try", words }] });
    if (p?.total && !p.guess && !kept.some((o) => sameList(o, p.own))) out.push(words);
  }
  return out;
}
