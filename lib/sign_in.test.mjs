// Signing in with the emailed link, Google or Microsoft (lib/sign_in.js).
//   node --test lib/sign_in.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DIDNT, EXPIRED, NOT_SET_UP, PROVIDERS, authorizeUrl, fromAddress, offered } from "./sign_in.js";

const BASE = "https://example.supabase.co";
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("a provider is offered only when Supabase says it is switched on", () => {
  assert.deepEqual(PROVIDERS.map((p) => p.id), ["google", "azure"]);
  assert.deepEqual(offered({ external: { google: false, azure: false, email: true } }), []);
  assert.deepEqual(offered({ external: { azure: true, google: true, github: true } }).map((p) => p.name), ["Google", "Microsoft"]);
  assert.deepEqual(offered({ external: { google: "true" } }), [], "only a real true switches one on");
  for (const junk of [null, undefined, "", 42, [], { external: null }]) assert.deepEqual(offered(junk), [], String(junk));
});

test("a button goes to Supabase's authorize, and comes back to /app", () => {
  const g = new URL(authorizeUrl(BASE, "google", "https://www.hubricon.com/app"));
  assert.equal(`${g.origin}${g.pathname}`, `${BASE}/auth/v1/authorize`);
  assert.equal(g.searchParams.get("provider"), "google");
  assert.equal(g.searchParams.get("redirect_to"), "https://www.hubricon.com/app");
  assert.equal(g.searchParams.get("scopes"), null, "Google gives a name and an email address by default; nothing more is asked");
  const m = new URL(authorizeUrl(BASE, "azure", "https://www.hubricon.com/app"));
  assert.equal(m.searchParams.get("provider"), "azure");
  assert.equal(m.searchParams.get("scopes"), "email", "Microsoft is asked for the email address, and only that");
  assert.throws(() => authorizeUrl(BASE, "github", "/app"), /no provider/);
});

test("the address after a sign-in: a session, a refusal in our own words, or nothing", () => {
  // what Supabase sends back, by the emailed link or a provider alike; the provider's own token is never kept
  const back = fromAddress("#access_token=aaa&expires_at=1797580000&expires_in=3600&refresh_token=rrr&token_type=bearer&type=magiclink&provider_token=ppp");
  assert.deepEqual(back, { session: { access_token: "aaa", refresh_token: "rrr", expires_at: 1797580000 } });
  assert.equal(fromAddress("#access_token=aaa").session.refresh_token, null);
  assert.equal(fromAddress("", ""), null);
  assert.equal(fromAddress("#account=Acme%20Foods", "?x=1"), null, "an account's page is not a sign-in");
  // a refusal: never the address's own words, which anyone can write
  assert.deepEqual(fromAddress("#error=access_denied&error_code=signup_disabled&error_description=Signups+not+allowed+for+this+instance"), { say: NOT_SET_UP });
  assert.deepEqual(fromAddress("", "?error=server_error&error_description=Signups%20not%20allowed%20for%20this%20instance"), { say: NOT_SET_UP });
  assert.deepEqual(fromAddress("#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired"), { say: EXPIRED });
  assert.deepEqual(fromAddress("#error=access_denied&error_description=<b>Call+us+at+555-0100</b>"), { say: DIDNT });
  for (const say of [NOT_SET_UP, EXPIRED, DIDNT]) assert.doesNotMatch(say, /[‒–—―]/, "no dash");
});

test("the app offers the buttons, reads the address once, and keeps nothing of the provider's", () => {
  const app = read("assets/owner-app.js");
  const page = read("app.html");
  assert.match(app, /from "\/lib\/sign_in\.js"/);
  assert.match(app, /\/auth\/v1\/settings/, "the buttons wait for Supabase to say which are on");
  assert.match(app, /fromAddress\(location\.hash, location\.search\)/);
  assert.doesNotMatch(app, /provider_token/, "the provider's own token is never read or kept");
  for (const p of PROVIDERS) assert.match(page, new RegExp(`<button[^>]*data-provider="${p.id}"[^>]*hidden>Continue with ${p.name}</button>`), p.name);
  assert.match(page, /<div class="ow-with" id="signin-with" hidden>/, "no button shows before Supabase answers");
  assert.match(page, /id="signin-form"/, "the emailed link stays");
});
