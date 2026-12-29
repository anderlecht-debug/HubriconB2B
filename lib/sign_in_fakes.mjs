// Stand-ins for Hubricon's own sign-in in tests (lib/sign_in_server.js): the tables in memory, and a software passkey
// that makes and signs exactly what a phone or laptop would, so the real verifier (@simplewebauthn/server) checks it.
import { createHash, generateKeyPairSync, randomBytes, randomUUID, sign } from "node:crypto";
import { isoCBOR } from "@simplewebauthn/server/helpers";

export function memorySignInStore({ users = [] } = {}) {
  const t = { codes: [], challenges: [], passkeys: [], sessions: [] };
  const by = (list, f) => list.find(f) ?? null;
  return {
    t, users,
    async userByEmail(email) { const u = by(users, (x) => x.email.toLowerCase() === email); return u ? { id: u.id, email: u.email.toLowerCase() } : null; },
    async emailOf(id) { return by(users, (x) => x.id === id)?.email.toLowerCase() ?? null; },
    async codesSince(email, since) { return t.codes.filter((c) => c.email === email && c.created_at >= since).length; },
    async saveCode(row) { for (const c of t.codes) if (c.email === row.email && !c.used_at) c.used_at = row.created_at; t.codes.push({ id: randomUUID(), attempts: 0, used_at: null, ...row }); },
    async latestCode(email) { return t.codes.filter((c) => c.email === email).at(-1) ?? null; },
    async missCode(id) { const c = by(t.codes, (x) => x.id === id); c.attempts += 1; return c.attempts; },
    async useCode(id, at) { const c = by(t.codes, (x) => x.id === id); if (!c || c.used_at) return false; c.used_at = at; return true; },
    async saveChallenge(row) { const id = randomUUID(); t.challenges.push({ id, used_at: null, ...row }); return id; },
    async challengeByHash(purpose, challenge) { return by(t.challenges, (c) => c.purpose === purpose && c.challenge === challenge); },
    async challengeById(id) { return structuredClone(by(t.challenges, (c) => c.id === id)); },
    async takeChallenge(id, purpose, at) {
      const c = by(t.challenges, (x) => x.id === id && x.purpose === purpose);
      if (!c || c.used_at || c.expires_at <= at) return null;
      c.used_at = at;
      return c;
    },
    async passkeysOf(userId) { return t.passkeys.filter((p) => p.user_id === userId); },
    async passkeyByCredential(id) { return by(t.passkeys, (p) => p.credential_id === id); },
    async savePasskey(row) { const p = { id: randomUUID(), ...row }; t.passkeys.push(p); return { id: p.id }; },
    async touchPasskey(id, patch) { Object.assign(by(t.passkeys, (p) => p.id === id), patch); },
    async removePasskey(userId, id) { t.passkeys = t.passkeys.filter((p) => !(p.user_id === userId && p.id === id)); },
    async saveSession(row) { t.sessions.push({ id: randomUUID(), ended_at: null, ...row }); },
    async sessionByHash(hash) { return by(t.sessions, (s) => s.token_hash === hash); },
    async touchSession(id, at) { by(t.sessions, (s) => s.id === id).last_seen_at = at; },
    async endSession(hash, at) { const s = by(t.sessions, (x) => x.token_hash === hash); if (s && !s.ended_at) s.ended_at = at; },
    async endSessionsOf(userId, at) { for (const s of t.sessions) if (s.user_id === userId && !s.ended_at) s.ended_at = at; },
    async everSignedIn(ids) { return t.sessions.some((s) => ids.includes(s.user_id)); },
  };
}

const b64u = (b) => Buffer.from(b).toString("base64url");
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };

/**
 * A software passkey on one device: create() answers registration options, get() answers sign-in options, both as
 * the JSON a browser's credential turns into. uv: false makes one whose owner was not verified (no face, no PIN).
 */
export function softPasskey({ origin = "https://www.hubricon.com", uv = true } = {}) {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = publicKey.export({ format: "jwk" });
  const credId = randomBytes(32);
  let count = 0, userHandle = null;
  const flags = (at) => (0x01 | (uv ? 0x04 : 0) | (at ? 0x40 : 0));
  const client = (type, challenge, o = origin) => Buffer.from(JSON.stringify({ type, challenge, origin: o, crossOrigin: false }));
  return {
    id: b64u(credId),
    create(options, { as = origin } = {}) {
      userHandle = options.user.id;
      const cose = isoCBOR.encode(new Map([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(jwk.x, "base64url")], [-3, Buffer.from(jwk.y, "base64url")]]));
      const len = Buffer.alloc(2); len.writeUInt16BE(credId.length);
      const authData = Buffer.concat([createHash("sha256").update(options.rp.id).digest(), Buffer.from([flags(true)]), u32(count), Buffer.alloc(16), len, credId, Buffer.from(cose)]);
      const attestationObject = isoCBOR.encode(new Map([["fmt", "none"], ["attStmt", new Map()], ["authData", authData]]));
      return { id: b64u(credId), rawId: b64u(credId), type: "public-key", clientExtensionResults: {},
        response: { clientDataJSON: b64u(client("webauthn.create", options.challenge, as)), attestationObject: b64u(attestationObject), transports: ["internal"] } };
    },
    get(options, { as = origin, repeatCount = false } = {}) {
      if (!repeatCount) count += 1;
      const authData = Buffer.concat([createHash("sha256").update(options.rpId).digest(), Buffer.from([flags(false)]), u32(count)]);
      const cd = client("webauthn.get", options.challenge, as);
      const signature = sign("sha256", Buffer.concat([authData, createHash("sha256").update(cd).digest()]), privateKey);
      return { id: b64u(credId), rawId: b64u(credId), type: "public-key", clientExtensionResults: {},
        response: { clientDataJSON: b64u(cd), authenticatorData: b64u(authData), signature: b64u(signature), ...(userHandle ? { userHandle } : {}) } };
    },
  };
}
