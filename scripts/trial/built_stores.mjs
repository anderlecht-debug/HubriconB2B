/**
 * The stores the builder's tests run on (docs/build/BUILDER.md, section 7): in memory, or over a throwaway Postgres with every migration applied and the
 * live database's own limit of 1,000 lines a read. BUILT_STORE=postgres picks the second for any test file that asks here, which is what
 * scripts/trial/built_on_postgres.test.mjs does.
 *
 *   newStore({ sharing })     an empty store, of whichever sort is asked for; .open() is another server on it. It may be shared with staff, as the tests of
 *                             that need, unless sharing is false: then it is the owner's alone, as on the live site (lib/built/alone.js)
 *   another(store)            another server on it with a connection of its own, as two of ours have
 *   over(pg)                  the same over a database from openTestDatabase(): { newStore, another, idFor(store, id) }
 *   capped(db, most)          a db that hands over 1,000 lines at most and doesn't say so, as the live one does
 */
import { randomUUID } from "node:crypto";
import { after } from "node:test";
import { ownerOnly } from "../../lib/built/alone.js";
import { databaseBuilt } from "../../lib/built/db_store.js";
import { memoryBuilt } from "../../lib/built/store.js";
import { openTestDatabase } from "./pg_db.mjs";

export function capped(db, most = 1000) {
  const cut = (r) => (Array.isArray(r?.data) && r.data.length > most ? { ...r, data: r.data.slice(0, most) } : r);
  return { ...db, from(table) { const q = db.from(table), then = q.then; q.then = (done, fail) => then.call(q, (r) => (done ? done(cut(r)) : cut(r)), fail); return q; }, rpc: async (...a) => cut(await db.rpc(...a)) };
}
export function over(pg, { db = capped(pg.db) } = {}) {
  const ids = new WeakMap();
  const wrap = (store, known) => {
    // tests call a business "trial"; the database wants one of its own clients
    const idFor = (id) => known.get(id) ?? known.set(id, (async () => { const uuid = randomUUID(); await pg.sql("insert into public.clients (id, contact_email, company_name) values ($1, $2, 'Made up')", [uuid, `${uuid}@example.com`]); return uuid; })()).get(id);
    const s = Object.fromEntries(Object.entries(store).map(([k, fn]) => [k, typeof fn !== "function" ? fn : k === "open" ? () => wrap(store.open(), known) : k === "reminding" ? async () => { const mine = new Map(await Promise.all([...known].map(async ([name, id]) => [await id, name]))); return (await fn()).filter((x) => mine.has(x.client)).map((x) => ({ ...x, client: mine.get(x.client) })); } : async (id, ...rest) => fn(await idFor(id), ...rest)]));
    ids.set(s, idFor); return s;
  };
  const known = new WeakMap(); let second = null;
  const newStore = () => { const ours = new Map(), s = wrap(databaseBuilt(db, { sharing: true }), ours); known.set(s, ours); return s; };
  return { newStore, async another(s) { const c = await (second ??= pg.server()); return wrap(databaseBuilt(capped(c.db), { sharing: true }), known.get(s)); }, end: async () => { await (await second)?.end(); }, idFor: (s, id) => ids.get(s)(id) };
}

const pg = process.env.BUILT_STORE === "postgres" ? await openTestDatabase() : null, made = pg && over(pg);
if (pg) after(async () => { await made.end(); await pg.close(); });
export const newStore = ({ sharing = true } = {}) => { const s = made ? made.newStore() : memoryBuilt(undefined, { sharing: true }); return sharing ? s : ownerOnly(s); };
export const another = async (s) => (made ? made.another(s) : s.open());
