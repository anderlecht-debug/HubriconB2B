# Site inventory: the overhaul of 2026-12-15

Every route the site served on 2026-12-15 (`main` at `56fa5767`), what it was, and what became of it. One offer is sold
now: the AI forward-deployed engineer. A page is kept or rewritten only if it sells or supports that offer. Deleted
files are in git history: `git show 56fa5767:<file>`. Every deleted URL redirects with a 301 (`vercel.json`;
`scripts/site-rules.test.mjs` holds the list).

## Public pages

| Route | What it was | Verdict | Reason |
|---|---|---|---|
| `/` | Home: four centred bands, the founder's badge, the "keep your tools" line | REWRITE | The founder's section 4: bar, header, split hero, diagnosis, how it works, the offer on the dark band, proof behind a flag, close |
| `/how-it-works` | Three steps from the demo on, the invented sample's Record, questions | REWRITE | Sells the mechanism. Now also carries "How the $1,000 is counted" (`#counted`), the plain-English proof behind the promise |
| `/offer` | The offer, four lines and the month-by-month band | REWRITE | The stack, the promise set large, the price month by month, what it never does, straight answers |
| `/terms` | Terms of Service, every offer since September in it | REWRITE | Plain English, the current billing only. DRAFT, FOR LAWYER REVIEW |
| `/privacy` | Privacy Policy, with the courses' list and the old tools | REWRITE | Plain English, what the code does today, plus the booking application. DRAFT, FOR LAWYER REVIEW |
| `/your-data` | How client files are handled | REWRITE | Answers "Is my data safe?" before a demo, from facts in the code |
| `/verify` | "Check a Record": recomputes a Record export in the browser | REWRITE (kept) | The founder's notes list it for deletion "unless it directly supports the current offer". It does: the app and the connector send clients here to check the Record their charge rests on (`lib/mcp/record.js`, `lib/owner_verdict.js`). Now "Check your Record", off the header, in the footer |
| `/book` | Booking page: time, about you, invoice upload, an invented example | REWRITE | A three-step funnel in one panel beside the dimmed site (2026-12-18): apply (one form, every question at once), book (inline, the visitor's time zone), confirmed. The upload, the sample company and every mention of the founder are gone |
| `/book/confirmed`, `/book/not-a-fit` | New | NEW | Step 3 of the funnel, and the honest page for a business below the size we take on |
| `/case-study` | "A real store's orders, read by our engine": the public retail data study | DELETE | Old offer (forecasting). Redirects to `/` |
| `/honesty` | "What is true today": how each figure on the old pages was made | DELETE | Described figures that are gone. Redirects to `/how-it-works` |
| `/manifesto` | "Write the number down first" | DELETE | Old offer. Redirects to `/` |
| `/money` | "Money on the table": who owes you, from an invoices file, on a phone | DELETE | Old lead magnet. Redirects to `/` |
| `/lateness` | Supplier lateness calculator and its spreadsheet template | DELETE | Old offer (supply variability). Redirects to `/` |
| `/call` | Seller reports read in the browser during a call | DELETE | Old offer (marketplace sellers). Redirects to `/book` |
| `/reading-example` | An invented bank-statement reading | DELETE | Old offer. Redirects to `/` |
| `/learn`, `/learn/*` (23 pages, 12 spreadsheets) | The course library: The Account Rhythm, The Stale Price, The Small Drop, The Slow Payer, The Forgotten Rebate, Cost to Serve, and the earlier seller courses; the email opt-in (`/api/learn`) | DELETE | Old offers. All redirect to `/` |
| `/start` | "See the money in your invoices": drop an export, see the finds | KEEP, off the site | Bare `/start` redirects to `/book`. `/start?meet=<token>` stays: it is the link on a booked call that adds an invoice export to that call |

## Not public: a client's own pages and the team's tools

These are served but not linked from the public site (except Sign in), not indexed, and outside this overhaul's rewrite.
Each got the tab title and the new mark. Their wording still belongs to the product as built and is the next pass.

| Route | What it is | Verdict |
|---|---|---|
| `/app` | The client's app (sign in) | KEEP |
| `/welcome`, `/intake` | After signing: welcome, and sending files | KEEP. They name the founder and the data sources a client can send; next pass |
| `/order` | A client's own ordering link for their buyers | DELETED 2026-12-19, with the code behind it (`lib/order_*.js`, `api/order.js`) |
| `/pay`, `/say/:token`, `/r/:token`, `/t/:token`, `/mcp` | Checkout, consent, a statement reading, a cold teardown, the connector | KEEP. Tokened, each held by its own tests |
| `/demo` | The deck shared on a call (`/demo?meet=<id>`) | KEEP. It is why the booking funnel lives at `/book`, not `/demo` |
| `/forest` | The team's console | KEEP. Internal: its tab titles tell its windows apart |

## Components, data and scripts removed with their pages

`assets/learn*.js`, `assets/learn.css`, `assets/lateness*.js`, `assets/money.js`, `assets/call.js`, `assets/charts.mjs`,
`assets/price-curve.mjs`, `assets/cohorts.mjs`, `assets/home.js`; `data/case-study.json`, `data/store-study.json`,
`data/montecarlo*.json`, `data/library.json`, `data/learn-*.json`, `data/testimonials.json`,
`data/scoreboard-illustration.json`, `data/referee-example.json`, `data/inputs.json`; `scripts/case-study.mjs`,
`scripts/case-study/`, `scripts/learn/`, `scripts/visuals-lab.mjs`, `scripts/hindsight-store-study.mjs`, `scripts/og.html`;
`api/learn.js`, `lib/learn.js`; `lab/`; `lateness-template.csv`; `hagen.jpg`; and the tests of each.

Kept because the product still imports them: `lib/fees.js`, `lib/call.js`, `lib/money.js`, `lib/reading*.js`,
`assets/verify.js`, `assets/verify-record.mjs`, `ratecard.json`, `cogs-template.csv`.
