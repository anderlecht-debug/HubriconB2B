# A page: several lists on one screen

A kept tool is one screen about one kind of thing. A shop also needs one that puts several together: "Shop floor", with
the machines down, the orders due and what is running low. An owner makes that page, gives it to a person, or leaves it
open on a screen on the wall.

## What people get

- **Made in Built**, under "Pages", or from "Put it on a page" on any kept list. A name and up to eight parts, in any
  order, each half the page or the whole of it: a list's big numbers, its chart, its first rows, or a short note. The
  page is drawn beside the boxes on every change and nothing is kept until they say so. A part taken off can be put back
  where it was; a page taken out can be put back from Built.
- **Given to a person**, it is the first thing on their Today (under the introduction while they are new), the newest given first and any others by name. The owner
  can give one to themselves. Nobody is told outside the app.
- **"Leave it open on a screen"**: the page fills the window with large type and no menus. It asks for the page again
  every 5 minutes while it can be seen [inference], and says the day the files reach and when it last checked. With no answer it
  greys the numbers and says in red what time they are from, and tries again every 30 seconds. [inference]

## How it works

`lib/pages.js` works it out on the server, `lib/pages_page.js` draws it with the charts of `lib/tool_page.js`,
`assets/pages.js` runs the form and the wall, and `POST /api/owner { page }` keeps it.

- **Kept in the business's setup**, as `setup.pages`: `{ id, name, parts, for, made_at, at }`, and which list each part
  shows. Never what is on the list: that is worked out from today's files each time. No table was added.
- **Any kept list can be a part**: a tool on the map, on the business's own kinds too, a measure, a reading or a query.
  One with no big numbers of its own shows how many are on it now.
- **A list renamed keeps its place**, because `made_at` stays with a list through a change of name. A new list given the
  old name does not take it. A list taken out is said on the form and in Built, shows nothing on the page, and fills its
  part again if it is put back.
- **The wall fits its screen.** Each part takes the largest type its box holds. Where rows would fall under about a
  fiftieth of the screen's height, the last ones give way and the count says how many of them are shown. On a
  phone or a small tablet it is one column and scrolls.
- **There is no public link.** A wall is opened by someone signed in and shows what that person may see. Checking itself
  keeps the session from going idle, and it ends 12 hours after they signed in [sourced: `docs/build/SIGN_IN.md`], when the wall
  shows the sign-in screen. Whoever stands in front of it can use that session, so a shared screen is best opened by
  someone whose role sees only what the floor may.
- **The log** has one line an hour for a page left open, not one for each look. Each save is `page_kept`, `page_off` or
  `page_back`.

Who may see and do what is in `docs/build/ACCESS.md`. While the owner makes a page, the form names what each person it is
for won't see.

The limits, Claude's choice, to change when a client needs it:

- 12 pages, 8 parts on each, and the 5 newest taken out can be put back. [inference] [count]
- 20 rows on a part; 4 columns at half width and 7 at full. [inference] [count]

## Proof

- `lib/pages.test.mjs`: the rules above, and the whole way through the route, on an invented business.
- `npm run verify -- app/pages`, at computer and phone width: made from three kept tools, given to the warehouse, and
  left open on a full-size wall screen with the connection cut and brought back.

## Next action

Ask the first client which screen on their floor they would put a page on, and who would sign in to it.
