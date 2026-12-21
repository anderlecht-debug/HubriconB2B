/**
 * The drop folder (docs/build/LIVE.md): a bucket in any S3-compatible storage where the customer's software already
 * leaves its exports. Two requests exist here, list and get, both GET: nothing in this file can write or delete.
 *
 * settings: { endpoint: "https://s3.us-east-1.amazonaws.com", region, bucket, prefix, accessKeyId, secretAccessKey }
 *   listFolder(settings, { send }) -> [{ key, tag, at, bytes }]    tag changes whenever the file does
 *   getFile(settings, key, { send }) -> text
 *   sign(settings, url, now) -> the headers of AWS Signature Version 4, for a GET
 */
import { createHash, createHmac } from "node:crypto";
import https from "node:https";
import { LiveError, publicAddress } from "./live_net.js";

export const MAX_FILES = 5000;
export const MAX_FILE_BYTES = 20_000_000;
const TIMEOUT_MS = 30_000;

const sha = (s) => createHash("sha256").update(s).digest("hex");
const mac = (k, s) => createHmac("sha256", k).update(s).digest();
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

export function sign({ region, accessKeyId, secretAccessKey }, url, now) {
  const at = now.toISOString().replace(/[-:]|\.\d{3}/g, ""), day = at.slice(0, 8), scope = `${day}/${region}/s3/aws4_request`, body = sha("");
  const query = [...url.searchParams].map(([k, v]) => `${enc(k)}=${enc(v)}`).sort().join("&");
  const names = "host;x-amz-content-sha256;x-amz-date";
  const canonical = ["GET", url.pathname, query, `host:${url.host}`, `x-amz-content-sha256:${body}`, `x-amz-date:${at}`, "", names, body].join("\n");
  const key = ["s3", "aws4_request"].reduce(mac, mac(mac(`AWS4${secretAccessKey}`, day), region));
  const signature = createHmac("sha256", key).update(["AWS4-HMAC-SHA256", at, scope, sha(canonical)].join("\n")).digest("hex");
  return { "x-amz-content-sha256": body, "x-amz-date": at, authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${names}, Signature=${signature}` };
}

/** One GET over TLS to the address that was checked; a redirect is not followed. -> { status, body } */
export async function sendGet(url, headers, { max = MAX_FILE_BYTES, resolve: find = publicAddress, ca } = {}) {
  const to = await find(url.hostname);
  return new Promise((resolve, reject) => {
    const lookup = (_h, o, cb) => (o.all ? cb(null, [to]) : cb(null, to.address, to.family));
    const req = https.request(url, { method: "GET", headers, lookup, ca, signal: AbortSignal.timeout(TIMEOUT_MS) }, (res) => {
      const parts = []; let n = 0;
      res.on("data", (d) => { n += d.length; if (n > max) req.destroy(new LiveError("It is larger than I take in one go. Export it in parts, by date.", { one: true })); else parts.push(d); });
      res.on("end", () => resolve({ status: res.statusCode, body: Buffer.concat(parts).toString("utf8") }));
      res.on("error", reject);
    });
    req.on("error", (err) => reject(err instanceof LiveError ? err : new LiveError(`I couldn't reach the drop folder (${err.code ?? err.name}).`)));
    req.end();
  });
}

function urlOf(s, key = "", query = {}) {
  let base;
  try { base = new URL(s.endpoint); } catch { throw new LiveError("The drop folder's address isn't a web address."); }
  if (base.protocol !== "https:") throw new LiveError("The drop folder's address has to start with https.");
  base.pathname = `/${enc(s.bucket)}${key ? `/${key.split("/").map(enc).join("/")}` : ""}`;
  base.search = Object.entries(query).map(([k, v]) => `${enc(k)}=${enc(v)}`).join("&");
  return base;
}

async function get(s, url, { send = sendGet, now = new Date() } = {}) {
  const r = await send(url, sign(s, url, now));
  if (r.status === 200) return r.body;
  throw Object.assign(new LiveError(r.status === 403 || r.status === 401 ? "The drop folder's key was refused. It needs to be allowed to list the folder and read its files."
    : r.status === 404 ? "That drop folder isn't there." : `The drop folder answered ${r.status}.`), { status: r.status });
}

const XML = { "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'", "&amp;": "&" };
const tag = (xml, name) => xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))?.[1].replace(/&(?:lt|gt|quot|apos|amp);/g, (e) => XML[e]).replace(/&#(?:x([\da-f]+)|(\d+));/gi, (_, h, d) => String.fromCodePoint(h ? parseInt(h, 16) : +d)) ?? null;

export async function listFolder(s, how = {}) {
  const out = [];
  let after = null;
  do {
    const xml = await get(s, urlOf(s, "", { "list-type": "2", ...(s.prefix ? { prefix: s.prefix } : {}), ...(after ? { "continuation-token": after } : {}) }), how);
    for (const [, c] of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      const key = tag(c, "Key"), bytes = Number(tag(c, "Size"));
      if (key && !key.endsWith("/") && bytes > 0) out.push({ key, bytes, at: tag(c, "LastModified") ?? "", tag: `${tag(c, "ETag")}|${bytes}` });
    }
    after = tag(xml, "IsTruncated") === "true" ? tag(xml, "NextContinuationToken") : null;
    if (out.length > MAX_FILES) throw new LiveError(`The drop folder holds more than ${MAX_FILES} files. Point me at a smaller one.`);
  } while (after);
  return out;
}

export async function getFile(s, key, how = {}) {
  try { return await get(s, urlOf(s, key), how); } catch (err) {
    // refused or gone for this file alone, once the folder itself has been listed
    if (err instanceof LiveError && (err.status === 403 || err.status === 404)) throw new LiveError(err.status === 404 ? "It went while I was reading." : "The drop folder's key isn't allowed to read it.", { one: true });
    throw err;
  }
}
