/**
 * Hubricon's own sign-in, the server's half (Hagen, 2026-12-19; docs/build/SIGN_IN.md). Modelled on how the large
 * operations platforms run theirs: one sign-in service of our own, a second factor always, phishing-resistant keys
 * preferred, short sessions. No Google, Microsoft or other outside account is asked who anyone is.
 *
 *   - A passkey (WebAuthn) is the only thing that opens a session. It is made on the owner's device, opened there
 *     with their face, fingerprint or screen lock (user verification is required, so it is two factors in one step:
 *     the device they hold and the person opening it), and the browser binds it to our domain, so a look-alike
 *     site gets nothing it can use. The verifying is done by @simplewebauthn/server, not by code of ours.
 *   - An emailed six-digit code proves an address on a device with no passkey yet. A correct code earns a ticket good
 *     for ten minutes and for one thing: making a passkey on that device. Email codes are not a strong factor, so a
 *     code alone never opens a business. When a passkey is added to an address that already had one, that address is
 *     told by email, so a stolen inbox cannot add a key quietly.
 *   - A session is a 256-bit random token in a cookie scripts cannot read (HttpOnly, Secure, SameSite=Strict, the
 *     __Host- prefix), kept on our side only as its SHA-256. It lasts 12 hours at most and ends after 2 idle hours.
 *     Requests that change something must come from our own pages (Origin and Sec-Fetch-Site are checked).
 *   - Codes are kept as an HMAC (SIGN_IN_SECRET), last 10 minutes, take 5 tries and are used once; at most 5 are sent
 *     to one address an hour. Every challenge is taken once. Nothing says whether an address has an account.
 *
 *   handleSignIn(request, deps)        POST /api/signin { do, ... } and GET /api/signin (see the route list below)
 *   sessionOf(store, request, now)     { userId, sessionId } for a live session cookie, or null (renews last_seen)
 *   fromOurPage(request)               false for a cross-site request that would change something
 *   supabaseSignInStore(db)            the tables of supabase/migrations/20261219000001_own_sign_in.sql
 *
 * Routes (all answer JSON; every refusal carries { say } in words the owner reads):
 *   GET                                       200 { signedIn: true, email, until } or { signedIn: false }
 *   GET ?passkeys=1                           200 { passkeys: [{ id, name, created_at, last_used_at, here }] }  signed in
 *   POST { do: "code", email }                200 { said }  always the same answer, sent or not
 *   POST { do: "check", email, code }         200 { ticket }  422 { say, left }
 *   POST { do: "register", ticket? }          200 { id, options }  with a ticket, or signed in (a passkey added)
 *   POST { do: "registered", id, ticket?, response, name? }   200 { signedIn: true }  sets the cookie
 *   POST { do: "options" }                    200 { id, options }  sign in with a passkey
 *   POST { do: "verify", id, response }       200 { signedIn: true }  sets the cookie
 *   POST { do: "out" }                        200 { signedIn: false }  this device
 *   POST { do: "out-everywhere" }             200 { signedIn: false }  every session of this person
 *   POST { do: "remove", id }                 200 { passkeys }  one of this person's passkeys removed
 */
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { SlidingWindow, clientIp } from "./ratelimit.js";
import { cleanCode, cleanEmail } from "./sign_in.js";
import { DEFAULT_FROM } from "./book_mail.js";
import { EMAIL_FONT, EMAIL_INK, EMAIL_INK_2, EMAIL_RULE, sendResend } from "./tool_email.js";

const MIN = 60e3, HOUR = 3600e3;
export const SESSION_MAX_MS = 12 * HOUR;
export const SESSION_IDLE_MS = 2 * HOUR;
export const CODE_MS = 10 * MIN;
export const CODE_TRIES = 5;
export const CODES_PER_HOUR = 5;
export const TICKET_MS = 10 * MIN;
export const CHALLENGE_MS = 2 * MIN;
export const COOKIE = "__Host-hubricon_session";
const TOUCH_EVERY_MS = 5 * MIN;
const RP_NAME = "Hubricon";
export const SIGN_IN_ENV = ["SIGN_IN_SECRET"];

