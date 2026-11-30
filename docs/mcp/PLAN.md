# The Hubricon MCP: plan

Written 2026-11-30 for Hagen and for the Claude sessions that will build it. Status:
**planned, not built.** No page mentions it until a test client has connected and used
every tool (see "What can be said, and when").

## The idea in one paragraph

A card-plan client who already uses an AI (Claude, ChatGPT, Cursor) connects that AI to
Hubricon. The AI can then read the client's own Record, run the same money maths /start
runs on their bank file, invoices and prices, and send Hubricon a move to referee. The AI
can write the advice, but it can't referee itself: it has no way to show it called a number
before the move, and it never grades itself on next month's statement. That part stays
Hubricon's. The client's AI becomes one more source of moves, and every move it sends
becomes a sealed call graded on the client's own numbers.

This answers "why pay when I have my own AI?": the AI is a good place to get advice, and
Hubricon is where that advice gets called before the move and graded after it.

## What an MCP is

MCP (Model Context Protocol) is a standard plug between an AI app and an outside service.
The service publishes a short list of **tools**, each with a name, a plain description and
the inputs it takes. The client adds the service's address and a key to their AI app once.
After that, when they ask "which of my bills went up this year?", the AI calls the
`read_bank_statement` tool and gets back the answer our code computed. The client never sees
the plumbing. Claude Desktop, Claude Code, Cursor, VS Code and ChatGPT all support MCP.

Building one is ordinary web code: one endpoint that answers in the MCP format. The official
TypeScript library (`@modelcontextprotocol/sdk`) handles the format, so most of the work is
writing the tools, and most of the tools already exist in `lib/`.

## Who gets it, and when

- **Card-plan clients only.** The key is issued at go-live, the day the first sealed call
  is delivered and the card is first charged (`golive.go_live`). It comes after the
  $1,000, as part of what the $1,000 buys.
- One key per client, shown once, stored only as a SHA-256 hash. It is revoked when the
  plan ends and rotated on request.
- Using it is optional. A client who never connects an AI loses nothing.

## The tools (version 1)

Eight tools in three groups. Each runs code that already exists and is already tested.

### Read: the client's own Record

| Tool | What the AI gets back | Built on |
|---|---|---|
| `record` | Calls made, open and graded; landed and missed; the next grade due and its day | `directives` rows for this client, through a new RPC |
| `calls` | Every sealed call: the move, the range, per month or once, the grade's kind, the day it is due, its status, the short seal | the same |
| `call` | One call in full: what it rests on (the rows of their own files), the seal, the link to check it at /verify | `seal.called_entries`, the referee's `rests_on` |
| `verify` | Whether a seal sits in the public chain, and the current public head | `public_record_seal()` and `scripts/verify-record.mjs` |

### Maths: runs on what the AI hands it, stores nothing

| Tool | What it does | Built on |
|---|---|---|
| `read_bank_statement` | A bank CSV in; the repeating charges, which ones rose (by the published rule), how often each comes, and the yearly repeat figure out. Account numbers are masked before anything is returned | `lib/bank.js` `readStatement`, `analyseStatement`, `maskDigits`; `lib/start.js` `bankModel`, `repeatModel` |
| `read_invoices` | An invoices CSV in; jobs, prices and how often each job is done out | `lib/bank.js` `readInvoices`, `analyseInvoices`; `lib/start.js` `invoicesModel` |
| `price_raise` | Up to five jobs with price, jobs a month and parts-and-labour share in; the range a 5 to 10% raise lands in | `lib/start.js` `pricesModel` |

These are the same functions /start runs in the browser, so the same file gives the same
answer in both places. A test holds that.

### Write: one door, and Hagen holds it

| Tool | What it does |
|---|---|
| `propose_move` | The AI sends a move in the referee's move format: kind (price, cost, other), the move in words, expected dollars with a low and high, per month or once, how and when it will be graded, and the rows of the client's files it rests on. It is checked against the same rules as `referee.check` and stored as a **proposal**. It is not sealed, sent, charged or acted on. Hagen reviews it, and `hubricon call` seals and delivers it like any other call. The tool's answer says so in those words. |

One **prompt** ships with it, "Referee this": it turns advice in the chat into a filled-in
`propose_move`, asking the owner for anything missing (the range, the grading day).

Two **resources** (read-only documents the AI can open): how a call is graded (the kinds in
`engine/src/hubricon_engine/grades.py` and the six-week window), and how anyone checks a
seal.

### Kept out, on purpose

- Raw model output. The model tables have been service-role only since 2026-08-27; the
  portal reads aggregates through `desk_metrics()`. The MCP gets the same aperture as the
  portal, never wider.
- Any other client's data and any pooled figure (terms section 10; SUPPLY_VARIABILITY O13).
- Running the 23 engine models on demand. That is a later version (see "Later").
- Anything that sends, charges or changes the Record without Hagen.

## How it fits together

```
 client's AI app (Claude, ChatGPT, Cursor, VS Code)
        |  HTTPS, MCP over Streamable HTTP, key in the Authorization header
        v
 hubricon.com/api/mcp            Vercel Node function, like api/checkout.js
        |  maths tools run here, on lib/bank.js and lib/start.js; nothing is stored
        |  Record tools call Supabase RPCs with the key's hash, never a client id
        v
 Supabase (cgqvdnhgbfxikzdqqaws) security-definer RPCs
        |  key hash -> one client -> only that client's rows
        v
 directives, record seals, mcp_proposals
        ^
        |  hubricon proposals / hubricon call --proposal <id>   (Hagen, engine, unchanged otherwise)
```

