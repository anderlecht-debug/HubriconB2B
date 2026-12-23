# The builder: the owner's own Claude writes the software

Written 2026-12-23. The owner says what is missing. Their own Claude reads their business through our connector, writes the
software and tries it. It opens inside Hubricon on their data. Only a person in Hubricon can turn it on.

This is step 1: it runs on the trial server (`scripts/trial/serve.mjs`) and is off in production, because `api/owner.js` and
`api/mcp.js` pass no store for it. The page policies in `vercel.json` are not off: they apply to `/app` as soon as they ship.

## 1. A piece

Files, and nothing else: `manifest.json`, `index.html` (markup only), `style.css`, `app.js`, `checks.js`. At most 200,000
characters together. Each write makes a new version. A piece has a draft, a version that is on, or both.

## 2. The manifest

Checked strictly: an unknown field is refused with what to fix (`lib/built/manifest.js`).

| Field | Holds |
|---|---|
| `name`, `does` | Its name, and what it does in one line |
| `adds` | Kinds of thing it brings: `{ id, name, plural, means, key, properties, links }`. A property is `{ type, means, unit, choices, renamed }`; type is `text`, `number`, `date`, `time` or `yes/no`. Every number needs a unit: `$` for money |
| `reads` | `{ kind: [properties] }` from the owner's map. Each one has to be there. What it `adds` is read without being listed |
| `changes` | `[{ kind, may: ["add", "edit", "remove"], roles, only }]`. `only` limits an edit to those properties. The owner always may |
| `open_to` | Roles that may open it beside the owner: `manager`, `sales`, `office`, `warehouse` |
| `today` | `[{ kind, when, title, day }]`. A condition can be a total over what goes with the thing: `{ sum or count, kind, by, where, op, value }`. Checked and kept now; Today shows it from step 3 |
| `not` | What it doesn't do, in plain words |
| `checks` | The names of the checks in `checks.js` |

- A piece may change only kinds that pieces brought. Kinds read from the owner's files are never changed by one.
- A `time` is a day and a clock time, kept as `2026-06-05T14:30-05:00`: the wall where the business is, and its offset on that day
  (`lib/built/time.js`). "now" is the server's clock, never the browser's. A time the clocks skip is refused.
- `numbered` on a text property, `{ from, before }`: the server gives each new one the next number. The counter only goes up, so none
  is given twice, whatever is removed, undone or turned on, and two people adding at once get two numbers. A draft uses up none.
- `signs` on a kind, `{ approved: { means, roles, locks } }`: who signed and when is written by the server, never sent. Signing says
  what the person had in front of them, and is refused if it moved. `locks` closes the thing, or some properties of it, to everybody
  and every piece until the sign-off is taken off, by whoever signed or the owner. What a signature closed stays as it was when it was
  signed, whatever a later version says. A name that follows a rename still follows. One made while trying a draft is left off.
- `renamed` on a property with choices, `{ "Done": "Finished" }`, moves what stands at the old step when the version is
  turned on, and moves it back when the version before is put back.

## 3. The bridge

The code sees `hub`, over one message channel to the page around it. The page passes each call to `POST /api/owner { made }`.
The server decides with the manifest it stored and the person's own seat, on every call (`lib/built/bridge.js`).

| Call | What it does |
|---|---|
| `hub.read(ask)` or `hub.read([ask, ...])` | One or several reads in one trip. An ask is `{ kind, fields, where, sort, group, linked, limit, page }`. Works on the map as this person may see it (`veil`, `lib/access.js`), cut to what the manifest declares. Conditions, sorting and sums run after both, so a hidden price can't be worked out. Says which file each property came from (`from.of`, `lib/built/sources.js`), and one name for all of them only where that is true. Says its last day. Each row also has its `key` and its name, `title` |
| `hub.save([...])` | Adds, edits, removes and sign-offs, over several kinds, all kept or none. An edit carries what each value was, and is refused if somebody changed it since |
| `hub.history(kind, key)` | Who changed what, from the saves the server keeps, newest first: cut to the properties this piece reads and this person sees. A piece can't write it |
| `hub.me()` | Name, role, whether they see prices and costs, the day and time it is, and the time zone |
| `hub.changed(fn)` | Called after an undo, to read and draw again |
| `hub.open(kind, key)` | The page opens a thing from the owner's files on their map. Only a kind it declares |

Caps: 12 reads a trip, 2,000 rows a read, 50 changes a save, 100,000 characters a call, 60 calls in 10 seconds.

