/**
 * What the owner says became of a purchase order (docs/build/HANDS.md): it came, it is still coming on a day, or it was
 * canceled. Kept in the business's setup as setup.order_marks and laid over the owner's own purchase orders, so the map,
 * what is on hand, this week's orders and the supplier's page all read the one answer.
 *
 *   withMarks(inputs)                          the inputs with each mark on its line: received (a day it was marked in here),
 *                                              expected (the day they were told) or canceled (the day it was)
 *   markLines(inputs, lines, { did, day, on }) { marks, was }: the setup's marks with these lines marked, and what stood on
 *                                              them before, for an undo. did: came, coming, canceled, or open to take one off
 *   putBack(marks, was)                        the marks as they stood before one of them was made
 *
 * A mark is known by the order's own number, supplier, item and day, never by its line in the file: the next file puts
 * another order on that line. A line the file itself says is in was received, whatever was said here before.
 * The day somebody pressed "It came" is not the day it came, so it teaches no supplier's usual days (lib/model.js,
 * lib/stock.js). Pure: no clock, no storage, no network.
 */
const fold = (s) => String(s ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const MOST = 1000;
export const signOf = (p) => JSON.stringify([fold(p.po), fold(p.supplier), fold(p.code ?? p.what), p.ordered ?? null]);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const good = (m) => m && typeof m.sign === "string" && ["came", "coming", "canceled"].includes(m.did) && DAY.test(m.day ?? "");
const marksOf = (setup) => (Array.isArray(setup?.order_marks) ? setup.order_marks : []).filter(good);

export function withMarks(inputs) {
  const marks = marksOf(inputs?.setup);
  if (!marks.length || !inputs.pos?.length) return inputs;
  const by = new Map(marks.map((m) => [m.sign, m]));
  return { ...inputs, pos: inputs.pos.map((p) => {
    const m = p.received ? null : by.get(signOf(p));
    if (!m) return p;
    return { ...p, mark: m.did, ...(m.did === "came" ? { received: m.day } : m.did === "coming" ? { expected: m.day } : { canceled: m.day }) };
  }) };
}

export function markLines(inputs, lines, { did, day, on }) {
  const want = new Set(lines), signs = [...new Set((inputs.pos ?? []).filter((p) => want.has(p.line)).map(signOf))], had = marksOf(inputs.setup);
  const was = signs.map((sign) => had.find((m) => m.sign === sign) ?? { sign, did: "open" }), rest = had.filter((m) => !signs.includes(m.sign));
  return { marks: did === "open" ? rest : [...rest, ...signs.map((sign) => ({ sign, did, day, at: on }))].slice(-MOST), was };
}
export const putBack = (setup, was) => [...marksOf(setup).filter((m) => !was.some((w) => w.sign === m.sign)), ...was.filter(good)];
