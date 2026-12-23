/**
 * What Hubris took a sentence to mean, said on the build it opened (docs/build/BUILD.md): what else the same sentence asked for, what of it the
 * build does not do, and the closest others for when it isn't what they meant. The answer itself is lib/owner_gaps.js's; this only
 * says where each part of it opens.
 *
 *   tookOf(gap, { name, own, kept, inputs, asOf })   -> { id, words, guess, means, near, also, left }
 *        own: the list on the screen, or null for a whole piece of software. id: null once it is on, when there is nothing left to pick
 *        near: [{ key, name, asked }]; also: [{ name, says, href } | { name, says, say }]: say is words to put back in the box
 *   heardAs(gap, { inputs, asOf, may })              the gap answered, whole software included where this person may build it
 *
 * Pure: no clock, no storage, no network.
 */
import { doesSaid } from "./accounted.js";
import { softwareFor } from "./compose.js";
import { namedLists, sameList } from "./own.js";
import { proposeForGaps } from "./own_propose.js";
import { mapShape, ontologyOf } from "./ontology.js";
import { gapsView } from "./owner_gaps.js";

const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const low = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const n$ = (n) => Number(n).toLocaleString("en-US");
const at = (p) => `#business?${new URLSearchParams(p)}`;

export const heardAs = (gap, { inputs, asOf, may = true }) => gapsView({ gaps: [gap], inputs, asOf, own: inputs.own, compose: may ? (words, how) => softwareFor(words, { ...how, map: ontologyOf(inputs) }) : null })?.gaps[0] ?? null;

export function tookOf(gap, { name, own = null, kept = false, inputs, asOf }) {
  const g = heardAs(gap, { inputs, asOf }), all = own ? proposeForGaps({ inputs, asOf, gaps: [gap] }) : [], it = all.find((p) => sameList(p.own, own)) ?? all.find((p) => same(p.name, name));
  const on = (p) => namedLists(inputs.own).find((o) => o.proposed === p.key || sameList(o, p.own)), guess = Boolean(it?.guess) && !kept;
  const lists = all.filter((p) => p !== it && !same(p.name, name)).map((p) => ({ name: on(p)?.name ?? p.name, href: at({ build: on(p)?.name ?? p.name }), says: on(p) ? "On" : p.needs ? `Needs ${p.needs}` : `${n$(p.total)} now` }));
  // the rest of the sentence that is no list: software opens to be tried, a limit is said, and a bigger ask is said on its own
  const rest = (g?.also ?? []).filter((x) => x.kind !== "list").map((x) => {
    const a = heardAs({ id: "also", words: x.words, at: asOf }, { inputs, asOf });
    return a?.software ? { name: a.software.name, says: "Ready to try", href: at({ app: "new", words: x.words }) } : a?.limit ? { name: x.words, says: a.limit.say } : { name: x.words, says: "Bigger than a list", say: x.words };
  });
  return { id: kept ? null : gap.id, words: gap.words, guess, means: it && own && !kept ? `${guess ? "My best guess at what you meant: " : g?.left?.length ? "The part of that I understood: " : "I took that to mean: "}${low(doesSaid(own, mapShape(inputs.setup)))}.${(g?.took ?? []).map((w) => ` By “${w}” I took all your customers.`).join("")}` : null,
    near: kept ? [] : (g?.closest ?? []).filter((x) => !same(x.name, name) && !all.some((p) => same(p.name, x.name))), also: [...lists, ...rest].slice(0, 2), left: own?.only?.length ? [] : (g?.left ?? []).map((x) => x.replace(/^(?:but|just|and) /i, "")) };
}
