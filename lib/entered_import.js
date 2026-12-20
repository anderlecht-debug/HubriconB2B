/**
 * The sheets a maker or a wholesaler keeps beside their books, read into the four kinds of thing the ontology holds as
 * entered (lib/ontology.js THINGS: agreed_price, quote, job, material). The proving ground found four gaps with nowhere
 * to live (docs/build/PROVING.md, round three: a price agreed with one customer, a maker's cost from its materials, a
 * material running short, quotes); the ontology gives them a shape, and this fills it from the spreadsheet the owner
 * already keeps, so nobody types them in again. Pure, like lib/importer.js: no clock, no storage, no network.
 *
 * A sheet missing a column a kind needs is asked for it by name, never guessed at (the importer's rule). Every row keeps
 * the sheet's own line, so whatever is built on it can cite where it came from.
 *
 *   KINDS                         the four kinds, each { name, cols: { field: [header names] }, needs: [fields] }
 *   kindOfSheet(text)             the kind a sheet's headers fit best, or null
 *   importEntered(text, kind, { sentOn })   -> { rows, ask, notes }: rows shaped to the ontology's fields, dates as YYYY-MM-DD,
 *                                   dollars as numbers; ask is one sentence when the sheet can't be read
 */
import { parseCents, parseCsv, parseDate } from "./bank.js";

