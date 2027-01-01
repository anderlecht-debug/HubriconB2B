/**
 * The production database's own shape, on this machine: a throwaway Postgres with every file of supabase/migrations
 * applied, answering the calls the product makes through @supabase/supabase-js. The in-memory stand-ins (fakeDb,
 * memoryStore) take any column and any value; this refuses what production would refuse: a column that is not there, a
 * check, a unique key, a grant the service role does not have. Reached over 127.0.0.1 only, and gone when it is closed.
 *
 *   noPostgres()              -> why it can't run on this machine, or false
 *   openTestDatabase()        -> { db, sql, close, connect, server }   db: the supabase-js calls lib/ makes, as the service role;
 *                                connect(): one more connection, to ask two things at once (end it before close)
 *                                server(): { db, end } on a connection of its own, as another of our servers has
 *
 * Rows go in and come out through Postgres's own JSON functions, as they do in PostgREST. Only the filters lib/ uses are
 * here; any other call is a TypeError, never a silent pass.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const MIGRATIONS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../supabase/migrations");
const home = "/usr/lib/postgresql", version = existsSync(home) ? readdirSync(home).sort((a, b) => b - a)[0] : null;
// Debian and Ubuntu keep it by version; other machines (Arch, Fedora, Homebrew) put initdb on the path.
const bin = version ? path.join(home, version, "bin") : (process.env.PATH ?? "").split(path.delimiter).find((d) => d && existsSync(path.join(d, "initdb")));
export const noPostgres = () => (!bin || !existsSync(path.join(bin, "initdb")) ? "no Postgres on this machine" : false);

// What Supabase has before our first migration: its roles, the signed-in person, and file storage.
const SUPABASE = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema storage; create schema extensions;
create extension pgcrypto schema extensions;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, email_confirmed_at timestamptz, last_sign_in_at timestamptz, created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
create table storage.buckets (id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
grant usage on schema public, auth, storage, extensions to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter database postgres set search_path = public, extensions;`;

const id = (name) => { if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new TypeError(`not a column: ${name}`); return `"${name}"`; };
const columns = (list) => String(list).split(",").map((c) => c.trim()).map((c) => (c === "*" ? "*" : id(c))).join(", ");
const failed = (e) => ({ data: null, count: null, error: { message: e.message, code: e.code ?? null } });

function query(run, table) {
  const values = [], where = [];
  let verb = "select", cols = null, body = null, conflict = null, order = "", limit = "", one = null, count = false, head = false;
  const put = (v) => `$${values.push(v)}`;
  const test = (op) => (c, v) => { where.push(`${id(c)} ${op} ${put(v)}`); return q; };
  const write = (kind) => (b, opts = {}) => { verb = kind; body = b; conflict = opts.onConflict ?? null; return q; };
  const statement = () => {
    const from = `public.${id(table)}`, filter = where.length ? ` where ${where.join(" and ")}` : "";
    if (verb === "select") return `select ${columns(cols ?? "*")} from ${from}${filter}${order}${limit}`;
    const back = ` returning ${cols ? columns(cols) : "1 as done"}`;
    if (verb === "delete") return `delete from ${from}${filter}${back}`;
    const rows = Array.isArray(body) ? body : [body], keys = [...new Set(rows.flatMap((r) => Object.keys(r).filter((k) => r[k] !== undefined)))], names = keys.map(id).join(", ");
    const given = (json) => `select ${names} from json_populate_recordset(null::${from}, ${json}::json)`;
    if (verb === "update") return `update ${from} set (${names}) = (${given(put(JSON.stringify([body])))})${filter}${back}`;
    const onto = verb !== "upsert" ? "" : ` on conflict ${conflict ? `(${columns(conflict)})` : `on constraint ${id(`${table}_pkey`)}`} do update set ${keys.map((k) => `${id(k)} = excluded.${id(k)}`).join(", ")}`;
    return `insert into ${from} (${names}) ${given(put(JSON.stringify(rows)))}${onto}${back}`;
  };
  const q = {
    select(c = "*", opts = {}) { cols = c; count = Boolean(opts.count); head = Boolean(opts.head); return q; },
    insert: write("insert"), upsert: write("upsert"), update: write("update"),
    delete() { verb = "delete"; return q; },
    eq: test("="), neq: test("<>"), gt: test(">"), gte: test(">="), lt: test("<"), lte: test("<="),
    // a word inside a JSON column too, as PostgREST writes it: payload->>meet
    in(c, list) { const [col, key] = c.split("->>"), left = key ? `${id(col)}->>'${id(key).slice(1, -1)}'` : id(c); where.push(list.length ? `${left} in (${list.map(put).join(", ")})` : "false"); return q; },
    is(c, v) { if (v !== null) throw new TypeError("is() takes null here"); where.push(`${id(c)} is null`); return q; },
    not(c, op, v) { if (op === "in" && /^\([^()'"]+\)$/.test(v)) { where.push(`${id(c)} not in (${v.slice(1, -1).split(",").map(put).join(", ")})`); return q; } if (op !== "is" || v !== null) throw new TypeError("not() takes (column, is, null) or (column, in, \"(a,b)\") here"); where.push(`${id(c)} is not null`); return q; },
    order(c, { ascending = true } = {}) { order += `${order ? "," : " order by"} ${id(c)} ${ascending ? "asc" : "desc"}`; return q; },
    limit(n) { limit = ` limit ${Number(n)}`; return q; },
    range(from, to) { limit = ` limit ${Number(to) - Number(from) + 1} offset ${Number(from)}`; return q; },
    single() { one = "single"; return q; },
    maybeSingle() { one = "maybe"; return q; },
    async then(done, fail) {
      // as a promise does: what done or fail gives back is what the caller gets
      let got;
      try { got = answer(await run(statement(), values)); } catch (e) {
        if (e instanceof TypeError) { if (fail) return fail(e); throw e; }
        got = failed(e);
      }
      return done ? done(got) : got;
    },
  };
  const answer = ({ rows, n }) => {
    if (one && (n > 1 || (one === "single" && n !== 1))) return failed({ message: "JSON object requested, multiple (or no) rows returned", code: "PGRST116" });
    const data = verb !== "select" && !cols ? null : head ? null : one ? rows[0] ?? null : rows;
    return { data, error: null, count: count ? n : null };
  };
  return q;
}

export async function openTestDatabase() {
  // Postgres refuses to run as root, which a container often is
  const root = process.getuid?.() === 0;
  const as = (cmd, args) => (root ? execFileSync("runuser", ["-u", "postgres", "--", cmd, ...args], { stdio: "pipe", cwd: "/" }) : execFileSync(cmd, args, { stdio: "pipe" }));
  const dir = mkdtempSync(path.join(os.tmpdir(), "hubricon-pg-"));
  if (root) execFileSync("chown", ["postgres", dir]);
  let client, connect;
  const close = async () => {
    await client?.end().catch(() => {});
    try { as(path.join(bin, "pg_ctl"), ["-D", `${dir}/d`, "-m", "immediate", "stop"]); } catch { /* never started */ }
    rmSync(dir, { recursive: true, force: true });
  };
  try {
    as(path.join(bin, "initdb"), ["-D", `${dir}/d`, "-U", "admin", "-A", "trust", "-E", "UTF8", "--no-sync"]);
    const port = await new Promise((ok) => { const s = createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
    as(path.join(bin, "pg_ctl"), ["-D", `${dir}/d`, "-w", "-l", `${dir}/d/log`, "-o", `-p ${port} -c listen_addresses=127.0.0.1 -c unix_socket_directories= -c fsync=off`, "start"]);
    connect = async () => { const c = new pg.Client({ host: "127.0.0.1", port, user: "admin", database: "postgres" }); await c.connect(); return c; };
    client = await connect();
    await client.query(SUPABASE);
    await client.end();
    client = await connect();                       // the search path above holds from the next connection
    for (const f of readdirSync(MIGRATIONS).filter((n) => n.endsWith(".sql")).sort()) {
      try { await client.query(`begin;\n${readFileSync(path.join(MIGRATIONS, f), "utf8")}\n;commit;`); } catch (e) { throw new Error(`${f}: ${e.message}`); }
    }
  } catch (e) { await close(); throw e; }

  return { ...on(client), close, connect, async server() { const c = await connect(), { db } = on(c); return { db, end: () => c.end() }; } };
}
/** One connection, one question at a time: the service role for the product's calls, ourselves for a test's own look. */
function on(client) {
  let last = Promise.resolve();
  const turn = (fn) => (last = last.catch(() => {}).then(fn));
  const asService = (text, values) => turn(async () => {
    await client.query("begin; set local role service_role");
    try { const r = await client.query(text, values); await client.query("commit"); return r; } catch (e) { await client.query("rollback"); throw e; }
  });
  const run = async (text, values) => (await asService(`with r as (${text}) select coalesce(json_agg(row_to_json(r)), '[]') as rows, count(*)::int as n from r`, values)).rows[0];
  const sql = (text, values = []) => turn(async () => (await client.query(text, values)).rows);
  const person = (u) => ({ id: u.id, email: u.email, last_sign_in_at: u.last_sign_in_at });
  const db = {
    from: (table) => query(run, table),
    async rpc(fn, args = {}) {
      const keys = Object.keys(args), list = keys.map((k, i) => `${id(k)} => $${i + 1}`).join(", ");
      try {
        // As PostgREST does: a json argument goes in as JSON, and only a function that returns a set answers with a list
        const [is] = await sql("select proretset as set, proargnames as names, proargtypes::regtype[]::text[] as types from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace", [fn]);
        const put = (k) => (/^json/.test(is?.types[is.names.indexOf(k)]) ? JSON.stringify(args[k]) : args[k]);
        const rows = (await asService(`select to_json(r) as v from public.${id(fn)}(${list}) r`, keys.map(put))).rows.map((r) => r.v);
        return { data: is.set ? rows : rows[0], error: null };
      } catch (e) { return failed(e); }
    },
    auth: { admin: {
      async createUser({ email }) {
        try { return { data: { user: person((await sql("insert into auth.users (email, email_confirmed_at) values ($1, now()) returning *", [email]))[0]) }, error: null }; } catch (e) { return { data: { user: null }, error: { message: e.message } }; }
      },
      async getUserById(userId) { const u = (await sql("select * from auth.users where id = $1", [userId]))[0]; return u ? { data: { user: person(u) }, error: null } : { data: { user: null }, error: { message: "User not found" } }; },
      async listUsers() { return { data: { users: (await sql("select * from auth.users")).map(person) }, error: null }; },
    } },
  };
  return { db, sql };
}
