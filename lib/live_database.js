/**
 * The read-only database (docs/build/LIVE.md): Postgres. Hubris never writes there, held three ways: the login is
 * refused when it is able to write, every read runs inside a READ ONLY transaction, and the only statements are the
 * ones below. A table, view or column is named by the settings, checked against the database's own list and quoted;
 * no SQL comes from anyone.
 *
 * settings: { host, port, database, user, password, ca, tables: [{ table: "public.sales_lines", key: "id", changed: "updated_at" }] }
 *   changed: the column the software stamps on a row whenever it adds or changes one. Without one the whole table is
 *   read each time. A login that can write is refused, and so is a server without TLS or with a certificate that does not verify.
 *
 *   openDatabase(settings) -> a connected pg Client, on the address that was checked
 *   readTable(db, t, was, day) -> { columns, rows: [{ k, cells }], whole, keys, left }
 *     was: what the last read left (its `left`, kept in the connection's state). rows: only those changed since; whole:
 *     every row there is; neither: rows is empty and nothing changed. keys: every key there is, read once a day to see
 *     what was deleted; null on the other reads.
 */
import { createHash } from "node:crypto";
import pg from "pg";
import { LiveError, publicAddress } from "./live_net.js";

export const MAX_ROWS = 200_000;
const PAGE = 5000;
/** Read again this far behind the last stamp: a row can be saved some time after it was stamped, and clocks go back an hour. */
export const OVERLAP = "2 hours";
const TIMEOUT_MS = 60_000;

const q = (name) => `"${String(name).replace(/"/g, '""')}"`;

const digest = (cells) => createHash("sha256").update(JSON.stringify(cells)).digest("base64url").slice(0, 16);

export async function openDatabase(s, { resolve = publicAddress } = {}) {
  const to = await resolve(s.host);
  const db = new pg.Client({ host: to.address, port: s.port ?? 5432, database: s.database, user: s.user, password: s.password,
    ssl: { rejectUnauthorized: true, servername: s.host, ...(s.ca ? { ca: s.ca } : {}) },
    connectionTimeoutMillis: 15_000, statement_timeout: TIMEOUT_MS, query_timeout: TIMEOUT_MS + 5000, application_name: "hubricon-read-only" });
  db.on("error", () => { /* a dropped connection fails the query in hand, which says so */ });
  try { await db.connect(); } catch (err) {
    if (err.code === "28P01" || err.code === "28000") throw new LiveError("The database refused that login.");
    throw new LiveError(`I couldn't connect to the database (${err.code ?? err.message}).`);
  }
  return db;
}

/** Everything one read does, in one READ ONLY snapshot of the database. */
export async function inReadOnly(db, work) {
  await db.query("begin transaction isolation level repeatable read, read only");
  try {
    await db.query("set local datestyle to 'ISO, MDY'");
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

export async function readTable(db, t, was, day) {
  const { at, stamp, cols } = await shapeOf(db, t);
  const columns = cols.map((c) => c.name), key = `${q(t.key)}::text`;
  const same = was?.columns && JSON.stringify(was.columns) === JSON.stringify(columns);
  // the first read, a table whose columns changed, and a table with nothing to say what changed: from the top
  const whole = !stamp || !same || was.mark == null;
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
  let mark = was?.mark ?? null;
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
  const left = { columns, mark, swept: day, digest: null, recent: {} };
  if (!stamp) {
    // read whole each time: the same rows as last time are no news
    left.digest = digest(rows.map((r) => [r.k, r.cells]));
    return same && was.digest === left.digest ? { columns, rows: [], whole: false, keys: null, left } : { columns, rows, whole, keys: null, left };
  }
  // the rows the next read will meet again, each by what it held, so only a real change is ever news
  const digests = new Map(rows.map((r) => [r.k, digest(r.cells)]));
  if (mark != null) for (const [k] of (await db.query({ text: `select ${key} from ${at} ${since}`, values: [mark], rowMode: "array" })).rows) if (digests.has(k)) left.recent[k] = digests.get(k);
  if (whole) return { columns, rows, whole, keys: null, left };
  let keys = null;
  if (was.swept !== day) {
    const all = (await db.query({ text: `select ${key} from ${at}`, rowMode: "array" })).rows;
    keys = new Set(all.map(([k]) => k));
    if (keys.size !== all.length) throw alike();
  }
  return { columns, rows: rows.filter((r) => was.recent?.[r.k] !== digests.get(r.k)), whole, keys, left };
}
