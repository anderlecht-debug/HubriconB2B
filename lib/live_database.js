/**
 * The read-only database (docs/build/LIVE.md): Postgres. Hubris never writes there, held three ways: the login is
 * refused when it is able to write, every read runs inside a READ ONLY transaction, and the only statements are the
 * ones below. A table, view or column is named by the settings, checked against the database's own list and quoted;
 * no SQL comes from anyone.
 *
 * settings: { host, port, database, user, password, ca, tables: [{ table: "public.sales_lines", key: "id", changed: "updated_at" }] }
 *   timezone: the business's own ("America/Chicago"), where the database keeps moments and not days; else the server's
 *   changed: the column the software stamps on a row whenever it adds or changes one. Without one the whole table is
 *   read each time. A login that can write is refused, and so is a server without TLS or with a certificate that does not verify.
 *
 *   openDatabase(settings) -> a connected pg Client, on the address that was checked
 *   readTable(db, t, was, { day, known }) -> { columns, rows: [{ k, cells }], whole, keys, left }
 *     was: the `left` of the last read, kept in the connection's state; known: the keys it left us holding.
 *     whole: rows is every row there is (the first read of each day, and any read with nothing to tell what changed).
 *     Otherwise rows is what changed, and keys every key there is where rows may have gone, or null.
 */
import pg from "pg";
import { LiveError, publicAddress } from "./live_net.js";

export const MAX_ROWS = 200_000;
const PAGE = 5000;
/** Read again this far behind the last stamp: a row can be saved some time after it was stamped, and clocks go back an hour. */
export const OVERLAP = "2 hours";
const TIMEOUT_MS = 60_000;

const q = (name) => `"${String(name).replace(/"/g, '""')}"`;

export async function openDatabase(s, { resolve = publicAddress } = {}) {
  const to = await resolve(s.host);
  const db = new pg.Client({ host: to.address, port: s.port ?? 5432, database: s.database, user: s.user, password: s.password,
    ssl: { rejectUnauthorized: true, servername: s.host, ...(s.ca ? { ca: s.ca } : {}) },
    connectionTimeoutMillis: 15_000, statement_timeout: TIMEOUT_MS, query_timeout: TIMEOUT_MS + 5000, application_name: "hubricon-read-only" });
  db.on("error", () => { /* a dropped connection fails the query in hand, which says so */ });
  try { await db.connect(); } catch (err) {
    if (err.code === "28P01" || err.code === "28000") throw new LiveError("The database refused that login.");
    throw new LiveError(`I couldn't connect to the database (${err.code ?? "it closed the connection"}).`);
  }
  return db;
}

/** Everything one read does, in one READ ONLY snapshot of the database. */
export async function inReadOnly(db, work, { timezone } = {}) {
  await db.query("begin transaction isolation level repeatable read, read only");
  try {
    await db.query("set local datestyle to 'ISO, MDY'");
    if (timezone) await db.query("select set_config('TimeZone', $1, true)", [timezone]).catch(() => { throw new LiveError("The database doesn't know that time zone. I need one such as America/Chicago."); });
    const { rows: [w] } = await db.query(`select
      (select rolsuper or rolcreaterole or rolcreatedb from pg_roles where rolname = current_user) as admin,
      (select format('%I.%I', n.nspname, c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where c.relkind in ('r', 'p', 'v', 'm', 'f') and n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
          and (has_table_privilege(c.oid, 'insert, update, delete, truncate') or has_any_column_privilege(c.oid, 'insert, update')) limit 1) as writes`);
    if (w.admin || w.writes) throw new LiveError(`That login can change ${w.writes ?? "the database"}. I only take one that can read and nothing else.`);
    return await work();
  } finally { await db.query("rollback").catch(() => {}); }
}

