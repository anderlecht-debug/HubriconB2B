/**
 * One pass over every live connection (docs/build/LIVE.md), on the hourly job (scripts/hubris-catchup.mjs) and only
 * while HUBRIS_LIVE is "on". For each business: every connection is asked what changed since the last read; each file
 * or table that did is read with the importers a sent file goes through and kept as its own part; then the business's
 * rows are composed again from all its parts (lib/live.js compose) and, where they differ, saved, and the agent runs.
 * A connection that fails keeps what it had, says why, and stops no other. Nothing is ever written to the other side.
 *
 *   readLive({ store, live, key, env, read, now, reach }) -> [{ id, clientId, ok, changed: { kind: { added, removed } }, said }]
 *     client, only: one business's one connection, for the owner who has just turned it on (lib/owner_live.js)
 *   joinUpload({ store, live, clientId, at }) -> the owner's new file and what connections brought, together
 *     store: lib/agent_store.js      live: lib/live_store.js      key: LIVE_KEY      read: readAnyFile (lib/owner_route.js)
 *     env: the keys QuickBooks is read with (lib/live_books.js); without them its connections wait, untouched
 *     reach: { listFolder, getFile, openDatabase, fetch }, for the tests
 *
 * A column whose heading only suggests the invoice's, the bill's or the order's number is judged over all of a kind's files
 * and tables together (lib/number_said.js). Nobody is there to ask, so till the owner says, its lines are read without a
 * number and the question stands beside the connection. Each part keeps what stood there, so their answer mends it at once.
 *
 * What a connection's state says was read is saved last, so a pass that dies on the way is read again, and reading the
 * same thing twice changes nothing.
 */
import { handleArrival } from "./agent.js";
import { LIVE_KINDS, compose, csvOf, datesOf, difference, isoDates, nextVersion } from "./live.js";
import { MAX_FILE_BYTES, getFile, listFolder } from "./live_folder.js";
import { inReadOnly, openDatabase, readTable } from "./live_database.js";
import { readBooks } from "./live_books.js";
import { LiveError } from "./live_net.js";
import { quickbooksOn } from "./qbo.js";
import { unseal } from "./live_store.js";
import { asSaid, cameBack, doubted, numberOfKind, readAlike, saidFor, surely, unsaid } from "./number_said.js";
import { twosSaid } from "./number_words.js";

const READS = /\.(csv|tsv|txt)$/i;
/** A table that has lost more than half of what it had is taken at its word only when the next pass sees the same. */
const SHRUNK_FROM = 20;
const WRONG = "Something went wrong on my side while reading this connection. What it brought before is unchanged.";
const BANK = "looks like a bank statement. I don't read the bank through a connection.";
const partId = (conn, name, kind) => `${conn.id}/${kind}/${name}`;

