/**
 * Web push from Node's own crypto, with no library (docs/history/SPEC.md section 8, "How push
 * notifications work"; task 7g-2). VAPID (RFC 8292) signs who is sending, and aes128gcm (RFC 8291 over
 * RFC 8188) seals each message so that only the owner's own browser can open it: the push service in
 * between carries it without reading it.
 *
 *   newVapidKeys()                                -> { publicKey, privateKey }: base64url, the 65-byte
 *                                                    point and the 32-byte secret (scripts/vapid-keys.mjs)
 *   vapidOf(env)                                  -> { publicKey, privateKey, subject } or null when unset
 *   vapidAuth({ endpoint, publicKey, privateKey, subject, now })   -> the Authorization header
 *   sealPayload(text, { p256dh, auth }, { salt, ecdh })            -> the request body (a Buffer)
 *   pushHostAllowed(endpoint)                     -> true for an https endpoint of a known push service
 *   sendPush(sub, message, { vapid, fetchFn, now }) -> { ok, gone, status }; never throws
 *
 * A subscription is { endpoint, keys: { p256dh, auth } }, as the browser's PushSubscription.toJSON()
 * gives it. "gone" (404 or 410) means the browser dropped it and it should be forgotten.
 */
import { sendLimit } from "./send_limit.js";
import { createCipheriv, createECDH, createHmac, createPrivateKey, randomBytes, sign } from "node:crypto";

const b64u = (buf) => Buffer.from(buf).toString("base64url");
const unb64u = (s) => Buffer.from(String(s ?? ""), "base64url");
const pad32 = (buf) => (buf.length >= 32 ? buf : Buffer.concat([Buffer.alloc(32 - buf.length), buf]));

export function newVapidKeys() {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  return { publicKey: b64u(ecdh.getPublicKey()), privateKey: b64u(pad32(ecdh.getPrivateKey())) };
}

/** The keys this deployment signs with, or null: push is off until VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are set. */
export function vapidOf(env = {}) {
  const publicKey = String(env.VAPID_PUBLIC_KEY ?? "").trim(), privateKey = String(env.VAPID_PRIVATE_KEY ?? "").trim();
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject: String(env.VAPID_SUBJECT ?? "").trim() || "https://www.hubricon.com" };
}

function signingKey(publicKey, privateKey) {
  const pub = unb64u(publicKey), d = unb64u(privateKey);
  if (pub.length !== 65 || pub[0] !== 4 || d.length !== 32) throw new Error("The VAPID keys are not a P-256 pair (run scripts/vapid-keys.mjs).");
  return createPrivateKey({ key: { kty: "EC", crv: "P-256", x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33)), d: b64u(d) }, format: "jwk" });
}

/** RFC 8292: a JWT for the push service's origin, good for 12 hours, signed ES256. */
export function vapidAuth({ endpoint, publicKey, privateKey, subject, now = new Date() }) {
  const head = b64u(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const claims = b64u(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now.getTime() / 1000) + 12 * 3600, sub: subject }));
  const sig = sign("sha256", Buffer.from(`${head}.${claims}`), { key: signingKey(publicKey, privateKey), dsaEncoding: "ieee-p1363" });
  return `vapid t=${head}.${claims}.${b64u(sig)}, k=${publicKey}`;
}

/** HKDF-SHA-256 (RFC 5869) for one block of output, which is all RFC 8291 needs. */
const hkdf = (salt, ikm, info, length) => {
  const prk = createHmac("sha256", salt).update(ikm).digest();
  return createHmac("sha256", prk).update(Buffer.concat([info, Buffer.from([1])])).digest().subarray(0, length);
};

const RECORD = 4096;

/**
 * RFC 8291: a fresh key pair of our own meets the browser's, the browser's auth secret salts the result,
 * and the message is sealed as one aes128gcm record. salt and ecdh are given only by the tests, to
 * reproduce the RFC's worked example.
 */
export function sealPayload(text, { p256dh, auth }, { salt = randomBytes(16), ecdh = null } = {}) {
  const ua = unb64u(p256dh), secret = unb64u(auth);
  if (ua.length !== 65 || ua[0] !== 4 || secret.length !== 16) throw new Error("not a push subscription's keys");
  const plain = Buffer.from(String(text), "utf8");
  if (plain.length > RECORD - 17 - 86) throw new Error("a push message is at most about 4 KB");
  const as = ecdh ?? createECDH("prime256v1");
  if (!ecdh) as.generateKeys();
  const asPub = as.getPublicKey();
  const ikm = hkdf(secret, as.computeSecret(ua), Buffer.concat([Buffer.from("WebPush: info\0"), ua, asPub]), 32);
  const cek = hkdf(salt, ikm, Buffer.from("Content-Encoding: aes128gcm\0"), 16);
  const nonce = hkdf(salt, ikm, Buffer.from("Content-Encoding: nonce\0"), 12);
  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  const sealed = Buffer.concat([cipher.update(Buffer.concat([plain, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(RECORD);
  return Buffer.concat([salt, rs, Buffer.from([asPub.length]), asPub, sealed]);
}

// The push services browsers hand out. The server posts only to these, so a subscription can never
// point it at another address.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/,
  /^web\.push\.apple\.com$/, /(?:^|\.)push\.apple\.com$/, /(?:^|\.)notify\.windows\.com$/];

export function pushHostAllowed(endpoint) {
  try {
    const u = new URL(String(endpoint));
    return u.protocol === "https:" && !u.port && PUSH_HOSTS.some((h) => h.test(u.hostname));
  } catch { return false; }
}

export async function sendPush(sub, message, { vapid, fetchFn = fetch, now = new Date(), ttl = 86400 } = {}) {
  if (!vapid || !pushHostAllowed(sub?.endpoint)) return { ok: false, gone: false, status: 0 };
  try {
    const res = await fetchFn(sub.endpoint, {
      method: "POST",
      headers: {
        TTL: String(ttl), Urgency: "high", "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream",
        Authorization: vapidAuth({ endpoint: sub.endpoint, ...vapid, now }),
      },
      body: sealPayload(JSON.stringify(message), sub.keys),
      signal: sendLimit(),
    });
    return { ok: res.status >= 200 && res.status < 300, gone: res.status === 404 || res.status === 410, status: res.status };
  } catch {
    return { ok: false, gone: false, status: 0 };
  }
}
