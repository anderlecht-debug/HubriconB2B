/**
 * Who an app says it is (docs/build/SIGN_IN.md, "Their LLM signs in"). An app that asks to connect names itself by a web address,
 * and that address holds a small file saying its name and where it may be sent back to (the MCP authorization specification,
 * 2026-07-28, "Client ID Metadata Documents"). Nothing about an app is kept here: the file is read when an owner is asked, and again when they
 * press Allow.
 *
 *   knownClient(id, read)                -> the same as readClient, for the apps we let ask at all. What the site runs with
 *   readClient(id, { resolve, request })  -> { id, host, name, redirects } or throws ClientError with words for the owner
 *   returnsTo(client, address)            -> { host, here } when the app's own file allows that exact address, else null
 *   plainName(name) / likeUs(text)
 *
 * The address comes from whoever wrote the link, so it is treated as an attack: https on the usual port, a real name and never a number,
 * looked up once and refused inside a private network (lib/live_net.js), read from the very address that was checked, never sent on elsewhere,
 * 20 KB and five seconds at most.
 */
import https from "node:https";
import { publicAddress } from "./live_net.js";

export const MAX_DOCUMENT = 20_000;
export const DOCUMENT_MS = 5000;
export class ClientError extends Error {}
const no = (say) => { throw new ClientError(say); };

const LOOPBACK = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::(\d{1,5}))?(\/[^?#\\\s]*)$/;

/** Made to look like us: our name with a 0 for an o, a 1 or an l for an i, a gap or a dash in it. */
export const likeUs = (text) => /hubric|hubris/.test(String(text ?? "").normalize("NFKC").toLowerCase().replace(/0/g, "o").replace(/[1l|!]/g, "i").replace(/k/g, "c").replace(/[^a-z]/g, ""));
/** The name an app gives itself, where it is plain letters and not ours; otherwise none is shown. */
export const plainName = (name) => (typeof name === "string" && /^[A-Za-z0-9][A-Za-z0-9 .&()'-]{0,39}$/.test(name) && !likeUs(name) ? name.trim() : null);

function addressOf(id) {
  let u;
  try { u = new URL(id); } catch { no("The app that sent you here didn't say who it is."); }
  const ok = typeof id === "string" && id.length <= 400 && u.href === id && u.protocol === "https:" && !u.port && !u.username && !u.password && !u.hash && u.pathname !== "/"
    && /^(?=.{4,253}$)[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z][a-z0-9-]*$/.test(u.hostname);
  if (!ok) no("The app that sent you here didn't say who it is.");
  if (likeUs(u.hostname)) no("That app's address is made to look like Hubricon's. Nothing was connected.");
  return u;
}

/** The file's text, from the address that was checked and no other. It rejects on anything but a plain 200 of JSON. */
function get(u, to, request) {
  return new Promise((done, fail) => {
    const req = request({ protocol: u.protocol, hostname: u.hostname, port: u.port || undefined, path: u.pathname + u.search, method: "GET", agent: false, headers: { accept: "application/json", "user-agent": "Hubricon" },
      lookup: (_host, o, cb) => (o?.all ? cb(null, [to]) : cb(null, to.address, to.family)) }, (res) => {
      if (res.statusCode !== 200 || !/^application\/([\w.-]+\+)?json\b/i.test(res.headers["content-type"] ?? "")) { req.destroy(); return fail(new Error(`answered ${res.statusCode}`)); }
      const parts = []; let size = 0;
      res.on("data", (d) => { if ((size += d.length) > MAX_DOCUMENT) { req.destroy(); fail(new Error("too long")); } else parts.push(d); });
      res.on("end", () => done(Buffer.concat(parts).toString("utf8")));
      res.on("error", fail); res.on("aborted", () => fail(new Error("cut off")));
    });
    req.on("error", fail);
    const late = setTimeout(() => { req.destroy(); fail(new Error("too slow")); }, DOCUMENT_MS);
    req.on("close", () => clearTimeout(late));
    req.end();
  });
}

export async function readClient(id, { resolve = publicAddress, request = https.request } = {}) {
  const u = addressOf(id), unread = `Hubricon couldn't check who ${u.hostname} is. Try again in a minute.`;
  let doc;
  try {
    let late;
    const to = await Promise.race([resolve(u.hostname), new Promise((_, fail) => { late = setTimeout(() => fail(new Error("too slow")), DOCUMENT_MS); })]).finally(() => clearTimeout(late));
    doc = JSON.parse(await get(u, { address: to.address, family: to.family }, request));
  } catch { no(unread); }
  return checked(id, u, doc);
}

/**
 * The apps an owner may be asked about. One press of Allow opens a whole business, so a stranger's app never gets as far as the question,
 * however honest its file is. Claude's two are kept here as Anthropic documents them
 * (claude.com/docs/connectors/building/authentication, read 2026-12-29), so connecting it rests on no file of theirs being
 * read. ChatGPT's own file is read each time.
 */
const HOSTED = "https://claude.ai/api/mcp/auth_callback", ON_THIS_COMPUTER = ["http://localhost/callback", "http://127.0.0.1/callback"];
export async function knownClient(id, read = readClient) {
  const u = addressOf(id);
  if (u.hostname === "claude.ai") return u.pathname === "/oauth/claude-code-client-metadata" ? { id, host: u.hostname, name: "Claude Code", redirects: ON_THIS_COMPUTER } : { id, host: u.hostname, name: "Claude", redirects: [HOSTED] };
  if (u.hostname === "chatgpt.com") return read(id);
  return no(`Hubricon doesn't connect to ${u.hostname}. Nothing was connected. Claude is the one it works with.`);
}

/** The file set beside the address it came from. */
export function checked(id, u, doc) {
  const redirects = doc?.redirect_uris, how = doc?.token_endpoint_auth_method ?? "none";
  if (doc?.client_id !== id || !Array.isArray(redirects) || !redirects.length || redirects.length > 50 || !redirects.every((r) => typeof r === "string") || how !== "none") no(`${u.hostname} doesn't describe itself in a way Hubricon can check. Nothing was connected.`);
  return { id, host: u.hostname, name: plainName(doc.client_name), redirects };
}

/**
 * Where the owner is sent back to: exactly an address in the app's own file, on the app's own site. On this computer
 * (localhost) any port will do, because an app there takes whichever is free (RFC 8252, 7.3); its path still has to match.
 */
export function returnsTo(client, address) {
  if (typeof address !== "string" || address.length > 1000) return null;
  const here = LOOPBACK.exec(address);
  if (here) {
    const same = !(here[2] && !(Number(here[2]) > 0 && Number(here[2]) < 65536)) && new URL(address).pathname === here[3] && client.redirects.some((r) => { const x = LOOPBACK.exec(r); return x && x[1] === here[1] && x[3] === here[3]; });
    return same ? { host: here[1], here: true } : null;
  }
  let u;
  try { u = new URL(address); } catch { return null; }
  return u.href === address && u.protocol === "https:" && !u.username && !u.password && !u.hash && u.origin === new URL(client.id).origin && client.redirects.includes(address) ? { host: u.hostname, here: false } : null;
}
