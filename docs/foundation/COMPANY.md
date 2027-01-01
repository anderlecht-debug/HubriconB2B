# What Hubricon is

Set by the founder. This file is the direction. Where any other document, code comment or old code in the repo
disagrees with it, this file wins, except that `RULES.md` overrides everything.

## In one paragraph

Hubricon is an enterprise software company for manufacturers, wholesalers and makers: businesses that make or move
physical goods and sell to other businesses. It works the way Palantir works with its customers, without defence,
government or military work of its own; a shop that makes defence parts is called and sold to like any other, and its
drawings, specs and defence files never come to us. Each customer gets a forward-deployed engineer (FDE) that works inside the owner's own
business. Ours is AI instead of a hired engineer, so any business can have one. The owner tells us their gaps in
their own words; the engineer finds more by tying into what the business already runs on, becomes the foundation of
the company, and builds whatever software that business needs into it. Hubris is the engine it runs on. The outcome
for the owner is time and money back.

## The founder's words

2026-12-17: "just like Palantir, we're the FDE, but instead of deploying actual engineers, our LLM is the FDE that
takes data from their company, makes informed decisions, and helps them make informed decisions on building solutions
to their problems, automating steps in their business, and filling gaps in their current software solutions. But this
offer needs to work for everybody in the current niche we're in, which is the manufacturers, wholesalers, makers."

On templates (2026-12-19): "If we just give them a template, we are doing exactly what the offer fights against."

## What the engineer does, in order

1. **Listens.** The owner says what their business is missing, in their own words. That list is the starting point,
   not a menu we hand them.
2. **Ties in.** It connects to what the business already runs on (its files, its systems, its paper) and finds the
   gaps the owner did not name.
3. **Becomes the foundation.** It models the business as one connected picture and sits underneath it, "always in the
   background that helps them grow, automate, and run their business like they never have before" (Hagen,
   2026-12-17). The owner should not have to learn a screen to get value from it.
4. **Builds.** Whatever software that business needs, built into it, written by the owner's own Claude through our connector. No ready-made templates and no fixed apps: what
   gets built comes from this owner's gaps, not from a list we sell.

What that commits us to:

- **Inside the owner's business, not out at their customers.** The engineer works for the owner, on the owner's own
  operation.
- **Any business, however it runs today.** Some customers run on paper, make their calls by phone and do payroll the
  traditional way. Intake takes whatever they have: photos, documents, text, spreadsheets, exports, data from their
  systems. Built today: invoice exports and spreadsheets (Excel, CSV, JSON, XML), a report or bank statement copied from a
  photo (`lib/formats.js`, `lib/importer.js`, `lib/photo_statement.js`). Built and not switched on: supplier bills,
  purchase orders and packing slips as PDFs, photos or saved emails (`docs/build/PAPER.md`). Not built yet: video, voice.
  Say "will" for those three, never "does".
- **Set up with a click.** Setup is as close to one button as we can make it. Hubris does the work of reading what
  the customer sends.
- **Nothing to fight with.** It does not frustrate them, it does not get things wrong in front of them, and they never
  need to call customer service to make it work.

## What a forward-deployed engineer is, and why ours is AI

- A product engineer builds one capability for many customers. A forward-deployed engineer works inside one customer
  and builds many capabilities around that customer's goal. Palantir built its business this way, with human
  engineers on site [sourced: docs/build/FDE.md, "What Palantir did"].
- A human engineer on site is expensive, so only the largest companies could have one. An AI engineer changes that: a
  mid-sized manufacturer or wholesaler can have one working inside its business [inference].

## One platform underneath, built to fit on top

