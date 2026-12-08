/**
 * A setup sitting (the demo walkthrough's second fix, 2026-12-04): the first hours after a distributor's
 * card is saved, when the owner is still on the Meet. The card-saved page is given this token for the business
 * that card page made, and the owner app opens straight into setup with it, so nobody leaves the call for their
 * inbox and a sign-in link.
 *
 *   sittingUntil(session)                      -> the moment a sitting for this card page ends, in ms: SITTING_HOURS
 *                                                 after Stripe opened the page (`created`), however often it is asked for;
 *                                                 null for a session that carries no time
 *   sittingToken(secret, { clientId, until })  -> the token: the client and that moment, sealed with AES-256-GCM, so it
 *                                                 cannot be read, changed or made up
 *   readSitting(secret, token, { now })        -> { clientId, until } or null (not sealed here, or past its moment)
 *   mayInSitting(method, url, body)            -> may a sitting do this at /api/owner? Setup and looking, yes. Anything
 *                                                 that lasts longer than the sitting (a key, a device's alerts, a buyer's
 *                                                 link), moves money, sends a move out or exports the Record waits for
 *                                                 the owner's own sign-in.
 *
 * What a sitting is not: a sign-in. It names the business this card page made and nobody's email, it ends on its
 * own, and the owner's sign-in by emailed link is what opens the app from then on. The key is derived from
 * CHECKOUT_TOKEN_SECRET with its own label, so no upload, cancel or Meet link is ever a sitting.
 *
 * How it reaches the app: /start keeps it in the browser that opened the card page (assets/start.js), and the owner
 * app reads it from there (assets/owner-app.js). No link carries one, so a link somebody sends seats nobody.
 * How it ends before its time: the owner's first sign-in (lib/seat.js, lib/owner_route.js sitterOf).
 *
 * Server only (node:crypto): the browser carries the token as it was given and never reads it.
 */
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

export const SITTING_HOURS = 2;
export const SITTING_SCHEME = "Sitting";
const TOKEN = /^[A-Za-z0-9_-]{60,600}$/;

const keyOf = (secret) => createHmac("sha256", secret).update("sitting:setup").digest();

export function sittingUntil(session) {
  const opened = Number(session?.created);
  return Number.isFinite(opened) && opened > 0 ? opened * 1000 + SITTING_HOURS * 3600 * 1000 : null;
}

export function sittingToken(secret, { clientId, until }) {
  if (!secret) throw new Error("CHECKOUT_TOKEN_SECRET not set");
  if (!clientId || !Number.isFinite(until)) throw new Error("a sitting names a client and the moment it ends");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", keyOf(secret), iv);
  const body = Buffer.concat([c.update(JSON.stringify({ c: String(clientId), u: Math.floor(until / 1000) }), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}

export function readSitting(secret, token, { now = new Date() } = {}) {
  if (!secret || typeof token !== "string" || !TOKEN.test(token)) return null;
  const raw = Buffer.from(token, "base64url");
  // only the token as it was made: the decoder would drop a stray character at the end and read the rest
  if (raw.length < 12 + 16 + 2 || raw.toString("base64url") !== token) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", keyOf(secret), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    const said = JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8"));
    if (typeof said?.c !== "string" || !said.c || !Number.isFinite(said.u)) return null;
    if (said.u * 1000 <= now.getTime()) return null;
    return { clientId: said.c, until: said.u * 1000 };
  } catch { return null; }
}

// What setup sends (lib/owner_route.js): a file, the bank panel, the house rules, a panel left for later, "Open my
// tree"; and what looking at the tree sends: a question to Hubris from the owner's own files, and the two log lines.
const SITTING_POSTS = ["file", "bank", "rules", "skip", "open", "ask", "tap", "shared"];
// Looking: Home, an account's page, the plan as it stands (the card saved, $0 charged) and the public key alerts need.
const SITTING_GETS = ["account", "plan", "push"];

export function mayInSitting(method, url, body = null) {
  if (method === "GET") return [...new URL(url).searchParams.keys()].every((k) => SITTING_GETS.includes(k));
  if (method !== "POST" || !body || typeof body !== "object" || Array.isArray(body)) return false;
  const asked = Object.keys(body).filter((k) => k !== "account");
  // reading a pasted order is looking; placing it lasts, so it waits for the owner's own sign-in
  return asked.length > 0 && asked.every((k) => SITTING_POSTS.includes(k) || (k === "textOrder" && body.textOrder?.do === "read"));
}
