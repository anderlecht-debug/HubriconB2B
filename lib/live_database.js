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
 *   findTables(db, { read, until }) -> { found: [{ table, key, changed, kind, n, like }], left: [{ table, why }], other, more }
 *     every table and view the login may read, tried on its first rows with the importers, so an owner is asked for a
 *     login and nothing about what is inside. found: read as one of the kinds a connection may fill, with a column that
 *     tells its rows apart. left: such a table that can't be read, and why. other: how many are about something else.
 *     more: how many it had no time to look at (until, in ms). Run inside inReadOnly, as every read is
 */
import pg from "pg";
import { LiveError, publicAddress } from "./live_net.js";
import { LIVE_KINDS, csvOf, datesOf, isoDates } from "./live.js";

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
  try { await db.connect(); } catch (err) { throw refused(err); }
  return db;
}

/** Why it didn't open, in words, with the box to put right (field) where it is one the owner filled in. */
function refused(err) {
  const say = (words, field) => Object.assign(new LiveError(words), { field }), code = String(err.code ?? "");
  if (code === "28P01" || code === "28000") return say("The database refused that login.", "password");
  if (code === "3D000") return say("There is no database of that name there.", "name");
  if (OWN_CERTIFICATE.test(code)) return say("I couldn't connect to the database: its certificate is one its own company made, so I can't tell it is really yours. Paste that certificate here and I will.", "ca");
  if (code === "ERR_TLS_CERT_ALTNAME_INVALID") return say("I couldn't connect to the database: its certificate is for another address.", "address");
  if (/does not support SSL/i.test(err.message)) return say("I couldn't connect to the database: it doesn't encrypt what it sends, so I won't send it a password.");
  if (/^E(CONNREFUSED|TIMEDOUT|HOSTUNREACH)$/.test(code) || /timeout/i.test(err.message)) return say("I couldn't connect to the database: nothing answered. It may let in only the addresses it knows.", "address");
  return say(`I couldn't connect to the database (${code || "it closed the connection"}).`);
}
const OWN_CERTIFICATE = /^(SELF_SIGNED_CERT_IN_CHAIN|DEPTH_ZERO_SELF_SIGNED_CERT|UNABLE_TO_VERIFY_LEAF_SIGNATURE|UNABLE_TO_GET_ISSUER_CERT(_LOCALLY)?)$/;

/** Everything one read does, in one READ ONLY snapshot of the database. */
export async function inReadOnly(db, work, { timezone } = {}) {
  await db.query("begin transaction isolation level repeatable read, read only");
  try {
    await db.query("set local datestyle to 'ISO, MDY'");
    if (timezone) await db.query("select set_config('TimeZone', $1, true)", [timezone]).catch(() => { throw Object.assign(new LiveError("The database doesn't know that time zone. I need one such as America/Chicago."), { field: "timezone" }); });
    const { rows: [w] } = await db.query(`select
      (select rolsuper or rolcreaterole or rolcreatedb from pg_roles where rolname = current_user) as admin,
      (select format('%I.%I', n.nspname, c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where c.relkind in ('r', 'p', 'v', 'm', 'f') and n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
          and (has_table_privilege(c.oid, 'insert, update, delete, truncate') or has_any_column_privilege(c.oid, 'insert, update')) limit 1) as writes`);
    if (w.admin || w.writes) throw new LiveError(`That login can change ${w.writes ?? "the database"}. I only take one that can read and nothing else.`);
    return await work();
  } finally { await db.query("rollback").catch(() => {}); }
}

/** A day is read as the day the database itself says it is. */
const cellsOf = (cols) => cols.map((c) => (/^(timestamp|date)/.test(c.type) ? `to_char(${q(c.name)}, 'YYYY-MM-DD')` : `${q(c.name)}::text`));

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
  const cells = cellsOf(cols);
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

const SAMPLE = 200, MOST_TABLES = 300;
/** What software calls the column it stamps when a row changes. When a row was made says nothing of a change to it. */
const STAMPED = /^(last)?(updated?|modified|modification|changed?|edited|write)(at|on|date|time|datetime|timestamp|ts)?$|^(date|time)(updated|modified|changed)$|^lastupdate(d)?(at|on|date|time)?$/;
/** A column that may tell rows apart where the database itself promises none, as in a view. */
const NAMES_A_ROW = /(^|_)(id|uuid|guid|key)$|[a-z]I[dD]$|^ID$/;
const plain = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

