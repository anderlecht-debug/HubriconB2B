/**
 * Which column is which, worked out from what the columns hold (docs/build/ONTOLOGY.md, "The pipeline learns"). A file
 * whose columns go by names the importer has never seen used to be met with four empty questions. This reads the values
 * and suggests the answers, so the owner checks instead of hunts. It only ever suggests: the owner's own answer is what
 * reads the file and what teaches the layout book (lib/layouts.js).
 *
 * The evidence, strongest first: the arithmetic (one column times another makes a third, line after line, so the third
 * is the amount), what stays the same down one invoice and what changes, what the values are (days, money, words), and
 * last the words of the heading. Where two columns fit equally well it says nothing.
 *
 *   headerOf(text)               -> { row, cells } | null, the row a file's columns are named in
 *   columnsHeld(text)            -> { header, cols: [{ i, heading, vals, cents, filled, days, money, pennies, firms, words, distinct }] } | null
 *   suggest(text, missing, { placed }) -> { picks: { who: "Bill-to party", ... }, also: { qty, unitCents } }
 *                                   placed: the column numbers already read by name, never suggested again
 *   examplesOf(held)             -> { heading: [three of its values] }, for the owner to know a column by
 * Pure.
 */
import { parseCents, parseCsv, parseDate } from "./bank.js";
import { COLUMN_NAMES, norm } from "./importer.js";

const ROWS = 1000;
/** A cell that reads as a value (an amount, a date, a code, a count) and not as the name of a column ("Address 2" is a name). */
const valueLike = (s) => parseCents(s) != null || parseDate(s) != null || /^\W*\d|\d{3}|[$\u20ac\u00a3]\s*\d/.test(s);

