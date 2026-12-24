/**
 * What went into a draft, in the order an owner has to read it (docs/build/BUILDER.md, section 5). Sixty presses of Done are one line, and the price that
 * changed among them stands over it: what is alike is told once, and money and whatever is unlike the rest comes first and is never folded away. Pure.
 *
 *   listed(items, defs, said)   items: [{ id, kind, name, did, since, values: [{ p, was, now, fresh }] }], defs: Map(kind -> its kind), said(item, def) -> an item as it is
 *        read -> { n, of: [said, each with fold: true where it may stand behind a press], alike: [{ says, ids, of: [the first of them] }] }
 * Alike are at least four of a kind that all became the same, from the same choice or number, or that were all taken out. Nothing with money in it is ever alike.
 */
import { isMoney } from "./manifest.js";
import { saysMoney } from "./figures.js";

export const LISTED = { alike: 4, most: 500, shown: 40 };
const plain = (v) => v == null || v === "";
/** Money in it: a number of money on either side, or words with a sum in them. */
const hasMoney = (x, def) => x.values.some((v) => { const f = def?.properties[v.p]; return f && ((isMoney(f) && !(plain(v.was) && plain(v.now))) || [v.was, v.now].some((y) => typeof y === "string" && !f.choices && saysMoney(y))); });
/** What makes two of them alike: null for one that is only like itself. */
const likeness = (x, def) => {
  if (!def) return null; if (x.did === "removed") return JSON.stringify([x.kind, "removed", x.since === true]); if (x.did !== "changed" && x.did !== "filled") return null;
  return JSON.stringify([x.kind, x.did, x.since === true, ...x.values.map((v) => { const f = def.properties[v.p]; return [v.p, v.now ?? null, f?.type === "text" && !f.choices ? plain(v.was) : v.was ?? null]; }).sort((a, b) => (a[0] < b[0] ? -1 : 1))]);
};

export function listed(items, defs, said) {
  const money = [], single = [], rest = [], by = new Map();
  for (const y of items) {
    const def = defs.get(y.kind), x = { ...y, values: y.values.filter((v) => def?.properties[v.p]) }; if (hasMoney(x, def)) { money.push(x); continue; } const like = likeness(x, def); if (like) (by.get(like) ?? by.set(like, []).get(like)).push(x); else (x.did === "added" ? rest : single).push(x);
  }
  const alike = [];
  for (const xs of [...by.values()].sort((a, b) => b.length - a.length)) {
    if (xs.length < LISTED.alike) { single.push(...xs); continue; }
    const def = defs.get(xs[0].kind), one = said(xs[0], def), what = def.plural.toLowerCase(), n = xs.length.toLocaleString("en-US");
    alike.push({ says: xs[0].did === "removed" ? `${n} ${what} taken out` : { n, what, did: xs[0].did, values: one.values.map((v, i) => ({ ...v, ...("was" in v && xs.some((x) => (x.values[i]?.was ?? null) !== (xs[0].values[i]?.was ?? null)) ? { was: undefined, varied: true } : {}) })) }, ids: xs.map((x) => x.id), of: xs.slice(0, LISTED.shown).map((x) => said(x, def)) });
  }
  const first = [...money, ...single], room = Math.max(0, LISTED.most - first.length);
  // what is done to what stood already stands before what is new, and what is done to something new after it
  const say = (x) => said(x, defs.get(x.kind)), cut = first.slice(0, Math.max(LISTED.most, money.length)), late = (x) => x.since === true && !money.includes(x);
  return { n: items.length, of: [...cut.filter((x) => !late(x)).map(say), ...rest.slice(0, room).map((x, i) => ({ ...say(x), ...(i >= LISTED.shown ? { fold: true } : {}) })), ...cut.filter(late).map(say)], ...(alike.length ? { alike } : {}) };
}