export async function findTables(db, { read, until = Infinity }) {
  const { rows: all } = await db.query(`select c.oid, format('%s.%s', n.nspname, c.relname) as table, n.nspname as schema, c.relname as name
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'p', 'v', 'm', 'f') and not c.relispartition and n.nspname !~ '^pg_|[.]' and n.nspname <> 'information_schema'
      and has_schema_privilege(n.oid, 'usage') and has_any_column_privilege(c.oid, 'select')
      and not exists (select 1 from pg_depend d where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.deptype = 'e')
    order by c.reltuples desc, 2`);
  const tables = all.slice(0, MOST_TABLES), oids = tables.map((t) => t.oid);
  const { rows: cols } = await db.query(`select a.attrelid as oid, a.attname as name, format_type(a.atttypid, null) as type from pg_attribute a
    where a.attrelid = any($1::oid[]) and a.attnum > 0 and not a.attisdropped and has_column_privilege(a.attrelid, a.attnum, 'select') order by a.attrelid, a.attnum`, [oids]);
  const { rows: ones } = await db.query(`select i.indrelid as oid, a.attname as name from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
    where i.indrelid = any($1::oid[]) and i.indisunique and i.indisvalid and i.indnkeyatts = 1 and i.indpred is null and i.indexprs is null and a.attnotnull
    order by i.indisprimary desc, a.attnum`, [oids]);
  const found = [], left = [];
  let other = 0, looked = 0;
  await db.query("set local statement_timeout = 5000");
  for (const t of tables) {
    if (Date.now() > until) break;
    looked++;
    // a view that fails, or that takes too long, is left out alone: the savepoint keeps the rest of the look going
    await db.query("savepoint look");
    try {
      const got = await lookAt(db, t, cols.filter((c) => c.oid === t.oid), ones.filter((k) => k.oid === t.oid).map((k) => k.name), read);
      if (got.why) left.push({ table: t.table, why: got.why }); else if (got.kind) found.push({ table: t.table, ...got }); else other++;
    } catch (err) {
      if (!err.code) throw err;   // not the database's own answer: the connection is gone
      console.error(`live look: a table left out (${err.code})`);   // never its name or what it said
      left.push({ table: t.table, why: err.code === "57014" ? "it took too long to answer" : "it wouldn't open" });
    }
    await db.query("rollback to savepoint look");
  }
  return { found, left, other, more: all.length - looked };
}

async function lookAt(db, t, cols, ones, read) {
  if (cols.length < 2) return {};
  const at = `${q(t.schema)}.${q(t.name)}`, names = cols.map((c) => c.name);
  const { rows } = await db.query({ text: `select ${cellsOf(cols).join(", ")} from ${at} limit ${SAMPLE}`, rowMode: "array" });
  if (!rows.length) return {};
  const text = csvOf(names, rows), dates = datesOf(text), r = read(isoDates(text, dates.d && !dates.m ? "d" : "m"));
  // the bank is never read through a connection, and never offered
  if (!LIVE_KINDS[r.kind]) return {};
  if (dates.d && dates.m) return { why: "some of its dates are day first and some month first" };
  const { rows: [{ n }] } = await db.query(`select count(*)::int as n from (select 1 from ${at} limit ${MAX_ROWS + 1}) as counted`);
  if (n > MAX_ROWS) return { why: `it has more than ${MAX_ROWS.toLocaleString("en-US")} rows. A view of the years that matter would do` };
  let key = ones[0];
  for (const c of key ? [] : names.filter((x) => NAMES_A_ROW.test(x)).slice(0, 3)) {
    const { rows: [{ alone }] } = await db.query(`select count(*) = count(distinct ${q(c)}) as alone from ${at}`);
    if (alone) { key = c; break; }
  }
  if (!key) return { why: "no one column tells its rows apart. A view with an id for each row would do" };
  let changed = null;
  for (const c of cols.filter((x) => /^timestamp/.test(x.type) && STAMPED.test(plain(x.name)))) {
    if (!(await db.query(`select 1 from ${at} where ${q(c.name)} is null limit 1`)).rowCount) { changed = c.name; break; }
  }
  return { key, changed, kind: r.kind, n, like: [...new Set(r.rows.map((x) => x.who ?? x.supplier ?? x.what).filter(Boolean))].slice(0, 2) };
}
