/**
 * What else a list from the owner's own AI holds, in words they can check before their yes (docs/build/TOGETHER.md): what can be
 * filled in or pressed, what is drawn on it beside its rows, and the words the AI wrote.
 *
 *   partsOf(own, inputs, map)   { figures: [{ words, says, typed }], acts: [says], shows: [says], words: [words] }
 *        figures  the ones the AI made up that its rows don't show, a total over them say, each with how it is worked out
 *                 (lib/worked_out.js); those of its rows are said over the rows
 *        acts     boxes to fill in, buttons, forms and cards that move; none on a list that only shows
 *        words    every name, heading and label the AI wrote, for the screen to say whose words they are
 *
 * Pure.
 */
import { moverOf } from "./move.js";
import { ACTIONS } from "./ontology.js";
import { rowsAlone, toolOf } from "./own.js";
import { calledIn, toolSaid } from "./tool.js";
import { wordsIn } from "./ai_words.js";
import { workings } from "./worked_out.js";

const low = (s) => s.charAt(0).toLowerCase() + s.slice(1), up = (s) => s.charAt(0).toUpperCase() + s.slice(1), bare = (s) => low(String(s).replace(/\.$/, ""));
const and = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
export function partsOf(own, inputs, map) {
  const words = wordsIn(own).filter((w) => ["name", "heading", "label", "figure"].includes(w.is)).map((w) => w.words);
  const tool = toolOf(own, inputs), out = { figures: [], acts: [], shows: [], words: [...new Set(words)] };
  if (!tool) return out;
  const said = new Set(workings(rowsAlone(tool), map).map((x) => x.words)), one = (k) => map.kinds[k].name.toLowerCase(), sentence = (b) => toolSaid({ ...tool, filters: [], blocks: [...tool.blocks.filter((x) => x.block === "calculation" && x !== b), b] }, map).at(-1), called = (p) => calledIn(tool, p);
  const does = (a) => bare(ACTIONS[a].means);
  out.figures = workings(tool, map).filter((x) => !said.has(x.words));
  for (const b of tool.blocks) {
    if (b.block === "calculation" || b.block === "figures") continue;
    if (b.block === "form") out.acts.push(`A form to fill in, to ${does(b.action)}.`);
    else if (b.block === "details") {
      out.shows.push(`The one you choose, with its ${and(b.show.map(called))}.`);
      for (const a of b.actions) out.acts.push(`A button on each ${one(tool.of)}, to ${does(a)}.`);
    } else {
      out.shows.push(b.block === "table" ? `A table of ${and(b.show.map(called))}.` : b.block === "check" ? sentence({ ...b, then: undefined }) : sentence(b));
      if (b.fill?.length) out.acts.push(`Boxes to fill in for each ${one(tool.of)}: ${and(b.fill.map(called))}.`);
      if (b.then) out.acts.push(`A button on Today for each new one, to ${does(b.then)}.`);
      if ((b.block === "board" || b.block === "calendar") && moverOf(map, tool.of, b.by ?? b.date).can) out.acts.push(`Cards you can move, which changes the ${called(b.by ?? b.date)} of the ${one(tool.of)}.`);
    }
  }
  if (tool.filters.length) out.shows.push(`It can be narrowed by ${and(tool.filters.map(called))}.`);
  return out;
}