async function shapeOf(db, t) {
  const [schema, name] = t.table.includes(".") ? t.table.split(/\.(.*)/s) : ["public", t.table];
  const { rows } = await db.query(`select a.attname as name, format_type(a.atttypid, null) as type from pg_attribute a
    join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = $1 and c.relname = $2 and a.attnum > 0 and not a.attisdropped
      and has_column_privilege(c.oid, a.attnum, 'select') order by a.attnum`, [schema, name]);
  if (!rows.length) throw new LiveError(`I can't see a table called ${t.table} with that login.`);
  for (const c of [t.key, t.changed]) if (c && !rows.some((r) => r.name === c)) throw new LiveError(`${t.table} has no column called ${c}.`);
  const stamp = t.changed && rows.find((r) => r.name === t.changed).type;
  if (stamp && !/^(timestamp|date)/.test(stamp)) throw new LiveError(`${t.changed} in ${t.table} isn't a date and time, so I can't tell from it what changed.`);
  return { at: `${q(schema)}.${q(name)}`, stamp, cols: rows };
}

export async function readTable(db, t, was, { day, known = new Set() }) {
  const { at, stamp, cols } = await shapeOf(db, t);
  const columns = cols.map((c) => c.name), key = `${q(t.key)}::text`;
  const same = was?.columns && JSON.stringify(was.columns) === JSON.stringify(columns);
  // once a day from the top, which finds what a stamp cannot: a row saved with an old stamp, or changed with none
  const whole = !stamp || !same || was.mark == null || was.day !== day;
  if (stamp && (await db.query(`select 1 from ${at} where ${q(t.changed)} is null limit 1`)).rowCount) {
    throw new LiveError(`Some rows of ${t.table} have nothing in ${t.changed}, so a change to them would be missed. Pick another column, or leave it out and I'll read the whole table each time.`);
  }
  // a day is read as the day the database itself says it is
  const cells = cols.map((c) => (/^(timestamp|date)/.test(c.type) ? `to_char(${q(c.name)}, 'YYYY-MM-DD')` : `${q(c.name)}::text`));
  const order = stamp ? `${q(t.changed)}, ${q(t.key)}` : q(t.key);
  const since = `where ${q(t.changed)} >= $1::${stamp} - interval '${OVERLAP}'`, where = whole ? "" : since;
  // a row stamped in the future never moves the mark, or everything saved until that day would be missed
  const said = stamp ? `case when ${q(t.changed)} <= now() then ${q(t.changed)}::text end` : "null";
  await db.query(`declare changed_rows no scroll cursor for select ${key}, ${said}, ${cells.join(", ")} from ${at} ${where} order by ${order}`, whole ? [] : [was.mark]);
  const alike = () => new LiveError(`${t.key} isn't one of a kind for each row of ${t.table}, so I can't tell its rows apart.`);
  const rows = [], seen = new Set();
  let mark = whole ? null : was.mark;
  for (;;) {
    const got = await db.query({ text: `fetch ${PAGE} from changed_rows`, rowMode: "array" });
    for (const [k, m, ...c] of got.rows) {
      if (k == null || seen.has(k)) throw alike();
      seen.add(k); rows.push({ k, cells: c });
      if (m != null) mark = m;
    }
    if (rows.length > MAX_ROWS) throw new LiveError(`${t.table} has more than ${MAX_ROWS.toLocaleString("en-US")} rows to read. Point me at a view of the years that matter.`);
    if (got.rows.length < PAGE) break;
  }
  await db.query("close changed_rows");
  const { rows: [{ n }] } = await db.query(`select count(*)::int as n from ${at}`), left = { columns, mark, n, day };
  if (whole) return { columns, rows, whole, keys: null, left };
  // rows gone, or put back under new keys (software that edits an invoice by deleting its lines and adding them again)
  if (n === was.n && rows.every((r) => known.has(r.k))) return { columns, rows, whole, keys: null, left };
  const all = (await db.query({ text: `select ${key} from ${at}`, rowMode: "array" })).rows, keys = new Set(all.map(([k]) => k));
  if (keys.size !== all.length) throw alike();
  // a row that is new to us but stamped long ago: asked for by its key
  const missed = [...keys].filter((k) => !known.has(k) && !seen.has(k));
  for (let i = 0; i < missed.length; i += PAGE) {
    for (const [k, ...c] of (await db.query({ text: `select ${key}, ${cells.join(", ")} from ${at} where ${key} = any($1)`, values: [missed.slice(i, i + PAGE)], rowMode: "array" })).rows) rows.push({ k, cells: c });
  }
  return { columns, rows, whole, keys, left };
}
