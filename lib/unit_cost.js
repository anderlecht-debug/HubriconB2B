/**
 * What one of something costs, to the part of a cent where the file gives it. A screw at $0.0345 and one at $0.0352 are
 * 2% apart; kept as 3 and 4 cents they read as a rise of a third. A line keeps the cents (unitCents), and beside them the
 * dollars as the file wrote them where those have a part of a cent (unitExact): lib/importer.js, lib/bill_import.js.
 *
 *   centsEach(line)      one, in cents: exact where the file gave it so. null where the line carries no price, or
 *                        one the person it is worked out for may not see (veiled, lib/access.js blind)
 *   usdEach(line)        the same in dollars
 *   roundedAway(line)    true where only the rounded cents were kept (a line read before 2026-12-22, a paper, a
 *                        connection) and the line's amount shows a part of a cent went missing. Such a line still says
 *                        what it cost, but no rise is read from it: nobody knows how big it was. Never at $10 and up, where
 *                        half a cent cannot move a rise anybody would see
 *   partOfCent(dollars)  true where an amount is not whole cents
 *   priceSaid(dollars)   "$19.19", and "$0.0345" only where it has the part of a cent
 *
 * Pure: no clock, no storage, no network.
 */
export const partOfCent = (v) => typeof v === "number" && Math.abs(v * 100 - Math.round(v * 100)) > 1e-6;
export const centsEach = (r) => (r?.veiled ? null : r?.unitExact != null ? Math.round(r.unitExact * 1e6) / 1e4 : r?.unitCents ?? null);
export const usdEach = (r) => (r?.veiled ? null : r?.unitExact != null ? Math.round(r.unitExact * 1e6) / 1e6 : r?.unitCents == null ? null : r.unitCents / 100);

/** From $10 up, half a cent is under a twentieth of a percent: a price kept to the cent says its rise as well as anybody could read it. */
const MATTERS = 1000;
export function roundedAway(r) {
  if (!r || r.unitExact != null || r.unitCents == null) return false;
  if (Math.abs(r.unitCents) >= MATTERS) return false;
  // with no quantity the amount says nothing, and under a dollar half a cent is too much not to know
  if (!r.qty || r.cents == null) return r.unitCents > 0 && r.unitCents < 100;
  const n = Math.abs(r.qty), off = Math.abs(n * r.unitCents - Math.abs(r.cents));
  return off > 0.5 + 1e-6 && off <= n / 2 + 0.5;   // further off than half a cent on each is a discount or freight, not rounding
}

export const priceSaid = (v) => `${v < 0 ? "-" : ""}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: !partOfCent(v) ? 2 : Math.abs(v) < 0.01 ? 6 : 4 })}`;
