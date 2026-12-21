/**
 * Where a live connection is kept (docs/build/LIVE.md): one row of public.hubris_connections each
 * (supabase/migrations/20261222000001_live_connections.sql, not applied). Its login is sealed with LIVE_KEY, which lives
 * in the environment and never in the database, so a copy of the database opens nobody's folder or books.
 *
 *   seal(key, conn, settings) -> text        unseal(key, conn) -> settings     conn: { id, client_id, sealed }
 *   store: connections() -> [conn]           keep(id, { state?, read_at?, said })   drop(id)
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
  const all = new Map(conns.map((c) => [c.id, structuredClone({ state: {}, read_at: null, said: null, ...c })]));
  return {
    all,
    async connections() { return [...all.values()].map((c) => structuredClone(c)); },
    async keep(id, patch) { const c = all.get(id); if (c) Object.assign(c, structuredClone(patch)); },
    async drop(id) { all.delete(id); },
  };
}

export function supabaseLiveStore(db) {
  const must = ({ data, error }, what) => { if (error) throw new Error(`${what}: ${error.message}`); return data; };
  return {
    async connections() { return must(await db.from("hubris_connections").select("id, client_id, kind, name, sealed, state, read_at, said").order("made_at", { ascending: true }), "reading the connections") ?? []; },
    async keep(id, patch) { must(await db.from("hubris_connections").update(patch).eq("id", id), "saving a connection"); },
    async drop(id) { must(await db.from("hubris_connections").delete().eq("id", id), "cutting a connection"); },
  };
}