async function readFolder({ conn, settings, state, read, reach, live, numbers }) {
  const listed = await reach.listFolder(settings), files = { ...(state.files ?? {}) };
  const metas = new Map((await live.parts(conn.client_id)).map((p) => [p.source, p]));
  let opened = 0;
  for (const f of listed) {
    if (files[f.key]?.tag === f.tag) continue;
    const pass = (say) => { files[f.key] = { tag: f.tag, say }; };
    if (!READS.test(f.key)) { pass("I read CSV and text exports. Save it as one of those."); continue; }
    if (f.bytes > MAX_FILE_BYTES) { pass("It is larger than I take in one go. Export it in parts, by date."); continue; }
    let text;
    try { text = await reach.getFile(settings, f.key); } catch (err) {
      // one file refused or gone says so for itself and is tried again; a folder that can't be reached fails the pass
      if (!(err instanceof LiveError) || !err.one) throw err;
      files[f.key] = { tag: null, say: err.message };
      continue;
    }
    const seen = datesOf(text);
    if (seen.d && seen.m) { pass("Some of its dates are day first and some month first. Send it with every date as 2026-01-31."); continue; }
    const got = read(isoDates(text, seen.d ? "d" : "m"));
    if (got.kind === "statement") { pass(`It ${BANK}`); continue; }
    if (!LIVE_KINDS[got.kind]) { pass(got.ask ?? "I can't read this file yet."); continue; }
    const named = (rows) => rows.map((r) => ({ ...r, src: { c: conn.id, f: `${settings.bucket}/${f.key}`, n: r.line } })), source = partId(conn, f.key, got.kind);
    const before = metas.get(source), was = before && await live.body(conn.client_id, source);
    // read again after a pass that died before its state was kept: the same version is not its own older one
    const same = before && Date.parse(before.at) === Date.parse(f.at);
    const over = (old, rows) => {
      if (!was) return named(rows);
      if (same) return [...old.filter((r) => r.src.o), ...named(rows)];
      const said = saidFor(numbers, got.kind), had = readAlike(asSaid(old, got.kind, said), rows, got.kind, said), doubt = cameBack(got.kind, had, rows, said, surely(numbers, got.kind)), use = (xs) => (doubt ? unsaid(xs, got.kind, doubt.heading) : xs);
      return nextVersion(got.kind, use(had), named(use(rows)), before.at);
    };
    if (!(await live.has(conn.id))) return { gone: true };
    await live.putPart(conn.client_id, { source, conn: conn.id, name: f.key, kind: got.kind, at: f.at, seen,
      rows: over(was?.rows, got.rows), other: seen.vague ? over(was?.other ?? was?.rows, read(isoDates(text, "d")).rows) : null });
    files[f.key] = { tag: f.tag };
    opened++;
  }
  // what each file still there needs, said on every pass until it is sent again
  const asks = listed.filter((f) => files[f.key]?.say).map((f) => `${f.key.split("/").at(-1)}: ${files[f.key].say}`);
  return { opened, asks, state: { files }, there: new Set(listed.map((f) => f.key)) };
}

/** Changed rows of a table through the importers, each keeping its key. Rows no importer can read come back as unread. */
function importRows(read, columns, rows, order, src, kind) {
  const keyed = (text, of) => { const r = read(isoDates(text, order)); return { ...r, rows: (r.rows ?? []).map((x) => ({ ...x, src: { ...src, k: of[x.line - 2].k } })) }; };
  const all = keyed(csvOf(columns, rows.map((r) => r.cells)), rows);
  const as = LIVE_KINDS[all.kind] ? all.kind : null, out = as ? all.rows : [], got = new Set(out.map((r) => r.src.k)), unread = [];
  for (const r of rows) {
    if (got.has(r.k)) continue;
    // an importer takes an invoice's lines that repeat for a file pasted twice; two rows with keys of their own are two
    const one = (as ?? kind) && as !== "receivables" ? keyed(csvOf(columns, [r.cells]), [r]) : null;
    if (one && one.kind === (as ?? kind)) out.push(...one.rows); else unread.push(r.k);
  }
  return { kind: all.kind ?? null, ask: all.ask, rows: out, unread };
}