- **Undo** is offered by the page around the piece, for the last save. The code can't touch it.
- **While it is a draft**, what the owner enters is kept beside what the business really entered, never in it (`lib/built/tried.js`).
  Only a draft of theirs reads it. It outlives a new version, a reload and "See it as". What a new version has no field for is kept,
  unseen, and what no longer fits reads as empty.
- **Turn it on asks whether to keep those entries.** One that somebody changed meanwhile, or whose name is taken, is left out and
  counted out loud. The draft can also be cleared.
- **A check keeps nothing.** What it saves goes with its own next calls, and the server works it out on a copy.
- **A draft can read what another draft keeps.** The one it needs goes on first. Two that each need the other are refused.

### Who may open it

- `open_to`, checked at every open and every call, because a person's role can change.
- **A piece that reads any cost or price and may save anything opens only for people who see them.** A piece that reads
  prices and saves nothing may be opened to staff, with the prices left out. Refused in the manifest check, at Turn it on and
  at every call.
- **Money typed into a piece is not a price from the books.** In what a piece keeps, a number whose unit is money is money, and
  nothing else is: no word in a name or a note makes it so. The roles the piece is open to see it. On the Turn it on screen the
  owner can say which of them don't (`hide_money` on the piece), and every read, sort and sum holds to that.
- **A price can't be copied into such money by code.** A piece that reads a cost or price can't change money that somebody
  without sight of prices sees in another piece. That is refused at every write and at Turn it on, whichever came first. What was
  saved while a piece could read one carries that mark (`books` on the entry), so a later version doesn't show it either.
- Staff who need to work in something that holds prices get a second piece that doesn't read them.
- Two pieces can still pass a price on: somebody who sees prices types one, in one piece, into words another piece shows to staff.
  Whichever of the two is turned on second says so first.

### On the page

The frame is as tall as what the piece draws, up to 12,000 px, and the page around it does the scrolling. The page tells the frame
which part of it is in sight, and a side sheet or a question stands there. The piece is told the size of its own frame and nothing
of the page. A piece whose height follows its own frame is stopped growing after five steps.

## 4. What is refused

The frame is `/built-frame`, a small file of ours in an `<iframe sandbox="allow-scripts">`. It has no cookies, storage,
network, pop-ups, downloads, forms or way to move the page around it.

- **Its own policy** starts from nothing allowed: inline code and styles, pictures as `data:`, and no address at all.
- **`/app` has a policy too.** A frame can send data out by navigating itself, which its own policy doesn't stop. The page
  allows a frame at `/built-frame` only. A frame that loads twice is stopped. What follows a `?` on our own address
  isn't held back by that policy. The next line stops it in Chrome and Edge; in a browser without it, the request reaches our host,
  `middleware.js` refuses it with a 404 before any file is read and our code
  keeps nothing of it. The host's own request log may still show the address.
- **No early connection.** When a frame sends itself to an outside address, Chrome opens a connection there before the policy above
  refuses it. No request went with it, but the host name could carry words out. `Connection-Allowlist: ()` on the frame's own answer
  stops the browser connecting to anything at all. Measured on Chrome 159 on 2026-12-23, with a secret host name and a raw listener:
  4 of 14 ways out reached the listener without it, none with it, and Chrome's own log held no name. Chrome and Edge have it from
  version 152, and an older one is told to update. Safari and Firefox are not measured.
- **`/app` is cut off from whoever opened it** (`Cross-Origin-Opener-Policy`), so code can't post to that page.
- **Closed before their code runs** (`built-frame.html`), as a policy doesn't cover them all: WebRTC, links that look up an
  address early, payment requests, remote voices, frames within the frame, new script elements.
- The page always says beside a piece that the owner's own Claude wrote it, sums included, and lists what it works with and the file
  each field comes from. Nothing of ours around a piece speaks for what it adds up.
- The page never acts on anything the frame says but the five calls. Turning on, taking out and putting back are presses
  outside the frame.

## 5. The connector's tools

**List or software.** The connector's opening rules settle it before a tool is picked: a question about what the business already
holds is a query or a list, and anything people will work in (enter, move, plan, tick, follow up) is software, starting at
`build_guide`. `ask_for_a_part` is for what neither can do. A connector with no store for pieces says nothing of software.

`lib/mcp/software.js`. **The connector has no idea of roles, so these are for the owner's own key only.** Nothing here
turns software on.

