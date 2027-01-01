/**
 * Days gone by on a shop's own boards: what lib/sheet_gaps.js says of each beside what is true of its lines. node scripts/trial/due_bench.mjs [--why] [--only a|b] [--seed 1]
 * Wrong: a gap that counts a line the sheet says is over, or any gap on an old log nobody marked. Missed: a line whose day has gone by, with nothing on the
 * sheet saying it is over, that no gap counts. About five seconds. The sheets: ./pile/dues.mjs.
 */
import { ontologyOf } from "../../lib/ontology.js";
import { keepLists } from "../../lib/pile_keep.js";
import { ownFrom, sortPile } from "../../lib/pile.js";
import { readAnyFile } from "../../lib/owner_route.js";
import { sheetGaps } from "../../lib/sheet_gaps.js";
import { filesOf } from "./pile/judge.mjs";
import { DAY, dueSheets } from "./pile/dues.mjs";

const arg = (k) => process.argv.includes(k), val = (k, d) => (arg(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
export async function mapOf(files, day = DAY) {
  const { tables } = sortPile(await filesOf({ files }), { read: readAnyFile }), { setup } = keepLists({}, ownFrom(tables, { ont: ontologyOf({ setup: {} }) }).kinds, { at: `${day}T12:00:00.000Z`, day }), inputs = { setup, today: day };
  return { inputs, ont: ontologyOf(inputs), today: day };
}
export async function scoreDues(sheets, why = () => {}) {
  const s = { sheets: sheets.length, gaps: 0, wrong: 0, lines: 0, wrongLines: 0, true: 0, missed: 0, unread: 0, by: {} };
  for (const x of sheets) {
    const m = await mapOf([x.file]), kinds = Object.entries(m.ont.kinds).filter(([, d]) => d.own), all = kinds.flatMap(([k]) => m.ont.things(k)), named = (t, key) => key.split("|").every((w) => Object.values(t).some((v) => v === w || (key === w && String(v) === w)));
    const gaps = sheetGaps(m).filter((g) => g.lines), said = new Set(gaps.flatMap((g) => g.lines.map((k) => all.find((t) => t._key === k)))), hit = (key) => [...said].some((t) => t && named(t, key));
    const bad = x.quiet ? said.size : x.over.filter(hit).length, right = x.quiet ? 0 : x.past.filter(hit).length, need = x.quiet ? 0 : x.past.length, b = (s.by[x.sort] ??= { sheets: 0, wrong: 0, need: 0, right: 0 });
    if (all.length !== x.lines) s.unread += 1;
    s.gaps += gaps.length; s.wrong += bad ? 1 : 0; s.wrongLines += bad; s.lines += said.size; s.true += need; s.missed += need - right; b.sheets += 1; b.wrong += bad ? 1 : 0; b.need += need; b.right += right;
    if (bad || need > right || all.length !== x.lines) why(`${x.name} "${x.due}" lines ${all.length}/${x.lines}: ${bad} wrong, ${need - right} of ${need} missed ${x.quiet ? "" : `| wrong ${x.over.filter(hit).slice(0, 3).join("; ")} | missed ${x.past.filter((k) => !hit(k)).slice(0, 3).join("; ")}`} ${JSON.stringify(bad && !x.quiet ? all.find((t) => named(t, x.over.find(hit))) : need > right ? all.find((t) => named(t, x.past.find((k) => !hit(k)))) : "").slice(0, 260)}`);
  }
  return s;
}
if (process.argv[1]?.endsWith("due_bench.mjs")) for (const set of ["a", "b"]) {
  if (arg("--only") && val("--only") !== set) continue;
  const s = await scoreDues(dueSheets({ set, seed: Number(val("--seed", 1)) }), arg("--why") ? (l) => console.log(`  ${l}`) : undefined);
  console.log(`${set === "a" ? "Worked on" : "Only scored"}: ${s.sheets} sheets, ${s.gaps} gaps said`);
  console.log(`  gaps with a line that is over, or on an old log   ${s.wrong} (${s.wrongLines} of the ${s.lines} lines said)`);
  console.log(`  lines past their day that no gap counts           ${s.missed} of ${s.true} (${(100 * s.missed / s.true).toFixed(1)}%)`);
  if (s.unread) console.log(`  sheets not read line for line                     ${s.unread}`);
  if (arg("--by")) for (const [k, b] of Object.entries(s.by)) console.log(`    ${k.padEnd(16)} ${b.wrong}/${b.sheets} wrong, ${b.right}/${b.need} said`);
}
