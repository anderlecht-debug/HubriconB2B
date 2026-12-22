/**
 * A lead's, a rep's and a closer's private link (hubricon.com/team#<token>). There is nothing to sign in to: a lead opens the link
 * Hagen sends once, and it shows that day's lists every day. The token is who it is for and the link's number, signed
 * with CHECKOUT_TOKEN_SECRET under a label of its own, so it can't be made up or changed; raising the row's link_no
 * ends it. It sits after the # so no server log and no other site ever sees it. Server only (node:crypto).
 *
 *   linkToken(secret, { kind: "lead" | "rep" | "closer", id, no })   -> the token
 *   readLink(secret, token)                               -> { kind, id, no } or null
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const linkSecret = (env = {}) => env.CHECKOUT_TOKEN_SECRET || null;
const KINDS = ["lead", "rep", "closer"], SIG = 20;
const sign = (secret, body) => createHmac("sha256", createHmac("sha256", secret).update("team:link").digest()).update(body).digest().subarray(0, SIG);

export function linkToken(secret, { kind, id, no }) {
  if (!secret) throw new Error("CHECKOUT_TOKEN_SECRET not set");
  const body = Buffer.alloc(21);
  body[0] = KINDS.indexOf(kind) + 1;
  Buffer.from(id.replace(/-/g, ""), "hex").copy(body, 1);
  body.writeUInt32BE(no, 17);
  return Buffer.concat([body, sign(secret, body)]).toString("base64url");
}

export function readLink(secret, token) {
  if (!secret || typeof token !== "string" || !/^[A-Za-z0-9_-]{55}$/.test(token)) return null;
  const raw = Buffer.from(token, "base64url"), body = raw.subarray(0, 21);
  if (raw.length !== 21 + SIG || !timingSafeEqual(raw.subarray(21), sign(secret, body))) return null;
  const kind = KINDS[body[0] - 1], h = body.subarray(1, 17).toString("hex");
  return kind ? { kind, id: `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`, no: body.readUInt32BE(17) } : null;
}
