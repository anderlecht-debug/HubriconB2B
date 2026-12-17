/**
 * A buyer's own ordering link (docs/history/SPEC.md section 11, task 11a): hubricon.com/order#<token>, one per
 * account, signed so it cannot be guessed or changed, and revocable by the distributor.
 *
 *   orderToken(secret, { clientId, account, v, business, phone })  -> the token: the client, the account, the
 *                                                     link's version, and the distributor's name and phone, signed
 *                                                     with HMAC-SHA256 (as lib/checkout.js signs its links)
 *   readOrderToken(secret, token)                  -> { clientId, account, v, business, phone }, or null for anything
 *                                                     not signed here
 *   liveLink(setup, read)                          -> true when ordering is on, the account's link is that version
 *                                                     and it was not revoked
 *
 * The token travels after the "#", which browsers never send in a request, so it stays out of every log; the
 * page posts it in the request body. Revoking a link raises the account's version, so the old token reads
 * but is no longer live. ORDER_LINK_SECRET signs them; without it no link is made and none opens. The
 * distributor's name and phone ride in the link so that, with the database down, the page can still say
 * "Call Henderson Supply to place this order" and give the number (section 11, the failure fallback).
 */
import { createHmac, timingSafeEqual } from "node:crypto";

const b64 = (s) => Buffer.from(s, "utf8").toString("base64url");
const unb64 = (s) => Buffer.from(s, "base64url").toString("utf8");
const sign = (secret, body) => createHmac("sha256", secret).update(`order:${body}`).digest("base64url");

export function orderToken(secret, { clientId, account, v = 1, business = "", phone = "" }) {
  if (!secret) throw new Error("ORDER_LINK_SECRET not set");
  const body = b64(JSON.stringify({ c: String(clientId), a: String(account), v: Number(v), b: String(business).slice(0, 120), p: String(phone).slice(0, 40) }));
  return `${body}.${sign(secret, body)}`;
}

export function readOrderToken(secret, token) {
  if (!secret || typeof token !== "string" || token.length > 600) return null;
  const [body, mac, extra] = token.split(".");
  if (!body || !mac || extra !== undefined) return null;
  const want = Buffer.from(sign(secret, body));
  const got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const p = JSON.parse(unb64(body));
    if (typeof p.c !== "string" || typeof p.a !== "string" || !Number.isInteger(p.v)) return null;
    return { clientId: p.c, account: p.a, v: p.v, business: typeof p.b === "string" ? p.b : "", phone: typeof p.p === "string" ? p.p : "" };
  } catch { return null; }
}

/** Ordering is on, and this account's link is the current, unrevoked one. */
export function liveLink(setup, read) {
  const o = setup?.ordering;
  if (!read || !o?.since) return false;
  const b = o.buyers?.[read.account];
  return Boolean(b) && !b.revoked && b.v === read.v;
}

export const orderUrl = (base, token) => `${base}/order#${token}`;

/**
 * The one-click unsubscribe in every email to a buyer (task 15b): signed like the link, over the client and the
 * account and nothing else, so it stops that account's emails whatever address they go to, and opens no order page.
 */
const offSign = (secret, body) => createHmac("sha256", secret).update(`off:${body}`).digest("base64url");
export function offToken(secret, { clientId, account }) {
  if (!secret) throw new Error("ORDER_LINK_SECRET not set");
  const body = b64(JSON.stringify({ c: String(clientId), a: String(account) }));
  return `${body}.${offSign(secret, body)}`;
}
export function readOffToken(secret, token) {
  if (!secret || typeof token !== "string" || token.length > 600) return null;
  const [body, mac, extra] = token.split(".");
  if (!body || !mac || extra !== undefined) return null;
  const want = Buffer.from(offSign(secret, body)), got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try { const p = JSON.parse(unb64(body)); return typeof p.c === "string" && typeof p.a === "string" ? { clientId: p.c, account: p.a } : null; } catch { return null; }
}
export const offUrl = (base, token) => `${base}/api/order?off=${encodeURIComponent(token)}`;