async function readDatabase({ conn, settings, state, read, reach, live, at }) {
  const db = await reach.openDatabase(settings), day = at.slice(0, 10);
  try {
    return await inReadOnly(db, async () => {
      const asks = [], tables = {}, puts = [];
      for (const t of settings.tables) {
        const src = { c: conn.id, f: `${settings.database}.${t.table}` };
        let was = state.tables?.[t.table] ?? null;
        const mine = was?.kind ? (await live.body(conn.client_id, partId(conn, t.table, was.kind)))?.rows ?? [] : [];
        const held = new Set(mine.map((r) => r.src.k)), known = new Set([...held, ...(was?.unread ?? [])]);
        const look = async (from) => {
          const got = await readTable(db, t, from, { day, known }), seen = datesOf(csvOf(got.columns, got.rows.map((r) => r.cells)));
          return { got, dates: got.whole ? seen : { d: from.dates.d || seen.d, m: from.dates.m || seen.m } };
        };
        let { got, dates } = await look(was);
        // changed rows prove the table's dates run the other way round: every row is read again that way
        if (!got.whole && dates.d !== was.dates.d) ({ got, dates } = await look(null));
        if (dates.d && dates.m) throw new LiveError(`Some dates in ${t.table} are day first and some month first, so I can't tell them apart.`);
        const r = got.rows.length ? importRows(read, got.columns, got.rows, dates.d ? "d" : "m", src, was?.kind) : { kind: was?.kind ?? null, rows: [], unread: [] };
        if (r.kind === "statement") throw new LiveError(`${t.table} ${BANK}`);
        const kind = LIVE_KINDS[r.kind] ? r.kind : was?.kind ?? null;
        if (!kind) { if (got.rows.length) asks.push(`${t.table}: ${r.ask ?? "I can't read this table yet."}`); continue; }
        if (was?.kind && kind !== was.kind) throw new LiveError(`${t.table} used to read as ${LIVE_KINDS[was.kind].toLowerCase()} and now reads as ${LIVE_KINDS[kind].toLowerCase()}.`);
        const now = new Set(got.whole ? got.rows.map((x) => x.k) : got.keys ?? held), lost = [...held].filter((k) => !now.has(k)).length;
        // software that puts every row back under a new key has lost none
        if (held.size >= SHRUNK_FROM && now.size < held.size / 2 && !was.shrunk) {
          // a table being emptied and filled again by a nightly job looks exactly like this for a minute
          asks.push(`${t.table} has lost ${lost} of the ${held.size} rows it had. I've kept them for now, and I'll take them out if they are still gone on the next pass.`);
          tables[t.table] = { ...was, shrunk: true };
          continue;
        }
        const changed = new Set(got.rows.map((x) => x.k));
        const rows = got.whole ? r.rows : [...mine.filter((x) => !changed.has(x.src.k) && now.has(x.src.k)), ...r.rows];
        if (got.whole || got.rows.length || lost) puts.push({ source: partId(conn, t.table, kind), conn: conn.id, name: t.table, kind, at, seen: { table: true }, rows, other: null });
        tables[t.table] = { ...got.left, dates, kind, unread: got.whole ? r.unread : [...(was.unread ?? []).filter((k) => !changed.has(k) && (!got.keys || got.keys.has(k))), ...r.unread] };
      }
      return { asks, puts, state: { tables } };
    }, settings);
  } finally { await db.end().catch(() => {}); }
}

/**
 * Which way round a connection's files run, where a file alone doesn't say: the way most of its files prove, of those
 * still in the folder (there), or of all it ever held when none of those proves it. null: as many one way as the other.
 */
function orderOf(parts, conn, there) {
  const votes = (some) => some.reduce((v, p) => { if (p.seen?.d) v.d++; else if (p.seen?.m) v.m++; return v; }, { d: 0, m: 0 }), all = parts.filter((p) => p.conn === conn);
  let v = votes(all.filter((p) => !there || there.has(p.name)));
  if (!v.d && !v.m) v = votes(all);
  return v.d > v.m ? "d" : v.d && v.d === v.m ? null : "m";
}

