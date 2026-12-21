// The sign-in screen in app.html (Hagen, 2026-12-19; docs/build/SIGN_IN.md): Hubricon's own sign-in, through
// /api/signin (lib/sign_in_server.js). A passkey signs in; an emailed code lets a new device make one, and only that.
// The session comes back as a cookie this script cannot read, so nothing that signs anyone in is kept where a script
// could take it.
import { WORDS, cleanCode, cleanEmail, creationOptions, credentialJSON, passkeysHere, requestOptions } from "/lib/sign_in.js";

const $ = (s) => document.querySelector(s);

async function call(body) {
  const res = await fetch("/api/signin", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  let data = {};
  try { data = await res.json(); } catch { /* not JSON */ }
  return { ok: res.ok, status: res.status, data };
}

/** A passkey prompt the person closed is not an error to shout about. */
const closed = (err) => err?.name === "NotAllowedError" || err?.name === "AbortError";

export function mountSignIn({ onSignedIn }) {
  const root = $("#signin");
  const said = $("#signin-said");
  let email = "", ticket = null;
  const say = (words) => { said.textContent = words ?? ""; };
  const step = (name) => { root.dataset.step = name; say(""); };
  const busy = async (button, fn) => {
    button.disabled = true;
    try { await fn(); } finally { button.disabled = false; }
  };

  $("#signin-passkey").addEventListener("click", (e) => busy(e.currentTarget, async () => {
    if (!passkeysHere()) return say(WORDS.noPasskeys);
    say(WORDS.waiting);
    const start = await call({ do: "options" });
    if (!start.ok) return say(start.data.say ?? WORDS.didnt);
    let credential;
    try {
      credential = await navigator.credentials.get({ publicKey: requestOptions(start.data.options) });
    } catch (err) { return say(closed(err) ? WORDS.cancelled : WORDS.didnt); }
    const done = await call({ do: "verify", id: start.data.id, response: credentialJSON(credential) });
    if (!done.ok) return say(done.data.say ?? WORDS.didnt);
    say("");
    onSignedIn();
  }));

  async function sendCode() {
    say(WORDS.sending);
    const r = await call({ do: "code", email });
    if (!r.ok) return say(r.data.say ?? WORDS.didnt);
    step("code");
    $("#signin-code-lead").textContent = WORDS.codeLead(email);
    say(r.data.said ?? WORDS.sent);
    $("#code").value = "";
    $("#code").focus();
  }
  $("#signin-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const clean = cleanEmail($("#email").value);
    if (!clean) return say(WORDS.badEmail);
    email = clean;
    busy(e.submitter ?? $("#signin-form button"), sendCode);
  });
  $("#signin-again").addEventListener("click", (e) => busy(e.currentTarget, sendCode));
  $("#signin-other").addEventListener("click", () => { step("start"); $("#email").focus(); });

  $("#signin-code-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const code = cleanCode($("#code").value);
    if (!code) return say(WORDS.badCode);
    busy(e.submitter ?? $("#signin-code-form button"), async () => {
      say(WORDS.checking);
      const r = await call({ do: "check", email, code });
      if (!r.ok) return say(r.data.say ?? WORDS.didnt);
      ticket = r.data.ticket;
      step("make");
      if (!passkeysHere()) say(WORDS.noPasskeys);
    });
  });

  $("#signin-make").addEventListener("click", (e) => busy(e.currentTarget, async () => {
    if (!passkeysHere()) return say(WORDS.noPasskeys);
    say(WORDS.waiting);
    const start = await call({ do: "register", ticket });
    if (!start.ok) { if (start.status === 401) { ticket = null; step("start"); } return say(start.data.say ?? WORDS.didnt); }
    let credential;
    try {
      credential = await navigator.credentials.create({ publicKey: creationOptions(start.data.options) });
    } catch (err) { return say(closed(err) ? WORDS.cancelled : WORDS.didnt); }
    const done = await call({ do: "registered", id: start.data.id, ticket, response: credentialJSON(credential) });
    if (!done.ok) return say(done.data.say ?? WORDS.didnt);
    ticket = null;
    say("");
    onSignedIn();
  }));

  return {
    show(words = "", { back = false } = {}) {
      root.hidden = false;
      // a ticket still good keeps the owner on making their passkey; otherwise the screen starts over
      if (!ticket) step("start");
      say(words);
      $("#signin-back").hidden = !back;
    },
    hide() { root.hidden = true; },
  };
}

/** This device's session ends; the server forgets it and the cookie is cleared. */
export const signOut = () => call({ do: "out" }).catch(() => {});

/** Settings' passkeys: the list, adding one on this device, removing one, and signing out everywhere. */
export const passkeys = {
  list: async () => {
    const res = await fetch("/api/signin?passkeys=1");
    return res.ok ? (await res.json()).passkeys ?? [] : null;
  },
  remove: async (id) => (await call({ do: "remove", id })).data.passkeys ?? null,
  everywhere: () => call({ do: "out-everywhere" }),
  async add() {
    if (!passkeysHere()) return { say: WORDS.noPasskeys };
    const start = await call({ do: "register" });
    if (!start.ok) return { say: start.data.say ?? WORDS.didnt };
    let credential;
    try {
      credential = await navigator.credentials.create({ publicKey: creationOptions(start.data.options) });
    } catch (err) { return { say: err?.name === "InvalidStateError" ? WORDS.already : closed(err) ? WORDS.cancelled : WORDS.didnt }; }
    const done = await call({ do: "registered", id: start.data.id, response: credentialJSON(credential) });
    return done.ok ? { added: true } : { say: done.data.say ?? WORDS.didnt };
  },
};
