/**
 * Signing in to the owner app, the browser's half (Hagen, 2026-12-19: "I want it to be super secure. And I don't want
 * to rely on Google, Microsoft, OAuth ... I'd only want to use our own authentication method"; docs/build/SIGN_IN.md).
 * The server's half is lib/sign_in_server.js. This module holds no secret and imports nothing, so the page can load it.
 *
 * The way in is a passkey: a key pair made on the owner's own device, opened with their face, fingerprint or screen
 * lock, and bound to hubricon.com so a look-alike site cannot use it. An emailed six-digit code proves an address once,
 * on a device that has no passkey yet, and is good only for making one there. A code never opens a business by itself.
 *
 *   WORDS                          the lines the sign-in screen says as it goes (the rest are in app.html)
 *   creationOptions(json)          the server's registration options, as navigator.credentials.create() takes them
 *   requestOptions(json)           the server's sign-in options, as navigator.credentials.get() takes them
 *   credentialJSON(credential)     what the device made or signed, as JSON the server can verify
 *   cleanEmail(text) / cleanCode(text)
 *   passkeysHere()                 true where this browser can make and use a passkey
 */

export const WORDS = {
  codeLead: (email) => `Enter the code we sent to ${email}. It works for ten minutes.`,
  sending: "Sending…",
  sent: "If that address has a business here, the code is on its way. Look in spam for \"Hubricon\" if it isn't there in a minute.",
  checking: "Checking…",
  waiting: "Waiting for your device…",
  noPasskeys: "This browser can't hold a passkey. Open Hubricon in an up-to-date browser on your phone or computer.",
  cancelled: "Nothing changed. Try again when you're ready.",
  already: "This device already has a passkey for your business. There's nothing to add.",
  didnt: "That didn't go through. Try again in a minute.",
  badEmail: "Enter the email your business was set up with.",
  badCode: "Enter the six digits from the email.",
  signedOut: "You're signed out on this device.",
};

const b64url = {
  /** ArrayBuffer or view to base64url, no padding */
  from(buf) {
    const bytes = buf instanceof ArrayBuffer ? new Uint8Array(buf) : new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    let s = "";
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  },
  /** base64url to ArrayBuffer */
  to(text) {
    const s = String(text).replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(s + "=".repeat((4 - (s.length % 4)) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out.buffer;
  },
};
export { b64url };

const creds = (list) => (list ?? []).map((c) => ({ ...c, id: b64url.to(c.id) }));

export function creationOptions(json) {
  return { ...json, challenge: b64url.to(json.challenge), user: { ...json.user, id: b64url.to(json.user.id) }, excludeCredentials: creds(json.excludeCredentials) };
}

export function requestOptions(json) {
  return { ...json, challenge: b64url.to(json.challenge), allowCredentials: creds(json.allowCredentials) };
}

export function credentialJSON(c) {
  const r = c.response;
  const response = { clientDataJSON: b64url.from(r.clientDataJSON) };
  if (r.attestationObject) {
    response.attestationObject = b64url.from(r.attestationObject);
    response.transports = typeof r.getTransports === "function" ? r.getTransports() : [];
  } else {
    response.authenticatorData = b64url.from(r.authenticatorData);
    response.signature = b64url.from(r.signature);
    if (r.userHandle) response.userHandle = b64url.from(r.userHandle);
  }
  return {
    id: c.id, rawId: b64url.from(c.rawId), type: c.type, response,
    clientExtensionResults: typeof c.getClientExtensionResults === "function" ? c.getClientExtensionResults() : {},
    ...(c.authenticatorAttachment ? { authenticatorAttachment: c.authenticatorAttachment } : {}),
  };
}

export const cleanEmail = (text) => {
  const e = String(text ?? "").trim().toLowerCase();
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
};
export const cleanCode = (text) => {
  const c = String(text ?? "").replace(/\D/g, "");
  return c.length === 6 ? c : null;
};

export const passkeysHere = () => typeof globalThis.PublicKeyCredential === "function" && Boolean(globalThis.navigator?.credentials?.create);
