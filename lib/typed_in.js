/**
 * Which figures of a tool are a number typed in and nothing else (docs/build/TOGETHER.md): "overdue balance" that is 5,000 for
 * every customer rests on nothing the business holds. It is never added up, no line of a file is shown as its proof, and its
 * working says it was typed in (lib/worked_out.js). A number inside a sum that does read the files is said by that working.
 *
 *   typedIn(tool, map)     Map: calculation name -> { of, value }, value null for a place in an order of such numbers
 *
 * Whether a formula rests on anything is found by trying it: everything it reads is given other values, and one whose answer
 * stays as it was reads nothing that counts (x - x + 5000, x * 0 + 5000). Pure.
 */
const AGG = ["sum", "avg", "median", "max", "min", "first"];
const TRIES = 7;

/** A steady number from 1 to 10,000 for one thing read, another on each try. */
function given(key, n) {
  let h = 2166136261 ^ (n * 7919);
  for (const c of key) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return 1 + ((h ^ (h >>> 13)) >>> 0) % 9999;
}

export function typedIn(tool, map) {
  const calcs = (tool?.blocks ?? []).filter((b) => b?.block === "calculation"), out = new Map();
  if (!calcs.length) return out;
  const calcOf = (kind, name) => calcs.find((c) => c.of === kind && c.name === name);
  const endOf = (kind, path) => path.reduce((k, l) => map.linksOf(k).find((x) => x.link === l)?.to ?? k, kind);
  const work = (o, kind, n) => {
    if ("number" in o) return o.number;
    if ("property" in o) { const c = calcOf(kind, o.property); return c ? (c.rank ? given(`rank ${c.name}`, n) : work(c.formula, kind, n)) : given(`${kind}.${o.property}`, n); }
    if (o.days_since || o.count) return given(JSON.stringify([kind, o]), n);
    for (const k of AGG) if (o[k]) {
      const c = calcOf(endOf(kind, o[k].path), o[k].property), read = (what) => given(JSON.stringify([kind, o[k].path, o[k].where, what]), n);
      return c && !c.rank ? work(c.formula, c.of, n) * (k === "sum" ? read("how many") : 1) : read(o[k].property);
    }
    const a = work(o.a, kind, n);
    if (o.op === "or") return a ?? work(o.b, kind, n);
    const b = work(o.b, kind, n);
    return o.op === "+" ? a + b : o.op === "-" ? a - b : o.op === "*" ? a * b : o.op === "/" ? (b ? a / b : 0) : b ? ((a - b) / b) * 100 : 0;
  };
  /** The number a formula comes to whatever is read, or null where it moves with what is read. */
  const fixed = (o, kind) => {
    const all = Array.from({ length: TRIES }, (_, n) => work(o, kind, n)), low = Math.min(...all), high = Math.max(...all);
    return high - low <= Math.max(Math.abs(low), Math.abs(high)) / 100 ? (Math.abs(all[0]) >= 1 ? Math.round(all[0] * 100) / 100 : Number(all[0].toPrecision(6))) : null;
  };
  for (const c of calcs) {
    if (c.rank) { const by = calcOf(c.of, c.rank.by); if (by && out.has(by.name)) out.set(c.name, { of: c.of, value: null }); continue; }
    const value = fixed(c.formula, c.of);
    if (value != null) out.set(c.name, { of: c.of, value });
  }
  return out;
}