// per-instance limits by address of the caller, beside the durable per-email limit in the codes table
const LIMITS = {
  code: new SlidingWindow({ limit: 20, windowMs: HOUR }),
  check: new SlidingWindow({ limit: 30, windowMs: 15 * MIN }),
  passkey: new SlidingWindow({ limit: 60, windowMs: 15 * MIN }),
};
export const resetLimits = () => { for (const l of Object.values(LIMITS)) l.hits.clear(); };

export const SAID = {
  sent: "If that address has a business here, the code is on its way.",
  wrong: (left) => left > 0 ? `That code isn't right. ${left} ${left === 1 ? "try" : "tries"} left.` : "That code can't be used any more. Send a new one.",
  stale: "That code has expired or was used. Send a new one.",
  tooMany: "Too many tries from here. Wait a few minutes and try again.",
  ticket: "That step took too long. Start again with a new code.",
  passkey: "That passkey didn't check out. Try again.",
  unknown: "This device's passkey isn't recognised here. Use \"New device?\" to make one.",
  out: "Sign in first.",
  off: "Sign-in isn't switched on here yet.",
  cross: "Not from here.",
  bad: "Not here.",
};

const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers },
});
const sha256 = (s) => createHash("sha256").update(s).digest("hex");
const hmac = (secret, s) => createHmac("sha256", secret).update(s).digest("hex");
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
const token = () => randomBytes(32).toString("base64url");
const ipHash = (secret, request) => hmac(secret, `ip:${clientIp(request.headers)}`).slice(0, 32);

/** The host the browser asked for: the edge's forwarded host first. */
function hostOf(request) {
  const h = request.headers.get("x-forwarded-host") || request.headers.get("host") || new URL(request.url).host;
  return h.split(",")[0].trim().toLowerCase();
}

/**
 * Where passkeys may be made and used. On production, hubricon.com and www.hubricon.com, with the passkey bound to
 * hubricon.com so both work. Elsewhere (a preview, a laptop) the page's own host, so the flow can be walked there.
 */
export function relyingParty(request, env = {}) {
  const host = hostOf(request);
  const prod = env.VERCEL_ENV === "production" || env.SIGN_IN_PRODUCTION === "on";
  const allowed = String(env.SIGN_IN_ORIGINS || "https://www.hubricon.com,https://hubricon.com").split(",").map((s) => s.trim()).filter(Boolean);
  if (prod) return { rpID: env.SIGN_IN_RP_ID || "hubricon.com", origins: allowed };
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  return { rpID: host.replace(/:\d+$/, ""), origins: [`${local ? "http" : "https"}://${host}`] };
}

/** A request that changes something must come from one of our own pages. */
export function fromOurPage(request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).host.toLowerCase() === hostOf(request); } catch { return false; }
}

function cookieToken(request) {
  const raw = request.headers.get("cookie") ?? "";
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === COOKIE) {
      const v = part.slice(i + 1).trim();
      return /^[A-Za-z0-9_-]{43}$/.test(v) ? v : null;
    }
  }
  return null;
}
const setCookie = (value, maxAgeS) => `${COOKIE}=${value}; Path=/; Max-Age=${maxAgeS}; HttpOnly; Secure; SameSite=Strict`;
export const clearCookie = () => setCookie("", 0);

/** The live session this request carries, or null. A session seen more than five minutes ago is marked seen now. */
export async function sessionOf(store, request, now = new Date()) {
  const t = cookieToken(request);
  if (!t) return null;
  const s = await store.sessionByHash(sha256(t));
  if (!s || s.ended_at) return null;
  const at = now.getTime();
  if (Date.parse(s.expires_at) <= at || Date.parse(s.last_seen_at) + SESSION_IDLE_MS <= at) return null;
  if (Date.parse(s.last_seen_at) + TOUCH_EVERY_MS <= at) await store.touchSession(s.id, now.toISOString());
  return { userId: s.user_id, sessionId: s.id, passkeyId: s.passkey_id ?? null, expiresAt: s.expires_at };
}

