# People and access: who on an owner's team sees and does what

Part of Argo (`docs/build/ARGO.md`): what Hubris builds reaches a business safely, and inside the business it reaches
each person as far as the owner says. The order was set in `docs/foundation/COMPANY.md`, "Signed in through the company".
The idea comes from two public examples of the reference company, platform governance and hiding sensitive data; the
code, words and screens are ours.

## What an owner gets

In Settings, **Your people**: add someone by name and work email, choose a role, and choose whether they see prices and
whether they see costs. Hubricon sends them nothing. The owner tells them to open hubricon.com/app, where a code to that
address lets their device make its passkey (`docs/build/SIGN_IN.md`). A change or a removal holds from the next thing
they open.

| Role | Opens | Starts with | May do |
|---|---|---|---|
| Owner | Everything | Costs and prices | Everything, and says who else may |
| Manager | Today, Built, the map, the files, the papers | Costs and prices | Every action on the map, filling in many at once, the lists, the gaps, joins, groups, files |
| Sales | The map | Prices | Log and mark quotes, log jobs |
| Office | The map | Prices | Log and mark quotes, log jobs, mark jobs done |
| Warehouse | The map | Neither | Mark jobs done |

The roles are the founder's (`COMPANY.md`). What each starts with is Claude's choice [inference], Hagen's to change in
`lib/access.js` ROLES. A manager who may not see costs or prices opens the map alone, since Today and Built are worked
out from both. The plan, the people, the key for the owner's own AI, the drafts that AI keeps
and the changes it proposes are the owner's alone; a manager's "Waiting for your yes" card holds the rest.

## How a figure is held back

- **On the server, before a screen is drawn.** `veil` (`lib/access.js`) wraps the map and empties what the person may not
  see, so it never reaches their browser. Screens say "Hidden for your role", never that there is no value.
- **Every dollar and percent is marked** a cost, a price or open in `NEEDS`. A margin needs both, because a price and a
  margin give the cost away. One nobody has marked is hidden from anyone who does not see both, and a test fails until
  it is marked. Whoever adds a property to `lib/ontology.js` marks it there.
- **Not only the figure.** The owner's file lines lose their dollars too, prices and supplier bills close whole, and
  every list comes by name, since an order by dollars says who is biggest. Where invoices carry no quantity, an item's
  weekly pace is counted in dollars, so it is held back as a price with the days left worked out from it.
- **What reads everything is a full seat's alone.** What the owner told Hubris (`lib/memory.js`) can say any price or
  cost in their own words, and a change tried (`lib/what_if.js`) is worked out from both, so only the owner, or a
  manager who sees both, opens them. The same holds for a paper (`docs/build/PAPER.md`): a bill or an order is costs or
  prices from its first line to its last. A document (`lib/document.js`) prints only for someone who may see every figure on
  it: a packing list for the warehouse, a quote for sales, the four-week report for a full seat.
- **Writing a quote** (`lib/quote.js`) is for a role that may log one and sees prices. It is filled from that person's
  own map, so someone who may not see costs is not told that a price is below one.
- **A business's own kinds** (`setup.kinds`, `lib/ontology.js`) are read by their words: a property whose name, unit or
  meaning speaks of money is held back from anyone who does not see both, and so is a number nobody gave a unit. Give a
  number its unit ("hours") and it is open. A kind named or titled by a figure is held back whole.
  Only the owner, or a manager who sees both, sets one up, changes one or takes one off the map (`lib/own_kind.js`), and
  the form says which numbers others won't see.
- **A trend follows what it counts** (`lib/trend.js`): a customer's is a price, a supplier's a cost, an item's open to
  everyone in units and a price where it is counted in dollars. It is read on the whole map, then shown or left out.
- **A line worth a look follows its file** (`lib/odd.js`): a customer's is made of prices, a supplier's of costs. It is
  read on the map as that person sees it, so with the dollars held back there is nothing to say.
- **Where work waits keeps its days and loses its dollars** (`lib/flow.js`): how long something has waited is open to
  everyone, what it comes to is a price, and the list then no longer comes by who owes the most.
- **Asks are refused unless listed** (`mayAsk`), and actions unless the role is named (`WHO`, `lib/ontology.js`).
- **No way round through the database.** People an owner adds are kept in `business_people`, not `client_users`: older
  tables let a `client_users` seat read its rows straight from the database.

What it does not do: read words. A price typed into a quote's description or an item's name shows as typed.

## Who saw what

Every answer that shows the business writes one line to `access_log` before it goes out: who, their role, when, what they
opened, and what was hidden. The owner reads the newest lines in Settings, everyone's but their own. If a line cannot be written, a person the owner
added is not shown the screen; the owner always is. The server can add lines and read them, never change or clear them.
What the owner's own AI reads through Hermes is logged apart (`mcp_log`), by tool name.

## State

| Piece | State |
|---|---|
| Roles, hidden costs and prices on the map, the log, Your people | Built: `lib/access.js`, `lib/people.js`. On `main` since 2026-12-22 (#323) |
| `supabase/migrations/20261221000002_people_and_access.sql` | Applied to production on 2026-12-21 with Hagen's yes |
| Two people changing something in the same moment | Built: a save goes through only on the copy it was worked out from, and is worked out again when another got there first (`carefulStore` in `lib/agent_store.js`). The owner's own AI keeping or dropping a list does the same (`mcp_own_swap`, `lib/mcp/lists.js` `untilSaved`); its function, `supabase/migrations/20261222000004_mcp_own_swap.sql`, was applied to production on 2026-12-22 with Hagen's yes |
| Today and Built cut by role, so sales sees its own lists | Next |
| Built lists, opened (`lib/owner_tool.js`): only for a person who sees both costs and prices, and logged. Every other role is told it is hidden, by the list's address too | Built |
| Built lists for the other roles: one that reads a hidden figure, even in a filter, must not open | With their own Today and Built |

`lib/access.test.mjs` opens every screen of an invented business as each role and looks for any figure it may not see.

## Next action

Today and Built cut by role, so sales sees its own lists.
