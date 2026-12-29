# Master prompt: take over in VS Code

Hagen, 2026-12-22: "make me a master prompt markdown file for VS Code to take over ... tell VS Code to take a screenshot
of every page on the software, including my side of the software, client side of the software, and employee side of the
software. Once it does that, I want it to compare those screenshots to Palantir. And then make design decisions off of
that." (Hagen, 2026)

**To use it:** open the repository in VS Code, start Claude Code, and say:

> Read docs/build/VSCODE.md and do what it says, from the top.

Everything below is written to Claude Code.

---

## 1. What you are taking over

You are working on Hubricon, software for manufacturers, wholesalers and makers. You have no memory of earlier work, and
do not need it: the repository says what is true now. Read these first, in this order:

1. `CLAUDE.md`, then `docs/foundation/RULES.md`, `COMPANY.md`, `PROBLEMS.md`, `CUSTOMER.md` and `OFFER.md`.
2. `BRAND.md`, v15 and v10 above all: they are how the signed-in product looks, in Hagen's words.
3. `.claude/skills/verify-hubricon/SKILL.md`: how to drive the real product in a browser.
4. `docs/build/NEXT.md`: the order things get built in.

Your job, in this order:

1. Get it running (section 2).
2. Take a picture of every screen on all three sides (section 3).
3. Set each picture beside Palantir's own screens (section 4).
4. Decide what changes, make the changes, and show them (section 5).
5. Then the leftovers (section 6).

**Lines you do not cross without Hagen's own yes:** merging to `main` (it deploys production), changing the production
database, spending money, sending anything to anyone, changing an account's settings, or changing the wording of
`privacy.html`, `terms.html` or `your-data.html`. The repository is public: no key, private link, customer data or
internal price goes into a file, a commit or a pull request.

## 2. Get it running

```
git checkout main && git pull
npm ci
npm run hooks
npm run verify -- doctor
```

If the doctor says a piece is missing, do what it says. If it cannot find Playwright: `npm install --no-save playwright-core`.
It uses the Chrome, Edge or Chromium already on the computer.

Everything runs on invented companies. Nothing here reaches production, sends an email or takes a payment.

| Side | Start it | Get in as |
|---|---|---|
| The client (an owner) | `node scripts/trial/serve.mjs` | Open the address it prints. You are signed in as the owner, Marcus of Ashgrove Industrial Supply |
| The client's employees | the same server | Add `/as/sales`, `/as/office`, `/as/warehouse` or `/as/manager` to that address |
| A new client's first day | `node scripts/trial/serve.mjs --new --port 4174` | Open the address. Its files to drop in are at `/files/invoices.csv`, `/files/bills.csv` and `/files/statement.csv` |
| Signed out | the first server | `/signed-out`. The sign-in code is printed in the terminal, never mailed |
| Hagen's side | `node scripts/trial/teams.mjs` | Open the `/admin` address it prints |
| Hubricon's own callers, leads and closers | the same server | Make a team in Hagen's Team room. Each person's private link is beside their name |

Fuller screens on the client's side: add `--gaps` (lists the owner asked for), `--drafts`, `--proposals`, `--slips` or
`--papers`, and `corvale` for a second company, which makes things.

`teams.mjs` needs Postgres installed on this computer (it starts its own private copy and never touches one you have
running). Without it, `node scripts/admin-still.mjs` draws Hagen's rooms and the calling screen with no database.

## 3. Take a picture of every screen

Put them in `.cache/screens/before/<side>/<screen>-<width>.png`, which git ignores. Every screen at desktop width
(`1440px`), whole page; the public site, booking and the join page at phone width (`390px`) too. Wait for the page to settle before each one. Write one small script that opens each screen
and saves it, so the same pictures can be taken again after the changes.

**The quick start:** `npm run verify -- app` and `npm run verify -- admin` already walk most screens and leave their
pictures in `.cache/verify/<run>/`. `scripts/verify/journeys.mjs` shows how each screen is reached. Use them to find the
way, then make sure nothing in this list is missing:

