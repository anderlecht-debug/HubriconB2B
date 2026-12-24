/**
 * The owner's files as real systems and real people write them (docs/build/ONTOLOGY.md, "The pipeline, measured"). The
 * invented world (scripts/trial/world.mjs) writes clean files; an owner's are not. This writes the same truth with the
 * mess a small business's exports carry, each kind seeded and switchable, and keeps the truth beside every line so a
 * reader of the files can be judged line for line:
 *
 *   names     a customer typed more than one way over the years ("HARLOW MACHINE", "Harlow Machine, Inc.",
 *             "Harlow Machine LLC"); a supplier named one way on its bills and another on its statements
 *   codes     supplier bill lines with no product code, the product named the supplier's way
 *   twice     the last three weeks of invoices exported again and pasted under the first export
 *   format    the export's own layout: the world's plain one, QuickBooks' Sales by Customer Detail, or Xero's invoice
 *             export (ContactName, InventoryItemCode, UnitAmount)
 *
 *   messyFiles(world, day, { format, names, codes, twice })
 *     -> { invoices, bills, receivables (QuickBooks and Xero: the invoices' due dates and payments, else null), truth: { invoices: Map(file line -> { no, who, day, code, cents } | null), bills: Map },
 *          canon: { customer: Map(fold(spelling) -> true name), supplier: Map } }
 *
 * Every company and name is invented.
 */
import { dateOf, HISTORY_DAYS } from "./world.mjs";

const fold = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
const usd = (c) => `${c < 0 ? "-" : ""}${Math.floor(Math.abs(c) / 100)}.${String(Math.abs(c) % 100).padStart(2, "0")}`;
const cell = (v) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const mdy = (d) => { const [y, m, dd] = dateOf(d).split("-"); return `${m}/${dd}/${y}`; };
const title = (s) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** The ways a person types one business's name: case, a suffix, "&" for "and", a stray period, a dropped letter. */
export function spellings(name, u) {
  const out = [];
  const add = (s) => { if (s !== name && !out.includes(s)) out.push(s); };
  add(name.toUpperCase());
  add(`${name}${[", Inc.", " Inc", " LLC", " Co.", ", LLC"][Math.floor(u("suffix") * 5)]}`);
  if (name.includes("&")) add(name.replace("&", "and")); else if (/ and /i.test(name)) add(name.replace(/ and /i, " & "));
  const w = name.split(" ");
  if (w[0].length > 5) { const i = 1 + Math.floor(u("typo") * (w[0].length - 2)); add([w[0].slice(0, i) + w[0].slice(i + 1), ...w.slice(1)].join(" ")); }
  return out;
}

/** The supplier's way of naming a product on its bill: no commas, "box of" as "bx", grade as "gr". */
const theirWay = (name) => name.replace(/,/g, "").replace(/\bbox of\b/gi, "bx").replace(/\bgrade\b/gi, "gr").replace(/\bpack of\b/gi, "pk").replace(/\s+/g, " ");

