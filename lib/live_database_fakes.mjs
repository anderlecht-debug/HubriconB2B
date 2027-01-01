/**
 * An invented Postgres, answered in memory, for the tests and the browser journeys of the owner's database screen
 * (docs/build/LIVE.md). It knows the statements lib/live_database.js sends and no others: a new one fails here until it
 * is added. That those statements mean to a real Postgres what they mean here is held by lib/live_database.test.mjs.
 *
 *   fakeDatabase({ tables, password, writes, refuse }) -> { openDatabase, sent, opened, tables }
 *     tables: { "public.sales": { columns: [[name, type]], key: "id" | null, rows: [[text]] } }      password: the one it takes
 *     writes: a table the login may change, or null      refuse(settings) -> an error to open with, or nothing
 */
import { LiveError } from "./live_net.js";

const name = (at) => at.replace(/"/g, "");

export function fakeDatabase({ tables, password = "right", writes = null, refuse = () => null }) {
  const sent = [], opened = [];
  const told = (sql, values, cursor) => {
    const rows = (r) => ({ rows: r, rowCount: r.length }), from = name(sql.match(/ from ("[^ ]+)/)?.[1] ?? ""), t = tables[from];
    const at = (c) => t.columns.findIndex(([n]) => n === name(c));
    if (/^(begin|set local|savepoint|rollback|select set_config|close)/.test(sql)) return rows([]);
    if (/rolsuper/.test(sql)) return rows([{ admin: false, writes }]);
    if (/^select c\.oid/.test(sql)) return rows(Object.keys(tables).map((k) => ({ oid: k, table: k, schema: k.split(".")[0], name: k.split(".")[1] })));
    if (/^select a\.attrelid/.test(sql)) return rows(Object.entries(tables).flatMap(([oid, x]) => x.columns.map(([n, type]) => ({ oid, name: n, type }))));
    if (/^select i\.indrelid/.test(sql)) return rows(Object.entries(tables).filter(([, x]) => x.key).map(([oid, x]) => ({ oid, name: x.key })));
    if (/^select a\.attname/.test(sql)) return rows((tables[values.join(".")]?.columns ?? []).map(([n, type]) => ({ name: n, type })));
    if (/ is null limit 1$/.test(sql)) return rows(t.rows.filter((r) => r[at(sql.match(/where ("[^"]+")/)[1])] == null).slice(0, 1));
    if (/count\(distinct/.test(sql)) { const c = at(sql.match(/distinct ("[^"]+")/)[1]); return rows([{ alone: new Set(t.rows.map((r) => r[c])).size === t.rows.length }]); }
    if (/^select count\(\*\)::int/.test(sql)) return rows([{ n: t.rows.length }]);
    if (/^declare changed_rows/.test(sql)) { const k = at(sql.match(/select ("[^"]+")/)[1]); cursor.rows = t.rows.map((r) => [r[k], null, ...r]); return rows([]); }
    if (/^fetch/.test(sql)) return rows(cursor.rows.splice(0));
    if (/ limit \d+$/.test(sql)) return rows(t.rows);
    throw new Error(`the invented database doesn't know: ${sql}`);
  };
  return {
    sent, opened, tables,
    async openDatabase(s) {
      opened.push(s);
      const no = refuse(s);
      if (no) throw no;
      if (s.password !== password) throw Object.assign(new LiveError("The database refused that login."), { field: "password" });
      const cursor = {};
      return { async query(q, values) { const sql = (q.text ?? q).trim(); sent.push(sql); return told(sql, values ?? q.values, cursor); }, async end() {} };
    },
  };
}

/** A made-up shop's database: what it sold, what it bought, the same invoices again without their items, its bank, its staff. */
export function shopTables() {
  const sold = Array.from({ length: 24 }, (_, i) => [`${i + 1}`, `D-${100 + Math.floor(i / 2)}`, `2026-${i < 12 ? "10" : "11"}-${String((i % 12) + 2).padStart(2, "0")}`, ["Database Test Fabrication", "Marlow Test Works", "Pike Test Supply"][Math.floor(i / 2) % 3], `B${i % 2}`, i % 2 ? "Hex nut" : "Hex bolt", "10", "2.00", "20.00"]);
  return {
    "public.sales_lines": { key: "id", columns: [["id", "integer"], ["invoice_no", "text"], ["invoice_date", "date"], ["customer", "text"], ["product_code", "text"], ["product", "text"], ["qty", "numeric"], ["unit_price", "numeric"], ["line_amount", "numeric"]], rows: sold },
    "public.invoices": { key: "id", columns: [["id", "integer"], ["invoice_no", "text"], ["invoice_date", "date"], ["customer", "text"], ["product", "text"], ["amount", "numeric"]], rows: sold.filter((_, i) => i % 2 === 0).map((r) => [r[0], r[1], r[2], r[3], "Invoice total", "40.00"]) },
    "public.bank_feed": { key: "id", columns: [["id", "integer"], ["date", "date"], ["description", "text"], ["debit", "numeric"], ["credit", "numeric"], ["balance", "numeric"]], rows: [["1", "2026-11-02", "CHECK 1041", "120.00", "", "880.00"], ["2", "2026-11-03", "DEPOSIT", "", "400.00", "1280.00"]] },
    "public.staff": { key: "id", columns: [["id", "integer"], ["first_name", "text"], ["phone", "text"]], rows: [["1", "Sam", "555-0100"], ["2", "Lee", "555-0101"]] },
  };
}
