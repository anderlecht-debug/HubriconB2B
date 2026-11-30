# No file: Hubricon fits into what the owner already does

Hagen, 30 Nov 2026: "A lot of the people I'm calling are old and have NO idea how to import a CSV,
that cannot be the way they interact with the business... It has to be a click of a button and as
easy as possible even for a Gen X person." (Hagen, message to Claude Code, 30 Nov 2026). Then: "I don't have money so we can't use plaid yet.
Instead think in first principles and build ourselves into their workflows." (Hagen, message to
Claude Code, 30 Nov 2026)

## The irreducible truths

1. A call needs two numbers: the one before the move (to make the call) and the one after (to
   grade it). Nothing else is required of the owner.
2. Those numbers already reach him every month without his doing anything: the bank statement
   (paper in the mail, or a PDF), the supply house's bills, and the tickets or invoices he writes
   for his own jobs.
3. Every owner can do four things without help: talk on the phone, text, take a photo, and
   forward an email.
4. Turning a photo into lines is reading. Claude Code reads photos and PDFs today, under the
   subscription Hagen already pays for [inference: no per-page charge at this volume]. Hagen
   already checks every call before it is sent.
5. A copied statement can be proven complete without trusting the reader. The statement prints
   its opening and closing balances, and the lines must move one to the other to the cent
   (`lib/photo_statement.js`).

So the owner never exports a file. The paper he already gets goes where he already sends
things: to Hagen, by text or email.

## The owner's whole part

| When | He does | Hubricon does |
|---|---|---|
| On the cold call | Answers five questions about his prices (the five prices /start takes) | Hagen types them into /start while they talk, and reads his numbers back to him |
| After the call | Texts Hagen a photo of last month's bank statement, every page | Copies it out, ties it to the balances, sends it on his upload link (`.claude/skills/statement-photo`) |
| Each call | Reads one email, makes the move or says no | Seals the call before it is sent (`hubricon call`) |
| Each month | Texts a photo of the new statement when it arrives | Grades the call on it, the same way |

He never logs in. He never sees a CSV. The Record and /verify are there for anyone who wants to
check, but he never has to.

## Words for the call

These are drafts. Hagen says them in his own words.

- You don't need a computer for this. When your bank statement comes, take a picture of each page
  and text it to me. That's the whole job.
- What do you charge for a tune-up? A service call? A capacitor? A new system, installed?
  How many of each a month? (Hagen types the answers into /start as they come.)
- After he pays: Text me last month's statement tonight. Every page. I'll read it myself.

The text Hagen sends after the call, from his own phone:

> Hagen at Hubricon. Text me a photo of each page of last month's business bank statement.
> I'll read it myself and send your first call by email.

## What it costs

$0 in new tools [inference: every piece below is already paid for or free]. The photos go to Hagen's phone and mailbox, which he already has. The copying
runs in Claude Code. The upload link, the server's check, the Record and the email that carries
each call are all built and live.

What it costs Hagen is time [inference]: one statement read and tied per client a month, plus the
first one. At one new client a day that is a few statements a day. When money comes in, the next
pipes, in order of how much of the owner's work they remove, are:

1. **Copy us on your invoices.** Most invoicing software can send a copy of every invoice to one
   more address [unverified: check the setting on the client's own screen before saying so]. That
   feeds the price calls with nothing for him to do.
2. **A bank connection** (Plaid or similar), which ends the monthly photo too. It costs money for
   each connected bank, so it waits.
3. **An inbox that reads itself**: an address per client, with the same tie-out run on arrival.

## What is not built yet

- Invoices from photos. A paper ticket has no balance to tie to, so invoices still come as typed
  prices or an invoicing export. A tie for them (line items to the printed total) is the next
  piece of `lib/photo_statement.js`.
- Anything that sends a text. Hagen texts from his own phone. A texting service costs money and
  needs carrier registration.

## Next action

Hagen: on Monday's calls, ask the owners who say yes to text a photo of last month's statement to
your phone, then save the photos to `brands/<code>/inbox/` and ask Claude Code to "read the
statement photo for <code>".