**Client side, as the owner**
- [ ] Sign-in, the code, and a wrong code
- [ ] A new client's first day, before and after files are dropped in, and the introduction
- [ ] Today: a normal day, an empty day, and with things waiting for a yes
- [ ] Saying a gap, and the list it builds
- [ ] Built: the shelf, a list open, a row open, filters on, filling in many rows, giving rows to people
- [ ] A jobs board, its calendar, a page of several tools, rules, and the month's close
- [ ] Your business: the map, a kind's page, a customer, an item, a supplier, an order, a kind of their own
- [ ] Search with results, and with none
- [ ] Papers: a bill that adds up, one that does not, and two side by side
- [ ] A quote and a purchase order, on the screen and as printed
- [ ] Settings: files, people, what is remembered, the plan, signing out
- [ ] What a person sees when something fails, is loading, or has nothing in it

**Employee side:** Today, a list, a customer and the menu for each of sales, office, warehouse and manager. Check too that
a figure hidden from a role is on none of its pictures.

**Hagen's side:** Today, Team, Calls, Demos, Clients, Money, Argo and Activity; a client opened ("Viewing as"); the
practice call; the calling screen at rest, on a call, with an objection open and with a time being booked; a lead's
screen; a closer's screen; and the demo with its presenter window (`npm run verify -- demo`).

**The public pages** are not the software. Take one picture of each so the two can be seen together, and change nothing
there in this round.

Then open every picture and look at it. Make a list of what exists that this file missed, and picture that too.

## 4. Compare them with Palantir

Use Palantir's own public pages, and look at the pictures on them, not only the words:

| Ours | Theirs |
|---|---|
| Your business, a kind's page | palantir.com/docs/foundry/object-explorer/overview |
| A customer's, item's or order's page | palantir.com/docs/foundry/object-views/overview |
| Built lists, filters, row actions | palantir.com/docs/foundry/workshop/overview and /workshop/widgets-object-table |
| The map | palantir.com/docs/foundry/ontology/overview |
| Figures and charts | palantir.com/docs/foundry/quiver/overview |
| Argo | palantir.com/docs/apollo/core/how-apollo-works |
| The whole feel | palantir.com/platforms/foundry |
| Buttons, tables, tags, menus | Blueprint, Palantir's open-source parts: github.com/palantir/blueprint and blueprintjs.com/docs |

Save the pictures you compare against in `.cache/screens/palantir/`. They are theirs: never commit one, and never use
one, their marks or their words in our product. No page a customer can see names Palantir.

For each of our screens, write one row in `.cache/screens/COMPARE.md`: the screen, the picture of theirs beside it, and
what differs, under these headings only:

- **Room:** how many rows of real work show before scrolling, and how much is empty space or frame.
- **Order:** what the eye lands on first, and whether that is what the person came for.
- **Type and colour:** number of sizes, weights and colours; colour used for anything other than state, kind or a link.
- **Parts:** the same job done by two different-looking parts; cards inside cards; rounded or shadowed boxes.
- **Actions:** where the main action sits, and how many presses the job takes.
- **Words:** any label a shop owner would have to think about.
- **Phone:** anything cut off, too small to tap, or scrolling sideways.

Say what you saw in the picture. If you could not find a picture of theirs for a screen, write that and judge the screen
by `BRAND.md` instead.

## 5. Decide, change, show

Hagen, of the software: "Take away the Claude-looking features and add the Palantir-looking ones. There needs to be a
crisp B2B software. That is not rocket science to use for the manufacturing entrepreneurs and their teams." (Hagen, 2026)

Both halves count. Where looking like Palantir makes a screen harder for a shop owner, the shop owner wins.

1. **Rank what you found** by how many screens it touches and how often a person meets it. Fix the shared part before the
   single page: most of the look lives in `/assets/hubricon.css` and `assets/owner.css`, `lib/icons.js`, and for Hagen's
   side `assets/admin.css` and `assets/team.css`.
