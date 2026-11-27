# Archive

Pages superseded by the 2026-09-27 rebuild (`HUBRICON_SPEC.md`), kept rather than
deleted. Nothing here is deployed (`.vercelignore`), and `/teardown` redirects home
(`vercel.json`).

| File | What it was | Why it was retired |
|---|---|---|
| `teardown.html` | The 60-second Teardown, a browser calculator for one listing | The per-prospect Teardown is killed. Its arithmetic lives on in `lib/fees.js`, which the case study (`scripts/case-study.mjs`) runs unchanged. Its endpoint and tile builder are filed in `teardown-backend/`, so the page does not run from here as filed |
| `index-2026-09-25.html` | The home page in the night, amber and Anton system ("Paid on proof") | Replaced by the bright, one-accent page on `assets/hubricon.css`; its free-Teardown and Proving-Month-first calls to action are gone |
| `apply-2026-09-25.html` | /apply in the night system: the founder's welcome video, "What you get in the Proving Month" with demo receipts, the four-question gate as a modal | Rebuilt on the new tokens as a single booking step. The founder video is off (the spec keeps the face off camera); the Teardown it promised is killed; the revenue chips follow the $1M–$30M band |
| `method.html` | "Every formula we run": the models drawn and explained, then a second sales page around the free Teardown | Its funnel sections sold the killed Teardown. The formulas are the seed for `/learn` and the method section of `/honesty` (`HUBRICON_SPEC.md`) |
| `how-it-works.html` | How a file becomes a Teardown, how a move is graded, twelve things we withdrew | Built around the Teardown. The grading and the withdrawn-claims list belong on `/honesty` |
| `sample-teardown.html` | The Teardown deliverable on a synthetic 24-SKU brand | A sample of the killed deliverable |

`/method`, `/how-it-works` and `/sample-teardown` redirect home (`vercel.json`).
| `results.html` | The results wall in the night system, reading $0 | `/honesty` is the results wall now (the spec: the same page matures from "no results yet" into the wall). `/results` redirects there |
| `welcome.mp4` | The founder's welcome video, played on /apply and /welcome | The spec keeps the face off camera; no page plays it now |
| `teardown-backend/` | What ran behind the 60-second Teardown: the endpoint (`api/quick.js`), the tile builder (`lib/teardown_tiles.js`), the calculator's emails (`lib/tool_email.js` as it was) and the operations notes for them | The page they served is retired; the endpoint was still deployed with nothing calling it. Moved 2026-11-26; see its README |
| `welcome-script.md` | The ElevenLabs script and shot list `welcome.mp4` was cut from (was `reports/welcome-loom-script.md`) | Filed with the video it made |
