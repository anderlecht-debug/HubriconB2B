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

## What a customer's document may carry

Each document says who reads it. One a customer reads may print only what `OUTSIDE` lists, and may only walk links
between the kinds listed there. An item is not on that list: through an item a path would reach its cost, its supplier
and everyone else who bought it. So a cost, a margin or a supplier cannot be put on a page that leaves the business,
whoever writes the spec. Two customers can share an invoice number, so when the page is filled, any line that is not
this customer's is left off and the owner is told how many. A new kind of thing stays inside until someone adds it to `OUTSIDE`.

## What the owner sees

- An order's page has "Print packing list", a quote's has "Print quote", and the map has "Print four-week report".
- The page as it will print, with the owner's business at the top. Hubricon's name is not on it.
- Beside it, never printed: what is missing (a line with no quantity), what was left off (a credit, another customer's line under the same number), and the lines of
  the owner's file it rests on.
- A packing list past 500 lines is refused, so none is cut short in silence [count] [sourced: lib/document.js MAX_DOC_LINES].
- The PDF is made by the browser's own print window, so no service sees the document and there is nothing to pay for.
- Hubris sends it to no one.

## Not built yet

- **A quote with several lines.** The map's quote holds one item and one total. It waits on a quote line as a kind of
  thing, then a form that fills each price from the price agreed, or the last one paid.
- **A document from the owner's own words.** The builder (`lib/ai_build.js`) makes tools today, not documents.
- **The business's address and logo.** Neither is on file, so the top of the page carries the name alone.
- **A letter or a form of the owner's own**, filled in their own layout.

## Next action

- Build the quote with several lines, once the map has a quote line.
