/** A rule's own words for a kind's properties, put under their new names. On its own, because lib/own_kind.js is read in the browser too and lib/rule_book.js runs on the server. */
export function renameInRules(rules, kind, to) {
  if (!Array.isArray(rules)) return rules;
  const now = (p) => to[p] ?? p, keys = (o, f) => Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [f(k), v]));
  return rules.map((r) => {
    if (!r?.do) return r;
    const mine = r.of === kind, d = r.do;
    return { ...r, ...(mine ? { where: (r.where ?? []).map((w) => ({ ...w, property: now(w.property) })), did: (r.did ?? []).map((l) => (l.property ? { ...l, property: now(l.property) } : l)) } : {}),
      do: { ...d, ...(mine && d.property ? { property: now(d.property) } : {}), ...(d.fill ? { fill: Object.fromEntries(Object.entries(d.kind === kind ? keys(d.fill, now) : d.fill).map(([k, f]) => [k, mine && f.from === "prop" ? { ...f, p: now(f.p) } : f])) } : {}) } };
  });
}
