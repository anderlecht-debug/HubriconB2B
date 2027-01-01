/**
 * Where live connections are kept (docs/build/LIVE.md; supabase/migrations/20261222000001_live_connections.sql, not
 * applied): one row of public.hubris_connections each, and one row of public.hubris_live_parts for each file, table or
 * upload as it was read. A connection's login is sealed with LIVE_KEY, which lives in the environment and never in the
 * database, so a copy of the database opens nobody's folder or books.
 *
 *   seal(key, conn, settings) -> text        unseal(key, conn) -> settings     conn: { id, client_id, sealed }
 *   connections(client?) -> [conn]    put(conn) one folder again keeps what it has read    keep(id, { state?, read_at?, said })    drop(id, client)
 *   begin({ id, client_id, user_id, at, until }) a sign-in at QuickBooks begun: id is the hash of its state, never the state
 *   take(id, { client_id, user_id }, now) -> true once, for the same person of the same business, before it runs out
 *   has(id) -> is it still on        clients() -> the businesses a connection has ever brought anything
 *   mark(client, source, seen)       what is known of one part, its rows untouched
 *   parts(client) -> [{ source, conn, name, kind, at, seen }]                  no rows: they can be large
 *   body(client, source) -> { rows, other } | null       bodies(client, kind) -> [part with its rows]
 *   putPart(client, part)          part: the above, whole; other: a file's rows with its dates read day first, where nothing in it proves which
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function keyOf(key) {
  const k = Buffer.from(String(key ?? ""), "base64url");
  if (k.length !== 32) throw new Error("LIVE_KEY must be 32 bytes in base64url");
  return k;
}
/** The text is bound to its own row: moved to another connection or another business, it does not open. */
const bound = ({ id, client_id }) => Buffer.from(`hubricon live|${client_id}|${id}`);

export function seal(key, conn, settings) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", keyOf(key), iv).setAAD(bound(conn));
  const body = Buffer.concat([c.update(JSON.stringify(settings), "utf8"), c.final()]);
  return ["v1", ...[iv, c.getAuthTag(), body].map((b) => b.toString("base64url"))].join(".");
}

export function unseal(key, conn) {
  const [v, iv, tag, body] = String(conn.sealed).split(".");
  if (v !== "v1") throw new Error("a connection sealed in a way this version doesn't know");
  const d = createDecipheriv("aes-256-gcm", keyOf(key), Buffer.from(iv, "base64url"), { authTagLength: 16 }).setAAD(bound(conn)).setAuthTag(Buffer.from(tag, "base64url"));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(body, "base64url")), d.final()]).toString("utf8"));
}

export function memoryLiveStore(conns = []) {
  const begun = new Map(), all = new Map(conns.map((c) => [c.id, structuredClone({ state: {}, read_at: null, said: null, ...c })])), parts = new Map();
  const mine = (client) => [...(parts.get(client)?.values() ?? [])];
  return {
    all, begun,
    async begin(b) { for (const [k, x] of begun) if (Date.parse(x.until) < Date.parse(b.at)) begun.delete(k); begun.set(b.id, structuredClone(b)); },
    async take(id, who, now) { const b = begun.get(id); if (!b || b.client_id !== who.client_id || b.user_id !== who.user_id) return false; begun.delete(id); return Date.parse(b.until) > Date.parse(now); },
    async connections(client = null) { return [...all.values()].filter((c) => !client || c.client_id === client).map((c) => structuredClone(c)); },
    async put(conn) { all.set(conn.id, structuredClone({ state: {}, read_at: null, ...all.get(conn.id), ...conn, said: null })); },
    async keep(id, patch) { const c = all.get(id); if (c) Object.assign(c, structuredClone(patch)); },
    async drop(id, client) { if (all.get(id)?.client_id === client) all.delete(id); },
    async has(id) { return all.has(id); },
    async clients() { return [...parts.keys()].filter((c) => mine(c).some((p) => p.conn)); },
    async mark(client, source, seen) { const p = parts.get(client)?.get(source); if (p) p.seen = structuredClone(seen); },
    async parts(client) { return mine(client).map(({ rows, other, ...p }) => structuredClone(p)); },
    async body(client, source) { const p = parts.get(client)?.get(source); return p ? structuredClone({ rows: p.rows, other: p.other }) : null; },
    async bodies(client, kind) { return structuredClone(mine(client).filter((p) => p.kind === kind)); },
    async putPart(client, p) { (parts.get(client) ?? parts.set(client, new Map()).get(client)).set(p.source, structuredClone(p)); },
  };
}

export function supabaseLiveStore(db) {
  const must = ({ data, error }, what) => { if (error) throw new Error(`${what}: ${error.message}`); return data; };
  const META = "source, conn, name, kind, at, seen";
  /** A folder can hold more parts than one answer carries. */
  const every = async (ask, page) => { for (let out = [], n = 0; ; n += page) { const got = must(await ask().order("source").range(n, n + page - 1), "reading what was read") ?? []; out = out.concat(got); if (got.length < page) return out; } };
  return {
    async connections(client = null) {
      const all = db.from("hubris_connections").select("id, client_id, kind, name, sealed, state, read_at, said");
      return must(await (client ? all.eq("client_id", client) : all).order("made_at", { ascending: true }), "reading the connections") ?? [];
    },
    async put({ id, client_id, kind, name, sealed }) { must(await db.from("hubris_connections").upsert({ id, client_id, kind, name, sealed, said: null }, { onConflict: "id" }), "keeping a connection"); },
    async keep(id, patch) { must(await db.from("hubris_connections").update(patch).eq("id", id), "saving a connection"); },
    async drop(id, client) { must(await db.from("hubris_connections").delete().eq("id", id).eq("client_id", client), "cutting a connection"); },
    async begin({ id, client_id, user_id, until, at }) {
      must(await db.from("hubris_live_starts").delete().lt("until", at), "clearing old sign-ins");
      must(await db.from("hubris_live_starts").insert({ id, client_id, user_id, until }), "beginning a sign-in");
    },
    // deleted and answered in one statement, so of two requests with one state only one is told yes
    async take(id, { client_id, user_id }, now) { return Boolean(must(await db.from("hubris_live_starts").delete().eq("id", id).eq("client_id", client_id).eq("user_id", user_id).gt("until", now).select("id"), "finishing a sign-in")?.length); },
    async has(id) { return Boolean(must(await db.from("hubris_connections").select("id").eq("id", id).maybeSingle(), "reading a connection")); },
    async clients() {
      const seen = new Set();
      for (let after = null; ;) {
        // one row a business at a time, so a business with thousands of files costs one question
        const q = db.from("hubris_live_parts").select("client_id").not("conn", "is", null), [r] = must(await (after ? q.gt("client_id", after) : q).order("client_id").limit(1), "reading what was read") ?? [];
        if (!r) return [...seen];
        seen.add(after = r.client_id);
      }
    },
    async mark(client, source, seen) { must(await db.from("hubris_live_parts").update({ seen }).eq("client_id", client).eq("source", source), "saving what was read"); },
    async parts(client) { return every(() => db.from("hubris_live_parts").select(META).eq("client_id", client), 1000); },
    async body(client, source) { return must(await db.from("hubris_live_parts").select("rows, other").eq("client_id", client).eq("source", source).maybeSingle(), "reading what was read"); },
    async bodies(client, kind) { return every(() => db.from("hubris_live_parts").select(`${META}, rows, other`).eq("client_id", client).eq("kind", kind), 100); },
    async putPart(client, p) { must(await db.from("hubris_live_parts").upsert({ client_id: client, ...p }, { onConflict: "client_id,source" }), "saving what was read"); },
  };
}