/**
 * A new session for a person: the token for their cookie, and the Set-Cookie line that carries it. Only a verified
 * passkey calls this in the product; the proving ground (scripts/trial/serve.mjs) calls it for its invented owner.
 */
export async function startSession(store, { userId, passkeyId = null, now = new Date(), device = null, ip = null }) {
  const t = token();
  const expires = new Date(now.getTime() + SESSION_MAX_MS);
  await store.saveSession({
    token_hash: sha256(t), user_id: userId, method: "passkey", passkey_id: passkeyId,
    created_at: now.toISOString(), last_seen_at: now.toISOString(), expires_at: expires.toISOString(), device, ip_hash: ip,
  });
  return { token: t, expires, cookie: setCookie(t, Math.floor(SESSION_MAX_MS / 1000)) };
}

async function openSession(store, request, env, { userId, passkeyId }, now) {
  const s = await startSession(store, { userId, passkeyId, now, device: String(request.headers.get("user-agent") ?? "").slice(0, 200) || null, ip: ipHash(env.SIGN_IN_SECRET, request) });
  return json({ signedIn: true, until: s.expires.toISOString() }, 200, { "set-cookie": s.cookie });
}

/** The email with the code. Hubricon speaks as a company; nothing the visitor typed is in it but their own address. */
export function codeEmail(code) {
  const text = [`Your Hubricon sign-in code is ${code}.`, "It works for ten minutes, once, on the device where you asked for it. Then that device gets a passkey.",
    "Didn't ask for it? Ignore this email. Nobody can sign in with the code alone."].join("\n\n");
  const html = `<div style="max-width:520px;margin:0 auto;padding:32px 24px;font-family:${EMAIL_FONT};color:${EMAIL_INK_2};font-size:16px;line-height:1.6">`
    + `<p style="font-size:17px;font-weight:600;color:${EMAIL_INK};margin:0 0 28px">Hubricon</p>`
    + `<p style="font-size:16px;color:${EMAIL_INK};margin:0 0 16px">Your sign-in code:</p>`
    + `<p style="font:600 32px/1.2 'Geist Mono',ui-monospace,Menlo,monospace;letter-spacing:6px;color:${EMAIL_INK};margin:0 0 24px">${code}</p>`
    + `<p style="font-size:14px;margin:0 0 24px">It works for ten minutes, once, on the device where you asked for it. Then that device gets a passkey.</p>`
    + `<hr style="border:0;border-top:1px solid ${EMAIL_RULE};margin:0 0 20px">`
    + `<p style="font-size:14px;margin:0">Didn't ask for it? Ignore this email. Nobody can sign in with the code alone.</p></div>`;
  return { subject: "Your Hubricon sign-in code", text, html };
}

/** The email that tells an address a passkey was added, when it already had one. */
export function addedEmail(when) {
  const text = [`A new passkey was added to your Hubricon sign-in on ${when}.`,
    "If that was you, there is nothing to do. If it wasn't, sign in and remove it under Settings, then write to us."].join("\n\n");
  const html = `<div style="max-width:520px;margin:0 auto;padding:32px 24px;font-family:${EMAIL_FONT};color:${EMAIL_INK_2};font-size:16px;line-height:1.6">`
    + `<p style="font-size:17px;font-weight:600;color:${EMAIL_INK};margin:0 0 28px">Hubricon</p>`
    + `<p style="font-size:16px;color:${EMAIL_INK};margin:0 0 20px">A new passkey was added to your Hubricon sign-in on ${when}.</p>`
    + `<p style="font-size:14px;margin:0">If that was you, there is nothing to do. If it wasn't, sign in and remove it under Settings, then write to us.</p></div>`;
  return { subject: "A passkey was added to your Hubricon sign-in", text, html };
}

/** Resend, from Hubricon, through TEST_MODE's routing (lib/test_mode.js). Never throws. */
export function resendMailer(env) {
  return (to, { subject, text, html }) => sendResend({ apiKey: env.RESEND_API_KEY, from: env.SIGN_IN_EMAIL_FROM || env.BOOKING_EMAIL_FROM || DEFAULT_FROM, to, subject, text, html, env });
}

