# Your own: what the owner asks Hubris to keep an eye on

Added 2026-12-12 for Hagen: "What makes us different is that our MCP can allow them to create their own workflow
straight for their business... We allow them to create whatever they need atop of our template, so it can be perfect
for their business, but that's completely up to them."

## What it is

Every business gets the same readings: slipping accounts, prices left behind, slow payers, stock running low. On top of
them, the owner can ask for their own, in their own words, to their own Claude or ChatGPT with Hubricon connected:
"every Monday, show me anyone who buys fryer oil and hasn't in two weeks". Their assistant turns the words into a
watch, tries it on the owner's files, reads it back in one plain sentence with what it shows today, and saves it once
the owner says that's what they meant. It then shows on the owner's Today on the days they chose, worked out fresh
from their own files each time.

A watch only shows, and sends nothing. The owner decides what to do with what it shows. Since 2026-12-19 what a kept
list shows is sealed by the agent's next run, and when what it brings is less spent with a supplier or more taken
in on what a customer already buys (`lib/results.js`), that counts toward the month (`docs/build/FDE.md`, "What a kept list brought, on the Record"). Every
other list is sealed nowhere and counts for nothing.

## The pieces

Since 2026-12-12 (docs/build/FDE.md, "The connector's building blocks") a list is one of three: one of the measures
below with a line, any query on the owner's data model (`lib/model.js`, as the connector's `query` takes it) with an
optional line on one of its number columns, or one of the shared readings (`lib/own.js` LIST_READINGS: slipping,
lapsed, stale_prices, slow_payers, running_low) with an optional line. A kept query takes at most 6 conditions and 2 KB.

### The measures (lib/own.js MEASURES)

An assistant picks one measure, a line (over or under a number), and optionally an item or some accounts:

| Measure | Of | What it is, from the owner's own files |
|---|---|---|
| days_since_order | account | Days since its last order |
| days_past_usual | account | Days past its own usual gap between orders (4 or more orders) |
| spend_change_pct | account | Its last 4 weeks against its usual 4 weeks over the 12 before, in % |
| days_to_pay | account | Its usual days from invoice to paid, over its last 6 paid invoices |
| last_order_usd | account | Its last order, in dollars |
| days_since_item | account | Days since it last bought the item named (accounts that bought it 3 or more times) |
| item_pace_change_pct | item | Its recent weeks against the weeks before (lib/stock.js productSales), in % |
| days_of_stock | item | Days on hand at its pace (needs a stock count; lib/stock.js) |

When it shows: every morning, or one weekday. At most 12 watches a business, 10 rows each.

## Where it lives

- `lib/own.js`: pure. readOwn checks a watch and matches its item and accounts to the invoices (or says which ones it
  could be); ownSaid reads it back; ownResult works it out; ownView is Today's card.
- `lib/mcp/lists.js`: the connector's `try_list` (reads only, keeps nothing), `keep_list` and `drop_list`, connector
  version 2.0.0; `describe` lists the lists kept (it replaces `my_own`). Until 2026-12-12 these were `make_my_own`
  (with `try_only`), `my_own` and `drop_my_own`.
- `lib/owner_page.js` ownCard: Today's card, "What you asked me to keep an eye on.", each due one in the owner's words
  with its first three rows; the others named with their day.
- Storage: one more row of `hubris_inputs`, kind `own`, written only by `mcp_own_save` through the key's own hash
  (`supabase/migrations/20261212000001_own_watches.sql`, not applied: HAGEN.md).

## Next

- Built 2026-12-12 (the three tabs, `docs/history/SPEC.md` section 10): the Yours room (`lib/owner_yours.js`,
  `lib/owner_page.js` yoursRoom) lists every watch in the owner's words with what it shows, and **Take it out** removes one
  (`POST /api/owner { own: { do: "drop", name } }`, signed-in only; its words stay in the log as `own_dropped`).
- Change one from the app itself, for an owner who doesn't use an assistant.
- A watch whose rows Hubris can act on, inside the house rules, with the owner's yes (it would go through the agent's
  calls, sealed and graded like every other move). Not built: a watch shows only.
