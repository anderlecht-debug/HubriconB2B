/**
 * Everything a list from the owner's own AI holds, in words they can check before their yes (docs/build/TOGETHER.md): how
 * each figure is worked out, what can be filled in or pressed, what else is drawn on it, and the words the AI wrote.
 *
 *   partsOf(own, inputs, map)   { figures: [{ words, says, typed }], acts: [says], shows: [says], words: [words] }
 *        figures  words: the name the AI gave it; says: the sum itself; typed: how a typed number is in it (lib/typed_in.js), or null
 *        acts     boxes to fill in, buttons, forms and cards that move; none on a list that only shows
 *        words    every name, heading and label the AI wrote, for the screen to say whose words they are
 *   formulaSaid(o, kind, map)   one formula in words
 *
 *   calledSaid(w, map)          a name that isn't true of its figure (lib/called.js), said to the AI that wrote it: why, and what to call it instead
 *
 * Pure.
 */
import { moverOf } from "./move.js";
import { ACTIONS } from "./ontology.js";
import { toolOf } from "./own.js";
import { condSaid, measureSaid, propSaid, toolSaid } from "./tool.js";
import { typedIn } from "./typed_in.js";
import { wordsIn } from "./ai_words.js";

const low = (s) => s.charAt(0).toLowerCase() + s.slice(1), up = (s) => s.charAt(0).toUpperCase() + s.slice(1), bare = (s) => low(String(s).replace(/\.$/, ""));
const and = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const AGG = { sum: "the total", avg: "the average", median: "the middle", max: "the highest", min: "the lowest", first: "the first" };
const where = (list) => (list?.length ? ` where ${list.map(condSaid).join(" and ")}` : "");

export function formulaSaid(o, kind, map) {
  const side = (x) => (x?.op ? `(${formulaSaid(x, kind, map)})` : formulaSaid(x, kind, map));
  if ("number" in o) return o.number.toLocaleString("en-US", { maximumFractionDigits: 6 });
  if ("property" in o) return propSaid(o.property);
  if (o.days_since) return `the days since ${side(o.days_since)}`;
  const end = (path) => map.kinds[path.reduce((k, l) => map.linksOf(k).find((x) => x.link === l).to, kind)].plural.toLowerCase();
  if (o.count) return `how many ${end(o.count.path)} there are${where(o.count.where)}`;
  for (const k of Object.keys(AGG)) if (o[k]) return `${AGG[k]} ${propSaid(o[k].property)}`.replace(/^the total total$/, "the total") + ` of its ${end(o[k].path)}${where(o[k].where)}`;
  const a = side(o.a), b = side(o.b);
  return o.op === "+" ? `${a} plus ${b}` : o.op === "-" ? `${a} less ${b}` : o.op === "*" ? `${a} times ${b}` : o.op === "/" ? `${a} divided by ${b}` : o.op === "or" ? `${a}, or ${b} where there is none` : `how much ${a} is above or below ${b}, in %`;
}

export function partsOf(own, inputs, map) {
  const words = wordsIn(own).filter((w) => ["name", "heading", "label", "figure"].includes(w.is)).map((w) => w.words);
  const tool = toolOf(own, inputs), out = { figures: [], acts: [], shows: [], words: [...new Set(words)] };
  if (!tool) return out;
  const typed = typedIn(tool, map), one = (k) => map.kinds[k].name.toLowerCase(), sentence = (b) => toolSaid({ ...tool, filters: [], blocks: [b] }, map)[1];
  const does = (a) => bare(ACTIONS[a].means);
  for (const b of tool.blocks) {
    if (b.block === "calculation") {
      const t = typed.get(b.name) ?? null;
      out.figures.push({ words: up(propSaid(b.name)), typed: t?.how ?? null, says: b.rank ? `Each ${one(b.of)} numbered by ${propSaid(b.rank.by)}, 1 the ${b.rank.dir === "asc" ? "least" : "most"}.`
        : b.formula.number != null ? `The number ${formulaSaid(b.formula, b.of, map)}, the same for every ${one(b.of)}. It was typed in, and nothing in your files says it.`
          : `For each ${one(b.of)}: ${formulaSaid(b.formula, b.of, map)}.${t?.how === "all" ? ` That always comes to ${t.value.toLocaleString("en-US")}, whatever your files say.` : ""}` });
    } else if (b.block === "figures") for (const f of b.figures) out.figures.push({ words: f.label, typed: typed.get(f.measure.property)?.how ?? null, says: `${up(measureSaid(f.measure))}${f.measure.op === "count" ? ` ${map.kinds[tool.of].plural.toLowerCase()} there are` : ""}${where(f.where)}.` });
    else if (b.block === "form") out.acts.push(`A form to fill in, to ${does(b.action)}.`);
    else if (b.block === "details") {
      out.shows.push(`The one you choose, with its ${and(b.show.map(propSaid))}.`);
      for (const a of b.actions) out.acts.push(`A button on each ${one(tool.of)}, to ${does(a)}.`);
    } else {
      out.shows.push(b.block === "table" ? `A table of ${and(b.show.map(propSaid))}.` : b.block === "check" ? sentence({ ...b, then: undefined }) : sentence(b));
      if (b.fill?.length) out.acts.push(`Boxes to fill in for each ${one(tool.of)}: ${and(b.fill.map(propSaid))}.`);
      if (b.then) out.acts.push(`A button on Today for each new one, to ${does(b.then)}.`);
      if ((b.block === "board" || b.block === "calendar") && moverOf(map, tool.of, b.by ?? b.date).can) out.acts.push(`Cards you can move, which changes the ${propSaid(b.by ?? b.date)} of the ${one(tool.of)}.`);
    }
  }
  if (tool.filters.length) out.shows.push(`It can be narrowed by ${and(tool.filters.map(propSaid))}.`);
  return out;
}

export function calledSaid(w, map) {
  const sum = w.formula ? formulaSaid(w.formula, w.of, map) : w.measure ? w.measure.op === "count" ? `how many ${map.kinds[w.of].plural.toLowerCase()} there are` : measureSaid(w.measure) : null;
  const same = sum && sum.length <= 60 ? `such as "${up(sum.replace(/^the /, ""))}"` : "in plain words";
  return `Nothing was proposed. ${w.is === "name" ? "The list is" : `Its ${w.is}, "${w.words.slice(0, 80)}", is`} called ${w.said}, and it is not worked out from what is ${w.said.replace(/^an? /, "")} in their files${sum ? `: it is ${sum.length <= 200 ? sum : "something else"}` : ""}. Work it out from ${w.from}, or call it what it is, ${same}, and propose it again.`;
}