const whenSaid = (d) => `${new Intl.DateTimeFormat("en-US", { timeZone: "UTC", dateStyle: "long", timeStyle: "short" }).format(d)} UTC`;
const passkeyView = (p, here) => ({ id: p.id, name: p.name ?? null, created_at: p.created_at, last_used_at: p.last_used_at ?? null, here: p.id === here });

export async function handleSignIn(request, { env = {}, store, now = () => new Date(), mail = null }) {
  if (SIGN_IN_ENV.some((k) => !env[k]) || !store) return json({ say: SAID.off }, 503);
  const secret = env.SIGN_IN_SECRET;
  try {
    if (request.method === "GET") {
      const s = await sessionOf(store, request, now());
      const q = new URL(request.url).searchParams;
      if (q.get("passkeys")) {
        if (!s) return json({ say: SAID.out }, 401);
        return json({ passkeys: (await store.passkeysOf(s.userId)).map((p) => passkeyView(p, s.passkeyId)) });
      }
      if (!s) return json({ signedIn: false });
      return json({ signedIn: true, email: await store.emailOf(s.userId), until: s.expiresAt });
    }
    if (request.method !== "POST") return json({ say: SAID.bad }, 405);
    if (!fromOurPage(request)) return json({ say: SAID.cross }, 403);
    let body;
    try { body = await request.json(); } catch { return json({ say: SAID.bad }, 400); }
    const at = now();
    const ip = clientIp(request.headers);
    const rp = relyingParty(request, env);

    switch (body?.do) {
      case "code": {
        if (!LIMITS.code.hit(ip, at.getTime()).ok) return json({ say: SAID.tooMany }, 429);
        const email = cleanEmail(body.email);
        if (!email) return json({ say: "Enter the email your business was set up with." }, 422);
        const user = await store.userByEmail(email);
        // the same answer either way, so nobody learns which addresses have a business here
        if (user && (await store.codesSince(email, new Date(at.getTime() - HOUR).toISOString())) < CODES_PER_HOUR) {
          const code = String(randomInt(0, 1e6)).padStart(6, "0");
          await store.saveCode({ email, user_id: user.id, code_hash: hmac(secret, `${email}:${code}`), created_at: at.toISOString(),
            expires_at: new Date(at.getTime() + CODE_MS).toISOString(), ip_hash: ipHash(secret, request) });
          await (mail ?? resendMailer(env))(email, codeEmail(code));
        }
        return json({ said: SAID.sent });
      }
      case "check": {
        if (!LIMITS.check.hit(ip, at.getTime()).ok) return json({ say: SAID.tooMany }, 429);
        const email = cleanEmail(body.email), code = cleanCode(body.code);
        if (!email || !code) return json({ say: "Enter the six digits from the email.", left: null }, 422);
        const row = await store.latestCode(email);
        if (!row || row.used_at || Date.parse(row.expires_at) <= at.getTime() || row.attempts >= CODE_TRIES) return json({ say: SAID.stale, left: 0 }, 422);
        if (!same(row.code_hash, hmac(secret, `${email}:${code}`))) {
          const tries = await store.missCode(row.id);
          const left = Math.max(0, CODE_TRIES - tries);
          return json({ say: SAID.wrong(left), left }, 422);
        }
        if (!(await store.useCode(row.id, at.toISOString()))) return json({ say: SAID.stale, left: 0 }, 422);
        const ticket = token();
        await store.saveChallenge({ purpose: "enrol", challenge: sha256(ticket), user_id: row.user_id, created_at: at.toISOString(), expires_at: new Date(at.getTime() + TICKET_MS).toISOString() });
        return json({ ticket });
      }
      case "register": {
        if (!LIMITS.passkey.hit(ip, at.getTime()).ok) return json({ say: SAID.tooMany }, 429);
        const userId = await enrolling(store, request, body, at);
        if (!userId) return json({ say: body.ticket ? SAID.ticket : SAID.out }, 401);
        const email = await store.emailOf(userId);
        const existing = await store.passkeysOf(userId);
        const options = await generateRegistrationOptions({
          rpName: RP_NAME, rpID: rp.rpID, userName: email ?? "owner", userDisplayName: email ?? "Hubricon",
          userID: uuidBytes(userId), attestationType: "none", timeout: CHALLENGE_MS,
          excludeCredentials: existing.map((p) => ({ id: p.credential_id, transports: p.transports ?? [] })),
          authenticatorSelection: { residentKey: "required", userVerification: "required" },
        });
        const id = await store.saveChallenge({ purpose: "register", challenge: options.challenge, user_id: userId, created_at: at.toISOString(), expires_at: new Date(at.getTime() + CHALLENGE_MS).toISOString() });
        return json({ id, options });
      }
      case "registered": {
        if (!LIMITS.passkey.hit(ip, at.getTime()).ok) return json({ say: SAID.tooMany }, 429);
        const userId = await enrolling(store, request, body, at);
        if (!userId) return json({ say: body.ticket ? SAID.ticket : SAID.out }, 401);
        const ch = typeof body.id === "string" ? await store.takeChallenge(body.id, "register", at.toISOString()) : null;
        if (!ch || ch.user_id !== userId) return json({ say: SAID.ticket }, 401);
        let v;
        try {
          v = await verifyRegistrationResponse({ response: body.response, expectedChallenge: ch.challenge, expectedOrigin: rp.origins, expectedRPID: rp.rpID, requireUserVerification: true });
        } catch { return json({ say: SAID.passkey }, 422); }
        if (!v?.verified) return json({ say: SAID.passkey }, 422);
        const info = v.registrationInfo;
        const had = (await store.passkeysOf(userId)).length;
        const passkey = await store.savePasskey({
          user_id: userId, credential_id: info.credential.id, public_key: Buffer.from(info.credential.publicKey).toString("base64url"),
          counter: info.credential.counter ?? 0, transports: info.credential.transports ?? [], device_type: info.credentialDeviceType,
          backed_up: Boolean(info.credentialBackedUp), name: deviceName(request, body.name), created_at: at.toISOString(), last_used_at: at.toISOString(),
        });
        if (body.ticket) await store.takeChallenge(await ticketId(store, body.ticket), "enrol", at.toISOString());
        if (had > 0) {
          const email = await store.emailOf(userId);
          if (email) await (mail ?? resendMailer(env))(email, addedEmail(whenSaid(at)));
        }
        // a passkey added while signed in keeps the session it was added from; one made from a code opens a session
        const s = await sessionOf(store, request, at);
        if (s && !body.ticket) return json({ signedIn: true, added: true });
        return openSession(store, request, env, { userId, passkeyId: passkey.id }, at);
      }
      case "options": {
        if (!LIMITS.passkey.hit(ip, at.getTime()).ok) return json({ say: SAID.tooMany }, 429);
        const options = await generateAuthenticationOptions({ rpID: rp.rpID, userVerification: "required", timeout: CHALLENGE_MS });
        const id = await store.saveChallenge({ purpose: "login", challenge: options.challenge, user_id: null, created_at: at.toISOString(), expires_at: new Date(at.getTime() + CHALLENGE_MS).toISOString() });
        return json({ id, options });
      }
      case "verify": {
        if (!LIMITS.passkey.hit(ip, at.getTime()).ok) return json({ say: SAID.tooMany }, 429);
        const ch = typeof body.id === "string" ? await store.takeChallenge(body.id, "login", at.toISOString()) : null;
        if (!ch) return json({ say: SAID.passkey }, 401);
        const credId = typeof body.response?.id === "string" ? body.response.id : "";
        const p = /^[A-Za-z0-9_-]{16,1400}$/.test(credId) ? await store.passkeyByCredential(credId) : null;
        if (!p) return json({ say: SAID.unknown }, 401);
        let v;
        try {
          v = await verifyAuthenticationResponse({
            response: body.response, expectedChallenge: ch.challenge, expectedOrigin: rp.origins, expectedRPID: rp.rpID, requireUserVerification: true,
            credential: { id: p.credential_id, publicKey: new Uint8Array(Buffer.from(p.public_key, "base64url")), counter: Number(p.counter ?? 0), transports: p.transports ?? [] },
          });
        } catch { return json({ say: SAID.passkey }, 401); }
        if (!v?.verified) return json({ say: SAID.passkey }, 401);
        await store.touchPasskey(p.id, { counter: v.authenticationInfo.newCounter, backed_up: Boolean(v.authenticationInfo.credentialBackedUp), last_used_at: at.toISOString() });
        return openSession(store, request, env, { userId: p.user_id, passkeyId: p.id }, at);
      }
      case "out": {
        const t = cookieToken(request);
        if (t) await store.endSession(sha256(t), at.toISOString());
        return json({ signedIn: false }, 200, { "set-cookie": clearCookie() });
      }
      case "out-everywhere": {
        const s = await sessionOf(store, request, at);
        if (!s) return json({ say: SAID.out }, 401);
        await store.endSessionsOf(s.userId, at.toISOString());
        return json({ signedIn: false }, 200, { "set-cookie": clearCookie() });
      }
      case "remove": {
        const s = await sessionOf(store, request, at);
        if (!s) return json({ say: SAID.out }, 401);
        if (typeof body.id !== "string") return json({ say: SAID.bad }, 400);
        await store.removePasskey(s.userId, body.id);
        return json({ passkeys: (await store.passkeysOf(s.userId)).map((p) => passkeyView(p, s.passkeyId)) });
      }
      default:
        return json({ say: SAID.bad }, 400);
    }
  } catch (err) {
    console.error("sign-in:", err?.message ?? err);
    return json({ say: "That didn't go through. Try again in a minute." }, 500);
  }
}

