/**
 * A rep's own words for each step of the flow (lib/caller.js FLOW), kept in this browser under whoever's page it is, so
 * they are there on the next call and two reps who share a phone never see each other's. Nothing is sent to the server:
 * keeping them there needs a column of its own (docs/foundation/SALES.md, "Still to build").
 *
 *   wordsOf(storage, who)                -> { [step key]: words }, {} when there are none or the browser keeps nothing
 *   keepWords(storage, who, step, words) -> true once kept, false when this browser would not
 */
import { FLOW } from "./caller.js";

const MAX = 2000;
const keyOf = (who) => `hubricon_flow_words:${who}`;

export function wordsOf(storage, who) {
  if (!who) return {};
  try {
    const kept = JSON.parse(storage.getItem(keyOf(who)) ?? "{}");
    return Object.fromEntries(FLOW.filter((x) => typeof kept?.[x.key] === "string" && kept[x.key]).map((x) => [x.key, kept[x.key]]));
  } catch { return {}; }
}

export function keepWords(storage, who, step, words) {
  if (!who || !FLOW.some((x) => x.key === step)) return false;
  try {
    storage.setItem(keyOf(who), JSON.stringify({ ...wordsOf(storage, who), [step]: String(words).slice(0, MAX) }));
    return true;
  } catch { return false; }
}
