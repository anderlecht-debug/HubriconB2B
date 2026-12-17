/**
 * The file link Hagen texts after a Meet is booked (docs/history/SPEC.md section 14, "Done means"): /start with
 * the Meet tied to it, so a file dropped there puts the prospect's own figures on that Meet's demo.
 *
 *   meetToken(secret, { id, startsAt })   -> the token: the Meet's id and the day the link stops working, sealed
 *                                            with AES-256-GCM, so the id is never readable in the link and a
 *                                            changed or made-up token does not open
 *   readMeetToken(secret, token, { now }) -> the Meet's id, or null for anything not sealed here or past its day
 *   meetFileLink(secret, meet, base)      -> https://hubricon.com/start?meet=<token>, or the bare /start without
 *                                            a secret, so the text still works and the drop is not tied
 *   meetSecret(env)                       -> the secret: CHECKOUT_TOKEN_SECRET, already set where the upload links
 *                                            are signed; the key is derived from it with its own label ("meet"),
 *                                            so no token of one kind is ever a token of the other
 *
 * Server only (node:crypto): /start's browser code carries the token as it found it and never reads it.
 */
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { EXPORT_LINK } from "./meet.js";

export const START = EXPORT_LINK;
export const LIVE_DAYS = 7;                     // the link works until a week after the Meet
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN = /^[A-Za-z0-9_-]{64}$/;      // 48 bytes: the nonce, the sealed id and day, the tag

export const meetSecret = (env = {}) => env.CHECKOUT_TOKEN_SECRET || null;
const keyOf = (secret) => createHmac("sha256", secret).update("meet:file-link").digest();

export function meetToken(secret, { id, startsAt }) {
  if (!secret) throw new Error("CHECKOUT_TOKEN_SECRET not set");
  if (!UUID.test(String(id))) throw new Error("a Meet's id is a uuid");
  const until = Math.floor((Date.parse(startsAt) || 0) / 1000) + LIVE_DAYS * 86400;
  const plain = Buffer.alloc(20);
  Buffer.from(String(id).replace(/-/g, ""), "hex").copy(plain, 0);
  plain.writeUInt32BE(until >>> 0, 16);
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", keyOf(secret), iv);
  const body = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([iv, body, c.getAuthTag()]).toString("base64url");
}

export function readMeetToken(secret, token, { now = new Date() } = {}) {
  if (!secret || typeof token !== "string" || !TOKEN.test(token)) return null;
  const raw = Buffer.from(token, "base64url");
  if (raw.length !== 48) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", keyOf(secret), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(32));
    const plain = Buffer.concat([d.update(raw.subarray(12, 32)), d.final()]);
    if (plain.readUInt32BE(16) * 1000 < now.getTime()) return null;
    const h = plain.subarray(0, 16).toString("hex");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  } catch { return null; }
}

export function meetFileLink(secret, meet, base = START) {
  if (!secret || !UUID.test(String(meet?.id ?? ""))) return base;
  return `${base}?meet=${meetToken(secret, { id: meet.id, startsAt: meet.starts_at })}`;
}
