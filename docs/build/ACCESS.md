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
| Manager | Today, Built, the map, the files, the papers | Costs and prices | Every action on the map, filling in many at once, the lists and who has each row of them, the gaps, joins, groups, files |
| Sales | Today cut to theirs, their lists, the map | Prices | Log and mark quotes, log jobs, keep what a customer said, work the rows of a list |
| Office | Today cut to theirs, their lists, the map | Prices | Log and mark quotes, log jobs, mark jobs done, keep what a customer said, say what became of an order, work the rows of a list |
| Warehouse | Today cut to theirs, their lists, the map | Neither | Mark jobs done, say what became of an order, work the rows of a list |

The roles are the founder's (`COMPANY.md`). What each starts with is Claude's choice [inference], Hagen's to change in
`lib/access.js` ROLES. A manager who may not see costs or prices opens what sales does, cut to what they see, since the
owner's Today and Built are worked out from both. The plan, the people, QuickBooks, a drop folder, a database
(`docs/build/LIVE.md`), the key for the owner's own AI, the drafts that AI keeps and the changes it proposes are the owner's alone; a manager's "Waiting for your yes" card holds the rest.

## Today as each role has it, and the owner's lists

It is the owner's screen (`docs/build/HANDS.md`): the same folders, rows and open row. `lib/staff_today.js` works out what is on it, on the map
as that person may see it, and `lib/today_screen.js` draws it as it draws the owner's. On it:

- **The software opened to them,** with what needs somebody in it now. They are told nothing of a piece they can't open.
- **Jobs to finish and quotes waiting**, for a role that may answer them. Each opens its own page.
- **What is theirs to finish** on a list (`docs/build/WORK.md`), the page the owner gave them (`docs/build/PAGES.md`), and the owner's
  lists, every day, with those shown only when opened named and linked.

They keep what a customer said and what became of an order, and undo what they pressed themselves (`mayPress`, checked again on
the server). A new price, Handled, putting off, keeping a list, changing one and Build stay the owner's and a full manager's. An
answer of theirs stands for them alone: the owner's Today and What's missing keep the row, with the answer, the name and the day on it, and only
the owner's own answer takes it off (`lib/team_said.js`). A line worth a look is the owner's alone to settle. What
comes back after a press, one refused, or a lost answer asked about, is their own Today and never the owner's.

**Nothing on it, and they start on Poneglyph.** With no job, quote, list, software that reminds, page, work or rule on their Today
(`nothingForThem`, `lib/today_screen.js`), the app opens on the map. Today stays in the bar, and once one of those is there it opens on Today again.

A list opens for a person only if nothing hidden from them decides who is on it or in what order it is cut off
(`lib/access_lists.js`):

- **A column they may not see is taken out** before the list is worked out. One that a filter, a ranking or a group rests
  on closes the list, and so does a calculation, however many steps on, that reads a hidden figure.
- **An order by a hidden figure gives way** to an order by name, and rows that are level are settled by what they can
  see, never by the order the files came in.
- **Each measure and reading is marked** in `LIST_NEEDS` with what its sentence says. One nobody marked needs both, and a
  test fails until it is marked. Whoever adds one to `lib/own.js` marks it there.
- **A page follows its lists** (`lib/pages.js`): each part is that list as this person may see it, so a hidden one, or a
  chart or total of hidden figures, leaves nothing on the page, not even word that it is there. A note with a figure in
  it is for those who see costs and prices. Making, changing and giving a page is the owner's and a full manager's.
- **What is not worked out on their map is worked out on blinded files** (`blind`): every hidden price or cost made a
  dollar a unit first, so a tie, an order or a sentence nobody thought of has nothing to give away.
- **This week's orders** are worked out for them from those same blinded files, so no mark, question, amount or place in the
  list can rest on money they may not see (`lib/hidden_money.test.mjs` changes only the costs and compares all they are sent).
  What a price would have proven, such as how many are in a case, is not known there: more items wait for an answer than on the owner's screen.
- **The owner's words on a list are never shown** to them. A list named by a figure of money, not one named by days,
  is for those who see both, and a number typed into a formula is held back unless its unit says it is not money.
- **A list that is hidden and one that is not there read the same**, so nobody learns which lists the owner keeps.