/** The business's rows from all it has sent, saved where they differ. -> { changed, left: [{ conn, say }] } */
async function composeAll({ store, live, clientId, names, there, at }) {
  const { numbers, pairs = {} } = (await store.input(clientId, "setup"))?.rows ?? {};
  const parts = await live.parts(clientId), changed = {}, left = [], ways = new Map();
  // Which way round a connection's files run is settled when its folder has just been listed, and kept on its parts.
  // Without a fresh listing (the owner sent a file, or turned another folder on or off) the settled way stands.
  const wayOf = (conn) => {
    if (!ways.has(conn)) ways.set(conn, there.has(conn) ? orderOf(parts, conn, there.get(conn)) ?? "?" : parts.find((p) => p.conn === conn && p.seen?.way)?.seen.way ?? orderOf(parts, conn) ?? "?");
    return ways.get(conn);
  };
  for (const kind of new Set(parts.filter((p) => p.conn).map((p) => p.kind))) {
    const f = await store.input(clientId, kind), upload = parts.find((p) => p.source === `upload/${kind}`);
    // rows with nothing from a connection among them are a file the owner sent since: kept as its own part first
    // (none at all, where a file of theirs was there before, is the owner taking it out)
    if ((f?.rows.length || (f && upload)) && !f.rows.some((r) => r.src) && (!upload || Date.parse(upload.at) !== Date.parse(f.at))) {
      await live.putPart(clientId, { source: `upload/${kind}`, conn: null, name: f.name ?? "your file", kind, at: f.at ?? at, seen: null, rows: f.rows, other: null });
    }
    const all = await live.bodies(clientId, kind), use = [];
    for (const p of all) {
      const way = p.seen?.vague ? wayOf(p.conn) : "m";
      if (p.seen?.vague && p.seen.way !== way) await live.mark(clientId, p.source, { ...p.seen, way });
      if (way === "?") left.push({ conn: p.conn, say: `${p.name.split("/").at(-1)}: I can't tell whether its dates are day first or month first. Send it with every date as 2026-01-31.` });
      else use.push({ id: p.source, at: p.at, rows: way === "d" ? p.other : p.rows, table: !!p.seen?.table, upload: !p.conn });
    }
    const said = saidFor(numbers, kind), inTime = use.toSorted((a, b) => Date.parse(a.at) - Date.parse(b.at)), key = numberOfKind(kind);
    for (const s of use) s.rows = asSaid(s.rows, kind, said);
    for (const d of doubted(kind, inTime.map((s) => s.rows), said, surely(numbers, kind))) {
      for (const s of use) s.rows = unsaid(s.rows, kind, d.heading);
      const from = all.find((p) => p.conn && (p.rows ?? []).some((r) => r.marked?.under === d.heading));
      if (from) left.push({ conn: from.conn, say: `${from.name.split("/").at(-1)}: is ${d.heading} the ${{ invoice: "invoice", bill: "bill", po: "order" }[key]} number? ${d.why}, so I read these lines without one until you say.`, number: { kind, heading: d.heading } });
    }
    // every part by the column the newest numbered one is read by, so one line in two of them is one line
    const lead = inTime.findLast((s) => s.rows.some((r) => r.marked && r[key]));
    if (lead) for (const s of use) s.rows = readAlike(s.rows, lead.rows, kind, said);
    const out = compose(kind, use, pairs[kind]);
    // two invoices under one number, days apart: beside the connection that brought one of them
    for (const l of out.left.filter((x) => x.pair)) left.push({ conn: all.find((x) => x.source === l.source).conn ?? all.find((x) => x.conn)?.conn, pair: l.pair, say: l.say });
    for (const l of out.left.filter((x) => !x.pair)) { const p = all.find((x) => x.source === l.source); left.push({ conn: p.conn, say: `${p.name.split("/").at(-1)}: ${l.say}` }); }
    const d = difference(f?.rows ?? [], out.rows);
    if (d.same) continue;
    const own = all.find((p) => !p.conn), from = all.find((p) => p.conn);
    // rows that are all the owner's own keep the day the owner sent them, so they are never taken for a newer upload
    const when = own && !out.rows.some((r) => r.src) ? own.at : at;
    if (!(await store.swapInput(clientId, kind, { was: f?.at ?? null, name: own?.name ?? f?.name ?? `${LIVE_KINDS[kind]} from ${names.get(from.conn) ?? "a connection"}`, rows: out.rows, at: when }))) {
      throw new LiveError("A file of yours came in while I was reading. I'll put the two together on the next pass.");
    }
    if (d.added || d.removed) changed[kind] = { added: d.added, removed: d.removed };
  }
  return { changed, left };
}

/** Has the owner sent a file of a kind a connection fills since it was last composed? */
async function uploadedSince(store, live, clientId) {
  const parts = await live.parts(clientId);
  for (const kind of new Set(parts.filter((p) => p.conn).map((p) => p.kind))) {
    const f = await store.input(clientId, kind);
    if (!f?.rows.some((r) => r.src) && Date.parse(f?.at) !== Date.parse(parts.find((p) => p.source === `upload/${kind}`)?.at)) return true;
  }
  return false;
}

/** A business whose folders are all off, and a file sent since that never got joined to what they had brought. */
async function joinLeft({ store, live, at, but }) {
  for (const clientId of await live.clients()) {
    if (but.has(clientId)) continue;
    try { if (await uploadedSince(store, live, clientId)) await joinUpload({ store, live, clientId, at }); } catch (err) { console.error(`live ${clientId}: not joined: ${err?.message ?? err}`); }
  }
}

