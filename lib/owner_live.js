/**
 * The owner's own switch for a drop folder and for QuickBooks (docs/build/LIVE.md), behind /api/owner (lib/owner_route.js) and drawn by
 * lib/owner_live_page.js. Nothing here is offered or answered unless HUBRIS_LIVE is "on" and LIVE_KEY is set.
 *
 *   liveAnswer({ live, store, clientId, userId, body, env, read, now, reach }) -> { status, body }
 *     body.do "on": body.folder { address, folder, region, keyId, secret }. The folder is listed before anything is kept;
 *       a folder that can't be opened is kept nowhere and says why. A small one is read there and then
 *     body.do "quickbooks": { go }, Intuit's own page, where the owner says yes. What they carry there and back is random,
 *       kept here only as its hash, good once, for ten minutes, and only for the person and the business it was given to
 *     body.do "quickbooks_back": body { state, code, realmId } or { state, error }, as Intuit sent them back. The books are
 *       opened before anything is kept. A small company is read there and then
 *     body.do "off": body.id. The login is deleted and nothing reads there again; at QuickBooks our yes is taken back as
 *       well. What it brought stays: it is the owner's
 *   liveShown(conns, env) -> { list, quickbooks? } for the app: quickbooks is true where one can be connected, else not there
 *   liveList(conns) -> what the screen shows of each connection. Never its login, its key's name or its address
 *   settingsOf(folder) -> what lib/live_folder.js reads with, or { say } for the owner to put right
 *   uploadJoined({ live, store, clientId, now }) -> the owner's new file laid together with what the folder brought
 *
 * Only the owner's own sign-in gets here (a setup sitting is refused in lib/sitting.js), and every read and write names
 * the business the session belongs to, never one the request names.
 */
import { createHash, randomBytes } from "node:crypto";
import { LiveError } from "./live_net.js";
import { listFolder } from "./live_folder.js";
import { seal, unseal } from "./live_store.js";
import { SALES, authorizeUrl, booksOf, exchangeCode, quickbooksOn, revoke } from "./qbo.js";
import { LIVE_KINDS } from "./live.js";

export const liveOn = (env) => env?.HUBRIS_LIVE === "on" && Boolean(env.LIVE_KEY);
/** The most connections one business keeps. */
export const MAX_LIVE = 5;
/** A folder up to this size is read inside the request that turns it on; a larger one on the hourly pass. */
const NOW_FILES = 40, NOW_BYTES = 10_000_000;
/** And a company's books, up to this many papers. */
const NOW_PAPERS = 4000;
/** How long an owner has at Intuit before the way back closes. */
export const AWAY_MS = 10 * 60_000;

/** A line in the log never undoes or fails what the owner did. */
const noted = async (store, row) => { try { await store.log(row); } catch (err) { console.error(`owner: not logged: ${err?.message ?? err}`); } };
const said = (status, body) => ({ status, body });
const line = (v) => (typeof v === "string" ? v.trim() : "");
/** One id for one folder of one business: turned on again, or given a new key, it is the same connection, never a second copy. */
const idOf = (...parts) => createHash("sha256").update(parts.join("|")).digest("hex")
  .replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*/, "$1-$2-5$3-8$4-$5");

/** The region a storage address names itself, where it does. */
function regionOf(host) {
  if (host.endsWith(".r2.cloudflarestorage.com")) return "auto";
  return host.match(/(?:^|[.-])([a-z]{2}(?:-[a-z]+)+-\d+)\./)?.[1] ?? "us-east-1";
}