The proof is a twin (`lib/access_lists.test.mjs`): the same invented business with every hidden figure changed. Each
recipe, measure, reading and table, 700 tools made up at random [sourced: lib/access_lists.test.mjs] [count], staff's Today and every screen of the map must read the
same on both, to the letter. One thing is let through: where invoices carry no quantity, how wide an item's
next-4-weeks range is rests on every item together [sourced: lib/trend.js] [count], so a dollar series can move it by a unit. Prices are
changed in size, never in sign: whether a line is a credit or free decides what counts as an order, for everyone.

## How a figure is held back

- **On the server, before a screen is drawn.** `veil` (`lib/access.js`) wraps the map and empties what the person may not
  see, so it never reaches their browser. Screens say "Hidden for your role", never that there is no value.
- **A search that finds nothing** says "Nothing you can see here matches" to anyone who isn't shown all of it, and that some
  lists are hidden for their role, or kept in software that isn't open to them (`unseenIn`, `lib/ontology_search.js`). The words
  never turn on whether the name is there, on which list, or how many.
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
  it: a packing list for the warehouse, a quote for sales.
- **A download is made from the same map** (`docs/build/OUT.md`), so nothing hidden on a person's screen is in their
  file. The weekly report is for a full seat. Each download is logged with what it was.
- **Writing a quote** (`lib/quote.js`) is for a role that may log one and sees prices. It is filled from that person's
  own map, so someone who may not see costs is not told that a price is below one.
- **Taking a file back out** (`lib/files_sent.js` `mayTakeOut`): the owner any file, a manager who sees costs and prices only what they sent
  themselves, whichever way it would go, saying invoices a newer file left out are voided too. The press isn't drawn for anyone else, and the server refuses it.
- **What the owner's software stands on is the owner's to take away** (`lib/stands_on.js`, asked on every change). A list of the business's own that the owner
  sent as a file, or that any of the owner's software reads, is only the owner's to take off the map, and so is giving it or one of its properties another name,
  another type or a shorter list to choose from, and taking one of its lines out where no hand entered it. A manager goes on adding to it and filling it in.
  Before the owner does any of it, the question names the software that stands on it.
- **Paperwork for a whole list** (`lib/paperwork.js`): purchase orders are made by the owner or a manager, and only they
  see this week's orders on Today (`lib/buying.js`). A manager who may
  not see costs makes them with no price on the page. The rest go to anyone who may see every figure on the page: statements for who sees prices, job sheets and
  packing lists for the warehouse. Pages made before open under the same rule, so nobody reaches one through its address.
- **A business's own kinds** (`setup.kinds`, `lib/ontology.js`) are read by their words: a property whose name, unit or
  meaning speaks of money is held back from anyone who does not see both, and so is a number nobody gave a unit. Give a
  number its unit ("hours") and it is open. A heading that says it counts things ("Qty", "How many", "Pieces left") is open
  without one, since the shop has to see how many to make; one that could stand over prices ("Qty 100", "Pcs") is not
  (`countsThings`). Read from a file, a plain "Pcs" or "Count" of whole numbers with nothing beside it priced by the piece or the box is given the unit `count`, and so is a
  column of years. Any other number with no unit is asked about once on its list, the owner's to answer: not money, or dollars (`lib/counts_said.js`); Settings names the lists
  that still have some. So is one that counts the shelf ("On hand", "In stock", "Reorder at"), and beside it "Min", "Max", "Par" or
  "On order", which alone could be the least they sell it for. "Value on hand" and "Total in stock" stay held back.
  What a paper is called ("Quote #", "Invoice no") is no figure, so a list named by it opens. The amounts on a list of quotes sent to customers
  need only prices, as a quote logged here does, unless the list speaks of a cost, a margin, a supplier or buying. The owner's software and their LLM go by the same rule. A kind named or titled by a figure is held back whole.
  Only the owner, or a manager who sees both, sets one up, changes one or takes one off the map (`lib/own_kind.js`), a manager
  only what the owner's files and software don't stand on, and the form says which numbers others won't see.