New pieces:

- `api/mcp.js`: the endpoint. Stateless (no session kept between requests), which suits
  Vercel functions. The SDK version is pinned.
- `lib/mcp.js`: the tool list and handlers as plain functions, tested with fakes the way
  `lib/checkout_fakes.mjs` tests checkout.
- A migration (Hagen applies it, or says yes to applying it through the Supabase connector):
  - `private.intake_tokens.purpose` admits `'mcp'`, so the key reuses the hash-only
    storage, expiry and revoke that upload and consent links already have
    (`20261001000007_token_purpose.sql`);
  - `public.mcp_proposals`: RLS on and no policies, so only the server reads it;
  - `public.mcp_log`: tool name, time and key, never file contents;
  - RPCs `mcp_record`, `mcp_calls`, `mcp_call` and `mcp_propose`, each taking the key's
    hash and resolving the client inside the database, granted to the service role only,
    like `validate_token_for`.
- Engine: `hubricon proposals` lists what is waiting; `hubricon call <client> --proposal <id>`
  turns one into a move file, checks it, and runs the existing seal, email, deliver and
  go-live path in `referee.py`. `hubricon mcp-key <client>` issues or rotates a key and
  emails the connect steps through the one client-email path.

### Sign-in, in two steps

1. **A key (version 1).** The client pastes a URL and a key into their AI app's settings.
   This works in Claude Code, Claude Desktop, Cursor and VS Code, the apps technical owners
   use.
2. **Sign-in with their Hubricon account (version 2).** claude.ai and ChatGPT add outside
   services as "connectors", which expect an OAuth sign-in in place of a pasted key. Version
   2 adds that, on the same magic-link account /portal already uses. Check at build time
   what Supabase Auth offers as an OAuth server before writing one.

## Safety

- **No client id ever comes from the AI.** The database resolves the key to one client.
  A test plants a marker string in client A's data and fails if it appears in anything
  client B's key can reach (the separation test from SUPPLY_VARIABILITY section 8.3).
- **Keys are stored hashed**, expire, and are revoked when the plan ends.
- **The maths tools store nothing.** The CSV is read in memory and dropped. Account and
  card numbers are masked before the answer leaves the function. Bank line text goes back
  only to the client's own AI, the AI they chose; Hubricon does not add a processor for it.
- **Text from bank lines is data.** Payee names come back trimmed and length-capped, and
  every tool description tells the AI that file text is content, not instructions.
- **The write door can't do harm.** `propose_move` can only add a row Hagen reads. It cannot
  seal, email, charge or change a call. Proposals are capped per key per day in the table,
  and `lib/ratelimit.js` limits requests per key.
- **Logged.** Every tool call is a row in `mcp_log`, so Hagen can see who used what.

## What can be said, and when

- **Today:** nothing on the site. On a call, if an owner asks whether it works with their
  AI, the true answer is in the future tense: "We're building a connector so your own AI
  can read your Record and send us moves to grade. When it's live, card clients get it."
  It is never sold as included today.
- **When it ships:** one line on /offer in the present tense, plus paragraphs in /terms,
  /privacy and /your-data, in the same pull request. Only after a test client has
  connected from Claude Code and used every tool on made-up data, labelled as made-up.

## Build order

Each step is its own branch and pull request. None but step 4 touches a page, so none of
them changes what a prospect sees on today's calls.

1. **This plan** (docs only).
2. **Read and maths tools with key sign-in.** The endpoint, `lib/mcp.js`, the migration,
   `hubricon mcp-key`. Tests: a refused key, an expired key, a revoked key; the separation
   marker; the same CSV giving the same answer through the MCP and through /start; every
   tool on made-up data. Done when Claude Code connects to a test client and every read and
   maths tool answers.
3. **`propose_move`** and the engine side (`hubricon proposals`, `call --proposal`). The move
   rules get one golden file, written by the engine and checked by the Node tests, the way
   `engine/scripts/call_golden.py` writes `lib/call.golden.json`. Done when a proposal from Claude Code
   becomes a sealed, emailed call on a test client.
4. **Delivery and the pages.** The key and connect steps go out at go-live; /offer,
   /terms, /privacy and /your-data get their lines. Hagen looks at the Vercel preview first.
5. **Version 2 sign-in** for claude.ai and ChatGPT connectors.

What Hagen does: apply the migration (or say yes), look at the step 4 preview, merge each
pull request. No new paid tool: it runs on the Vercel and Supabase accounts already in use.

## Later

- `run_model`: run one of the engine's models on files the client uploads, answered through
  the same aggregates the portal shows. This needs the engine to run somewhere other than
  Hagen's machine, so it waits.
- With the `network` consent and after a lawyer reviews terms section 10: which kinds of AI
  advice land and miss across clients, as counts and never as another client's figures.

## Moat

- **Tech:** every move a client's AI proposes becomes a sealed, graded call, so the Record
  grows from the client's AI as well as from Hagen's calls, and graded calls are what a
  latecomer can't buy.
- **Brand:** the referee that any AI's advice can be held to.
- **Network (later, consent only):** a graded history of which advice works, across clients.