/** The owner's upload has just taken the place of a kind's rows: what connections brought is laid under it again at once. */
export const joinUpload = async ({ store, live, clientId, at }) => (await composeAll({ store, live, clientId, names: new Map(), there: new Map(), at })).changed;

const READERS = { folder: readFolder, database: readDatabase, quickbooks: readBooks };

export async function readLive({ store, live, key, env = {}, read, now = () => new Date(), reach = {}, client = null, only = null }) {
  const to = { listFolder, getFile, openDatabase, ...reach }, out = [], byClient = new Map();
  for (const c of await live.connections(client)) if ((!only || c.id === only) && (c.kind !== "quickbooks" || quickbooksOn(env))) byClient.set(c.client_id, [...(byClient.get(c.client_id) ?? []), c]);
  for (const [clientId, conns] of byClient) {
    const done = [], start = now(), at = start.toISOString();
    const log = (what, detail) => store.log({ client_id: clientId, at, trigger: "catch_up", what, detail });
    const failed = async (conn, err) => {
      const said = err instanceof LiveError ? err.message : WRONG;
      if (!(err instanceof LiveError)) console.error(`live ${conn.id}: ${err?.stack ?? err}`);
      try {
        if (said !== conn.said) await log("live_failed", { connection: conn.name, said });
        await live.keep(conn.id, { said });
      } catch (e) { console.error(`live ${conn.id}: not kept: ${e?.message ?? e}`); }
      out.push({ id: conn.id, clientId, ok: false, changed: {}, said });
    };
    for (const conn of conns) {
      try {
        const settings = unseal(key, conn), book = (await store.layouts?.()) ?? null, { numbers = null } = (await store.input(clientId, "setup"))?.rows ?? {};
        const r = await READERS[conn.kind]({ conn, settings, state: conn.state ?? {}, reach: to, live, at, key, numbers, how: { env, fetch: to.fetch, now }, read: (text) => read(text, { book, client: clientId, numbers }) });
        // turned off by the owner while it was being read: nothing more of it is kept
        if (r.gone || !(await live.has(conn.id))) continue;
        // a table's rows, and a company's books, are saved once all of the connection has been read
        for (const p of r.puts ?? []) await live.putPart(clientId, p);
        done.push({ conn, asks: r.asks, state: r.state, there: r.there, news: r.opened || r.puts?.length });
      } catch (err) { await failed(conn, err); }
    }
    if (!done.length) continue;
    try {
      const again = done.some((d) => d.news) || conns.some((c) => c.state?.left) || (await uploadedSince(store, live, clientId));
      const { changed, left } = again ? await composeAll({ store, live, clientId, names: new Map(conns.map((c) => [c.id, c.name])), there: new Map(done.map((d) => [d.conn.id, d.there])), at }) : { changed: {}, left: [] };
      if (Object.keys(changed).length) {
        await log("live_read", { changed, connections: done.filter((d) => d.news).map((d) => d.conn.name) });
        await handleArrival({ store, clientId, kind: "file", now: start });
      }
      for (const { conn, asks, state } of done) {
        const own = left.filter((l) => l.conn === conn.id), twos = own.filter((l) => l.pair), mine = [...own.filter((l) => !l.pair).map((l) => l.say), ...(twos.length ? [twosSaid(twos.length)] : [])], said = [...asks, ...mine].join(" ") || null, open = own.filter((l) => l.number).map((l) => ({ ...l.number, say: l.say }));
        await live.keep(conn.id, { state: { ...state, left: mine.length > 0, ...(open.length ? { numbers: open } : {}), ...(twos.length ? { pairs: twos.slice(0, 20).map((l) => ({ ...l.pair, say: l.say })) } : {}) }, read_at: at, said });
        if (said && said !== conn.said) await log("live_asks", { connection: conn.name, said });
        out.push({ id: conn.id, clientId, ok: true, changed, said });
      }
    } catch (err) { for (const { conn } of done) if (!out.some((o) => o.id === conn.id)) await failed(conn, err); }
  }
  if (!client) await joinLeft({ store, live, at: now().toISOString(), but: byClient });
  return out;
}