const words = (h) => ` ${String(h ?? "").replace(/([a-z\d])([A-Z])/g, "$1 $2").toLowerCase().replace(/[^a-z#%]+/g, " ").trim()} `;
/** Words of a heading that say what it is, and words that say it is something else. */
const HINT = {
  who: / (cust\w*|client\w*|account|acct|party|buyer|purchaser|patron|sold to|bill|debtor|dealer|store|outlet|company|organi[sz]ation|business|consignee|payer) /,
  when: / (inv\w*|doc\w*|bill\w*|post\w*|order\w*|txn|trans\w*|voucher|issue\w*|dated|sale|sold) /,
  what: / (item\w*|prod\w*|material\w*|article\w*|part|parts|desc\w*|stock|sku|goods|service|style|model|merch\w*|commodity|spec\w*) /,
  cents: / (nett?|ext\w*|total|value|amount|amt|line|sales?|dollars|revenue|gross|charge\w*) /,
};
const NOT = {
  who: / (rep|manager|mgr|clerk|agent|operator|person|salesperson|salesman|sales|seller|term|terms|city|state|zip|country|region|territory|via|class|type|status|memo|note\w*|address|phone|email|warehouse|branch|location|carrier|supplier|vendor|item\w*|prod\w*|desc\w*|material|unit|uom|currency|created|entered|by) /,
  when: / (due|paid|pay\w*|ship\w*|deliver\w*|need\w*|promise\w*|expir\w*|created|updated|modified|entered|request\w*|start|end|cycle|period|month|week) /,
  what: / (cust\w*|client\w*|party|buyer|rep|salesperson|term|terms|city|state|zip|country|region|via|status|address|phone|email|warehouse|location|carrier|unit|uom|currency|date|class|category|group|type|family|product line|item line|line of business) /,
  cents: / (id|no|num|number|code|#|tax|vat|gst|balance|bal|open|cost|cogs|cst|margin|profit|gp|commission|comm|disc\w*|freight|shipping|percent|%|price|rate|each|qty|quantity|units?|weight|paid|due|pay|limit|credit|wages?|salary) /,
};
/** Totals of a line that are not what the customer was charged for it. */
const NOT_SOLD = / (cost|cogs|cst|commission|comm|margin|profit|gp|tax|vat|gst|weight) /;
/** Headings of a list of something else: what was bought, who works here, what a customer may owe. */
const NOT_SALES = / (vendor\w*|supplier\w*|employee\w*|payroll|wages?|salary|credit limit) /;
/** How a business's name ends, where nothing else says a column holds businesses. */
const FIRM = /\b(inc|llc|l\.l\.c|ltd|co|corp|company|gmbh|lp|llp|plc|pllc)\.?$/i;
/** A heading that numbers the document the line is on. */
const DOC = / (inv\w*|doc\w*|voucher|folio|order|bill|ticket|ref\w*|number|num|no|#|txn|trans\w*) /;

/** A heading that names nothing ("Field C", "Column 4", "F7"). */
const SAYS_NOTHING = /^(field|col|column|data|text|value|attribute|attr|var|f|c|x)?[\s_.-]*([a-z]|\d{1,3})?$/i;

/** Words headings are made of that say nothing of which column it is. */
const PLAIN = / (ref|dt|date|day|kind|type|class|partner|pcs|cs|ea|each|name|nm|number|nbr|id|code|cd|qty|quantity|units?|uom|price|prc|rate|memo|group|family|size|colou?r|of|the|to|by|on|per) /;
/** Whether every word of a cell is a word headings are made of ("Service", "Ship date"): a customer's name is not. */
const headingWord = (s) => words(s).trim().split(" ").every((w) => [PLAIN, DOC, ...Object.values(HINT), ...Object.values(NOT)].some((rx) => rx.test(` ${w} `))) || Object.values(COLUMN_NAMES).some((names) => names.includes(norm(s)));

/**
 * The row a file names its columns in: of the rows of names before the file's first values, the one that names the most.
 * What a report was filtered by, above the headings, and a row of units under them, name less. A row whose own words
 * come again under it, in the same column, is a line of the file: then the file names no columns. null when none does.
 */
export function headerOf(text) {
  const records = parseCsv(String(text ?? "")).slice(0, 15 + ROWS).map((r) => r.cells.map((c) => String(c ?? "").trim()));
  let best = null, valued = 0;
  for (let r = 0; r < Math.min(records.length, 15); r++) {
    const cells = records[r], named = cells.filter(Boolean);
    if (named.length < 3) continue;
    // a line of values: what the report covers (its dates), above the headings, or the file's own
    // lines, which are as wide: then only a row in the words of headings is taken after it
    if (named.some(valueLike)) { valued = Math.max(valued, named.length); continue; }
    const under = records.slice(r + 1).filter((x) => x.filter(Boolean).length >= 3);
    // a heading printed again at the top of each page is the whole row again, so it is not counted against it
    const plain = named.filter(headingWord).length;
    const again = plain * 2 < named.length && under.some((x) => cells.some((c, i) => c && x[i] === c && !headingWord(c)) && !cells.every((c, i) => (x[i] ?? "") === c));
    // a word of this row that is a value anywhere under it (the customer a report was filtered by) names nothing
    const inside = named.filter((c) => !headingWord(c) && under.some((x) => x.includes(c) && !cells.every((v, i) => (x[i] ?? "") === v))).length;
    // two that name as many: the one in the words of headings, else the one nearer the values
    const n = named.length - inside;
    if (best && best.cells.join("|") === cells.join("|")) continue;   // the same row again, at the top of the next page
    if (!again && (named.length > valued || plain * 2 >= named.length) && (!best || n > best.n || (n === best.n && plain >= best.plain))) best = { row: r, cells, n, plain };
  }
  // names with no value under them name nothing we can check
  if (!best || (records.length > best.row + 1 && !records.slice(best.row + 1).some((x) => x.some((c) => c && valueLike(c))))) return null;
  return { row: best.row, cells: best.cells };
}

export function columnsHeld(text) {
  const header = headerOf(text);
  if (!header) return null;
  const body = parseCsv(String(text ?? "")).slice(header.row + 1, header.row + 1 + ROWS).filter((r) => r.cells.filter(Boolean).length > 1);
  if (!body.length) return null;
  const cols = [], seen = new Set();
  header.cells.forEach((heading, i) => {
    // two columns under one heading cannot be told apart by it, so only the first can be named
    if (!heading || seen.has(heading)) return;
    seen.add(heading);
    const vals = body.map((r) => String(r.cells[i] ?? "").trim()), said = vals.filter(Boolean), n = said.length || 1;
    const cents = vals.map((v) => (v && !parseDate(v) ? parseCents(v) : null));
    const share = (test) => said.filter(test).length / n;
    cols.push({ i, heading, vals, cents, filled: said.length / body.length, days: share((v) => parseDate(v) != null), money: cents.filter((c) => c != null).length / n,
      pennies: share((v) => /\.\d\d\b/.test(v) || /\$/.test(v)), firms: share((v) => FIRM.test(v)), distinct: new Set(said).size,
      words: share((v) => /[a-z]{2}/i.test(v) && !parseDate(v) && parseCents(v) == null) });
  });
  return { header, cols, lines: body.length };
}

/** The one with the most to say for it, when it has enough and nothing else has as much. */
function clear(scored, least) {
  const s = scored.filter((x) => x.n >= least).sort((a, b) => b.n - a.n);
  return s.length && (s.length === 1 || s[0].n > s[1].n) ? s[0].c : null;
}

/** Columns a and b that multiply to c on nearly every line: { qty, unit, total }, or null when none or more than one total does. */
function timesOf(cols) {
  const nums = cols.filter((c) => c.money >= 0.9 && c.filled >= 0.8).slice(0, 14);
  const found = [];
  for (let a = 0; a < nums.length; a++) for (let b = a + 1; b < nums.length; b++) for (const t of nums) {
    if (t === nums[a] || t === nums[b]) continue;
    let told = 0, right = 0;
    for (let r = 0; r < t.cents.length; r++) {
      const x = nums[a].cents[r], y = nums[b].cents[r], z = t.cents[r];
      // a line of one, or of nothing, fits any pair: it is no evidence
      if (x == null || y == null || z == null || x === 100 || y === 100 || !z) continue;
      told++;
      if (Math.abs((x * y) / 100 - z) <= 1 + Math.abs(x) / 200) right++;
    }
    // a count times a cost makes the line's cost, which is not what it sold for
    if (told >= 5 && right / told >= 0.95 && !NOT_SOLD.test(words(t.heading))) found.push({ pair: [nums[a], nums[b]], total: t });
  }
  if (!found.length || found.some((f) => f.total !== found[0].total)) return null;
  // the count is the one in whole numbers; where both are, their headings say
  const { pair, total } = found[0];
  const whole = (c) => c.cents.every((v) => v == null || v % 100 === 0);
  const asPrice = (c) => (/ (price|rate|each|cost|unit) /.test(words(c.heading)) ? 2 : 0) + (whole(c) ? 0 : 1) + (/ (qty|quantity|pieces|pcs|units|count|billed|shipped) /.test(words(c.heading)) ? -2 : 0);
  const [p, q] = asPrice(pair[0]) > asPrice(pair[1]) ? pair : [pair[1], pair[0]];
  return { total, ...(found.length === 1 && asPrice(p) !== asPrice(q) ? { qty: q, unit: p } : {}) };
}

/** The lines under each value of a column, where a value has more than one. */
function together(d) {
  const groups = new Map();
  d.vals.forEach((v, r) => { if (v) (groups.get(v) ?? groups.set(v, []).get(v)).push(r); });
  return [...groups.values()].filter((g) => g.length > 1);
}
const steadyIn = (many) => Object.assign((c) => many.filter((g) => g.every((r) => c.vals[r] === c.vals[g[0]])).length / many.length, { docs: many.length });

/** For each worded column, how often it stays the same down the lines of one document. null: no document has two lines. */
function steadyWithin(cols) {
  for (const d of cols.filter((c) => DOC.test(words(c.heading)) && c.days < 0.5 && c.filled >= 0.8 && c.distinct > 2)) {
    const many = together(d);
    if (many.length >= 5) return steadyIn(many);
  }
  // no heading names the document: its number is the one whose lines all sit together, each number on one day only
  const days = cols.filter((c) => c.days >= 0.9 && c.distinct > 2);
  for (const d of cols.filter((c) => c.words < 0.3 && c.days < 0.5 && c.pennies < 0.1 && c.filled >= 0.95)) {
    const many = together(d);
    if (many.length < 5 || many.some((g) => g[g.length - 1] - g[0] !== g.length - 1)) continue;
    const steady = steadyIn(many);
    if (days.some((c) => steady(c) >= 0.98)) return steady;
  }
  return null;
}

export function suggest(text, missing, { placed = [] } = {}) {
  const held = columnsHeld(text), picks = {}, also = {};
  if (!held || held.cols.some((c) => NOT_SALES.test(words(c.heading)))) return { picks, also, held };
  const free = new Set(held.cols.filter((c) => !placed.includes(c.i)));
  const take = (key, c, into = picks) => { if (c && free.has(c)) { into[key] = c.heading; free.delete(c); } };
  const said = (key, c) => {
    const h = words(c.heading);
    // an extended price is the line's amount, not the price of one; the invoice's own day comes before an order's
    if (key === "cents" && / ext\w* /.test(h) && !/ cost /.test(h)) return 3;
    return (HINT[key].test(h) ? 2 : 0) - (NOT[key].test(h) ? 3 : 0) + (key === "when" && / inv\w* /.test(h) ? 1 : 0);
  };

  if (missing.includes("when")) {
    const days = [...free].filter((c) => c.days >= 0.9 && c.filled >= 0.6);
    // a day by any other name is still the day, when it is the only one
    take("when", days.length === 1 && said("when", days[0]) >= 0 ? days[0] : clear(days.map((c) => ({ c, n: said("when", c) })), 1)
      ?? clear(days.map((c) => ({ c, n: said("when", c) })), 0));
  }
  const times = timesOf(held.cols), steady = steadyWithin(held.cols);
  if (missing.includes("cents")) {
    if (times && free.has(times.total)) take("cents", times.total);
    else {
      const money = [...free].filter((c) => c.money >= 0.9 && c.filled >= 0.8 && c.days < 0.1);
      const best = (clear(money.map((c) => ({ c, n: said("cents", c) + (c.pennies >= 0.5 ? 1 : 0)
        // a figure that is the same on every line of an invoice is the invoice's, not the line's
        - (steady && steady(c) >= 0.98 ? 4 : 0) })), 1));
      // two figures a line and no heading that says which is the amount: nothing here can tell them apart
      if (best && (said("cents", best) > 0 || money.length < 2)) take("cents", best);
    }
  }
  // no day or no amount to be found: this may not be a list of sales at all, and a guess at the rest would say it is
  if ((missing.includes("cents") && !picks.cents) || !held.cols.some((c) => c.days >= 0.8)) return { picks: {}, also, held };
  if (times?.qty && free.has(times.qty) && free.has(times.unit)) { take("qty", times.qty, also); take("unitCents", times.unit, also); }

  const texts = [...free].filter((c) => c.words >= 0.7 && c.filled >= 0.6 && c.distinct > 1);
  // under headings that name nothing, the only words that hold for a whole invoice are who it was for, when there are
  // many of them for the invoices (drivers and salespeople are few). A second such column leaves it to the owner
  const whole = steady ? texts.filter((c) => steady(c) >= 0.98) : [];
  const alone = whole.length === 1 && whole[0].distinct >= Math.max(10, steady.docs / 4) && SAYS_NOTHING.test(whole[0].heading) ? whole[0] : null;
  const whoN = (c) => said("who", c) + (c === alone ? 1 : 0) + (c.firms >= 0.2 ? 2 : 0) + (steady ? (steady(c) >= 0.98 ? 1 : -2) : 0);
  // where a file has an item's code and its words, the words are the product
  const codes = (c) => c.vals.filter((v) => /\d/.test(v) && !/\s/.test(v)).length > c.vals.length / 2;
  const whatN = (c) => said("what", c) - (codes(c) ? 1 : 0) - (c.firms >= 0.2 ? 2 : 0) + (steady ? (steady(c) < 0.9 ? 1 : -1) : 0);
  if (missing.includes("who")) take("who", clear(texts.map((c) => ({ c, n: whoN(c) })), 2));
  if (missing.includes("what")) take("what", clear(texts.filter((c) => free.has(c) && (c.distinct >= 10 || !SAYS_NOTHING.test(c.heading))).map((c) => ({ c, n: whatN(c) })), steady ? 1 : 2));
  return { picks, also, held };
}

/** Three of each column's values, different ones, so its owner knows it when they see it. */
export const examplesOf = (held) => Object.fromEntries((held?.cols ?? []).map((c) => [c.heading, [...new Set(c.vals.filter(Boolean))].slice(0, 3).map((v) => v.slice(0, 40))]));
