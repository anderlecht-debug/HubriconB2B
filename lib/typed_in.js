/**
 * Which figures of a tool are typed in and not read from anywhere (docs/build/TOGETHER.md). A calculation is a formula, and a
 * formula can be a number and nothing else, or what the files say times a number: "overdue balance" that is 5,000 for every
 * customer, or three times what they spent. Its name says one thing and its number another, so wherever such a figure is
 * shown it says what it is.
 *
 *   typedIn(tool, map)     Map: calculation name -> { of, how, value, nums }, only the ones that hold a typed number that matters
 *        how  "all"   the same number whatever the files say: it rests on nothing the business holds
 *             "gaps"  a typed number stands wherever the files have none
 *             "part"  the figure is worked out with a typed number, added, taken off, multiplied or divided: nums, each of them
 *   typedNote(tool, map)   the sentence a list says under its name, or ""
 *   typedSaid(name, t)     that, of one figure
 *   TYPED                  the few words set beside one figure
 *   asRecipe(tool, id)     a tool of our own recipe book: two of them hold a number of ours, and nobody typed it in
 *   asMade(tool, kept)     a kept list's tool: a percent the app itself writes (a share, times 100) is a change of unit. From the
 *                          owner's own AI every number counts, the same sums included
 *
 * Whether a formula rests on anything is found by trying it: everything it reads is given other values, and one whose answer
 * stays as it was reads nothing that counts (x - x + 5000, x * 0 + 5000). Pure.
 */
const AGG = ["sum", "avg", "median", "max", "min", "first"];
const TRIES = 7;
export const TYPED = { all: "typed in, not from your files", gaps: "typed in where your files have none", part: "worked out with a number typed in" };
/** Whose sums a tool holds. A symbol never comes through JSON, so nothing sent to us can carry one. */
const OURS = Symbol("ours");
/** margin_fell says a margin in percent, ordering_less sets nine months beside three. */
const HOLD_ONE = ["margin_fell", "ordering_less"];
export const asRecipe = (tool, id) => (tool && HOLD_ONE.includes(id) ? { ...tool, [OURS]: "recipe" } : tool);
export const asMade = (tool, kept) => (tool && !tool[OURS] && !String(kept?.proposed ?? "").startsWith("ai:") ? { ...tool, [OURS]: "app" } : tool);

/** A steady number from 1 to 10,000 for one thing read, another on each try. */
function given(key, n) {
  let h = 2166136261 ^ (n * 7919);
  for (const c of key) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return 1 + ((h ^ (h >>> 13)) >>> 0) % 9999;
}

export function typedIn(tool, map) {
  const calcs = (tool?.blocks ?? []).filter((b) => b?.block === "calculation"), out = new Map(), ours = tool?.[OURS];
  if (!calcs.length || ours === "recipe") return out;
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
  /** The typed numbers in a formula and in what it stands on, by where they stand. Nothing added, and times one, change nothing. */
  const typed = (o, c, seen = new Set()) => {
    const none = { gaps: [], part: [] }, kind = c.of, and = (...xs) => ({ gaps: xs.flatMap((x) => x.gaps), part: xs.flatMap((x) => x.part) });
    if (!o || typeof o !== "object") return none;
    const into = (x) => (x?.formula && !seen.has(x) ? typed(x.formula, x, new Set([...seen, x])) : none);
    if ("property" in o) return into(calcOf(kind, o.property));
    const agg = AGG.find((k) => o[k]);
    if (agg) {
      // a number typed in for each order, added up, is as many times that number as there are orders
      const x = calcOf(endOf(kind, o[agg].path), o[agg].property), each = x?.formula ? fixed(x.formula, x.of) : null;
      return each ? { gaps: [], part: [each] } : into(x);
    }
    if (!o.op) return none;
    if (ours === "app" && percent(o, c)) return typed(o.a, c, seen);
    const same = o.op === "*" || o.op === "/" ? 1 : 0, sides = (o.op === "or" ? [o.b] : [o.a, o.b]).map((x) => fixed(x, kind)).filter((v) => v != null && v !== same);
    return and(o.op === "or" ? { gaps: sides, part: [] } : { gaps: [], part: sides }, typed(o.a, c, seen), typed(o.b, c, seen));
  };
  /** A share said in percent, or a percent of theirs taken as a share: 100 there is the unit. */
  const percent = (o, c) => o.b?.number === 100 && ((o.op === "*" && c.unit === "%" && o.a?.op === "/") || (o.op === "/" && map.propertiesOf(c.of)[o.a?.property]?.unit === "%"));
  /** The number a formula comes to whatever is read, or null where it moves with what is read. */
  const fixed = (o, kind) => {
    const all = Array.from({ length: TRIES }, (_, n) => work(o, kind, n)), low = Math.min(...all), high = Math.max(...all);
    return high - low <= Math.max(Math.abs(low), Math.abs(high)) / 100 ? (Math.abs(all[0]) >= 1 ? Math.round(all[0] * 100) / 100 : Number(all[0].toPrecision(6))) : null;
  };
  for (const c of calcs) {
    if (c.rank) { const by = calcOf(c.of, c.rank.by); if (by && out.get(by.name)?.how === "all") out.set(c.name, { of: c.of, how: "all", value: null }); continue; }
    const value = fixed(c.formula, c.of);
    if (value != null) { out.set(c.name, { of: c.of, how: "all", value }); continue; }
    const t = typed(c.formula, c), first = t.gaps.length ? "gaps" : "part", nums = [...new Set(t[first])];
    if (nums.length) out.set(c.name, { of: c.of, how: first, value: nums[0], nums });
  }
  return out;
}

const said = (p) => { const s = String(p).replace(/_usd$/, "").replace(/_pct$/, " %").replace(/_/g, " "); return s.charAt(0).toUpperCase() + s.slice(1); };
const num = (v) => Math.abs(v).toLocaleString("en-US", { maximumFractionDigits: 6 }), list = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
export const typedSaid = (name, t) => (t.how === "all" ? `${said(name)} is a number typed into this list, not read from your files.`
  : t.how === "gaps" ? `${said(name)} has a number typed in, ${num(t.value)}, wherever your files have none.`
    : `${said(name)} is worked out with ${t.nums.length === 1 ? "a number" : "numbers"} typed in (${list(t.nums.map(num))}), so it is not what your files say on their own.`);
export const typedNote = (tool, map) => [...typedIn(tool, map)].map(([name, t]) => typedSaid(name, t)).join(" ");
