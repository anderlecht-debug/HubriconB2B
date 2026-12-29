# Hubricon's own sign-in

Hagen, 2026-12-19, on a voice call: "I want to know how Palantir does it. Because I want it to be super secure. And I
don't want to rely on Google, Microsoft, OAuth ... I want it to be super professional. and maybe I'd only want to use our
own authentication method." Then, of the look: "we're using Palantir. If it ain't broke, don't fix it."

## What the reference does [sourced]

From the reference's own documentation (Foundry, "Protecting identity" and "Multi-factor authentication", read
2026-12-19): it runs its own sign-in service, lets a large customer bring the company's single sign-on, and makes a
second factor mandatory either way. It ranks factors: hardware keys first, then one-time-code devices, authenticator
apps and biometrics (face, fingerprint); email codes, text codes and clicked links are "not considered strong forms of
authentication". It keeps sessions deliberately short so a stolen token is worth little, and supports passkeys.

## What we built from it

| Piece | What it does | Where |
|---|---|---|
| A passkey is the way in | WebAuthn, made on the owner's device and opened with its face, fingerprint or screen lock (user verification required, so the device and the person count as two factors in one step). The browser binds it to hubricon.com, so a look-alike site gets nothing it can use. The phone works for a laptop through the browser's own QR prompt. Verified by `@simplewebauthn/server`, not by crypto of ours | `lib/sign_in_server.js`, `assets/sign-in.js` |
| The emailed code, for a new device only | Six digits, kept as an HMAC (`SIGN_IN_SECRET`), ten minutes, five tries, used once, a new one retiring the last, at most five an hour to one address. The same answer whether or not an address has a business. A correct code earns a ticket good for ten minutes and for one thing: making that device's passkey. A code never opens a business | the same |
| A second passkey is told | When a passkey is made from a code for an address that already had one, that address gets an email saying so, so a stolen inbox cannot add a key quietly | `addedEmail` |
| Sessions | A 256-bit token in a `__Host-` cookie, HttpOnly, Secure, SameSite=Strict, kept on our side only as its SHA-256. 12 hours at most, 2 idle hours. Sign out ends it on our side too; "Sign out everywhere" ends every one | `sessionOf`, `startSession` |
| Only our pages change things | A request that changes something must carry our own Origin (and Sec-Fetch-Site same-origin where the browser sends it), on /api/signin and on /api/owner when it comes with the cookie | `fromOurPage`, `lib/owner_route.js` |
| Settings, Sign-in | Each passkey (its device, made, last used, this device marked), Remove (pressed twice), Add a passkey on this device, Sign out everywhere | `lib/owner_page.js` passkeysPanel, `assets/owner-app.js` |
| The screen | The workspace's own look (BRAND.md v10): the slate bar with the company block, light grey ground, one white panel, the passkey first and the code beneath | `app.html`, `assets/owner.css` |

The people stay where they were: `auth.users` holds each address, `client_users` each seat, so every owner already
invited signs in with no change. The tables are in `supabase/migrations/20261219000001_own_sign_in.sql`, with the passkey id's check put right in
`20261221000009_passkey_id_check.sql`.

Gone from the owner app: Google, Microsoft and the Supabase emailed link. `/api/owner` still takes a Supabase token as a
Bearer, so nothing breaks the day this ships; it can go once Supabase's email sign-in is switched off (HAGEN.md, step 4, which nothing waits on since the private page was
first opened with a passkey on 2026-12-22).
Hagen's private page (`admin.html`, `/admin`) signs in the same way since 2026-12-21, and then opens only for a person in `public.founders`.

## Their LLM signs in

Since 2026-12-29 an owner connects their own Claude with one address and one press: they copy `https://www.hubricon.com/mcp`, paste it in
Claude, and press Allow on a Hubricon page they are already signed in to. No key is shown, copied or put in an address. It follows the MCP
authorization specification of 2026-07-28 and what Anthropic documents for Claude [sourced: modelcontextprotocol.io, claude.com/docs, read 2026-12-29].

| Piece | What it does | Where |
|---|---|---|
| The way in | `/mcp` with no key answers 401 and says where to ask. Two documents under `/.well-known/` say the rest | `lib/mcp/routes.js`, `lib/connect.js` |
| Who asks | The app's id is a web address of its own. Only Claude, Claude Code and ChatGPT may ask: anybody else's app is refused before the owner sees a question, so nobody can send them one that looks real. Claude's two addresses to go back to are kept here as Anthropic documents them, so nothing of theirs has to be read. ChatGPT's own file is read each time: only over https, with no redirect, 20 KB and 5 seconds at most | `lib/client_document.js` |
| The page | `/connect`: who asks, by its web address and the name it gives itself, what it can and can't do, Allow and No. Signed out, the app's own sign-in opens there and the same question comes back. Only the owner may press Allow; staff are told so. No other site can put it in a frame, and an answer is taken from our own page only | `connect.html`, `assets/connect.js`, `lib/connect_page.js` |
| Where it goes back to | Only an address the app's own document lists, letter for letter, on the app's own site. A program on the same computer may use any port, and the page warns of it | `returnsTo` |
| The code | One use, two minutes, for that app, that address and that business, and only with the app's own proof (S256). A wrong try spends it. Shown twice, it turns off the key it gave. It is one row of `sign_in_challenges`, taken in one statement, so it holds on any number of servers | `lib/connect.js` |
| The key | A connector key like any other, kept as its hash in the same table, so every tool, limit, log line and "Turn it off" works on it. It is taken in a header only and refused in an address. 400 days, or until it is turned off | `lib/mcp/keys.js` |

**Several at once** needs `supabase/migrations/20261229000001_connect_by_signing_in.sql` (functions only, no table; `HAGEN.md`). Until it is applied the first
LLM connects, and a second is told in plain words to turn the first off, never cutting it off quietly. Links and keys made before go on working.

Tests: `lib/connect.test.mjs` (from the 401 to a tool call over real HTTP, and each bad request refused), `lib/client_document.test.mjs`,
`scripts/trial/connect_db.test.mjs` (two servers on one Postgres). In a browser: `npm run verify -- app/click-build app/click-allow`. Not yet tried with the
real Claude app: that needs it on the live site.

## Walked

`node scripts/trial/serve.mjs` serves the real sign-in on an invented company (open `/signed-out`); a code is printed,
never mailed. Walked in Chromium with a virtual authenticator on 2026-12-19: the code, the passkey made, the app open,
signed out, signed in again with the passkey, Settings listing it, and `document.cookie` empty.
