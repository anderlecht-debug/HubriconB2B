/**
 * The costs and prices of the owner's own books that a piece reads (docs/build/BUILDER.md, section 7), as hidden money like any other: its code could write
 * one into whatever it saves. ./hidden.js sets each value a save writes beside them, and ./bridge.js veil notes which of them its code could have had.
 *
 *   bookMoney({ map, seat, manifest, through })
 *       .from               where that money is: ["item.last_cost_usd"], and [] where it reads none, or this person sees none of it
 *       .figures(n)         where a figure of any of it is this one
 *       .near(texts, named) the things of the books that these words name, whole or within a longer line, and those a link names: [{ id, e, money: [[from, n]], says }]
 *                           says: what of each everybody reads who may open the piece: { property: value }
 *
 * through: the same money where the piece reads it in what another piece wrote, and not in the books (./manifest.js booksIn): { item: ["last_cost_usd"] }.
 * The map is as this person sees it, so what they may not see is in none of this.
 */
import { fold } from "../ontology.js";
import { needsOf } from "../access.js";

const own = (o, k) => Object.hasOwn(o ?? {}, k), NONE = { from: [], figures: () => [], near: () => [] }, LONGEST = 12, WORDS = 80;
const wordsOf = (s) => fold(String(s)).replace(/[^\p{L}\p{N}]+/gu, " ").trim(), cents = (n) => Math.round(Math.abs(n) * 100) / 100;
/** Said of a thing within other words, a name has to be more than a number or a letter or two. */
const telling = (w) => w.length > 2 && /\p{L}{2}/u.test(w);
const kept = new WeakMap();   // by the map: a save of one line looks nothing up twice

export function bookMoney({ map, seat, manifest, through = {} }) {
  const reads = { ...manifest.reads }; for (const [k, ps] of Object.entries(through)) reads[k] = [...new Set([...(reads[k] ?? []), ...ps])];
  const kinds = Object.entries(reads).filter(([k]) => own(map.kinds, k)).map(([k, ps]) => {
    const whole = needsOf(k, null, map).length > 0, all = map.propertiesOf(k), sure = (p) => /_(?:usd|pct)$/.test(p) || /\$|usd/i.test(all[p]?.unit ?? "");
    const secret = ps.filter((p) => needsOf(k, p, map).length), money = secret.filter((p) => needsOf(k, p, map).every((n) => seat[n]) && all[p]?.type === "number" && (!whole || sure(p) || !secret.some(sure)));
    return { k, money, free: whole ? [] : ps.filter((p) => !secret.includes(p)) };
  }).filter((x) => x.money.length);
  if (!kinds.length) return NONE;
  const of = kept.get(map) ?? kept.set(map, new Map()).get(map), sig = JSON.stringify(kinds); let at = null;
  const index = () => {
    if (at || (at = of.get(sig))) return at; at = { figures: new Map(), names: new Map(), most: 1 }; of.set(sig, at);
    for (const { k, money, free } of kinds) for (const x of map.things(k)) {
      const has = money.filter((p) => typeof x[p] === "number" && x[p] !== 0).map((p) => [`${k}.${p}`, cents(x[p])]); if (!has.length) continue;
      const it = { id: `${k}/${x._key}`, kind: k, key: x._key, title: x._title, money: has, says: free.filter((p) => ["string", "number"].includes(typeof x[p])).map((p) => [p, x[p]]) };
      for (const [from, n] of has) for (const y of n >= 1000 && !Number.isInteger(n) ? [n, Math.round(n), Math.floor(n)] : [n]) { const s = at.figures.get(y); if (!s) at.figures.set(y, [from]); else if (!s.includes(from)) s.push(from); }
      for (const w of new Set([x._title, x._key, ...(x.code ? [x.code] : [])].map(wordsOf))) if (w) { (at.names.get(w) ?? at.names.set(w, []).get(w)).push(it); at.most = Math.min(LONGEST, Math.max(at.most, w.split(" ").length)); }
    }
    return at;
  };
  return {
    from: kinds.flatMap(({ k, money }) => money.map((p) => `${k}.${p}`)),
    figures: (n) => index().figures.get(n) ?? [],
    near(texts) {
      const { names, most } = index(), out = new Map();
      for (const s of texts) {
        const all = wordsOf(s), whole = names.get(all); for (const it of whole ?? []) out.set(it.id, it); if (whole || !all) continue;
        const ws = all.split(" ").slice(0, WORDS); for (let i = 0; i < ws.length; i += 1) for (let n = 1, w = ""; n <= most && i + n <= ws.length; n += 1) { w = w ? `${w} ${ws[i + n - 1]}` : ws[i]; if (telling(w)) for (const it of names.get(w) ?? []) out.set(it.id, it); }
      }
      return [...out.values()];
    },
  };
}
