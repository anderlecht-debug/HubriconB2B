/**
 * What a maker's own sales use up, as lines like the sales themselves: selling 10 pails of paint uses 31 gallons of resin.
 *
 *   usedRows(rows, recipes, named)   recipes: [{ made, item, qty_per }], the materials the owner entered (lib/ontology.js,
 *                                    material). named(name) gives a material the code its bills and counts carry it under. A
 *                                    material made of others uses those too
 *
 * lib/came.js reads it to say what unit a material is bought in, and lib/stock.js to say how fast it goes. Pure.
 */
const word = (x) => String(x ?? "").replace(/\s+/g, " ").trim().toLowerCase();

export function usedRows(rows, recipes = [], named = (x) => x) {
  const by = new Map();
  for (const r of recipes) if (r?.made && r.item && r.qty_per > 0) { const k = word(r.made), l = by.get(k); if (l) l.push(r); else by.set(k, [r]); }
  if (!by.size) return [];
  const out = [];
  const use = (row, name, qty, depth) => {
    for (const r of by.get(word(name)) ?? []) {
      const code = named(r.item), used = qty * r.qty_per;
      out.push({ line: row.line, invoice: row.invoice, when: row.when, who: row.who, code, what: r.item, qty: used, cents: 0, used: true });
      if (depth < 5) use(row, code, used, depth + 1);
    }
  };
  for (const row of rows) if (row.qty) use(row, by.has(word(row.code)) ? row.code : row.what, row.qty, 0);
  return out;
}
