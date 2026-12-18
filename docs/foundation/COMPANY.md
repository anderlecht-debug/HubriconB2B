# What Hubricon is

Set by the founder on 2026-12-17. This file is the direction. Where any other document in the repo disagrees with it,
this file wins, except that `RULES.md` overrides everything.

## In one paragraph

Hubricon is an enterprise software company for manufacturers, wholesalers and makers: businesses that make or move
physical goods and sell to other businesses. It works the way Palantir works with its customers, without defence,
government or military work. Each customer gets a forward-deployed engineer (FDE) that learns how that business runs
from its own records, models the business as one connected picture, and builds what the business is missing. Hubricon's
FDEs are AI. Hubris is the engine they run on. The outcome for the customer is time and money back.

## The founder's premise, in his words (2026-12-17)

"just like Palantir, we're the FDE, but instead of deploying actual engineers, our LLM is the FDE that takes data from
their company, makes informed decisions, and helps them make informed decisions on building solutions to their
problems, automating steps in their business, and filling gaps in their current software solutions. But this offer
needs to work for everybody in the current niche we're in, which is the manufacturers, wholesalers, makers."

What that commits us to:

- **Any business, however it runs today.** Some customers run on paper, make their calls by phone and do payroll the
  traditional way. So intake takes whatever they have: photos, videos, documents, text, spreadsheets, exports, data
  from their systems. No customer is turned away because their records are not digital.
  Built today: invoice exports and spreadsheets, a report or bank statement copied from a photo (`lib/importer.js`,
  `lib/photo_statement.js`). Not built yet: video, stacks of paper documents, voice. Say "will" for those, never "does".
- **The foundation, not a dashboard.** Hubricon is meant to sit underneath the business, "always in the background
  that helps them grow, automate, and run their business like they never have before" (Hagen, 2026-12-17). The
  owner should not have to learn a screen to get value from it.
- **Set up with a click.** Setup is as close to one button as we can make it. Hubris does the work of reading what
  the customer sends.
- **Nothing to fight with.** It does not frustrate them, it does not get things wrong in front of them, and they
  never need to call customer service to make it work. Every part we build is held to that.
- **The risk reversal stays.** After the first $1,000, every month has to be proven before it is charged
  (`OFFER.md`).

## What a forward-deployed engineer is, and why ours is AI

- A product engineer builds one capability for many customers. A forward-deployed engineer works inside one customer
  and builds many capabilities around that customer's goal. Palantir built its business this way, with human engineers
  on site [sourced: docs/build/FDE.md, "What Palantir did"].
- A human engineer on site is expensive, so only the largest companies could have one. An AI engineer changes that: a
  mid-sized manufacturer or wholesaler can have one working inside its business [inference].
- The engineer learns the business from what it already has: invoices, orders, accounts, items, prices, suppliers,
  payments. It asks the owner how they run and what they do by hand. Then it builds the lists, answers, checks and notes
  that their current systems leave out.

## The one rule that keeps it a company and not a consultancy

Hubris builds every customer's system from one shared data model and a fixed set of parts. It never writes one-off
code for one customer (`docs/build/FDE.md`, "The one rule"). Objects: account, buyer, item, dated price, order,
invoice, payment, delivery, supplier bill, move. A request no part can serve is counted, and built once for every
customer. So each customer makes Hubricon better for the next one, and the hundredth customer costs less to serve than
the first. Copying only the embedding, without this rule, produces "thousands of bespoke deployments" (Marc Andrusko,
"The Palantirization of Everything", a16z, 2026).

## Alongside the software they already run

Hubricon works alongside the systems a customer already uses: their ERP, accounting, CRM, ordering and inventory tools
(the founder, 2026-12-17, replacing the "no add-on" rule of 2026-12-15). It reads from them, builds what they leave
out, and does not ask anyone to rip anything out. We never say their software is bad. We say what it leaves them
doing by hand.

## Signed in through the company

Each customer gets its own Hubris, and its people reach it by signing in with the work account the business already has (the founder, 2026-12-18: "We can give hubris shape like jarvis through authentication for their company"). Sign-in tells Hubris which company it serves, who is asking and whose yes a move needs; it asks the work account for a name and an email address only. In this order:

- **Now:** Google and Microsoft beside the emailed link (`lib/sign_in.js`). Built 2026-12-18; Hagen switches each on.
- **Next:** people and roles: owner, manager, sales, office, warehouse, each seeing and approving their own part.
- **After:** read-only connections to the systems a customer runs, accounting first, each turned on by the owner and cut any day. Never the bank, and never a write. Until the first ships, every page keeps saying Hubricon reads only the files a customer sends.

## Problems, not features

Every page, email, demo and conversation starts from a problem the buyer already feels, in their own words, then
shows Hubris as the mechanism that solves it. A feature is only ever proof of the mechanism, never the headline.
`PROBLEMS.md` says how, and lists the feature-first phrases that are retired.

## The moats every change is held to

Every commit body carries a line `Moat: tech`, `network`, `scale`, `brand`, or `none (why)`.

- **Tech:** the shared data model, the parts library and the sealed, graded Record of every move Hubris makes.
- **Network:** every request served once is served for every customer after it. Shared learning across customers
  happens only with the consent the terms name (`RULES.md`).
- **Scale:** an AI engineer's cost per customer falls as the parts library grows. A human FDE's does not.
- **Brand:** the business that tells the truth about every number it shows.

## Where everything else is

| For | Read |
|---|---|
| Who the customers are and what hurts | `docs/foundation/CUSTOMER.md` |
| How to speak to them | `docs/foundation/PROBLEMS.md` |
| Who sells, and how they are found, trained and paid | `docs/foundation/SALES.md` |
| The terms and the price | `docs/foundation/OFFER.md` (figures in `data/offer.json`) |
| What never changes | `docs/foundation/RULES.md` |
| How pages and assets look | `BRAND.md` |
| How the FDE is built today | `docs/build/FDE.md` |
| How the machine runs | `OPERATIONS.md` |
| Why something was built the way it was | `docs/history/` (not the current direction) |
