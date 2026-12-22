# Documents out

What leaves Hubris on paper: a quote, a packing list, a report, each filled from the map (`docs/build/ONTOLOGY.md`)
for the owner to print, or save as a PDF and send themselves. It is the "Documents out" section of the build catalog
(Hagen, 2026-12-21): "make it easy for client onboarding and the foundation of their business." (Hagen, 2026-12-21)

A tool (`lib/tool.js`) is a screen the owner works from. A document is a page. Both are data and never code, both are
checked against the map, so a document made for one business is made of the parts every business has.

## The parts (`lib/document.js`)

| Block | What it prints |
|---|---|
| `facts` | The thing's own properties: who it is for, the day |
| `lines` | A table of what a path of links reaches (an order's lines). `must` marks a column whose gaps are said; `goods` leaves credits off |
| `total` | One figure of the thing's own, to the cent |
| `blank` | What no file carries (a delivery address, how long a price holds). The owner types it on the page. It prints and is not kept |
| `list` | A tool's figures and tables, for the owner's own reports |

`checkDocument` refuses what the map does not have. `fillDocument` fills it for one thing, or for the whole business.
`lib/document_page.js` draws it. `DOCUMENTS` holds the ones built so far, and is where a builder adds one.

A built list prints on the same page, with every row (`docs/build/OUT.md`).

## What a customer's document may carry

Each document says who reads it. One a customer reads may print only what `OUTSIDE` lists, and may only walk links
between the kinds listed there. An item is not on that list: through an item a path would reach its cost, its supplier
and everyone else who bought it. So a cost, a margin or a supplier cannot be put on a page that leaves the business,
whoever writes the spec. Two customers can share an invoice number, so when the page is filled, any line that is not
this customer's is left off and the owner is told how many. A new kind of thing stays inside until someone adds it to `OUTSIDE`.

## Writing a quote (`lib/quote.js`)

A customer's page has "Write a quote": the owner says what and how many, a line for each, and leaves the prices empty.

- Hubris fills each price from the one agreed with that customer for that day, or the last one they paid, and says which
  under the line. The owner's own price stands, with what they pay said beside it.
- A price this customer never paid is never guessed. The box waits, with the owner's last price to anyone beside it.
- "Last paid" is a sale: never a credit, a return or a free sample. Where the file's unit price does not make the line's
  own amount (per hundred, a discount), the amount over the count is used and the line says so. A price with a part of a
  cent is read as the file wrote it (`unitExact`, lib/importer.js).
- An agreed price keeps its item's code, so it stays with that item when an invoice renames it.
- A price Hubris filled for one item or day is never kept for another. Change either and it is looked up again. The
  owner's own price stands, after a second look when it moves to another item.
- Where two of the owner's items share a name, Hubris asks for the code and picks neither.
- An item prints as this customer's own invoices call it, since its latest name can be another customer's wording. One
  they never bought has a note to check the name. A line that prints with a code, or was typed as one, is shown as it
  will print before it is kept.
- A price below the owner's last cost is said under its line. A bill's cost is kept to the cent, so a price inside that
  rounding is not called below it. None of these notes print.
- A day more than a year from today is asked about, never kept.
- Work that is no item of theirs ("cut to length") prints as they wrote it, at the price they set.
- "Keep and print" keeps a quote only once each price has been on the owner's screen. It then opens as the page to print,
  and its lines stay on the map (`quote_line`), logged as `write_quote`.
- A role that logs quotes and sees prices can write one (`docs/build/ACCESS.md`). Without costs, they are not told a
  price is below one.
- Two quotes, or a quote and an action, kept at the same moment are both kept, each quote with its own number.
- A quote holds 40 lines at most [count] [sourced: lib/quote.js MAX_QUOTE_LINES]. All of a business's quotes together
  hold 5,000 lines [count] [sourced: lib/ontology.js maxEntered]. Past either, it is refused whole and nothing is cut.

## What the owner sees

- An order's page has "Print packing list", a quote's has "Print quote", and the map has "Print four-week report".
- The page as it will print, with the owner's business at the top. Hubricon's name is not on it.
- Beside it, never printed: what is missing (a line with no quantity), what was left off (a credit, another customer's line under the same number), and the lines of
  the owner's file it rests on.
- A packing list past 500 lines is refused, so none is cut short in silence [count] [sourced: lib/document.js MAX_DOC_LINES].
- The PDF is made by the browser's own print window, so no service sees the document and there is nothing to pay for.
- Hubris sends it to no one.

## Not built yet

- **Changing a quote once it is kept.** Today the owner writes it again.
- **A document from the owner's own words.** The builder (`lib/ai_build.js`) makes tools today, not documents.
- **The business's address and logo.** Neither is on file, so the top of the page carries the name alone.
- **A letter or a form of the owner's own**, filled in their own layout.

## Next action

- Let the owner change a quote once it is kept.