- **Who changed a line** (`lib/line_changes.js`). A manager may change what a line of the business's own lists says, one the
  owner sent included: that is their daily work. Each change is kept in `setup.line_changes` (the last 300) with who, from
  what, to what and when. The owner alone reads it, on the line ("What was changed here") and on the list ("Changed by your
  team"), and puts it back in one press, through the same checks as any edit, and only while the line still says it. A file changes lines too: each
  box it said otherwise on a line that was there, one that stood empty included, is kept the same way with the file's name (the last 1,000, apart from what was typed), and is
  also read under that file on "What came in", there by a manager as well, without the press. Taken back out, the file takes them with it.
- **Taking out what was logged** (`lib/lines_out.js`): a job, a quote, an agreed price, a material, what a customer said or a wrong bill, entered by mistake. Whoever may
  log one may take one out, whoever logged it, since the office tidies up its own and the owner's alike. It waits whole in `setup.taken_out`, a quote with its lines. The
  owner reads who took it out, for a week on the map and always on the page of its kind, and puts it back; anybody else puts back only what they took out themselves. Its number is
  never given to another.
- **A trend follows what it counts** (`lib/trend.js`): a customer's is a price, a supplier's a cost, an item's open to
  everyone in units and a price where it is counted in dollars. It is read on the whole map, then shown or left out.
- **A line worth a look follows its file** (`lib/odd.js`): a customer's is made of prices, a supplier's of costs. It is
  read on the map as that person sees it, so with the dollars held back there is nothing to say.
- **Rules are set by the owner and full managers** (`docs/build/RULE_BOOK.md`), nobody else. A rule can give or tell only
  someone whose role opens what it reads, checked when it is set and again on every run. What it told them is drawn on
  their own map, so a role changed since shows them nothing it hides.
- **Where work waits keeps its days and loses its dollars** (`lib/flow.js`): how long something has waited is open to
  everyone, what it comes to is a price, and the list then no longer comes by who owes the most.
- **A board or a calendar follows the actions behind it** (`lib/move.js`): a card moves only for a role that may take the
  action the move is, checked again when it is sent. The warehouse finishes a job and sales marks a quote; neither moves the
  other's, and the board says who can. A card leaves out what is held back, and so does what a column adds up to.
- **Asks are refused unless listed** (`mayAsk`), and actions unless the role is named (`WHO`, `lib/ontology.js`).
- **No way round through the database.** People an owner adds are kept in `business_people`, not `client_users`: older
  tables let a `client_users` seat read its rows straight from the database.

What it does not do: read words. A price typed into a quote's description or an item's name shows as typed.

## Who saw what

Every answer that shows the business writes one line to `access_log` before it goes out: who, their role, when, what they
opened, and what was hidden. What somebody changed is kept in words, "took Annual sling inspections off the map", and read with their name before it. The owner reads the newest lines in Settings, everyone's but their own. If a line cannot be written, a person the owner
added is not shown the screen; the owner always is. The server can add lines and read them, never change or clear them.
What the owner's own AI reads through Hermes is logged apart (`mcp_log`), by tool name.

## State

| Piece | State |
|---|---|
| Roles, hidden costs and prices on the map, the log, Your people | Built: `lib/access.js`, `lib/people.js`. On `main` since 2026-12-22 (#323) |
| `supabase/migrations/20261221000002_people_and_access.sql` | Applied to production on 2026-12-21 with Hagen's yes |
| Two people changing something in the same moment | Built: a save goes through only on the copy it was worked out from, and is worked out again when another got there first (`carefulStore` in `lib/agent_store.js`). The owner's own AI saves no list since 2026-12-22: what it builds waits for their yes, and the yes goes through the same save (`docs/build/TOGETHER.md`). The function it used, `supabase/migrations/20261222000004_mcp_own_swap.sql`, was applied to production on 2026-12-22 with Hagen's yes |
| Building a tool, copying one, and the groups in Hubris | The owner, and a manager who sees costs and prices: `shapeAnswer` and `groupAnswer` refuse anyone else, before and after the screen is drawn. A list with an "or" is hidden from a role that may not see any one thing it reads (`cutTool`) |
| Staff's own Today, and the owner's lists as each role may see them | Built: `lib/staff_today.js`, `lib/today_screen.js`, `lib/access_lists.js`; held by `lib/staff_fit.test.mjs`. Each list opened is logged by its name |

`lib/access.test.mjs` opens every screen of an invented business as each role and looks for any figure it may not see.

## Next action

Watch what the first client's staff open and ask for, then say with Hagen what each role starts with.