const norm = (h) => String(h ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const ACCOUNT = ["customer", "customername", "account", "accountname", "client", "clientname", "company", "billto", "soldto"];
const ITEM = ["item", "itemcode", "itemno", "sku", "productcode", "partno", "partnumber", "product", "productname", "itemname"];
const STATUS = ["status", "stage", "outcome", "result", "state"];
const ORDER = ["order", "orderno", "ordernumber", "salesorder", "sono", "invoice", "invoiceno", "invoicenumber"];

/** At most this many rows of one kind (lib/ontology.js MAX_ENTERED). */
export const MAX_ROWS = 500;

export const KINDS = {
  agreed_price: {
    name: "agreed prices",
    cols: {
      account: ACCOUNT, item: ITEM,
      unit_price_usd: ["contractprice", "agreedprice", "netprice", "specialprice", "customerprice", "unitprice", "price", "rate"],
      from: ["effectivedate", "effective", "startdate", "validfrom", "from", "start", "datefrom"],
      to: ["enddate", "expirydate", "expires", "expiry", "validto", "validuntil", "to", "end", "dateto"],
      note: ["note", "notes", "memo", "comment", "comments"],
    },
    needs: ["account", "item", "unit_price_usd"],
    // the day it holds from is asked for, but a price list without one holds from the day it was sent
    said: { account: "the customer", item: "the item", unit_price_usd: "the agreed price" },
  },
  quote: {
    name: "quotes",
    cols: {
      quote: ["quoteno", "quotenumber", "quote", "quoteid", "estimateno", "estimatenumber", "estimate", "proposalno"],
      account: ACCOUNT,
      date: ["quotedate", "estimatedate", "datequoted", "datesent", "date", "created", "createddate"],
      item: ITEM.filter((x) => !["product", "productname", "itemname"].includes(x)),
      what: ["description", "scope", "what", "itemdescription", "job", "work", "product", "productname", "itemname"],
      total_usd: ["quotetotal", "estimatetotal", "total", "amount", "value", "quotevalue", "price"],
      status: STATUS,
      decided: ["decided", "closeddate", "dateclosed", "datewon", "datelost", "wondate", "lostdate", "closed", "decisiondate"],
      order: ORDER,
    },
    needs: ["account", "date", "total_usd"],
    said: { account: "the customer", date: "the day it was given", total_usd: "what it came to" },
  },
  job: {
    name: "jobs",
    cols: {
      job: ["jobno", "jobnumber", "job", "jobid", "workorder", "workorderno", "wo", "wono", "mo", "manufacturingorder"],
      account: ACCOUNT,
      item: ITEM.filter((x) => !["product", "productname", "itemname"].includes(x)),
      what: ["description", "what", "itemdescription", "product", "productname", "itemname"],
      qty: ["qty", "quantity", "units", "qtyordered"],
      price_usd: ["price", "amount", "value", "jobvalue", "total", "sellprice"],
      due: ["duedate", "due", "shipdate", "promisedate", "requireddate", "deliverydate", "needby"],
      done: ["done", "completed", "datecompleted", "completeddate", "finished", "datefinished", "shipped", "dateshipped"],
      status: STATUS,
      order: ORDER,
    },
    needs: ["account", "due"],
    said: { account: "the customer", due: "the day it is due" },
  },
  material: {
    name: "materials",
    cols: {
      made: ["parent", "parentitem", "assembly", "finisheditem", "finishedgood", "made", "product", "productcode", "productname", "item", "itemcode"],
      item: ["component", "componentcode", "material", "materialcode", "part", "partno", "ingredient", "rawmaterial", "input"],
      qty_per: ["qtyper", "quantityper", "qtyperunit", "perunit", "usage", "qty", "quantity", "amount"],
      unit_cost_usd: ["unitcost", "costeach", "cost", "componentcost", "materialcost"],
    },
    needs: ["made", "item", "qty_per"],
    said: { made: "the item it goes into", item: "the material", qty_per: "how much goes into one" },
  },
};

const MONEY = new Set(["unit_price_usd", "total_usd", "price_usd", "unit_cost_usd"]);
const NUMBER = new Set(["qty", "qty_per"]);
const DATE = new Set(["from", "to", "date", "decided", "due", "done"]);
const ID = { agreed_price: "id", quote: "quote", job: "job", material: "id" };
const PREFIX = { agreed_price: "AP-", quote: "Q-", job: "J-", material: "M-" };

/** Each field's column in a header row; a column is taken once, the kinds' own order deciding ties. */
function columnsOf(header, kind) {
  const h = header.map(norm), taken = new Set(), out = {};
  // the narrow names first: a "Component" is a material before a "Product" is what it goes into
  const order = kind === "material" ? ["item", "made", "qty_per", "unit_cost_usd"] : Object.keys(KINDS[kind].cols);
  for (const f of order) for (const name of KINDS[kind].cols[f]) {
    const i = h.findIndex((x, j) => x === name && !taken.has(j));
    if (i >= 0) { out[f] = i; taken.add(i); break; }
  }
  return out;
}

const listSaid = (xs) => (xs.length === 1 ? xs[0] : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** The kind whose needed columns a sheet's header carries, the most of its other columns breaking a tie; null if none. */
export function kindOfSheet(text) {
  const records = parseCsv(text);
  if (!records.length) return null;
  let best = null;
  for (const kind of Object.keys(KINDS)) {
    const c = columnsOf(records[0].cells, kind);
    if (!KINDS[kind].needs.every((f) => c[f] != null)) continue;
    const score = Object.keys(c).length;
    if (!best || score > best.score) best = { kind, score };
  }
  return best?.kind ?? null;
}

const statusOf = (kind, s, done) => {
  const v = norm(s);
  if (kind === "quote") return /^(won|accepted|closedwon|approved|ordered|converted|yes)$/.test(v) ? "won" : /^(lost|declined|rejected|closedlost|cancelled|canceled|no|expired)$/.test(v) ? "lost" : "open";
  return done || /^(done|complete|completed|closed|shipped|finished|invoiced)$/.test(v) ? "done" : "open";
};

export function importEntered(text, kind, { sentOn = null } = {}) {
  const k = KINDS[kind];
  if (!k) return { rows: [], ask: "I don't know that kind of sheet.", notes: [] };
  const records = parseCsv(text);
  if (records.length < 2) return { rows: [], ask: "This file is empty.", notes: [] };
  const cols = columnsOf(records[0].cells, kind);
  const missing = k.needs.filter((f) => cols[f] == null);
  if (missing.length) return { rows: [], ask: `I can't read these ${k.name} yet. I need ${listSaid(missing.map((f) => k.said[f]))} on each line.`, notes: [] };
  const rows = [], notes = [];
  let undated = 0;
  let skipped = 0;
  for (const rec of records.slice(1)) {
    const cell = (f) => (cols[f] == null ? "" : String(rec.cells[cols[f]] ?? "").trim());
    const row = { line: rec.line };
    for (const f of Object.keys(cols)) {
      const v = cell(f);
      if (v === "") continue;
      if (MONEY.has(f)) { const c = parseCents(v); if (c != null) row[f] = c / 100; }
      else if (NUMBER.has(f)) { const n = Number(v.replace(/,/g, "")); if (Number.isFinite(n)) row[f] = n; }
      else if (DATE.has(f)) { const d = parseDate(v); if (d) row[f] = d; }
      else row[f] = v.replace(/\s+/g, " ");
    }
    if (!k.needs.every((f) => row[f] != null) || /^(grand\s+)?totals?\b/i.test(String(row.account ?? row.made ?? ""))) { skipped++; continue; }
    if (kind === "quote" || kind === "job") row.status = statusOf(kind, row.status, row.done);
    if (kind === "material" && row.qty_per <= 0) { skipped++; continue; }
    // the ontology needs the day an agreed price holds from (lib/ontology.js THINGS.agreed_price): the day the sheet came
    if (kind === "agreed_price" && !row.from && sentOn) { row.from = sentOn; undated++; }
    row[ID[kind]] ??= `${PREFIX[kind]}${rows.length + 1}`;
    rows.push(row);
    if (rows.length >= MAX_ROWS) break;
  }
  if (rows.length >= MAX_ROWS && records.length - 1 > MAX_ROWS) notes.push(`Only the first ${MAX_ROWS} ${k.name} were read.`);
  if (skipped) notes.push(`${plural(skipped, "line")} without ${listSaid(k.needs.map((f) => k.said[f]))} ${skipped === 1 ? "was" : "were"} left out.`);
  if (undated) notes.push(`${plural(undated, "price")} with no day it holds from ${undated === 1 ? "is" : "are"} read as holding from the day the sheet came, ${sentOn}.`);
  if (kind === "agreed_price" && rows.some((r) => !r.from)) return { rows: [], ask: "I need the day each agreed price holds from, or the day this sheet was sent.", notes };
  return { rows, ask: rows.length ? null : `I found no line with ${listSaid(k.needs.map((f) => k.said[f]))}.`, notes };
}
