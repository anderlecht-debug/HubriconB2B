/**
 * One pass over every live connection (docs/build/LIVE.md), on the hourly job (scripts/hubris-catchup.mjs) and only
 * while HUBRIS_LIVE is "on". Each connection is read on its own: what changed since the last read is read with the same
 * importers a sent file goes through, laid over what the business has (lib/live.js layer), and the agent runs on it. A
 * connection that fails keeps what it had, says why, and stops no other. Nothing is ever written to the other side.
 *
 *   readLive({ store, live, key, read, now, reach }) -> [{ id, clientId, ok, changed: { kind: { added, removed } }, said }]
 *     store: lib/agent_store.js      live: lib/live_store.js      key: LIVE_KEY      read: readAnyFile (lib/owner_route.js)
 *     reach: { listFolder, getFile, openDatabase }, for the tests
 *
 * The rows are saved before the state that says they were read, so a pass that dies in between is read again, and
 * reading the same thing twice changes nothing.
 */
import { handleArrival } from "./agent.js";
import { LIVE_KINDS, changedFiles, csvOf, datesOf, isoDates, layer, orderOf, without } from "./live.js";
import { getFile, listFolder } from "./live_folder.js";
import { inReadOnly, openDatabase, readTable } from "./live_database.js";
import { LiveError } from "./live_net.js";
import { unseal } from "./live_store.js";

const READS = /\.(csv|tsv|txt)$/i;
/** A table that has lost more than half of what it had is taken at its word only when the next pass sees the same. */
const SHRUNK_FROM = 20;
const WRONG = "Something went wrong on my side while reading this connection. What it brought before is unchanged.";

/** What one connection has new, as [{ kind, rows, how }] to lay down in order, and the state to keep once it is. */
async function folderNews({ conn, settings, state, held, read, reach }) {
  const listed = await reach.listFolder(settings);
  let files = { ...(state.files ?? {}) }, dates = { ...(state.dates ?? {}) }, startOver = null;
  // an upload of the owner's own has replaced a kind this folder had filled: those files are read again, under it
  for (const kind of new Set(Object.values(files).filter((f) => f.rows).map((f) => f.kind))) {
    if (!(await held(kind))?.rows.some((r) => r.src?.c === conn.id)) files = Object.fromEntries(Object.entries(files).filter(([, f]) => f.kind !== kind));
  }
  const texts = new Map();
  const open = async (list) => {
    for (const f of list) {
      if (texts.has(f.key) || !READS.test(f.key)) continue;
      const text = await reach.getFile(settings, f.key), seen = datesOf(text);
      texts.set(f.key, { text, ...seen });
      dates = { d: !!dates.d || seen.d, m: !!dates.m || seen.m };
    }
  };
  let news = changedFiles(listed, files);
  await open(news);
  // a new file proves the dates run the other way round from how earlier ones were read: all of it is read again
  if (Object.values(files).some((f) => f.vague && f.vague !== orderOf(dates))) {
    const there = new Set(listed.map((f) => f.key));
    startOver = new Set(Object.entries(files).filter(([k, f]) => !there.has(k) && !f.vague).map(([k]) => k));
    files = {}; news = changedFiles(listed, files);
    await open(news);
  }
  const over = [], under = [];
  for (const f of news) {
    const t = texts.get(f.key), readBefore = !!files[f.key]?.rows;
    const pass = (say) => { files[f.key] = { tag: f.tag, kind: null, say }; };
    if (!t) { pass("I read CSV and text exports. Save it as one of those."); continue; }
    const order = t.d && t.m ? "m" : t.d ? "d" : t.m ? "m" : t.vague ? orderOf(dates) : "m";
    if (!order) { pass("I can't tell whether its dates are day first or month first. Send it with every date as 2026-01-31."); continue; }
    const got = read(isoDates(t.text, order));
    if (got.kind === "statement") { pass("That is a bank statement. I don't read the bank through a connection."); continue; }
    if (!LIVE_KINDS[got.kind]) { pass(got.ask ?? "I can't read this file yet."); continue; }
    files[f.key] = { tag: f.tag, kind: got.kind, rows: got.rows.length, ...(t.vague ? { vague: order } : {}) };
    const at = startOver ? null : (await held(got.kind))?.at;
    const older = !readBefore && at && Date.parse(at) > Date.parse(f.at);
    (older ? under : over).push({ kind: got.kind, rows: got.rows.map((r) => ({ ...r, src: { c: conn.id, f: f.key, n: r.line } })), how: { src: { c: conn.id, f: f.key }, under: !!older } });
  }
  // what each file still there needs, said on every pass until it is sent again
  const asks = listed.filter((f) => files[f.key]?.say).map((f) => `${f.key.split("/").at(-1)}: ${files[f.key].say}`);
  // the newest file wins on both sides: laid last over what is held, laid first under it
  return { news: [...over, ...under.reverse()], startOver, asks, state: { files, dates } };
}