export function settingsOf(folder = {}) {
  // refused, never cut short: a folder's name with its end missing is another folder's
  for (const [field, max] of [["address", 300], ["folder", 500], ["region", 60], ["keyId", 200], ["secret", 300]]) {
    const v = line(folder[field]);
    if (v.length > max || /[\x00-\x1f\x7f]/.test(v) || !v.isWellFormed()) return { field, say: "I can't use that as it is. Copy it again from your storage." };
  }
  const typed = line(folder.address), keyId = line(folder.keyId), secret = line(folder.secret);
  let url;
  try { url = new URL(/^[a-z]+:\/\//i.test(typed) ? typed : `https://${typed}`); } catch { return { field: "address", say: "That isn't a web address. It looks like s3.us-east-1.amazonaws.com." }; }
  // the address is never said back: one pasted whole can carry a password
  if (url.protocol !== "https:" || !url.hostname.includes(".")) return { field: "address", say: "The address has to start with https. It looks like s3.us-east-1.amazonaws.com." };
  if (url.username || url.password) return { field: "address", say: "Leave the login out of the address. The key goes in its own box." };
  const parts = line(folder.folder).replace(/^s3:\/\//i, "").split("/").filter(Boolean);
  if (!parts.length) return { field: "folder", say: "Which folder? It is the bucket's name, then the folder inside it, such as acme-exports/daily." };
  if (parts.some((p) => p === "." || p === "..")) return { field: "folder", say: "That isn't a folder's name." };
  if (!/^[\x21-\x7e]+$/.test(keyId)) return { field: "keyId", say: "The key's ID is missing, or has a space in it." };
  if (!/^[\x21-\x7e]+$/.test(secret)) return { field: "secret", say: "The key's secret is missing, or has a space in it." };
  // an address copied off one file begins with the bucket's own name, which the folder's box already has
  const host = url.host.replace(/^.+\.(s3(?:[.-][a-z0-9-]+)*\.amazonaws\.com)$/, "$1");
  const region = line(folder.region) || regionOf(url.hostname);
  if (!/^[a-z0-9-]+$/i.test(region)) return { field: "region", say: "That isn't a region. It looks like us-east-1." };
  return { settings: { endpoint: `https://${host}`, region, bucket: parts[0], prefix: parts.length > 1 ? `${parts.slice(1).join("/")}/` : "", accessKeyId: keyId, secretAccessKey: secret } };
}

export const liveList = (conns) => conns.map((c) => {
  const files = Object.values(c.state?.files ?? {});
  return { id: c.id, kind: c.kind, name: c.name, read_at: c.read_at ?? null, said: c.said ?? null, files: c.kind === "folder" ? files.filter((f) => !f.say).length : null, needs: files.filter((f) => f.say).length };
});

export const liveShown = (conns, env) => ({ list: liveList(conns), ...(quickbooksOn(env) ? { quickbooks: true } : {}) });

const n = (x) => x.toLocaleString("en-US");
/** "I read 4 files: 1,204 lines of invoices." from what the first read changed. */
function broughtSaid(r, from) {
  const kinds = Object.entries(r.changed).filter(([, d]) => d.added).map(([k, d]) => `${n(d.added)} ${d.added === 1 ? "line" : "lines"} of ${LIVE_KINDS[k].toLowerCase()}`);
  return kinds.length ? `I read ${from}: ${kinds.join(", ")}.` : r.said ? "" : "Everything in it I already had.";
}

const FULL = `You have ${MAX_LIVE} on, which is the most I read. Turn one off first.`;
const filesSaid = (k) => (k === 1 ? "its one file" : `its ${n(k)} files`);
const hashOf = (state) => createHash("sha256").update(`quickbooks|${state}`).digest("hex");

/** The owner is back from Intuit. Nothing is asked of Intuit until what they carried proves it was they who left. */
async function booksBack({ live, store, clientId, userId, body, env, read, now, reach, how, at, all, shown }) {
  const { state, code, realmId, error } = body;
  const mine = typeof state === "string" && state.length < 200 && await live.take(hashOf(state), { client_id: clientId, user_id: userId }, at);
  if (!mine) return said(422, { say: "That way back from QuickBooks was used already, or it ran out. Nothing was kept. Press Connect QuickBooks again." });
  if (error || typeof code !== "string" || !code || code.length > 2000 || !/^\d{1,30}$/.test(String(realmId ?? ""))) return said(422, { say: "QuickBooks says you didn't connect it, so nothing was kept. You can press Connect QuickBooks any time." });
  const realm = String(realmId), id = idOf("quickbooks", clientId, realm), before = all.find((c) => c.id === id);
  if (!before && all.length >= MAX_LIVE) return said(422, { say: FULL });
  let login = null, name, papers = 0;
  try {
    login = await exchangeCode(code, how);
    const books = booksOf({ realm, token: async () => login.access, how });
    name = await books.company();
    for (const entity of [...SALES, "Payment", "Bill", "PurchaseOrder"]) papers += await books.count(entity);
  } catch (err) {
    // a yes nobody will use is handed back, except where it is the same yes a connection already on reads with
    if (login && !before) await revoke(login.refresh, how);
    if (!(err instanceof LiveError)) throw err;
    return said(422, { say: err.lapsed ? "QuickBooks wouldn't take that yes. Nothing was kept. Press Connect QuickBooks again." : `${err.message} Nothing was kept.` });
  }
  const conn = { id, client_id: clientId, kind: "quickbooks", name: name ? `QuickBooks, ${name.slice(0, 120)}` : "QuickBooks" };
  await live.put({ ...conn, sealed: seal(env.LIVE_KEY, conn, { realm, ...login }) });
  await noted(store, { client_id: clientId, at, trigger: "owner", what: "live_on", detail: { connection: conn.name } });
  let words = before ? "QuickBooks lets me in again. I look every hour." : "QuickBooks is connected. I look every hour and read only what changed.";
  if (papers > NOW_PAPERS) words += ` There are ${n(papers)} papers in it, so the first read comes within the hour.`;
  else {
    const { readLive } = await import("./live_run.js");
    const [r] = await readLive({ store, live, key: env.LIVE_KEY, env, read, now, reach, client: clientId, only: id });
    if (r?.ok) words += ` ${papers ? broughtSaid(r, "your books") : "There is nothing in it to read yet."}`;
  }
  const after = await shown();
  return said(200, { live: after, said: after.list.some((c) => c.id === id) ? words.trim() : "It was turned off again before I finished, so I don't read there." });
}

export async function liveAnswer({ live, store, clientId, userId = null, body = {}, env, read, now = () => new Date(), reach = {} }) {
  const at = now().toISOString(), all = await live.connections(clientId), how = { env, fetch: reach.fetch, now }, books = quickbooksOn(env);
  const shown = async () => liveShown(await live.connections(clientId), env);
  if (body.do === "off") {
    const conn = all.find((c) => c.id === body.id);
    if (!conn) return said(404, { say: "That one is already off.", live: liveShown(all, env) });
    await live.drop(conn.id, clientId);
    await noted(store, { client_id: clientId, at, trigger: "owner", what: "live_off", detail: { connection: conn.name } });
    if (conn.kind === "quickbooks") {
      // ours is gone already, whatever Intuit answers
      let told = false;
      try { told = books && await revoke(unseal(env.LIVE_KEY, conn).refresh, how); } catch { /* a login that no longer opens can't be handed back */ }
      return said(200, { live: await shown(), said: `Off. My way into ${conn.name} is deleted${told ? ", and I told QuickBooks to close it too" : ""}. What it brought stays here.${told ? "" : " I couldn't reach QuickBooks to say so. You can also take Hubricon out there, under Apps."}` });
    }
    return said(200, { live: await shown(), said: `Off. My copy of the key to ${conn.name} is deleted and I don't read there any more. What it brought stays here.` });
  }
  if (books && body.do === "quickbooks") {
    if (all.length >= MAX_LIVE && !all.some((c) => c.kind === "quickbooks")) return said(422, { say: FULL });
    const state = randomBytes(32).toString("base64url");
    await live.begin({ id: hashOf(state), client_id: clientId, user_id: userId, at, until: new Date(Date.parse(at) + AWAY_MS).toISOString() });
    return said(200, { go: authorizeUrl(env, state) });
  }
  if (books && body.do === "quickbooks_back") return booksBack({ live, store, clientId, userId, body, env, read, now, reach, how, at, all, shown });
  if (body.do !== "on" || !body.folder || typeof body.folder !== "object") return said(400, { say: "Not here." });
  const got = settingsOf(body.folder);
  if (got.say) return said(422, got);
  const s = got.settings, conn = { id: idOf("folder", clientId, s.endpoint, s.bucket, s.prefix), client_id: clientId, kind: "folder", name: [s.bucket, s.prefix.replace(/\/$/, "")].filter(Boolean).join("/") };
  const before = all.find((c) => c.id === conn.id);
  if (!before && all.length >= MAX_LIVE) return said(422, { say: FULL });
  let files;
  try { files = await (reach.listFolder ?? listFolder)(s); } catch (err) {
    if (!(err instanceof LiveError)) throw err;
    return said(422, { say: `${err.message} Nothing was kept.` });
  }
  await live.put({ ...conn, sealed: seal(env.LIVE_KEY, conn, s) });
  await noted(store, { client_id: clientId, at, trigger: "owner", what: "live_on", detail: { connection: conn.name, files: files.length } });
  let words = before ? "The new key works. I read this folder every hour." : "It's on. I look every hour and read only what is new.";
  if (!files.length) words += " The folder is empty today.";
  else if (files.length > NOW_FILES || files.reduce((b, f) => b + f.bytes, 0) > NOW_BYTES) words += ` There are ${n(files.length)} files in it, so the first read comes within the hour.`;
  else {
    // the reader brings the database driver with it, so it is loaded only here
    const { readLive } = await import("./live_run.js");
    const [r] = await readLive({ store, live, key: env.LIVE_KEY, env, read, now, reach, client: clientId, only: conn.id });
    // what it could not read is said beside the folder's name, on this pass and every one after
    if (r?.ok) words += ` ${broughtSaid(r, filesSaid((await shown()).list.find((c) => c.id === conn.id)?.files ?? files.length))}`;
  }
  const after = await shown();
  return said(200, { live: after, said: after.list.some((c) => c.id === conn.id) ? words.trim() : "It was turned off again before I finished, so I don't read there." });
}

/** The owner's own file, just kept, laid together with what a connection brought, so neither stands without the other for an hour. */
export async function uploadJoined({ live, store, clientId, now = () => new Date() }) {
  const join = async () => {
    if (!(await live.parts(clientId)).some((p) => p.conn)) return false;
    const { joinUpload } = await import("./live_run.js");
    return joinUpload({ store, live, clientId, at: now().toISOString() });
  };
  // once more if it fails; after that the hourly pass does it (lib/live_run.js), folders on or off
  try { return await join(); } catch { return join(); }
}
