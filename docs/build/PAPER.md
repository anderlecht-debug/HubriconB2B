# Reading paper, PDFs and email (Poneglyph)

Section 3 of Poneglyph (`docs/build/SYSTEMS.md`). A supplier's bill, a purchase order, a packing slip or an invoice
arrives as a page and becomes rows on the owner's map (`docs/build/ONTOLOGY.md`), beside the rows of their exports. The
idea, a model that copies a document and rules that check the copy, is common in document software. The code, the
prompt, the papers and the words are ours.

**The one rule: the AI copies, our code checks.** Every value comes back as the text printed on the page. Our code
reads it, multiplies each line, adds the lines and charges, and sets the sum beside the printed total. A paper is used
only when it ties to the cent, when a checked paper for the same order proves it, or when the owner says yes to it.

## How it goes

| Step | What happens | Where |
|---|---|---|
| Sent | The owner chooses or drops PDFs, photos or saved emails (.eml) on Papers, opened from Your business. Photos are made smaller in the browser first. Photos chosen together are one paper's pages | `assets/owner-app.js`, `POST /api/owner { paper }` |
| Opened | The kind is told from the file's own first bytes. An email's attachments are read; with none, its words are | `lib/paper_read.js` setsOf, `lib/paper_email.js` |
| Copied | One call to the model for each file, inside the business's monthly limit (`data/ai.json`, `reader`). Its tokens are counted as component `reader` | `lib/paper_read.js` |
| Checked | Line arithmetic (by the each, the hundred or the thousand), subtotal, charges, total, dates, and codes that look like one of the owner's with a letter for a digit | `lib/paper.js` checkPaper |
| Copied again | Only when the first copy does not add up. The second is not told what was wrong, because a reader told how much is missing can find exactly that much. If both read the same, the owner is told the paper itself may be wrong | `lib/paper_read.js` copySet |
| Asked | What still does not add up waits under "Needs you", with what is wrong and a box for each figure. A fix is checked again. "Use it as it is" is the owner's word, and the log keeps what was wrong | `lib/owner_papers.js` |
| Matched | Papers that name the same purchase order are set side by side: billed over received, billed over ordered, not ordered, a price a dollar or more above the order's, short so far | `lib/paper.js` matchPapers |
| Used | The lines join the bills, purchase orders and invoices, so every list and tool reads them. A bill the export already carries is counted once. Each line names its paper and its line there | `lib/paper.js` withPapers, `lib/agent_store.js` |

Papers are kept in the owner's setup (`setup.papers`, up to the caps in `lib/paper.js` and `lib/owner_papers.js`), so
nothing needed a migration. The file itself is not kept. A page that is none of the four kinds is not kept at all.

It is switched on by the same setting as the builder, `HUBRIS_BUILDER=on` (`docs/build/HAGEN.md`). Until then the
Papers card does not show.

## What is measured, and what is not

`node scripts/trial/paper_bench.mjs` puts one misread into each invented bill, 400 of them [measured: paper_bench, 2026-12-21] [count]. It tests the check, and calls no model.

| Misread | Stopped |
|---|---|
| None (read right) | 0 of 400 asked about for nothing [measured] |
| A digit in an amount, a quantity, a price or the total | all [measured] |
| Two digits swapped, a line left out, a line read twice, amounts slipped a row, freight left off | all [measured] |
| A code one character off | 129 of 400 [measured]: only where it looks like a code the files already have |
| The wrong month in the date | 0 of 400 [measured] |

**A wrong date or a new code gets through.** Nothing printed on a paper proves either one, so both show on the Papers
screen, and a paper can be taken out.

**How well the model reads is not known yet.** No model has read a paper: there is no key in the build environment, and a run
spends Hagen's money. The scored test is ready (`scripts/trial/ai/reader.mjs`, on invented papers), and it must pass
before this is switched on. Those papers are clean set text and one email. No photo, scan or handwriting is among
them, so photos need their own test on real paper before anyone is told they work.

## Limits

- A PDF or a set of photos up to 3 MB, about 20 pages [inference: from the caps in `data/ai.json`] [count]. A password-locked PDF is refused.
- One paper read at its worst costs about $1.25 [inference: two reads at the input and output caps in `data/ai.json`]; a
  usual page a few cents [inference: about 3,000 tokens in and 1,000 out].
- A bill priced by the hundred is kept at its price each. If the owner's export counts the same item by the box, the
  two costs do not compare.
- A customer's order and the owner's own packing slips are kept on Papers and go no further: the map has no thing for
  an order not yet invoiced.
- Hubricon reads no mailbox. The owner sends each email as a file.
- A setup sitting (`lib/sitting.js`) cannot send papers. They open with the owner's own sign-in.

## Next action

| Step | What |
|---|---|
| Score it | Hagen's yes to one paid run of the reader's scored test, then switch it on |
| Real paper | Photos and scans of real bills, in the test, once a client or Hagen has some to give |
| Terms and policies | A paper that is words and not rows goes to Hubris's memory of the owner's documents |