async function databaseNews({ conn, settings, state, held, read, reach, day }) {
  const db = await reach.openDatabase(settings);
  try {
    return await inReadOnly(db, async () => {
      const news = [], asks = [], tables = {};
      for (const t of settings.tables) {
        const src = { c: conn.id, f: t.table };
        let was = state.tables?.[t.table] ?? null;
        const mine = was?.kind ? ((await held(was.kind))?.rows ?? []).filter((r) => r.src?.c === conn.id && r.src.f === t.table) : [];
        // an upload of the owner's own has replaced what this table had filled: read from the top
        if (was?.rows && !mine.length) was = null;
        let got = await readTable(db, t, was, day), text = csvOf(got.columns, got.rows.map((r) => r.cells)), seen = datesOf(text);
        let dates = { d: !!was?.dates?.d || seen.d, m: !!was?.dates?.m || seen.m };
        if (!got.whole && orderOf(dates) !== orderOf(was.dates)) {
          got = await readTable(db, t, null, day); text = csvOf(got.columns, got.rows.map((r) => r.cells)); seen = datesOf(text); dates = { d: seen.d, m: seen.m };
        }
        if (dates.d && dates.m) throw new LiveError(`Some dates in ${t.table} are day first and some month first, so I can't tell them apart.`);
        const next = { ...got.left, dates, kind: was?.kind ?? null, rows: was?.rows ?? 0 };
        let rows = [];
        if (got.rows.length) {
          const r = read(isoDates(text, orderOf(dates)));
          if (r.kind === "statement") throw new LiveError(`${t.table} looks like a bank statement. I don't read the bank through a connection.`);
          // the changed rows alone can hold no line to read (a blank amount); from a table read before, that is no lines
          if (!LIVE_KINDS[r.kind] && got.whole) { asks.push(`${t.table}: ${r.ask ?? "I can't read this table yet."}`); continue; }
          if (LIVE_KINDS[r.kind]) {
            if (next.kind && r.kind !== next.kind) throw new LiveError(`${t.table} used to read as ${LIVE_KINDS[next.kind].toLowerCase()} and now reads as ${LIVE_KINDS[r.kind].toLowerCase()}.`);
            next.kind = r.kind;
            rows = r.rows.map((x) => ({ ...x, src: { ...src, k: got.rows[x.line - 2].k } }));
          }
        }
        const gone = got.keys ? new Set(mine.map((r) => r.src.k).filter((k) => !got.keys.has(k))) : new Set();
        const lost = got.whole ? new Set(mine.map((r) => r.src.k)).size - got.rows.length : gone.size, had = new Set(mine.map((r) => r.src.k)).size;
        if (had >= SHRUNK_FROM && lost > had / 2 && !was?.shrunk) {
          // a table being emptied and filled again by a nightly job looks exactly like this for a minute
          asks.push(`${t.table} has lost ${lost} of the ${had} rows it had. I've kept them for now, and I'll take them out if they are still gone on the next pass.`);
          tables[t.table] = { ...was, shrunk: true };
          continue;
        }
        if (next.kind && (got.whole || got.rows.length || gone.size)) {
          news.push({ kind: next.kind, rows, how: { src, changed: new Set(got.rows.map((r) => r.k)), gone, whole: got.whole } });
          next.rows = Math.max(next.rows, rows.length);
        }
        tables[t.table] = next;
      }
      return { news, asks, state: { tables } };
    });
  } finally { await db.end().catch(() => {}); }
}

