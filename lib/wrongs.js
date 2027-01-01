/**
 * A bill or an invoice that looks wrong (lib/odd.js) and what was kept about it (lib/ontology.js dispute_bill,
 * fix_invoice, mark_fixed). The paper stays in the owner's files as it was, so what was kept is found again by the paper's
 * number and what is wrong with it, or by what it is off by where the paper has no number.
 *
 *   keptWrong(ont, r, worth)   r: a find of lib/odd.js. The newest correction kept about it, or null
 *   offBy(worth)               what it is off by, to the cent, or null
 *
 * Pure: no clock, no storage, no network.
 */
import { WRONGS, fold } from "./ontology.js";

export const offBy = (worth) => (worth > 0 ? Math.round(worth * 100) / 100 : null);
export function keptWrong(ont, r, worth) {
  const off = offBy(worth), of = r.of === "supplier" ? "supplier" : "account";
  return ont.things("correction").findLast((c) => c.wrong === WRONGS[r.what] && c[of] != null && ont.same(r.of, c[of]) === r.who
    && (r.no != null ? c.paper === String(r.no) : c.paper == null && off != null && c.amount_usd === off)
    && (r.what === "twice" || c.item == null || [c.code, c.item].some((v) => v != null && fold(v) === r.item))) ?? null;
}
