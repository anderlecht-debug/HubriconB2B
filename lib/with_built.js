/**
 * The map of a business with the kinds of thing its own software keeps on it (lib/built/on_map.js), for drawing alone.
 *
 *   withBuilt(ont, kinds)     the same map, whose kinds, things, linksOf, hides and describe() hold those kinds too. One that a piece keeps has `piece`, the id of
 *                             the one it opens in, and `rows`, its things by name with what each is joined to; its things are its names and how many there are
 *
 * Pure: no clock, no storage.
 */
export function withBuilt(ont, built = []) {
  if (!built.length) return ont;
  const at = new Map(built.map((k) => [k.kind, k])), kinds = { ...ont.kinds, ...Object.fromEntries(built.map((k) => [k.kind, { name: k.name, plural: k.plural, means: k.means, piece: k.piece, rows: k.rows ?? [] }])) };
  const back = (kind) => built.flatMap((k) => k.links.filter((l) => l.to === kind && k.kind !== kind).map((l) => ({ link: l.link, to: k.kind, says: "is on", many: "many", back: true })));
  return Object.assign(Object.create(ont), {
    kinds,
    things: (kind) => (at.has(kind) ? Array.from({ length: at.get(kind).count }, (_, i) => ({ _title: at.get(kind).names[i] ?? null })) : ont.things(kind)),
    linksOf: (kind) => [...(at.has(kind) ? at.get(kind).links.map((l) => ({ ...l, many: "one" })) : ont.linksOf(kind)), ...back(kind)],
    hides: (kind, ...more) => (at.has(kind) ? false : ont.hides?.(kind, ...more) ?? false),
    describe: () => {
      const d = ont.describe();
      return { ...d, kinds: [...d.kinds, ...built.map((k) => ({ kind: k.kind, name: k.name, plural: k.plural, means: k.means, count: k.count, piece: k.piece, state: "entered" }))],
        links: [...d.links, ...built.flatMap((k) => k.links.map((l) => ({ link: l.link, from: k.kind, to: l.to, says: `${k.name} ${l.says}`, pairs: l.pairs })))] };
    },
  });
}