2. **Make the decisions yourself**, and write each as one line: what changes, on which screens, and what in the pictures
   made you decide it. Ask Hagen only where a choice would change what the product does or undo something in his words in
   `BRAND.md`.
3. **One design system.** No private palette on a page, no new colour outside the `--ws-*` tokens, and no second version
   of a part that exists. All three sides should look like one product.
4. **Work in small pull requests,** one shared part or one room each, on a branch. Add what was decided to `BRAND.md` as
   the next version, with Hagen's words and the date.
5. **Take the same pictures again** into `.cache/screens/after/`, look at every one, and put before and after of the
   changed screens in the pull request's words or show them to Hagen directly.
6. **Prove nothing broke:** `npm run t` while you work; `npm test`, `npm run verify -- app` and `npm run verify -- admin`
   before each pull request. If the product changed on purpose, change the check to the new truth. Never loosen one.
7. Give Hagen the Vercel preview link and wait for the merge.

Things already decided. Do not bring them back: numbered steps, a card inside a card, letters in tiles, big headline type
on a working screen, bold underlined names, the black band, coloured blocks in the top bar, em dashes.

## 6. What is left after the design work

**What went live on 2026-12-22:** the short introduction for a new client, papers read and checked, search across the
business, own kinds filled from a sheet, a jobs board and calendar, work given to people, rules, pages of several tools,
the month's close, downloads and prints of anything built, a phone version of every screen, and answers to questions
typed in plain words. `docs/history/DECISIONS.md` says why each is the way it is.

**Known gaps in what is live.** Look at each while you have the screens open; the ones marked "look" belong to the design
work above.

- Look: a list opened at small-laptop width still scrolls sideways when a row is open.
- Look: on a phone, with rows given out, the form for ticked rows stands above the list.
- Look: "Your plan" in Settings has no icon, and says to write to us without giving an address.
- Look: some descriptions of a kind's fields read like a database (`lib/model.js`).
- Look: after a search, the keyboard starts again at the top of the page, and reloading a page lands at its top.
- Look: a late customer's invoices show twice on their page.
- None of it has been tried on a real iPhone or Android phone, only on a phone-sized window.
- A stock count, a purchase order file and an unpaid invoices report cannot be taken back once dropped in.
- Sales with no invoice numbers go in only as every sale at once, on one press; anything less is not added (`lib/whole_set.js`).
- A supplier's cost loses parts of a cent, so a washer that costs under five cents shows rounded to a whole cent.
- One item written with two spellings of its code is two rows.
- "Usually every" and "Usual gap days" look at different numbers of past orders, so they can differ.
- Search turns away "since", "between", "orders over" an amount and "sales by week".
- `/start` does not ask which way round a date is.
- `docs/build/PROVING.md` still shows older figures for the late list. Run `node scripts/trial/gaps.mjs` and correct them.

**What to build next** is `docs/build/NEXT.md`, in its order. The first, third and fourth need nothing from Hagen: what to
order this week, getting paid, and quoting from a pasted email.

**The AI tests, which Hagen will run here.** They spend real credits, so start them only when Hagen says to, in this
session. The line on scoring the AI builder in `docs/build/HAGEN.md` has the commands in order, the spending limit
Hagen set for all of them together, and the check of the billing page that comes first. They run on free credits only. A
step that lands below its bar stays off. Never lower a bar.

**What waits for Hagen** (keys, database changes, wording to approve) is `docs/build/HAGEN.md`. Live connections stay off:
their database change is not applied and the privacy wording is not approved.

## Next action

- Start with section 2, then work down. When a round is finished, tell Hagen, in a few plain sentences: how many screens
  were pictured, the decisions you made and why, what changed, the preview link, and what needs a yes. Show the before and
  after pictures. Do not hand over a list of options.
