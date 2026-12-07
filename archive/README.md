# Archive

Pages superseded by the 2026-09-27 rebuild (`HUBRICON_SPEC.md`), kept rather than
deleted. Nothing here is deployed (`.vercelignore`), and `/teardown` redirects home
(`vercel.json`).

| File | What it was | Why it was retired |
|---|---|---|
| `teardown.html` | The 60-second Teardown, a browser calculator for one listing | The per-prospect Teardown is killed. Its arithmetic lives on in `lib/fees.js`, which the case study (`scripts/case-study.mjs`) runs unchanged |
| `index-2026-09-25.html` | The home page in the night, amber and Anton system ("Paid on proof") | Replaced by the bright, one-accent page on `assets/hubricon.css`; its free-Teardown and Proving-Month-first calls to action are gone |
| `apply-2026-09-25.html` | /apply in the night system: the founder's welcome video, "What you get in the Proving Month" with demo receipts, the four-question gate as a modal | Rebuilt on the new tokens as a single booking step. The founder video is off (the spec keeps the face off camera); the Teardown it promised is killed; the revenue chips follow the $1M–$30M band |
| `method.html` | "Every formula we run": the models drawn and explained, then a second sales page around the free Teardown | Its funnel sections sold the killed Teardown. The formulas are the seed for `/learn` and the method section of `/honesty` (`HUBRICON_SPEC.md`) |
| `how-it-works.html` | How a file becomes a Teardown, how a move is graded, twelve things we withdrew | Built around the Teardown. The grading and the withdrawn-claims list belong on `/honesty` |
| `sample-teardown.html` | The Teardown deliverable on a synthetic 24-SKU brand | A sample of the killed deliverable |
| `results.html` | The results wall in the night system, reading $0 | `/honesty` is the results wall now (the spec: the same page matures from "no results yet" into the wall). `/results` redirects there |
| `welcome.mp4` | The founder's welcome video, played on /apply and /welcome | The spec keeps the face off camera; no page plays it now |
| `apply-2026-11-28.html` | /apply on the one design system: the four-question gate, then the 20-minute call booked in an embedded Calendly, and the panel of what to have ready | Retired 2026-11-28. Hagen: "get rid of Calendly. It does not have a place on our site anymore. Not until I get capital." The offer is $1,000 a month, paid on the page at /start, with no call and no calendar. `/apply` redirects permanently to `/start` (`vercel.json`) |
| `apply-page-test-2026-11-28.mjs` | `scripts/apply-page.test.mjs`, the tests that held /apply's prep panel to what /call reads | Retired with the page on 2026-11-28. Renamed so `node --test` does not pick it up; it reads files that are no longer at its paths |
| `welcome-loom-script.md` | `reports/welcome-loom-script.md`, the narration for `welcome.mp4`, the welcome video | Retired 2026-11-28 with Calendly: its kickoff scene circled a date on the Calendly scheduler /welcome no longer embeds. The video it narrates was already retired (above), and the Teardown it promised is killed |

`/method`, `/how-it-works` and `/sample-teardown` redirect home (`vercel.json`).

| File | What it was | Why it was retired |
|---|---|---|
| `mcp/money-2026-12-01.js` | `lib/mcp/money.js` (#27): the first `money_on_the_table`, the connector's "who owes me, and who stopped coming" | Built the same day, apart from the branch `mcp/four`, which built the tool again inside `lib/mcp/moves.js` (money owed by age, the reminder round, `money_moves`) and was graded to 4 of 5 on every score. When the two met, that one was kept; this file's typed input and https-only pay link were carried into it |
| `mcp/money-test-2026-12-01.mjs` | `lib/mcp/money.test.mjs`, its tests | Retired with it on 2026-12-01; its cases (typed names, the https pay link, the made-up year's $1,193) run against the kept tool in `lib/mcp/moves.test.mjs`. Renamed so `node --test` does not pick it up |

| File | What it was | Why it was retired |
|---|---|---|
| `index-2026-12-04.html` | The home page v4 (2026-11-30): "See the dollars before you raise a price.", the three-screen reel of an invented A/C shop, the card-saved band, and the close, for an A/C contractor | The master build plan (docs/build/SPEC.md section 14.1, task 10c) rebuilds the home page for a wholesale distributor: the pitch in full, the promise, a live sample tree of Henderson Supply, "See my numbers →" and "Book a Meet" |
| `home-v4-2026-12-04.mjs` | `scripts/pages-v2.mjs`'s builders for the reel and the card-saved band, and the tests in `scripts/build-pages.test.mjs` that held them | Retired with the page on 2026-12-04. Kept as they were and not run; the name keeps `node --test` from picking it up |
| `portal-2026-12-04.html` | `portal.html`, the client's own page at `/portal` (2026-10-01): one proven number, each month's invoice state, named and sealed leaks, a heartbeat, one-click permission withdrawal and a one-page print, for the Managed Profit plan | The master build plan (docs/build/SPEC.md section 10, task 7g-3) grows the owner app at `/app` out of it: the same magic-link sign-in, the Record (The Verdict, with its download), and the plan (The Wiring). `/portal` leads to `/app` (`vercel.json`). Its permission withdrawal served the Managed Profit plan, which no client holds; it returns in the app with the first client who gives a permission (`lib/consent_page.js` still takes one) |
| `portal-test-2026-12-04.mjs` | `scripts/portal.test.mjs`, the tests that held the portal's figures, invoice states, seals and withdrawal | Retired with the page on 2026-12-04. Renamed so `node --test` does not pick it up; it reads `portal.html`, which is no longer at its path |
| `start-five-numbers-2026-12-04.html` | /start's "No file handy? Type five numbers." panel: two jobs with their prices and counts a month, the parts-and-labor share, up to five jobs, and the "From your numbers" result it drew on State B | An A/C shop's numbers. The master build plan's buyer is a wholesale distributor, whose prices live on invoice lines a typed list cannot stand in for (task 10 fix, 2026-12-04). The first screen now names the four columns Hubris reads, and a file it cannot read is answered with the same four |
| `start-five-numbers-2026-12-04.mjs` | The panel's code from `assets/start.js` (the form read, its live drawing, the price list carried after payment), its words from `lib/start.js`, and the test in `scripts/start-page.test.mjs` that held it | Retired with the panel on 2026-12-04. Kept as they were and not run. `lib/start.js` keeps `pricesModel`, which the connector's `size_a_raise` and /intake's price list still use |

| File | What it was | Why it was retired |
|---|---|---|
| `demo-2026-12-04/DEMO.md` and its eight stills | The demo walkthrough of 2026-12-04: the Forest's demo mode (#demo=<Meet>), six steps and eight screens, the reveal as "what we replace", a frayed branch and the LLM panel | The founder, 2026-12-07: "I didn't like the manual for the demo. I want the demo to be more offer related, and showing them the grand slam." The demo is now hubricon.com/demo, the offer stacked one piece per screen, and `docs/manual/DEMO.md` is its new manual. Old `#demo=` and `#present=` links in the Forest go to it |
| `demo-2026-12-07-stack/`, four stills | The demo of the morning of 2026-12-07: the offer as a stack of yearly figures counting up to a total, the price against that total and "about 4 times what it costs" (the price, the money back, the cost of waiting and the close, at their old screen numbers) | The founder, 2026-12-07: "Take the FDE approach and have hubris be the FDE: Show them the actual value instead of letters and numbers ... all the numbers you made are noise." Each screen now shows what Hubris built for them (their ordering page, the notes it wrote in their name) and then their morning; the screens after it moved up one number |