export function messyFiles(world, day, { format = "full", names = true, codes = true, twice = true } = {}) {
  const until = day - 1, u = (...k) => world.u("mess", ...k), item = (code) => world.items.get(code);
  const canon = { customer: new Map(), supplier: new Map() };
  // each account: a third are typed more than one way, and a variant is on about a third of their invoices
  const typed = new Map();
  for (const a of world.accounts) {
    canon.customer.set(fold(a.name), a.name);
    const vs = names && u("typed", a.i) < 0.35 ? spellings(a.name, (k) => u(k, a.i)).slice(0, 1 + Math.floor(u("how many", a.i) * 2)) : [];
    for (const v of vs) canon.customer.set(fold(v), a.name);
    typed.set(a.name, vs);
  }
  const whoOn = (v) => { const vs = typed.get(v.who) ?? []; return vs.length && u("variant", v.no) < 0.33 ? vs[Math.floor(u("which", v.no) * vs.length)] : v.who; };

  let vs = world.papers(until);
  if (twice) vs = [...vs, ...vs.filter((v) => v.day > until - 21)];
  const truth = { invoices: new Map(), bills: new Map() };
  const rows = [];
  const push = (r, t = null) => { rows.push(r); truth.invoices.set(rows.length, t); };
  const T = (v, l) => ({ no: v.no, who: v.who, day: v.day, code: l.code, cents: l.qty * l.unit, ...(v.credit ? { credit: true } : {}) });
  if (format === "qbo") {
    // Sales by Customer Detail: a heading row per customer as typed, its lines under it, a total row
    push([world.c.business]); push(["Sales by Customer Detail"]); push([`${mdy(-HISTORY_DAYS)} - ${mdy(until)}`]); push([]);
    push(["", "Date", "Transaction Type", "Num", "Product/Service", "Memo/Description", "Qty", "Sales Price", "Amount", "Balance"]);
    const by = new Map();
    for (const v of vs) { const w = whoOn(v); by.set(w, [...(by.get(w) ?? []), v]); }
    for (const [who, list] of [...by].sort()) {
      push([who]);
      let bal = 0;
      for (const v of list) for (const l of v.lines) { bal += l.qty * l.unit; push(["", mdy(v.day), v.credit ? "Credit Memo" : "Invoice", v.no, `${l.code} ${item(l.code).name}`, item(l.code).name, l.qty, usd(l.unit), usd(l.qty * l.unit), usd(bal)], T(v, l)); }
      push([`Total for ${who}`, "", "", "", "", "", "", "", usd(bal), ""]);
    }
  } else if (format === "xero") {
    push(["*ContactName", "EmailAddress", "*InvoiceNumber", "*InvoiceDate", "*DueDate", "InventoryItemCode", "*Description", "*Quantity", "*UnitAmount", "LineAmount", "Currency"]);
    for (const v of vs) { const w = whoOn(v); for (const l of v.lines) push([w, "", v.credit ? v.no : `INV-${v.no}`, mdy(v.day), v.credit ? "" : mdy(v.due), l.code, item(l.code).name, l.qty, usd(l.unit), usd(l.qty * l.unit), "USD"], T(v, l)); }
  } else {
    push(["Invoice No", "Invoice Date", "Customer", "Customer No", "Product Code", "Product", "Qty", "Unit Price", "Line Amount", "Terms", "Due Date", "Paid Date"]);
    for (const v of vs) { const w = whoOn(v); for (const l of v.lines) push([v.no, dateOf(v.day), w, v.whoNo, l.code, item(l.code).name, l.qty, usd(l.unit), usd(l.qty * l.unit), v.credit ? "" : "Net 30", v.credit ? "" : dateOf(v.due), v.credit ? dateOf(v.day) : v.paidDay <= until ? dateOf(v.paidDay) : ""], T(v, l)); }
  }
  const invoices = rows.map((r) => r.map(cell).join(",")).join("\n") + "\n";

  // bills: a supplier typed its own way on some bills; a third of the lines carry no code and the supplier's name for it
  const supVariant = new Map();
  for (const s of new Set(world.bills.map((b) => b.supplier))) {
    canon.supplier.set(fold(s), s);
    const v = names ? (u("sup", s) < 0.5 ? title(s) : `${title(s)} Co.`) : null;
    if (v) { canon.supplier.set(fold(v), s); supVariant.set(s, v); }
  }
  const brows = [["Bill No", "Bill Date", "Supplier", "Product Code", "Product", "Qty", "Unit Cost", "Amount"]];
  truth.bills.set(1, null);
  for (const b of world.bills.filter((x) => x.day <= until)) {
    const sup = supVariant.has(b.supplier) && u("supline", b.no) < 0.5 ? supVariant.get(b.supplier) : b.supplier;
    const bare = codes && u("bare", b.no, b.code) < 0.33;
    brows.push([b.no, dateOf(b.day), sup, bare ? "" : b.code, bare ? theirWay(b.what) : b.what, b.qty, usd(b.unit), usd(b.cents)]);
    truth.bills.set(brows.length, { no: b.no, supplier: b.supplier, day: b.day, code: b.code, cents: b.cents });
  }
  // what the customers owe: the sales report says nothing of due dates or payments, so the systems that write one
  // give a second export of the invoices with their due dates and the payments that cleared them
  const own = world.invoices.filter((v) => v.day <= until);
  let rec = null;
  if (format === "qbo") {
    // Invoices and Received Payments: a heading per customer, each invoice, the payment under it
    rec = [[world.c.business], ["Invoices and Received Payments"], [`${mdy(-HISTORY_DAYS)} - ${mdy(until)}`], [], ["", "Date", "Transaction Type", "Num", "Due Date", "Amount", "Open Balance"]];
    const by = new Map();
    for (const v of own) { const w = whoOn(v); by.set(w, [...(by.get(w) ?? []), v]); }
    for (const [who, list] of [...by].sort()) {
      rec.push([who]);
      for (const v of list) {
        const paid = v.paidDay <= until;
        rec.push(["", mdy(v.day), "Invoice", v.no, mdy(v.due), usd(v.cents), usd(paid ? 0 : v.cents)]);
        if (paid) rec.push(["", mdy(v.paidDay), "Payment", "", "", usd(-v.cents), ""]);
      }
      rec.push([`Total for ${who}`]);
    }
  } else if (format === "xero") {
    // the invoice list: each invoice, what is still due on it and the day it was paid in full
    rec = [["InvoiceNumber", "ContactName", "InvoiceDate", "DueDate", "Total", "AmountDue", "FullyPaidOnDate"]];
    for (const v of own) { const paid = v.paidDay <= until; rec.push([`INV-${v.no}`, whoOn(v), mdy(v.day), mdy(v.due), usd(v.cents), usd(paid ? 0 : v.cents), paid ? mdy(v.paidDay) : ""]); }
  }
  const receivables = rec ? rec.map((r) => r.map(cell).join(",")).join("\n") + "\n" : null;
  return { invoices, bills: brows.map((r) => r.map(cell).join(",")).join("\n") + "\n", receivables, truth, canon };
}
