/**
 * What the owner's own customer list says of each customer, for the map's own places for it: the payment terms and the kind of business
 * (docs/build/ONTOLOGY.md, "Everything at once"). The list stays a list of theirs; this only reads it.
 *
 *   ofCustomers(setup)   Map of each customer, by the name the files use, folded, to { kind, terms_days }
 *   termsOf(setup, name) one customer's terms in days: set by hand, else in the setup, else on the list; null where nothing says
 *   termsIn(words)       "Net 45", "2% 10, net 30", "30 days" and "Due on receipt" as days from the invoice, or null where they are no such number
 *
 * A list of customers is one that goes by the customer, or one called that with a line for each: a job list with a "Type" says what the job
 * is. Two lines that disagree about one customer say nothing, and of two lists the newer one is read. What is set by hand stands over both
 * (lib/model.js, setup.edits in lib/ontology.js). Pure.
 */
import { joins } from "./resolve.js";
import { fold } from "./trade_words.js";

const said = (p) => fold(p.replace(/_/g, " "));
const TERMS = /^(?:(?:payment|pay|customer|credit|invoice|billing|net) )?(?:terms|net|net days)(?: (?:days|of payment))?$|^days to pay$/, KIND = /^(?:(?:customer|cust|client|account|business|company) )?(?:type|kind|class|category|segment|industry|sector|trade)(?: of (?:business|customer|client|account|company))?$/;
const CUSTOMERS = /\b(?:customers?|clients?|accounts?|buyers?)\b/i;
const AT_ONCE = /^(?:(?:due |payable |payment |pay |net )?(?:up)?on (?:receipt|delivery)|due (?:now|immediately)|immediate(?:ly)?|c\.?o\.?d\.?|cash on delivery|pre ?-?pa(?:y|id|yment)|in advance|cash|net 0)$/;
export function termsIn(given) {
  if (typeof given === "number") return Number.isInteger(given) && given >= 0 && given <= 365 ? given : null;
  const w = fold(given).replace(/[.;]+$/, "").trim(); if (!w) return null;
  if (AT_ONCE.test(w)) return 0;
  // the end of a month, or a day of the next, is no count of days from the invoice
  if (/\b(?:eom|e\.o\.m|month|prox\w*|then|deposit|half|balance)\b|50 ?\/ ?50/.test(w)) return null;
  const m = /\bnet[ -]*(\d{1,3})\b/.exec(w) ?? /^n ?\/? ?(\d{1,3})$/.exec(w) ?? /^(\d{1,3})(?: ?days?(?: net)?)?$/.exec(w);
  return m && +m[1] <= 365 ? +m[1] : null;
}

export function termsOf(setup, name) {
  const at = fold(name), hand = (Array.isArray(setup?.edits) ? setup.edits : []).findLast((e) => e?.kind === "customer" && e.property === "terms_days" && fold(e.key) === at && Number.isFinite(e.value));
  const kept = (Array.isArray(setup?.accounts) ? setup.accounts : []).find((a) => fold(a?.name) === at)?.terms_days;
  return hand?.value ?? (Number.isFinite(kept) ? kept : null) ?? ofCustomers(setup).get(at)?.terms_days ?? null;
}
export function ofCustomers(setup) {
  const out = new Map(), told = joins(setup?.aliases?.customer), day = (id) => setup.pile?.[id]?.day ?? "";
  for (const [id, k] of Object.entries(setup?.kinds ?? {}).sort(([a], [b]) => (day(a) < day(b) ? -1 : day(a) > day(b) ? 1 : 0))) {
    const link = (Array.isArray(k?.links) ? k.links : []).find((l) => l?.to === "customer"), rows = Array.isArray(setup.entered?.[id]) ? setup.entered[id] : [];
    if (!link || !rows.length || !(link.by === k.key || CUSTOMERS.test(`${k.name} ${k.plural}`))) continue;
    const props = Object.keys(k.properties ?? {}).filter((p) => p !== link.by), terms = props.find((p) => TERMS.test(said(p))), kind = props.find((p) => KIND.test(said(p)));
    if (!terms && !kind) continue;
    const by = Map.groupBy(rows.filter((r) => typeof r?.[link.by] === "string"), (r) => { const f = fold(r[link.by]); return fold(told.get(f) ?? f); });
    // a list called their customers with several lines for most of them is a log of something else
    if (link.by !== k.key && by.size < rows.length * 0.9) continue;
    const one = (vs) => { const s = new Map(vs.filter((v) => v != null && v !== "").map((v) => [fold(v), v])); return s.size === 1 ? [...s.values()][0] : null; };
    for (const [who, xs] of by) {
      const at = { kind: kind ? one(xs.map((r) => (typeof r[kind] === "string" ? r[kind].slice(0, 60) : null))) : null, terms_days: terms ? one(xs.map((r) => termsIn(r[terms]))) : null }, had = out.get(who) ?? {};
      out.set(who, { kind: at.kind ?? had.kind ?? null, terms_days: at.terms_days ?? had.terms_days ?? null });
    }
  }
  return out;
}
