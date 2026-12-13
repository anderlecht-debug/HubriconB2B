# What the competitors have, and what Hubricon lacks

Read 2026-12-11 for Hagen ("research our competitors, seeing what they have, seeing what we should have built out right
now"). Sources are vendor pages, one trade article and review sites, as fetched that night. Vendor claims are the
vendor's, not measured. No survey of small distributors was found, so which tools Hagen's call list uses is inference.

## Who was read

| Company | What it sells to distributors | Price shown | Setup |
|---|---|---|---|
| Pepper | Ordering storefront, an order agent that turns email, text, voicemail, spreadsheets, PDFs and photos into draft orders, a reps' hub, payments with invoice reminders | No. Annual contracts by size [sourced: AgFunder] | 1 to 3 months [sourced: AgFunder] |
| Choco | OrderAgent (voicemail, WhatsApp, email, text, photos, handwriting), a VoiceAgent that answers the phone, AI quoting, a webshop, a CRM that flags churn risk | No | "as little as two weeks" [sourced: choco.com] |
| Fresho | Ordering app plus OrderPilot (emails, texts, voicemails, PDFs to orders) | From $499 a month plus setup [sourced: retail-insider] | Not stated |
| Cut+Dry | Ordering, invoicing and payments, credit requests, parent-child accounts, min and max quantities, low-stock alerts, chat with customers | Quote | Not stated |
| BlueCart | Storefront, per-account prices, rep app, invoicing | Not stated | A reviewer's title: "this is a 2 year contract" [sourced: Capterra] |
| Proton | A CRM for distributors: a ranked "Today's priorities" list, "Going quiet" when an account stops a product line, call briefs, quotes with margin | No | Not stated |

## What Hubricon already has that they sell

The reorder page with each account's own prices, delivery days and cutoffs; a pasted text, email or voicemail typed up
into an order (SPEC 10.8); accounts late, ordering less or lost; cross-sell; prices left behind; slow payers; small
drops; supplier rebates and price rises; stock running low with the order to copy; and Ask Hubris.

## The gaps

1. **An account that still orders but stopped buying one item.** Proton shows it as "Going quiet" [sourced:
   proton.ai/crm-overview]. Hubricon answered it only when asked. **Built 2026-12-11** as an attack find (SPEC 7.4, 3a).
2. **Orders from photos, PDFs and voicemail audio, and a phone agent.** Every one of them reads photos and PDFs;
   Choco answers the phone [sourced: choco.com/us/orderagent]. Hubricon reads pasted text, by plain rules, with
   nothing leaving the app. Reading a photo or audio needs a model, so it is not a one-night build.
   **Superseded 2026-12-12: ordering is out (Hagen).**
3. **Shorts, damage and substitutions.** A trade guide tells distributors to look for them [sourced: retail-insider];
   Cut+Dry has credit requests [sourced: cutanddry.com]. The ordering page has neither. **Superseded 2026-12-12: ordering
   is out (Hagen).**
4. **Several delivery addresses under one account.** A BlueCart reviewer asks for it; Cut+Dry has parent-child accounts.
   **Superseded 2026-12-12: ordering is out (Hagen).**
5. **Invoices paid online.** Pepper, Cut+Dry and BlueCart take payments. Hubricon doesn't move a buyer's money.
   **Superseded 2026-12-12: ordering is out (Hagen).**

## Where Hubricon is ahead, for the calls

- A public price ($1,000 a month), and after the first $1,000 a month is paid only once it has made the client $1,000 (the money back until 2026-12-12); none of the six shows a price.
- Set up on the call, against 2 weeks (Choco) to 1 to 3 months (Pepper).
- Month to month, against annual contracts (Pepper) and a reported 2-year contract (BlueCart).
- A low-adoption warning to keep in mind: a BlueCart reviewer's wholesale accounts never took to its app. The two-tap
  reorder and the pasted-text order are the answer to that.

## Shaping it to one business (read 2026-12-12)

Hagen: "companies like HubSpot, Choco, Sin7, all of them have their own just templates that they give everybody." What
the vendors' own pages say:

- **HubSpot**: workflows are a builder of triggers and actions, "available with a Professional or Enterprise
  subscription"; Starter gets "simple automation" [sourced: knowledge.hubspot.com]. A pricing write-up puts Marketing
  Hub Professional at $890 a month with a $3,000 onboarding fee [sourced: dev.to, a third party, not HubSpot].
- **Cin7 Core**: a workflow builder in Settings, Automation, Workflow: pick a module, set conditions, add events and
  actions; it needs the Automation module, an upgrade [sourced: help.core.cin7.com].
- **Choco**: no customer-built rules found on its pages; its agents and webshop are configured for the distributor.

So the others do let a business build its own, through a builder of triggers and actions, on a higher tier. Hubricon's
is said in the owner's own words to their own assistant, and is in the $1,000 (docs/build/OWN.md). The demo says what
Hubricon does and names no one else. Since 2026-12-12 (task 18d) its fourth screen sets "template software" against Hubricon, built on these pages:
the builder row says "a builder of triggers and actions, often on a higher plan". The slide still names no one; Hagen's
own line names HubSpot, Choco and Cin7 aloud.

## Sources

- https://www.usepepper.com/products/order-agent
- https://agfundernews.com/inside-peppers-push-to-digitize-foodservices-long-tail-armed-with-50m-and-agentic-ai
- https://choco.com/us/orderagent
- https://retail-insider.com/articles/2026/10/best-order-management-software-for-foodservice-distributors-in-2026/
- https://cutanddry.com/distributors/features/
- https://www.capterra.com/p/150106/BlueCart/reviews/
- https://www.proton.ai/crm-overview
- https://knowledge.hubspot.com/account-management/use-your-hubspot-subscription
- https://dev.to/2gelbuy/hubspot-pricing-2026-plans-and-hidden-costs-a8k
- https://help.core.cin7.com/hc/en-us/articles/9034471319823-Workflow-automation-overview
