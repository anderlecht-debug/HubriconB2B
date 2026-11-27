# The 60-second Teardown's backend

Filed here on 2026-11-26. The page (`../teardown.html`) was retired on 2026-09-30;
its endpoint stayed deployed until this move, answering 410 to every POST.

| File | Where it lived |
|---|---|
| `quick.js` | `api/quick.js`: prefill, benchmarks, the store fetch, and the POST that kept a run and sent the email |
| `teardown_tiles.js`, `teardown_tiles.test.mjs` | `lib/`: the result tiles the page drew |
| `tool_email.js`, `tool_email.test.mjs` | `lib/` as they were, with the calculator's two emails (`composeToolEmail`, `composeShopifyEmail`). The live `lib/tool_email.js` keeps the shared email look and `sendResend` |

The files are as they were, so their imports point at the old paths
(`../lib/fees.js`, `./tool_email.js`). To run the Teardown again, move them back.
`lib/fees.js`, `lib/ratelimit.js`, `ratecard.json` and the `tool_runs` table are
still in place.

What follows is the part of `OPERATIONS.md` that described the page and this
endpoint, as it read before the move.

---

The lead magnet in front of the call. A visitor types five numbers off their
own product page — price, item weight, package dimensions, category, rank,
and optionally a landed cost — and the page prices one unit off Amazon's own
card, in the browser: the fee stack, the cliff (the same four detectors the
cold engine runs), the break-even ACoS and price floor, what 15 October does
to that unit, ten thousand simulated months, and where the listing sits among
everything the crawl has weighed in its category. Then the bridge: what a
public page cannot show, and the full Teardown.

Nothing is fetched from Amazon. Amazon soft-blocks datacenter fetches and the
harvest read pages from the founder's own machine, so the page never tries; the numbers are on
the listing under "Product information" and typing them is the sixty seconds.

**The API route.** `api/quick.js`: `?asin=` prefills from `harvest_products`
(public numbers the crawl already read); `?bench=<category>&oz=&dims=`
computes the category benchmark from `harvest_products` and returns
aggregates only, from 30 listings up; `POST` records a run in `tool_runs`
and creates (or advances) a `prospects` row at `wants_teardown`, source
`tool`. That is the whole deep follow-up: the hourly operator already
provisions every `wants_teardown` prospect and emails the private upload
page, so a tool lead gets the full Teardown path with no new job. (Until
2026-10-01. The Teardown is retired: a `wants_teardown` prospect is now moved
to `interested`, answered with the call and the free course, and nothing is
provisioned.)

The result is reproducible from its URL — the inputs ride in the hash — so
"copy a link" and "send me this" both work without storing anything a
visitor did not ask to keep.

**The Shopify side (2026-09-09).** Same page, a platform toggle. A Shopify
product has no size tier and no rank, so the inputs are the product's own
numbers — price, compare-at, the shipping weight on the variant, units an
order, what the store charges for shipping, the plan (sets the Shopify
Payments rate), and orders a month typed by the merchant, which is why no
Shopify monthly figure is bracketed. The cards are USPS Ground Advantage
commercial by zone (already in priors) and Shopify Payments by plan (added to
priors, `payments_fee`). Outputs: one order through payments and the carrier
as a zone range with the subsidy chart, the pound cliff (`carrier_band_edge`
ported), the anchor gap (`permanent_discount` without the history it needs
to say "permanent"), break-even ROAS and the price floor, and the Shopify
benchmark on the pound boundary — which prints its store count, because 455
weighed parcels from 11 stores is those stores, not the market.

`?product=<url>` prefills: first the crawl's row (`asin` holds
`<domain>/products/<handle>` for Shopify rows), then the store's own
`/products/<handle>.json` and `/products.json?limit=250` with a browser
identity and a four-second timeout. Hosts are validated (public DNS names
only, never an address or a private suffix, and the redirect target is
re-checked) because the server fetches a URL a stranger typed. Stores that
refuse a datacenter fall back to typing; that case is expected and the page
says so. The capture creates the prospect exactly as the Amazon side does;
`teardown_requests` reads the platform from `tool_runs` when the harvest
does not know the address, so a Shopify merchant gets Shopify instructions.