async function readOne({ conn, store, key, read, now, reach }) {
  const settings = unseal(key, conn), at = now.toISOString(), cache = new Map();
  const held = async (kind) => { if (!cache.has(kind)) cache.set(kind, await store.input(conn.client_id, kind)); return cache.get(kind); };
  const book = (await store.layouts?.()) ?? null;
  const got = await (conn.kind === "folder" ? folderNews : databaseNews)({ conn, settings, state: conn.state ?? {}, held, reach, day: at.slice(0, 10),
    read: (text) => read(text, { book, client: conn.client_id }) });
  const kinds = new Set(got.news.map((n) => n.kind));
  if (got.startOver) for (const k of Object.keys(LIVE_KINDS)) if ((await held(k))?.rows.some((r) => r.src?.c === conn.id)) kinds.add(k);
  const changed = {};
  for (const kind of kinds) {
    // read again at the last moment: the owner may have sent a file while the other side was being read
    const f = await store.input(conn.client_id, kind);
    if ((f?.at ?? null) !== ((await held(kind))?.at ?? null)) throw new LiveError("A file of yours came in while I was reading. I'll read this connection again on the next pass.");
    const before = f?.rows ?? [];
    let rows = got.startOver ? without(before, conn.id, got.startOver) : before, added = 0, removed = before.length - rows.length;
    for (const n of got.news) if (n.kind === kind) { const r = layer(kind, rows, n.rows, n.how); rows = r.rows; added += r.added; removed += r.removed; }
    if (!added && !removed) continue;
    await store.putInput(conn.client_id, kind, { name: f?.name ?? `${LIVE_KINDS[kind]} from ${conn.name}`, rows, at });
    changed[kind] = { added, removed };
  }
  return { state: got.state, changed, said: got.asks.length ? got.asks.join(" ") : null };
}

export async function readLive({ store, live, key, read, now = () => new Date(), reach = {} }) {
  const to = { listFolder, getFile, openDatabase, ...reach }, out = [];
  for (const conn of await live.connections()) {
    const at = now(), log = (what, detail) => store.log({ client_id: conn.client_id, at: at.toISOString(), trigger: "catch_up", what, detail: { connection: conn.name, ...detail } });
    try {
      const r = await readOne({ conn, store, key, read, now: at, reach: to });
      if (Object.keys(r.changed).length) {
        await log("live_read", { changed: r.changed });
        await handleArrival({ store, clientId: conn.client_id, kind: "file", now: at });
      }
      await live.keep(conn.id, { state: r.state, read_at: at.toISOString(), said: r.said });
      if (r.said && r.said !== conn.said) await log("live_asks", { said: r.said });
      out.push({ id: conn.id, clientId: conn.client_id, ok: true, changed: r.changed, said: r.said });
    } catch (err) {
      const said = err instanceof LiveError ? err.message : WRONG;
      if (!(err instanceof LiveError)) console.error(`live ${conn.id}: ${err?.stack ?? err}`);
      try {
        if (said !== conn.said) await log("live_failed", { said });
        await live.keep(conn.id, { said });
      } catch (e) { console.error(`live ${conn.id}: not kept: ${e?.message ?? e}`); }
      out.push({ id: conn.id, clientId: conn.client_id, ok: false, changed: {}, said });
    }
  }
  return out;
}