| Tool | What it does |
|---|---|
| `build_guide` | How to write a piece: this contract, the parts kit, the look, two examples, what can't be done |
| `software_list`, `software_read` | What this business has, and the files of any version |
| `software_write` | A new draft or a new version of one: whole files, or edits whose old text occurs once. Files with something wrong aren't a version: they are held, and an edit mends them |
| `software_check` | Checks the files, then waits up to 45 seconds for the open Build screen to run that version |

What `software_check` gives back: errors, refused calls, what was drawn as text, anything wider than the screen, each written check
with the screen as it stood at the end, what every role in `open_to` would see, and what Today would say and on which day. The runs
are apart from the open screen, and their calls don't count against it. A check has 10 seconds and all runs together 24. One that ran
out of time is said to be that, never a fault. With no screen open it says the piece has not been run.

## 6. When it breaks

- The page asks the frame for a sign of life. One that stops answering is taken off the screen, said plainly, with the
  version before offered. An error is said under the piece. Each is kept through the store, for our private page later.
- A piece that hung is not started by itself when the page opens again.
- **What it reads can go missing** when a file changes shape. `missingFrom(manifest, now, before)` in
  `lib/built/manifest.js` compares the map with what was there when it was turned on. The piece's own screen says so.

## 7. Where it is kept

Everything goes through one interface, `lib/built/store.js`: pieces, versions, entries, saves, what a run found, failures,
files held to be mended, and whether a Build screen is open. **Nothing waits in a server's own memory**, since the live site runs on several servers
that share none. The one thing a server keeps is a copy of a business's files, by business, used only while the store says
they haven't changed (`lib/built/kept.js`).

**Off on the live site.** `lib/built/live.js` decides, by one setting: `OWNER_SOFTWARE`, in Vercel. Anything but `on` is off, and then the
connector has no tool for it, the app has no door and no screen for it, and `/built-frame` answers 404. `on` turns it on only with a
store over the database, which comes with the tables below; until then `on` is off too. The store in memory won't start on Vercel.

### The tables of step 3 (a design; no migration yet)

Every table carries `client_id` first in its key, has row protection on, and is reached by the server only.

| Table | Columns |
|---|---|
| `built_pieces` | `client_id, id, name, on_version, draft_version, on_before int[], hide_money text[], rev, made_at, taken_out_at` |
| `built_versions` | `client_id, piece_id, n, manifest jsonb, files jsonb, said, had jsonb, made_at` |
| `built_entries` | `client_id, kind, key, name, row jsonb, books text[], signed jsonb, rev, made_by, made_at, changed_at, gone_at`; `name` unique among those not gone |
| `built_tried` | `client_id, kind, key, name, row jsonb, books text[], rev, base_rev, piece_id, made_at, gone_at`: entered while trying a draft, over the real entry whose `rev` was `base_rev` |
| `built_numbers` | `client_id, kind, property, next`: the counter. It only goes up, and is taken in the same function as the save |
| `built_saves` | `client_id, id, piece_id, version, person_id, by, at, what` |
| `built_changes` | `client_id, save_id, kind, key, before jsonb, after jsonb, followed`; indexed by `kind, key`: the history, and undo |
| `built_runs` | `client_id, piece_id, n, asked_at, report jsonb, reported_at` |
| `built_failures` | `client_id, piece_id, n, at, what, said` |
| `built_screens` | `client_id, seen_at` |

- **One save is one database function**: it checks the `rev` of every row it touches, then writes all of them or none.
- **There is no limit of 5,000 things.** Each thing is its own row, and nothing is rewritten whole.
- **Export and deletion are whole**: every table is keyed by `client_id`, so one statement a table takes a business out, and
  the free export holds each version's files and everything entered, taken out or not.

## 8. Trying it here

On an invented company, held in memory. Nothing is sent, and no model is asked.

- `node scripts/trial/serve.mjs --port 4267 --mcp-key` prints the app's address, then a connector link. Opening the address signs
  that browser in as the owner; `/as/warehouse#business?piece=p1` signs one in as a role.
- `node scripts/trial/mcp.mjs <link>` lists the tools. `node scripts/trial/mcp.mjs <link> <tool> args.json` calls one.
  `software_write` takes `--files <folder>` too, with the files as they are.
- `#business?piece=new` in the app opens the next piece written, `piece=p1` that one, `piece=all` lists them. software_check needs one of these
  open. `node scripts/trial/screen.mjs http://127.0.0.1:4267 piece=new --shot screen.png` keeps one open with nobody at it.
- `npm run verify:frame` runs the pieces that mean harm, in real Chrome (about 100 seconds).
