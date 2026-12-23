/**
 * What a sentence was heard as, said on the draft it opened (docs/build/BUILD.md, "Nothing opens before their press"): the sentence they pressed
 * under, what of their words is not in it, what else they asked for, and the closest others. The answer itself is lib/owner_gaps.js's; this
 * only says where each part of it opens.
 *
 *   tookOf(gap, { name, own, kept, inputs, asOf })   -> { id, words, shows, near, also, took, left, wide }
 *        own: the list on the screen, or null for a whole piece of software. id: null once it is on, when there is nothing left to pick
 *        near: [{ key, name, shows, left }]; also: [{ name, says, left, href } | { name, says, say }]: say is words to put back in the box
 *   heardAs(gap, { inputs, asOf, may })              the gap answered, whole software included where this person may build it
 *
 * Pure: no clock, no storage, no network.
 */
import { checkOf } from "./covers.js";
import { softwareFor } from "./compose.js";
import { mapShape, ontologyOf } from "./ontology.js";
import { gapsView, ours } from "./owner_gaps.js";

const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const at = (p) => `#business?${new URLSearchParams(p)}`;

export const heardAs = (gap, { inputs, asOf, may = true }) => gapsView({ gaps: [gap], inputs, asOf, own: inputs.own, compose: may ? (words, how) => softwareFor(words, { ...how, map: ontologyOf(inputs) }) : null })?.gaps[0] ?? null;

export function tookOf(gap, { name, own = null, kept = false, inputs, asOf }) {
  const g = heardAs(gap, { inputs, asOf }), c = own ? checkOf(gap.words, { own, map: mapShape(inputs.setup), inputs, trusted: ours(gap.words) }) : null;
  // the list this screen is not: each said by what it shows, and held up like the first when it is pressed
  const first = g?.name && g.kind === "list" && !same(g.name, name) ? [{ name: g.name, key: `g:${gap.id}`, state: g.state, kind: "list", shows: g.check?.shows, took: g.check?.took, left: g.left }] : [];
  const also = [...first, ...(g?.also ?? [])].filter((x) => !same(x.name, name)).map((x) => {
    if (x.kind === "list") return { name: x.name, says: x.shows ?? "", took: x.took ?? [], left: x.left ?? [], href: at({ build: x.state !== "built" && x.key ? `gap:${x.key.slice(2)}` : x.name }) };
    const a = heardAs({ id: "also", words: x.words, at: asOf }, { inputs, asOf });
    return a?.limit ? { name: x.words, says: a.limit.say } : { name: x.words, says: a?.software ? "Software of its own" : "Bigger than a list", say: x.words };
  });
  return { id: kept ? null : gap.id, words: gap.words, shows: c?.shows ?? null, counts: c?.counts ?? [], took: c?.took ?? [], wide: c?.wide ?? false, near: kept ? [] : (g?.closest ?? []).filter((x) => !same(x.name, name)), also: also.slice(0, 2), left: c?.left ?? g?.left ?? [] };
}
