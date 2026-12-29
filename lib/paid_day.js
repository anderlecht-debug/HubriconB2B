/**
 * Which paid days are believed (docs/build/ONTOLOGY.md, "What is owed"). An export of March made in late April says what was
 * paid all through April, so a paid day is believed up to the day the file was sent, however long after its last invoice. Only
 * one later than that can't have happened yet: it is kept on its line as paidAhead, not counted, and said by name.
 *
 *   doubtPaid(rows, sent) -> { rows, said }     a file's lines on the day it is sent, and the sentences that name the ones doubted
 *   believed(rows, most) -> rows                lines kept before this was asked of a file: a paid day after `most` is doubted too
 * Pure.
 */
const NAMED = 5;
const dayOf = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const usd = (c) => `${c < 0 ? "-" : ""}$${(Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const doubted = ({ paid, ...r }) => ({ ...r, paidAhead: paid });
export const believed = (rows, most) => (most && rows?.some((r) => r.paid > most) ? rows.map((r) => (r.paid > most ? doubted(r) : r)) : rows);

export function doubtPaid(rows, sent) {
  const out = believed(rows, sent), ahead = out === rows ? [] : out.filter((r) => r.paidAhead);
  const said = ahead.slice(0, NAMED).map((r) => `${r.who}, ${r.what}, ${usd(r.cents)}${r.invoice ? `, invoice ${r.invoice}` : ` on ${dayOf(r.when)}`}: the file says it was paid on ${dayOf(r.paidAhead)}, which is still to come, so it counts as not paid.`);
  if (ahead.length > NAMED) said.push(`${(ahead.length - NAMED).toLocaleString("en-US")} more lines have a paid day still to come, and count as not paid.`);
  return { rows: out, said };
}
