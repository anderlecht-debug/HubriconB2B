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
