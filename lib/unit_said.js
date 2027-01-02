/**
 * The unit of a number of theirs, said wherever the number is: "1 yr" on the list is "1 yr" on a board, on paper and in a
 * spreadsheet's heading too, or a term of a year reads as the number one.
 *
 *   ownUnit(unit, name)   the unit to say beside the number, or null: dollars, percents, days and counts are said their own
 *                         way, and a heading that already has the unit in it ("Weight lb") does not say it twice
 *   withUnit(said, unit, name)   the number, already written, with it
 */
const OTHERWISE = new Set(["$", "%", "days", "count", "number", "units"]), LONG = 12;
export function ownUnit(unit, name = "") {
  if (!unit || OTHERWISE.has(unit) || unit.length > LONG) return null;
  return ` ${String(name ?? "").replace(/[_()]/g, " ").toLowerCase()} `.includes(` ${unit.toLowerCase().replace(/s$/, "")}`) ? null : unit;
}
export const withUnit = (said, unit, name) => { const u = ownUnit(unit, name); return u ? `${said} ${u}` : said; };
