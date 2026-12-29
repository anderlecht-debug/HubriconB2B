/**
 * An invented janitorial supplier whose customers send a lot back, for lib/orders.test.mjs: every line is marked with what
 * it is as it is made, so the truth is counted from the marks and never from anything the product reads. No real company.
 *   returnsCompany({ codes, numbers }) -> { rows, raw, asOf, day }
 *   raw: { who, when, item, qty, cents, order (its invoice, or its customer's day where there is none) or null, is: "bought" | "back" | "beside" }
 */
export const ITEMS = [["HS-1", "Hand soap, 1 gal", 1450], ["HS-5", "Hand soap, 5 gal", 5200], ["TL-33", "Trash liners, 33 gal", 2850], ["PT-6", "Paper towels, 6 roll", 1990], ["DG-1", "Degreaser, 1 gal", 2375], ["MB-2", "Mop and bucket set", 6890], ["FW-5", "Floor wax, 5 gal", 9400]];
const NAMES = ["Pellam Inn", "Sefton Clinic", "Trewin Schools", "Bexley Bakery", "Halcyon Gym", "Corran Hotel", "Marlow Print", "Ashby Farms", "Linton Marine", "Wexham Cafe", "Dunmore Brewing", "Orford Church", "Kelby Dental", "Fallow Motors", "Ridley Library", "Tarrant Foods"];
const END = "2026-11-19";

export function returnsCompany({ codes = true, numbers = true } = {}) {
  let s = 90210; const u = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
  const day = (ago) => new Date(Date.parse(END) - ago * 864e5).toISOString().slice(0, 10), raw = []; let no = 3000, cm = 700;
  const put = (who, ago, it, qty, is, { invoice = null, order = null, cents = it[2] * qty, what = it[1] } = {}) => raw.push({ who, ago, when: day(ago), item: what, code: what === it[1] ? it[0] : null, qty, each: it[2], cents, invoice, order, is });
  const orderAt = (who, ago) => { const invoice = numbers ? `I${no++}` : null; return { invoice, order: `${who}|${invoice ?? day(ago)}` }; };
  /** Goods sent back: on a credit note of its own, some days later. */
  const back = (who, ago, it, qty = 1) => put(who, ago, it, -qty, "back", { invoice: numbers ? `CM${cm++}` : null });
  for (const [c, who] of NAMES.entries()) {
    const likes = ITEMS.filter(() => u() < 0.55), stop = u() < 0.35 ? 45 + Math.floor(u() * 120) : 0, step = 11 + Math.floor(u() * 24);
    if (!likes.length) likes.push(ITEMS[c % ITEMS.length]);
    for (let a = 420 - Math.floor(u() * 50); a >= stop; a -= step + Math.floor(u() * 7)) {
      const at = orderAt(who, a), on = likes.filter(() => u() < 0.65); if (!on.length) on.push(likes[0]);
      for (const it of on) put(who, a, it, 1 + Math.floor(u() * 4), "bought", at);
      // a line sent back on the same invoice, a free sample, and a tenth off, each on an order that still is one
      if (u() < 0.12) put(who, a, on[0], -1, "back", at.invoice ? at : {});
      if (u() < 0.08) put(who, a, likes[0], 1, "beside", { ...at, cents: 0 });
      if (u() < 0.08) put(who, a, ["", "", 0], null, "beside", { ...at, what: "Trade discount 10%", cents: -300 });
      // and what comes back later, on a paper of its own: nothing else is bought that day
      if (u() < 0.4) { const b = a - 3 - Math.floor(u() * 5); if (b >= 0 && !raw.some((r) => r.who === who && r.ago === b)) back(who, b, on[0]); }
    }
  }
  // the ones the tester found: last bought long ago and sent something back this week; one order and one return; two orders in a day; only ever a credit
  for (let a = 340; a >= 100; a -= 20) put("Return Street Diner", a, ITEMS[0], 3, "bought", orderAt("Return Street Diner", a));
  back("Return Street Diner", 5, ITEMS[0]);
  put("Once Back Bakery", 61, ITEMS[1], 2, "bought", orderAt("Once Back Bakery", 61)); back("Once Back Bakery", 40, ITEMS[1]);
  put("Credit Only Cafe", 33, ITEMS[2], -1, "back", { invoice: numbers ? `CM${cm++}` : null });
  for (const a of [200, 160, 120, 80, 21]) put("Steady Steakhouse", a, ITEMS[3], 2, "bought", orderAt("Steady Steakhouse", a));
  put("Closing Day Co", 0, ITEMS[0], 1, "bought", orderAt("Closing Day Co", 0));
  raw.sort((a, b) => b.ago - a.ago);
  const rows = raw.map((r, i) => ({ line: i + 2, who: r.who, whoNo: null, when: r.when, what: r.item, ...(codes && r.code ? { code: r.code } : {}), qty: r.qty, unitCents: r.cents === 0 ? 0 : r.qty == null ? null : r.each, cents: r.cents, ...(r.invoice ? { invoice: r.invoice } : {}) }));
  raw.forEach((r, i) => { r.line = i + 2; });
  return { rows, raw, asOf: END, day };
}
