/**
 * Whether a piece's checks would notice a figure going stale (docs/build/BUILDER.md, section 6). A check that enters something and looks once has seen the
 * figure right the first time, and says nothing of what it reads after the next thing is added, used, moved or taken out, or once a day has passed.
 *
 *   staleSaid(manifest, checks) -> [words]    for software_check, each a plain line and never a refusal. checks: what the frame saw of each (built-frame.html):
 *                                             again: the kinds it changed after it had looked or kept something, and then looked once more;
 *                                             past: "kind.property" of each day before today that it kept, and then looked
 * It knows which kinds and days were tried, and not whether the right figure was read. Pure.
 */
import { inWords } from "./manifest.js";

const ENDS = /\b(?:ends?|ended|ending|until|till|thru|through|to|expir\w*|last day|valid|good for|runs? out|lapses?|closes?|deadline|due|by when|needed by|return(?:ed)? by)\b/i;
const list = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`), some = (xs) => list(xs.length > 6 ? [...xs.slice(0, 6), `${xs.length - 6} more`] : xs);
/** The days a piece keeps that something is over by, as the owner's words for them say. */
export const endsOf = (manifest) => (manifest.adds ?? []).flatMap((k) => Object.entries(k.properties).filter(([p, f]) => f.type === "date" && (ENDS.test(inWords(p)) || ENDS.test(f.means ?? ""))).map(([p]) => `${k.id}.${p}`));

export function staleSaid(manifest, checks) {
  const ran = (Array.isArray(checks) ? checks : []).filter((k) => k.ok === true), of = (what) => new Set(ran.flatMap((k) => (Array.isArray(k[what]) ? k[what] : []))); if (!ran.length) return [];
  const kinds = [...new Set((manifest.changes ?? []).map((c) => c.kind))], again = of("again"), past = of("past"), never = kinds.filter((k) => !again.has(k)), days = endsOf(manifest).filter((x) => kinds.includes(x.split(".")[0]) && !past.has(x)), out = [];
  if (never.length === kinds.length && kinds.length) out.push("No check changes anything and then reads a figure again, so nobody knows whether one goes stale. For each figure on the screen: what later makes it untrue? Write a check that reads it, does that, and reads it again.");
  else if (never.length) out.push(`No check changes ${some(never)} once something else is there and then reads the screen again. If ${never.length === 1 ? "that moves" : "those move"} a figure anywhere in this piece, on paper too, write a check that reads it, does that, and reads it again.`);
  if (days.length) out.push(`It keeps ${some(days)}, and no check looks at one whose day has passed. Enter one with "-1" there and read every place that shows it: what should no longer be said, a price or a name in a list, may still stand.`);
  return out;
}