What the owner gets is built for their business. What it is built from is shared: one data model of the business
(customers, items, prices, orders, payments, suppliers, and whatever kinds of things are that business's own) and the pieces Hubris has
already built for anyone. A piece built for one customer becomes available for the next, so each customer makes
Hubricon better for the next one, and the hundredth customer costs less to serve than the first. That is how Palantir
kept forward-deployed work a company and not a consultancy: copying only the embedding produces "thousands of bespoke
deployments" (Marc Andrusko, "The Palantirization of Everything", a16z, 2026). The shared pieces are ours, underneath.
The owner never receives a template.

## Alongside the software they already run

Hubricon works alongside the systems a customer already uses: their ERP, accounting, CRM, ordering and inventory tools
(the founder, 2026-12-17). It reads from them, builds what they leave out, and does not ask anyone to rip anything out.
We never say their software is bad. We say what it leaves them doing by hand.

## Signed in through the company

Each customer gets its own Hubris, and its people reach it by signing in with the work account the business already
has (the founder, 2026-12-18: "We can give hubris shape like jarvis through authentication for their company").
Sign-in tells Hubris which company it serves, who is asking and whose yes a move needs; it asks the work account for a
name and an email address only. In this order:

- **Now:** Google and Microsoft beside the emailed link (`lib/sign_in.js`). Built 2026-12-18; Hagen switches each on.
- **Next:** people and roles: owner, manager, sales, office, warehouse, each seeing and approving their own part.
  Built (`docs/build/ACCESS.md`); Today cut by role comes after it.
- **After:** read-only connections to the systems a customer runs, each turned on by the owner and
  cut any day. Never the bank, and never a write. Built and not switched on (`docs/build/LIVE.md`): QuickBooks Online, for a
  customer who uses it (the founder, 2026-12-22), a storage folder, and a Postgres database. Until the first ships, every page keeps saying Hubricon reads only
  the files a customer sends.

## The price

$2,500 a month, month to month. The risk reversal is "No contract": cancel online any time (Hagen, 2026-12-21). A rep
earns 40% of the customer's first month, once ($1,000 on $2,500); a sales manager earns 5% of the monthly revenue from their team's
customers. The terms in full: `OFFER.md`, figures in `data/offer.json`. The website and the demo never show it: the price
is said at the end of the sales call, and first written on Stripe's checkout (`OFFER.md`, "Where the price is said").

## How it looks and where it sells

- The look is Palantir's current Foundry workspace style (`BRAND.md`).
- No page, script or document says Texas or names a city or state as where we work. Hubricon sells wherever
  manufacturers, wholesalers and makers are.

## Problems, not features

Every page, email, demo and conversation starts from a problem the owner already feels, in their own words, then shows
Hubris as the engineer that solves it. A feature is only ever proof, never the headline. `PROBLEMS.md` says how.

## Not the offer

Hubricon sells an engineer that builds what one business is missing. These are not what we sell, and none leads a page,
script, demo, email or plan (Hagen, 2026-12-19: "I don't want to see one more thing that isnt a part of our offer"):

- Anything ready-made: a template, a fixed app, a menu of problems we fix, a report on their invoices, or a search of their bills
  for savings.
- Anything aimed at the owner's customers: taking their orders, writing to them, winning them back.
- Telling an owner what their files say is wrong: a customer gone quiet, a late payer, a price or a cost that went up, a line that looks
  off. No screen of the software says it (Hagen, 2026-12-31). A gap is what the owner said, or a list they still keep by hand.
- Taking over office tasks.
- An invented company presented as the product.
- Any buyer other than manufacturers, wholesalers and makers, and any city or state as a selling point.

On 2026-12-29 Hagen asked for every trace that still steers a decision to be destroyed. What was removed is in
`docs/history/DECISIONS.md`. The ready-made lists are not the offer either, and no owner is offered one. One a business
already had on goes on working, and gets no more work (`docs/build/NEXT.md`).

## The moats every change is held to

Every commit body carries a line `Moat: tech`, `network`, `scale`, `brand`, or `none (why)`.

- **Tech:** the shared data model, the shared pieces, and the log of every step Hubris takes.
- **Network:** every piece built once is available for every customer after it, and every customer's data improves
  Hubris for the next. One customer never sees another's data (`RULES.md`).
- **Scale:** an AI engineer's cost per customer falls as the shared pieces grow. A human FDE's does not.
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
| Why a decision was made | `docs/history/DECISIONS.md` |