/** Whose passkey is being made: the ticket a correct code earned, else the signed-in person adding one. */
async function enrolling(store, request, body, at) {
  if (typeof body.ticket === "string" && /^[A-Za-z0-9_-]{43}$/.test(body.ticket)) {
    const t = await store.challengeByHash("enrol", sha256(body.ticket));
    return t && !t.used_at && Date.parse(t.expires_at) > at.getTime() ? t.user_id : null;
  }
  if (body.ticket) return null;
  return (await sessionOf(store, request, at))?.userId ?? null;
}
const ticketId = async (store, ticket) => (await store.challengeByHash("enrol", sha256(ticket)))?.id;

function uuidBytes(id) {
  const hex = String(id).replace(/-/g, "");
  return /^[0-9a-f]{32}$/i.test(hex) ? new Uint8Array(Buffer.from(hex, "hex")) : new Uint8Array(createHash("sha256").update(String(id)).digest()).slice(0, 16);
}

/** A name the owner will recognise in Settings: what they typed, else the kind of device the browser says it is. */
function deviceName(request, typed) {
  const t = String(typed ?? "").replace(/[^\p{L}\p{N} ._'-]/gu, "").trim().slice(0, 80);
  if (t) return t;
  const ua = String(request.headers.get("user-agent") ?? "");
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "This device";
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "";
  return browser ? `${os}, ${browser}` : os;
}

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };

/** The tables of supabase/migrations/20261219000001_own_sign_in.sql, through the service role. */
export function supabaseSignInStore(db) {
  return {
    async userByEmail(email) {
      const rows = must(await db.rpc("sign_in_user_by_email", { p_email: email }), "finding the address");
      const u = Array.isArray(rows) ? rows[0] : rows;
      return u?.id ? { id: u.id, email: u.email } : null;
    },
    async emailOf(userId) {
      const { data, error } = await db.auth.admin.getUserById(userId);
      if (error) throw new Error(`reading the address: ${error.message}`);
      return data?.user?.email?.toLowerCase() ?? null;
    },
    async codesSince(email, since) {
      const r = await db.from("sign_in_codes").select("id", { count: "exact", head: true }).eq("email", email).gte("created_at", since);
      if (r.error) throw new Error(`counting codes: ${r.error.message}`);
      return r.count ?? 0;
    },
    async saveCode(row) {
      // a new code retires the ones before it
      must(await db.from("sign_in_codes").update({ used_at: row.created_at }).eq("email", row.email).is("used_at", null), "retiring codes");
      must(await db.from("sign_in_codes").insert(row), "keeping the code");
    },
    async latestCode(email) {
      return must(await db.from("sign_in_codes").select("id, user_id, code_hash, attempts, expires_at, used_at").eq("email", email).order("created_at", { ascending: false }).limit(1).maybeSingle(), "reading the code");
    },
    async missCode(id) {
      const row = must(await db.from("sign_in_codes").select("attempts").eq("id", id).maybeSingle(), "reading the tries");
      const attempts = (row?.attempts ?? 0) + 1;
      must(await db.from("sign_in_codes").update({ attempts }).eq("id", id), "counting a try");
      return attempts;
    },
    async useCode(id, at) {
      const r = must(await db.from("sign_in_codes").update({ used_at: at }).eq("id", id).is("used_at", null).select("id"), "using the code");
      return (r ?? []).length === 1;
    },
    async saveChallenge(row) {
      return must(await db.from("sign_in_challenges").insert(row).select("id").single(), "keeping the challenge").id;
    },
    async challengeByHash(purpose, challenge) {
      return must(await db.from("sign_in_challenges").select("id, user_id, expires_at, used_at").eq("purpose", purpose).eq("challenge", challenge).maybeSingle(), "reading the ticket");
    },
    /** Read and not taken: whether a connector's code was used already (lib/connect.js). */
    async challengeById(id) {
      return must(await db.from("sign_in_challenges").select("id, purpose, challenge, user_id, expires_at, used_at").eq("id", id).maybeSingle(), "reading the code");
    },
    async takeChallenge(id, purpose, at) {
      if (!/^[0-9a-f-]{36}$/i.test(String(id ?? ""))) return null;
      const r = must(await db.from("sign_in_challenges").update({ used_at: at }).eq("id", id).eq("purpose", purpose).is("used_at", null).gt("expires_at", at)
        .select("id, challenge, user_id"), "taking the challenge");
      return (r ?? [])[0] ?? null;
    },
    async passkeysOf(userId) {
      return must(await db.from("sign_in_passkeys").select("id, credential_id, transports, name, created_at, last_used_at").eq("user_id", userId).order("created_at"), "reading passkeys") ?? [];
    },
    async passkeyByCredential(credentialId) {
      return must(await db.from("sign_in_passkeys").select("id, user_id, credential_id, public_key, counter, transports").eq("credential_id", credentialId).maybeSingle(), "reading the passkey");
    },
    async savePasskey(row) {
      return must(await db.from("sign_in_passkeys").insert(row).select("id").single(), "keeping the passkey");
    },
    async touchPasskey(id, patch) {
      must(await db.from("sign_in_passkeys").update(patch).eq("id", id), "marking the passkey used");
    },
    async removePasskey(userId, id) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return;
      must(await db.from("sign_in_passkeys").delete().eq("user_id", userId).eq("id", id), "removing the passkey");
    },
    async saveSession(row) {
      must(await db.from("sign_in_sessions").insert(row), "keeping the session");
    },
    async sessionByHash(hash) {
      return must(await db.from("sign_in_sessions").select("id, user_id, passkey_id, expires_at, last_seen_at, ended_at").eq("token_hash", hash).maybeSingle(), "reading the session");
    },
    async touchSession(id, at) {
      must(await db.from("sign_in_sessions").update({ last_seen_at: at }).eq("id", id), "marking the session seen");
    },
    async endSession(hash, at) {
      must(await db.from("sign_in_sessions").update({ ended_at: at }).eq("token_hash", hash).is("ended_at", null), "ending the session");
    },
    async endSessionsOf(userId, at) {
      must(await db.from("sign_in_sessions").update({ ended_at: at }).eq("user_id", userId).is("ended_at", null), "ending the sessions");
    },
    async everSignedIn(userIds) {
      if (!userIds.length) return false;
      const r = await db.from("sign_in_sessions").select("id").in("user_id", userIds).limit(1);
      if (r.error) throw new Error(`reading sign-ins: ${r.error.message}`);
      return (r.data ?? []).length > 0;
    },
  };
}
