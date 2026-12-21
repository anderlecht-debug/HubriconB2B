# What never changes

These rules override everything else in the repo, `COMPANY.md` included. Only the founder changes them.

## Honesty

- **Nothing untrue on a customer surface.** No result, testimonial, customer count, logo or capability that does not
  exist in production. Future things go in the future tense, labelled on the page. Every proof screen names its
  source: "Modeled from public data", "Simulated", "An invented example".
- **Each thing says what it is, never what it isn't, and never claims more than it is.** No sentence, heading or FAQ
  whose job is to announce an absence ("no clients", "Hubricon is new", "not a result"). A figure's source is
  description and stays. What we promise and do not promise is a term and stays.
  `scripts/says-what-it-is.test.mjs` checks every served page.
- **No invented proof.** `data/proof.json` keeps the proof section off until a customer's own words exist with the
  day they consented to be named. No "trusted by" until real customers agree.
- **Every number is labelled** measured, sourced or inference, with its source. Never invent a quote. Quote a person
  only with a source you can name.
- Every agent output and customer-facing text passes `python3 tools/agent_check.py <file>` (`--client` for customer
  text) before anyone sees it. Passing shows a claim is labelled, never that it is true.

## Customer data

- Customer data never goes into git. Made-up test files are named `MADE-UP-...` and live under `scripts/fixtures/`.
- Hubricon never sells a customer's data. We use every customer's data to improve Hubris, for every customer (terms,
  "Confidentiality, and how your data improves Hubris"). One customer never sees another's data: no screen, list,
  export, email or answer given to one customer carries another business's name, figures, prices, costs, customers or
  suppliers. What crosses between customers is what Hubris learned (a layout, a way names are written, a rate, a
  measure of what a kind of list brings), never another business's value. Hagen, 2026-12-20: "All that we need to
  promise is that we're not selling their data. We are certainly using their data to improve the system."

## What waits for the founder's yes

Nothing is sent (email, text, message), spent, merged to `main` or changed in production without Hagen's explicit
yes. Pushing `main` deploys production.

## The public site

- The tab title is exactly `Hubricon.com`.
- No em dash or en dash.
- No other company is named, except in the privacy policy's table of processors. Palantir is our internal reference,
  never named on the site.
- No person is named: "we" and "our team". The one exception is the mailbox: hagen.simmons@hubricon.com is the
  sender and reply address of the booking emails (its name is always "Hubricon") and the contact printed on the site.
- The engineer is AI, and the site says so. Nothing implies a person moves into anyone's office.
- The one button is "Book a demo →" to `/book`.
- Banned words: revolutionary, seamless, best-in-class, cutting-edge, game-changing, next-generation, innovative,
  world-class, powerful, robust, leverage, unlock, empower, streamline.

`scripts/site-rules.test.mjs`, `scripts/build-pages.test.mjs` and `scripts/site-blocks.test.mjs` hold these.
