#!/usr/bin/env node
/**
 * The layout book's bench (docs/build/ONTOLOGY.md, "The pipeline learns"): does every client make the pipeline better
 * for the next? Twelve invented clients, one after another, each sending its invoice export from one of three
 * invented accounting systems whose column names the importer has never seen. Each file is read twice:
 *
 *   alone      as the importer reads it today, with no book: a file it cannot place is asked which column is which
 *   with book  with what every earlier client taught: the first client on a system answers once (as the owner would,
 *              by picking the four columns), the book learns the names, and each client after on that system is read
 *              with no question
 *
 * Every read is set beside the world's truth, line by line (date, amount, product), and the book is checked for
 * any value from any client's file. Every company, system, column name and customer is invented.
 *
 *   node scripts/trial/layout_bench.mjs        (about 20 seconds)
 *
 * Writes .cache/trial/layout_bench.json (out of git).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { World, dateOf } from "./world.mjs";
import { COMPANIES } from "./companies.mjs";
import { emptyBook, readInvoices } from "../../lib/layouts.js";
import { norm } from "../../lib/importer.js";

const here = fileURLToPath(import.meta.url);
const AT = 120;
const usd = (c) => `${c < 0 ? "-" : ""}${Math.floor(Math.abs(c) / 100)}.${String(Math.abs(c) % 100).padStart(2, "0")}`;
const cell = (v) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const dmy = (d) => { const [y, m, dd] = dateOf(d).split("-"); return `${dd}.${m}.${y}`; };

/**
 * Three invented systems, each naming its columns its own way. The four the importer needs are none of the names it
 * knows (lib/importer.js COLUMN_NAMES), so alone each file is asked.
 */
export const SYSTEMS = {
  fieldbook: { cols: ["Doc no", "Doc dt", "Bill-to party", "Material", "Billed qty", "Net value"], who: "Bill-to party", when: "Doc dt", what: "Material", cents: "Net value",
    row: (v, l, item) => [v.no, dateOf(v.day), v.who, item.name, l.qty, usd(l.qty * l.unit)] },
  ledgerly: { cols: ["Patron", "Posted", "Article", "Pieces", "Ext value", "Folio"], who: "Patron", when: "Posted", what: "Article", cents: "Ext value",
    row: (v, l, item) => [v.who, dateOf(v.day), item.name, l.qty, usd(l.qty * l.unit), `F${v.no}`] },
  tallyhouse: { cols: ["Voucher", "Voucher date", "Party name", "Stock item", "Billed", "Line value"], who: "Party name", when: "Voucher date", what: "Stock item", cents: "Line value",
    row: (v, l, item) => [v.no, dmy(v.day), v.who, `${item.name}`, l.qty, usd(l.qty * l.unit)] },
};

/** One client's export in its system's layout, with the truth of every line. */
function exportOf(world, sys) {
  const s = SYSTEMS[sys], rows = [s.cols], truth = new Map();
  for (const v of world.papers(AT - 1)) for (const l of v.lines) {
    rows.push(s.row(v, l, world.items.get(l.code)));
    truth.set(rows.length, { day: dateOf(v.day), cents: l.qty * l.unit, what: world.items.get(l.code).name, who: v.who });
  }
  return { text: rows.map((r) => r.map(cell).join(",")).join("\n") + "\n", truth };
}

const exactOf = (rows, truth) => rows.filter((r) => { const t = truth.get(r.line); return t && r.when === t.day && r.cents === t.cents && r.what === t.what && r.who === t.who; }).length;

export function runLayoutBench({ clients = 12 } = {}) {
  const order = Object.keys(SYSTEMS), companies = Object.values(COMPANIES);
  let book = emptyBook();
  const out = [], allCells = new Set();
  for (let i = 0; i < clients; i++) {
    const sys = order[(i * 7 + Math.floor(i / 3)) % order.length], company = companies[i % companies.length];
    const world = new World(company, { seed: 500 + i }).advanceTo(AT - 1);
    const { text, truth } = exportOf(world, sys);
    for (const line of text.split("\n").slice(1)) for (const c of line.split(",")) if (norm(c)) allCells.add(norm(c));
    const alone = readInvoices(text, emptyBook());
    // of the columns it is asked about, how many the values had already filled in right, and wrong (lib/columns.js)
    const filled = Object.entries(alone.pick?.suggest ?? {}), right = filled.filter(([k, h]) => SYSTEMS[sys][k] === h).length;
    let withBook = readInvoices(text, book, { client: `client-${i + 1}` }), answered = false;
    if (withBook.pick) {
      // the owner picks the four columns, once, as the app asks
      const s = SYSTEMS[sys];
      withBook = readInvoices(text, book, { picks: { who: s.who, when: s.when, what: s.what, cents: s.cents }, client: `client-${i + 1}` });
      answered = true;
    }
    book = withBook.book;
    out.push({ client: i + 1, company: company.key, system: sys, lines: truth.size,
      suggested: { asked: alone.pick?.missing.length ?? 0, right, wrong: filled.length - right },
      alone: { asked: Boolean(alone.ask), exact: exactOf(alone.rows, truth) },
      with_book: { asked: answered, exact: exactOf(withBook.rows, truth), taught: withBook.learned.map((l) => `${l.key}:${l.name}`) } });
  }
  const learned = Object.entries(book.names).flatMap(([k, at]) => Object.keys(at).map((n) => ({ key: k, name: n, clients: at[n].clients.length })));
  const leaked = learned.filter((l) => allCells.has(l.name) || /\d/.test(l.name));
  return { clients: out, learned, leaked };
}

async function main() {
  const r = runLayoutBench();
  console.log("Client by client, each on one of three systems the importer has never seen:");
  for (const c of r.clients) {
    console.log(`  ${String(c.client).padStart(2)} ${c.company.padEnd(9)} ${c.system.padEnd(10)} ${String(c.lines).padStart(5)} lines   alone: ${c.alone.asked ? "asked which column is which" : `read ${c.alone.exact} exact`}   with the book: ${c.with_book.asked ? `asked once, then read ${c.with_book.exact} exact` : `read ${c.with_book.exact} exact, no question`}`);
  }
  const n = r.clients.length, askedAlone = r.clients.filter((c) => c.alone.asked).length, askedBook = r.clients.filter((c) => c.with_book.asked).length;
  const lines = r.clients.reduce((s, c) => s + c.lines, 0), exact = r.clients.reduce((s, c) => s + c.with_book.exact, 0);
  console.log(`\nAsked: ${askedAlone} of ${n} alone, ${askedBook} of ${n} with the book. Lines read exactly with the book: ${exact} of ${lines}.`);
  const sum = (k) => r.clients.reduce((s, c) => s + c.suggested[k], 0);
  console.log(`Columns asked about with no book: ${sum("asked")}. Already filled in right for the owner to check: ${sum("right")}. Filled in wrong: ${sum("wrong")}.`);
  console.log(`The book holds ${r.learned.length} names; any value from any client's file in it: ${r.leaked.length}.`);
  const dir = path.join(path.dirname(here), "../../.cache/trial");
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "layout_bench.json"), JSON.stringify(r, null, 1));
}
if (process.argv[1] === here) await main();
