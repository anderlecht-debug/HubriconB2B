# Stock: what to order, from the files a distributor already has

Hagen, 2026-12-11: "dive into what Cin7 does with their inventory management software. Find any gaps, and we're
basically just going to do the exact same thing for our clients because that's an offer we make, and right now it's
subpar." The research and the plan are in the Claude Doc "Cin7's gaps and Hubricon's stock plan". Hagen chose "Build
steps 1 to 3 now" the same day. This file says what those steps do and where the code is.

## The gap this closes

Cin7 is a system of record for stock. The owner types each product's lead time, safety days and reorder quantity, by
hand or by CSV (Cin7 help, "Set reorder parameters"). It reorders a fixed quantity, not up to a level (a Cin7
community post of 10 October 2025, unanswered), and its forecasting is a paid add-on with no published accuracy.
Hubricon does not hold the stock. It tells the owner what to order, worked out from files they already have, with the
lead time measured instead of typed.

## What it does

| Step | What the owner gets | Needs | Code |
| --- | --- | --- | --- |
| 1 | Each product's pace a week, its three biggest buyers, and whether it is selling faster, slower or has stopped | The invoice export (already sent) | `lib/stock.js` `productSales`, `trendSaid` |
| 2 | What's on hand, the day each product runs out at its pace, and which are running low | One stock count, plus the supplier bills | `importStockSheet`, `onHandNow` |
| 3 | Each supplier's lead time measured from purchase orders, beside the days it quotes; a draft order per supplier | Purchase orders with the day ordered and the day received | `importPurchaseOrders`, `leadTimes`, `stock`, `draftText` |

On hand is the last count, plus what the bills brought in since, less what the invoices sent out since. It is only as
good as that count, and every reading says which count it starts from.

Running low uses the two-variance reorder point (`docs/history/SUPPLY_VARIABILITY.md` 1.2) with both demand and lead time measured:
safety = z·√(T·σd² + μd²·σL²), z = 1.645. The reorder point uses T = the lead time; the order-up-to level uses the
lead time plus the supplier's order cycle (the middle gap between the owner's own order days). A product at or under
its reorder point, counting what is on order, is running low. Its order goes up to the level, then up to the case
pack, then up to the supplier's minimum. Each draft is text the owner sends himself. Hubricon sends nothing to a
supplier.

The rules (`RULES` in `lib/stock.js`, each with the sentence a screen shows): PRODUCT_TREND, LEAD_TIME, RUNNING_LOW.
They sit in `lib/stock.js`, not `lib/rules.js`, because /start loads `lib/rules.js` on its first screen within a byte
budget, and nothing on /start reads stock.

## What it is not

- Not billed. An avoided stockout can't be observed, so a running-low line is a shadow figure (`shadow: true`), never
  passed to the agent, never sealed, never counted toward the $1,000 (`docs/history/SUPPLY_VARIABILITY.md` D9). A test holds it.
- Not a warehouse system: no bins, picking, barcodes, POS, EDI or manufacturing. A distributor who needs those keeps
  Cin7, and Hubricon reads its exports. Cin7's own reorder export columns (lead days, minimum to order) are read by
  name.

## Where it shows

- **Ask from ChatGPT or Claude:** the connector's `stock` tool (version 1.12.0): running low, draft orders, what each
  product sells and supplier lead times.
- **The owner's file drop** (Settings) takes a stock count or purchase orders and stores them as their own kinds,
  `stock_count` and `purchase_orders` (migration `20261211000001_stock_inputs.sql`, not applied).
- **Today** (`lib/owner_stock.js` `stockView`, `lib/owner_page.js` `stockCard`): when something is low, the first item and the day it is out, the order to each supplier with "Copy the order", and the count it starts from; once counted with nothing low, one quiet line; before a count, the three items selling most and "Send a stock count", which goes through the same file drop. The owner's screens never say "run" (`NEVER_SAY`), so an item is "out around" a day. Stills: `docs/review/owner-desktop-stock.png` and `owner-phone-stock.png`. Every trade's demo sample shows the card, on its own cross-sell item.

## Henderson Supply

`scripts/fixtures/henderson/make.mjs` writes two more invented files, from a separate seed so every earlier file stays
byte for byte the same: `MADE-UP-henderson-purchase-orders.csv` (every bill as a purchase order received that day) and
`MADE-UP-henderson-stock-count.csv` (a count on Monday 2 November 2026). Planted: fryer oil, the cross-sell product, is
down to about four days on the fixed day; its supplier quotes 5 days and takes about 10, so it runs out before an
order placed today can arrive. Every other product has three to five weeks. The answers are in `golden.json` under
`stock`.

## Next

Steps 4 to 6 of the plan: "Ask for it" on an out-of-stock item (demand the shelf didn't show), dead stock offered to
the accounts that used to buy it, and every running-out forecast sealed and graded on the Record.
