/**
 * What somebody entered here and somebody took back out: a job logged, a quote, an agreed price, a material, what a customer said, a wrong bill
 * (docs/build/ACCESS.md, "Taking out what was logged"). It waits whole in setup.taken_out, like a line of the business's own lists, so it can go back.
 *
 *   TAKES_OUT                             the kinds, each with the form that enters one: whoever may enter one may take one out, for one entered by mistake
 *   lineOut(setup, kind, i, { at, by })   -> setup, with entry i waiting, a quote with its lines
 *   linesOutOf(setup, { role, me, day })  [{ kind, key, at, said, who, mine, lately }], those this person may put back, the newest first: the owner any, anybody
 *                                         else what they took out themselves, as for a file (lib/files_sent.js). lately: in the last week
 *   lineBack(setup, { kind, key, at })    -> setup with it on the map again, or null where it isn't waiting any more
 * Pure.
 */
import { THINGS, fold, mayTake, takenOut } from "./ontology.js";

export const TAKES_OUT = { agreed_price: "set_agreed_price", quote: "log_quote", job: "log_job", material: "add_material", answer: "heard_from", correction: "fix_invoice" };
const WEEK = 7 * 86400000, listOf = (setup, kind) => (Array.isArray(setup?.entered?.[kind]) ? setup.entered[kind] : []);
const keyOf = (kind, row) => String(THINGS[kind].key(row)), ofQuote = (row) => (l) => fold(l?.quote) === fold(row.quote);

export function lineOut(setup, kind, i, { at = null, by = null } = {}) {
  const row = listOf(setup, kind)[i], entered = { ...setup.entered, [kind]: listOf(setup, kind).filter((_, j) => j !== i) }, out = { ...(setup.taken_out ?? {}) };
  const wait = (k, rows) => { out[k] = [...takenOut(setup, k), ...rows.map((r) => ({ row: r, at, ...(by ? { by } : {}) }))]; };
  wait(kind, [row]);
  const lines = kind === "quote" ? listOf(setup, "quote_line").filter(ofQuote(row)) : [];
  if (lines.length) { entered.quote_line = listOf(setup, "quote_line").filter((l) => !lines.includes(l)); wait("quote_line", lines); }
  return { ...setup, entered, taken_out: out };
}

export function linesOutOf(setup, { role = "owner", me = null, day = "", kinds = Object.keys(TAKES_OUT) } = {}) {
  return kinds.filter((k) => Object.hasOwn(TAKES_OUT, k) && mayTake(role, TAKES_OUT[k])).flatMap((kind) => takenOut(setup, kind).map((o) => {
    const mine = me != null && o.by?.id != null && String(o.by.id) === String(me);
    return { kind, key: keyOf(kind, o.row), at: o.at ?? null, said: THINGS[kind].title(o.row), who: mine ? "You" : o.by?.name ?? (o.by?.role ? `Your ${o.by.role} person` : "Somebody"), mine, lately: !day || !o.at || Date.parse(day) - Date.parse(String(o.at).slice(0, 10)) <= WEEK };
  })).filter((o) => role === "owner" || o.mine).sort((a, b) => String(b.at ?? "").localeCompare(String(a.at ?? "")));
}

export function lineBack(setup, { kind, key, at }) {
  const outs = takenOut(setup, kind), o = outs.findLast((x) => keyOf(kind, x.row) === String(key) && String(x.at ?? "") === String(at ?? ""));
  if (!o) return null;
  const entered = { ...(setup.entered ?? {}), [kind]: [...listOf(setup, kind), o.row] }, out = { ...setup.taken_out, [kind]: outs.filter((x) => x !== o) };
  const waits = kind === "quote" ? takenOut(setup, "quote_line") : [], lines = waits.filter((x) => ofQuote(o.row)(x.row));
  if (lines.length) { entered.quote_line = [...listOf(setup, "quote_line"), ...lines.map((x) => x.row)]; out.quote_line = waits.filter((x) => !lines.includes(x)); }
  return { setup: { ...setup, entered, taken_out: out }, row: o.row, said: THINGS[kind].title(o.row) };
}

const PREFIX = { quote: "Q-", quote_line: "L-", job: "J-", agreed_price: "A-", material: "M-", answer: "S-", correction: "F-" };
/** A new entered thing's number: the next free one of its kind, Q-1, Q-2 and on. One that was taken out keeps its number, so no number is ever given twice. */
export function nextId(kind, list, setup = null) {
  const keyField = Object.keys(THINGS[kind].fields)[0], all = [...list, ...takenOut(setup, kind).map((o) => o.row)], taken = new Set(all.map((r) => String(r?.[keyField] ?? "")));
  let i = all.length + 1;
  while (taken.has(`${PREFIX[kind] ?? ""}${i}`)) i++;
  return `${PREFIX[kind] ?? ""}${i}`;
}
