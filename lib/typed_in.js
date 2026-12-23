/**
 * Which figures of a tool are typed in and not read from anywhere (docs/build/TOGETHER.md). A calculation is a formula, and a
 * formula can be a number and nothing else: "overdue balance" that is 5,000 for every customer. Its name says one thing
 * and its number another, so wherever such a figure is shown it says what it is.
 *
 *   typedIn(tool, map)     Map: calculation name -> { of, how, value }, only the ones that hold a typed number that matters
 *        how  "all"   the same number whatever the files say: it rests on nothing the business holds
 *             "gaps"  a typed number stands wherever the files have none
 *             "part"  a typed number is added or taken off, so the figure is not the files' alone
 *   typedNote(tool, map)   the sentence a list says under its name, or "". A "part" is for the yes alone (lib/draft_parts.js)
 *   TYPED                  the few words set beside one figure
 *
 * Whether a formula rests on anything is found by trying it: everything it reads is given other values, and one whose answer
 * stays as it was reads nothing that counts (x - x + 5000, x * 0 + 5000). Pure.
 */
const AGG = ["sum", "avg", "median", "max", "min", "first"];
const TRIES = 7;
export const TYPED = { all: "typed in, not from your files", gaps: "typed in where your files have none" };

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
  /** The typed numbers in a formula and in what it stands on, by where they stand. Nought put in for nothing is nothing typed. */
  const typed = (o, kind, seen = new Set()) => {
    if (!o || typeof o !== "object") return {};
    if ("property" in o) { const c = calcOf(kind, o.property); return c?.formula && !seen.has(c) ? typed(c.formula, kind, new Set([...seen, c])) : {}; }
    const agg = AGG.find((k) => o[k]);
    if (agg) return typed({ property: o[agg].property }, endOf(kind, o[agg].path), seen);
    if (!o.op) return {};
    const mine = o.op === "or" ? { gaps: fixed(o.b, kind) } : ["+", "-"].includes(o.op) ? { part: fixed(o.b, kind) ?? fixed(o.a, kind) } : {};
    const a = typed(o.a, kind, seen), b = typed(o.b, kind, seen);
    return { gaps: mine.gaps || a.gaps || b.gaps, part: mine.part || a.part || b.part };
  };
  /** The number a formula comes to whatever is read, or null where it moves with what is read. */
  const fixed = (o, kind) => {
    const all = Array.from({ length: TRIES }, (_, n) => work(o, kind, n)), low = Math.min(...all), high = Math.max(...all);
    return high - low <= Math.max(Math.abs(low), Math.abs(high)) / 100 ? Math.round(all[0] * 100) / 100 : null;
  };
  for (const c of calcs) {
    if (c.rank) { const by = calcOf(c.of, c.rank.by); if (by && out.get(by.name)?.how === "all") out.set(c.name, { of: c.of, how: "all", value: null }); continue; }
    const value = fixed(c.formula, c.of);
    if (value != null) { out.set(c.name, { of: c.of, how: "all", value }); continue; }
    const t = typed(c.formula, c.of);
    if (t.gaps) out.set(c.name, { of: c.of, how: "gaps", value: t.gaps });
    else if (t.part) out.set(c.name, { of: c.of, how: "part", value: t.part });
  }
  return out;
}

const said = (p) => { const s = String(p).replace(/_usd$/, "").replace(/_pct$/, " %").replace(/_/g, " "); return s.charAt(0).toUpperCase() + s.slice(1); };
export const typedSaid = (name, t) => (t.how === "all" ? `${said(name)} is a number typed into this list, not read from your files.` : t.how === "gaps" ? `${said(name)} has a number typed in, ${t.value.toLocaleString("en-US")}, wherever your files have none.` : `${said(name)} has a number typed in: ${Math.abs(t.value).toLocaleString("en-US")} is added or taken off.`);
export const typedNote = (tool, map) => [...typedIn(tool, map)].filter(([, t]) => t.how !== "part").map(([name, t]) => typedSaid(name, t)).join(" ");
