# The home page's words, v2

Every word a visitor reads on hubricon.com's home page, band by band, outside the bar, the footer and the mock's own table. Written for the founder's cold calls from Monday 30 November 2026, on the pattern he chose on 28 November: hyros.com's home page, with every piece of proof real and checkable. No figure below is typed into the page: each comes from data/ through scripts/build-pages.mjs, and the label after it says from where.

## 1. The promise, and the proof beside it

- Eyebrow: For Shopify & Amazon brands
- Headline: You know what you sold. See what each product keeps. (The word "keeps" is the only blue on the page's copy: it is the money word. It matches /start's own headline, which the button opens.)
- Subline: Every move we find, called before you make it, and graded on your later reports. (On the card plan the owner makes every move; nothing goes live on its own.)
- The button: See my numbers →, to /start, where an owner pays on the page. No call and no calendar.
- The softer link beside it: How it works ↓, down to the Record's three giant words.
- Under them: See how a Record is checked →, to /verify, which checks an invented sample Record in the browser. (Until 2026-11-29 it opened "New, no clients yet."; the founder took every absence off the site that day: CLAUDE.md, "Each thing says what it is".)

The mock beside it is a page of the Profit Record. Its address bar reads hubricon.com/case-study, the page that holds the whole study. It holds five calls from a real UK online retailer's published orders (Online Retail II, UCI, CC BY 4.0), each with what the store's own later orders measured: [sourced: data/store-study.json source] [count]

- Repeat orders from all customers, next 26 weeks: 7,671 called, 7,865 measured, marked as landed. [measured: data/store-study.json customers.called and customers.measured] [count]
- September units, top 200 products, from the orders up to Aug 31: 144,190 called, 161,804 sold, marked as a miss. [measured: data/store-study.json demand.calls] [count]
- October units, top 200 products, from the orders up to Sep 30: 184,451 called, 158,807 sold, marked as a miss. [measured: data/store-study.json demand.calls] [count]
- November units, top 200 products, from the orders up to Oct 31: 214,340 called, 217,804 sold, marked as landed. [measured: data/store-study.json demand.calls] [count]
- The three months summed: 542,981 units called, 538,415 units sold, marked as landed. [measured: data/store-study.json demand.quarter]
- Legend: ✓ sold within 10% of the call · ✗ missed by more. The 10% line is a stated presentation rule, round and not tuned; at it, 2 of the 5 rows miss and stay on the page. [sourced: scripts/build-pages.mjs CALL_TOLERANCE] [count]
- Caption: Summed, the quarter landed within 0.8%. [measured: data/store-study.json demand.quarter, 538,415 units sold against 542,981 units called, 0.84% apart, said to one decimal as /case-study says it]
- Caption, continued: Per product, misses averaged 42–50%. [measured: data/store-study.json demand.calls, each month's mae.engine divided by the units the average product sold that month: 42% in September, 48% in October, 50% in November]
- Label, on the mock: Modeled from public data (CLAUDE.md's label, word for word, since 2026-11-29)
- Credit, on the mock, linking to /case-study: Online Retail II · UCI · CC BY 4.0 → [sourced: data/store-study.json source.licence] [count]

## 2. The files it reads

- Reads the files you already download:
- Chips: Shopify orders · Shopify products · Amazon Business Report · Amazon Ads · Meta Ads · Google Ads
- The last chip: + 9 more. The engine reads 17 platform exports, and the six chips above cover 8 of them. [measured: engine/src/hubricon_engine/ingest/__init__.py PARSERS, less the cost template] [count]

## 3. Four numbers, true today

- Kicker: Fig. 02 · A real store's public orders · Every call → (to /case-study)
- 1,037,081 order lines from one real store. [measured: data/store-study.json store.order_lines] [count]
- 4,935 customers' repeat orders, called 26 weeks ahead. [measured: data/store-study.json customers.customers_at_cut and holdout_weeks] [count]
- 600 best-seller months called ahead: 200 products over 3 months. [measured: data/store-study.json demand.top_n and demand.calls] [count]
- 13.9% its worst monthly miss, shown: October, 158,807 units sold against 184,451 units called. [measured: data/store-study.json demand.calls]

None of the four counts clients, revenue or results: there are no clients yet.

## 4. How the Record works

- Kicker: Fig. 03 · The Record
- Before: you make it, every move is sealed with its dollars. Tag: Sealed.
- After: the move, your own reports grade it. Misses stay. Tag: Measured.
- Anyone: you show it to can check it's unedited, at hubricon.com/verify. Tag: Checkable.

## 5. Where do you sell?

- Headline: Where do you sell?
- On both? Either works.
- The first card, Shopify: Your orders and products exports. Start here →, to /start?platform=shopify
- The second card, Amazon: Your Business Report and SKU Economics. Start here →, to /start?platform=amazon. These are the two files the first read waits for. [sourced: engine/src/hubricon_engine/onboarding.py CORE_FILES]

## 6. The button, again

- Headline: See what each product keeps. ("keeps" set in the blue money chip.)
- The button: See my numbers →, to /start
- Under it: $1,000 a month. Pay on the page. Cancel any time, online. [sourced: data/offer.json monthly_fee_usd, the founder's price in docs/agents/CONTEXT.md, 27 November 2026]

## What is not on the page, and why

- No countdown, no "spots left": the brand bans invented urgency, and the Hyros sale bar has no counterpart here.
- No client names, logos, testimonials or client counts: there are no clients yet.
- No guarantee and no "Paid on proof": at $1,000 a month no guarantee is on offer until the founder says yes. [sourced: data/offer.json monthly_fee_usd]
- No call to book and no calendar: the founder took Calendly off the site on 28 November 2026.
- The course library: one click away under the Education tab.

## Word count

- 219 words of the page's own, the mock's data aside, against a cap of 219 words set by the brief's "under 220". [measured: node scripts/build-pages.mjs, homeWords] [count] The red team's fixes of 28 November added 13 words [count]; four came back out of the founder's own lines ("See how it works" to "How it works", "Works from" to "Reads", "Start with either one" to "Either works") and two out of the fixes themselves ("it is" to "it's", "Product by product" to "Per product"). [count]

## Next action

- Hagen reads the home page on his phone before Monday's first call, and says yes or no to the price line, which is true only once /start takes a card.
