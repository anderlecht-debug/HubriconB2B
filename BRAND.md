# The Hubricon brand

How every page, email, deck and asset looks and sounds. `docs/foundation/RULES.md` binds everything here, and what
Hubricon says comes from `docs/foundation/COMPANY.md` and `PROBLEMS.md`. Every earlier design version (the night
system, the Hyros pattern, the engraved world, the Range H, the demo's marker yellow) is in `docs/history/BRAND.md`.
A new design direction adds to v6 below unless the founder retires a part of it.

---

## v23, 2027-01-01: Poneglyph and Hubris, one window each

Hagen picked this from a clickable preview: "I actually think that looks wonderful ... fill in the gaps of what the software
might be missing and taking this UI design to it." It is about the signed-in app; the public site keeps v21.

- **The places are Today, Poneglyph and Hubris.** Poneglyph has three ways to look, beside it in the bar: Files, Map, List.
- **The bar is 49px, white,** with the four roads in a square cell at its left edge, search in the middle and Add files at the right.
  The logo is the only black thing on the page. No surface, line or button is black.
- **The app's words are Source Sans 3** (`--font` on `.ow-app`), 14px on most lines. Software an LLM wrote for them is set in it too, on the screen and on paper
  (`assets/app-face.js`). The public site, the demo and the emails stay in Inter.
- **The icons are Blueprint's** (Apache 2.0, the notice is in `lib/icons.js`), white on a colour of the kind's own (`--ws-k-*` in
  `assets/hubricon.css`). A kind has one colour everywhere: on the map, in a list, on a file's column. In the side list they are grey.
- **Poneglyph fills the window.** The kinds and the files stand down the left at 251px; the drawing, the list or the file takes the rest, edge to edge.
- **A box on the map is its icon and its name.** Lines are straight, with a two-way arrow in a pill where the line can be read both ways. What a line says is in
  the panel a pressed box opens on the right, never on the drawing.
- **Hubris is one column,** 1160px at most: what should it build, then what is missing, then what it built.

## v22, 2027-01-01: the logo is four roads

Hagen disliked the forward H: "I don't want it to be an H." Then, of the drawings: "They can't have color", "a little more
symbolic meaning. Think deep on the ideas of One Piece", "still needs to be kind of minimalistic". Of the fourth set he said,
"I like the 4 roads the most."

- **What it is:** one block cut into four stones, the cuts meeting in one open circle. Each stone holds only part of the
  circle, so the place shows when the four are together. That is what Poneglyph does with a business's files. The idea is the
  story's; the drawing is ours, and no art or script of the story is used.
- **Black or white, never a colour,** and one flat path: no gradient, no shadow, no outline. `scripts/site-blocks.test.mjs`
  fails a logo file in any other colour.
- **On an icon the stone is the whole tile,** edge to edge, with the roads in white, so it reads at 16px.
- **Never turned, mirrored or evened out.** The circle sits up and to the right of the middle, and no two roads are square.

## v21, 2026-12-30: every screen measured

Hagen: "I noticed lots of flaws in the UI, such as spacing between the writing and the geometry of the site ... fix the user
interface with what people actually want, use, and desire, as well as what works, because reinventing the wheel is not what we
need to do here." No new look: v19's measures, held on every signed-in screen.

- **A machine holds what a machine can see.** Every picture a journey takes of the signed-in app is measured
  (`scripts/verify/look.mjs`), and `npm run verify` fails on words cut off, closer than 8px to the side or 4px to the top or
  foot of what they stand in, or drawn over other words, and on buttons of one row that are not level. `--look` keeps the rest,
  uneven gaps, near-miss edges, empty bands, for a person to read: `node scripts/verify/look_report.mjs <pictures>`.
- **One left edge.** The way back, the title, its one line, the buttons and the first card of a screen start on the same line.
- **What can be done stands in one row** under the title, 32px high, with More right after the last that fits. A form opens
  under the row, not in it. What came of a press is said at the foot of the window.
- **What belongs together touches.** A save bar is the foot of the table it saves. Cards sit 16px apart.
- **Paper is denser than the screen.** A printed row is as high as its words, with 5px over and under them. Anything put on the page outside
  `.ow-app` has to be given its own sizes, or the browser drops the whole font rule.

## v20, 2026-12-22: four systems, told apart

Hagen, by voice: "Really distinguish Poneglyph, Argo, and everything else from one another." In the signed-in app Hubris was
given the credit for all of it. This is the app and our own page only. The marks were tried on `/platform` the same day, and of
that he said: "I don't want that on the live site." The public pages stay as they are.

- **One mark, one colour and one job each,** kept in `SYSTEMS` (`lib/icons.js`) and read from there: Hubris,
  blue, builds your software. Poneglyph, teal, maps your business. Argo, green, checks every change. Hermes, violet,
  connects your own AI. Never call one by another's job: the map is Poneglyph's, not something "Hubris knows".
- **A name never stands without its job** (`systemLine`). It heads the part of the app that is its work: Built, Your
  business, the check on what is kept, and the owner's own AI.

## v19, 2026-12-22: one size on one line

Hagen, of the signed-in product, by voice: "the typography is still not good. I don't know if it's the font. The spacing ...
what does Palantir do? Because the way ours currently looks is the spacing is just off." It was the spacing: one screen set
its 15px text at eight line heights, from 15 to 24px. The measures below are read off Palantir's public design rules (Blueprint); no
part of theirs is copied.

- **14px on an 18px line** is what nearly everything is set in: names, details, numbers, buttons. A name is told from its
  detail by weight and ink, not by size. 13px is the smallest, 16px a card's name, 18px and 22px a page's heading.
- **A line height is never typed into a rule.** `--l-12` to `--l-24` go with their size, and `--l-run` (20px) is a paragraph's.
  They are set once, on `.ow-app` (`assets/owner.css`), and `scripts/visuals.test.mjs` fails one typed anywhere else.
- **Gaps are steps of 4px.** A name sits 2px from its detail; one thing sits 16px from the next. That difference is what
  groups them.
- **A figure is a name, a number and a short bar,** 10px high and at most 192px long, with the numbers in one column. Never a
  bar the width of the page, and never a mark for every order.

## v18, 2026-12-22: easier to read

Hagen, of the signed-in product: "I don't like the typography. I'd want it to be easier to read ... everywhere else in the
app too." This is about every page that reads `owner.css`: `/app`, `/admin`, the team's page and the demo.

- Its four sizes (13, 15, 17 and 22 or 28px) were replaced by v19 the same day.
- **A label is words.** 14px in ink, in sentence case. No small grey capitals, in the styles or typed into a page.
- **The quiet grey is the workspace's second ink** (`--ws-ink-2`), so an explanation reads as easily as what it explains.
- **A name in a list is Inter 500,** which the app's pages now load; before, it was asked for and shown as 400.

## v17, 2026-12-22: the work, not the totals

Hagen, of the signed-in product: "a lot of our software just has a lot of filler things that don't really matter. Big
numbers showing how much money they have. I don't think that's a worry of manufacturers. They have bookkeeping." (Hagen, 2026) This
is about `/app` and Hagen's own page; it adds to v15 and takes out its four figures.

- **No total stands on Today.** It opens on what looks wrong, who to call and what waits for a yes. A dollar figure
  shows only on the thing it is about: the bill entered twice, the invoice that is late.
- **A figure is working type,** 16px beside its label, on every screen. None is set as a headline.
- **Nothing is said twice.** A sentence the rows under it already say is read out to a screen reader and not shown.
- **What waits is a row across the page:** what it is on the left, the words, its answer on the right.
- **The introduction is one row,** with the other jobs as links under it.
- **Built is one list a row,** and the places to go from it are rows of one panel.
- **A list is the page.** Filters down the left, the rows in the middle, the chosen row on the right. What can be done
  with all of it is one line under its name; on a phone its first buttons show and More opens the rest, so the first rows show without scrolling.
- **A field has one name** (`lib/owner_words.js`): "Usually orders every", never "Usual gap days". A percent is said to
  a tenth. Paper says what the screen says; a downloaded file keeps the field's name.
- **A kind's page is its rows.** What Hubris keeps on each one waits for a press, unless there are no rows yet.
- **The map opens on names, not kinds** (Hagen, 2026-12-30). A line is as thick as the money along it, grey. Red is only what is
  wrong now; blue is only what is pointed at or pressed. No figure stands on a name unless something is wrong with it.
- **On the map a kind says all of what it is,** never cut off. An unpaid invoice is on its customer's page once.
- **Settings gives the address** where it says to write to us, and every row there has its icon.
- **Hagen's own page follows the same rules.** Today opens on what needs them; the day's totals are the last row of the
  table they total. No step is numbered: one is ticked, one is next. A link is blue and underlined when pointed at.
- **On the calling screen what the step has to do is the largest reading,** because it is glanced at mid-call. Nothing there
  is a line to read out, and the five steps are a bar that stays in sight: the one place in the signed-in product with a
  fixed order, shown by name and not by number.

## v16, 2026-12-22: the hiring band is a word, not a picture

Hagen, of the photo of a telephone on the home page: it "looks like it was just used by AI ... Just make it more
creative. Without having to make an image for it."

- **Home, hiring:** black, edge to edge, and set only in type (`.x-hire`). An owner just picked up and says "Hello?",
  and the word climbs and thickens the way a voice does on a question. "Your turn" opens the call to try on `/careers`,
  and the whole band is that link. The word is said once as the band arrives and again when it is pointed at; with less
  motion asked for, it simply stands there.

## v15, 2026-12-22: rows, icons and search, everywhere in the signed-in product

Hagen, of the software: "go back through and look at the UI components. Take away the Claude-looking features and add the
Palantir-looking ones. There needs to be a crisp B2B software. That is not rocket science to use for the manufacturing
entrepreneurs and their teams." This is about `/app`; it adds to v10.

- **Every kind of thing has one icon and one colour** (`lib/icons.js`): a white glyph in a coloured square, the same on
  Today, on a list, on the map, on its own page and in search. The word is always beside it. No letter in a tile.
- **A row, not a card.** What waits for a yes, a list in Built, a setting and a place to go are each one row of a white
  panel: icon, what it is, and its action on the right. No card sits inside a card.
- **A quote is small.** The owner's words are 13px under the name of what was built from them, never a headline.
- **Names open under a list when asked for.** Built shows how many are on a list; one press shows the first three.
- **Links are blue and plain.** No underline until pointed at, no bold underlined name.
- **Search is in the bar** on every room wider than 900px, and across the top of Poneglyph.
- **A customer's name opens their record** on the map (orders, prices, payments), not the drawn branch.
- **One field, one button:** white, a hairline, 3px corners, 32px (44px on a phone); the label is 12px above the field.

## v14, 2026-12-22: hiring you can try, and the four systems as pictures

Hagen, of the careers page: "I like the make the call. I like the images. But all the section below it is just not very
good ... it's a lot of reading", and the home page's hiring line "needs a little bit more personality".

- **`/careers`**: the picture, then one call to try (an owner says "We already have software", the visitor picks an
  answer and hears what happens), two seats with a photo and one line each, and one line on the terms. The rows of
  who we look for and how it works are gone. The owner is nobody real, and the page gives them no name or business.
- **Our software** on the home page ("I think it needs a little bit more uh, pizzazz"): the four systems side by side, each
  on its own render (`assets/platform/`), and the one pointed at opens wide. The band above it is named Poneglyph, not
  "the ontology", and says "one map".
- What a caller is stays said in words: an independent contractor, paid on commission (`docs/foundation/SALES.md`).

## v13, 2026-12-22: one look, no numbers, one ending

Hagen, of the pages the systems' look had not reached: "We still have like kind of the old look", "for you" in blue
"just looks out of place", the offer's "spacing is really bad", and "The 1, 2, 3, 4, 5, that look, I don't care where it
is on the site. It all needs to be just destroyed."

- **`/platform`, `/how-it-works` and `/offer` take the systems' look** (`.lk-*` in `assets/enterprise.css`): white, a
  large title with its line beside it, one space between sections, grey or pale blue panels, and the product itself
  wherever a page says what it does. `product_pages.py` writes the first; `pages-v2.mjs` writes the other two.
- **Nothing is numbered.** No index, no numbered circle, no CSS counter: on the site, the booking, checkout, the demo
  and the signed-in app. Order is shown by order. A count of real things (accounts, days late) is not an index.
- **One ending on every sales page** (`closeBlocks` in `scripts/site-blocks.mjs`): two blocks, Book a demo and Start
  building. The black band is gone, and so is the headline word picked out in blue.
- **Hubris and Poneglyph are two things.** Hubris is what builds the owner's software. Poneglyph is the map of their
  business it builds on. A page that names both says so in those words, and Poneglyph is "the map", never "the model".

`scripts/build-pages.test.mjs` fails when a number, the old ending or a blue headline word comes back.

## v12, 2026-12-21: a working piece of the product on Poneglyph's and Hermes's pages

Hagen, of the four systems' pages: "I do want our own version. I just want it to look like theirs in the UI component,
not a copy, but similar", and that a page that does not carry out the offer is "just bland ... we should create it".
Poneglyph's page and Hermes's each hold one piece of the signed-in product a visitor can use (`.lv` in `assets/enterprise.css`, the last
section of `assets/enterprise.js`):

- **Poneglyph:** the model as a map. Open a kind, see one of it, follow it to the lines of the file.
- **Hermes:** three questions, and the rows the connector hands the owner's assistant.

The rules: the look is the product's own (the `--ws-*` tokens, 3px corners, hairlines, a near-black bar that says the
company is invented, no window dots). **Nothing in a piece is typed.** `node scripts/platform-art/live.mjs` asks the
product's own code and writes the HTML (`scripts/platform-art/drawn/live-*.html`); `product_pages.py` and
`build-pages.mjs` put it on the pages; `scripts/live.test.mjs` asks again and fails on any figure, day, name or row of a
piece that is not what the product says today, and on a dollar figure, day or percent typed beside one. Every pane is on the page without the script. Nothing moves until a visitor presses it, beyond a
pane's rows arriving, and nothing at all when they ask for less motion.

Hubris's and Argo's pieces and the six films of the software came off on 2026-12-31: they showed ready-made lists about quiet
customers, late invoices and prices, which we do not sell (`docs/foundation/COMPANY.md`, "Not the offer"). `scripts/live.test.mjs`
fails a page that shows one again. Since 2027-01-01 four films of the software as it is stand on How it works, The offer and
Hubris: spreadsheets dropped in, the map, a build, and a morning (`scripts/broll/clips.mjs`, the same four the demo plays).

## v11, 2026-12-21: the platform page

Hagen, of the reference site's platform pages: "the same way they display on [their] site, they need to be displayed on
ours ... They have a lot of images, and the site doesn't even go on for that long. This is exactly what ours should
do." `/platform` was first a white page of one row a system, each with a grey render. v13 replaced that page.

- **Each system's page has the form of the reference's page for the same kind of thing** (2026-12-21: "make the same
  graphics as them and the same length"): `/poneglyph` a pale blue hero and four sections, each a heading, cards and a
  line drawing; `/argo` clear glass, four things it does; `/hubris` one drawing of the whole system, the
  model, who it is for, what an owner sees; `/hermes` its name across a dark photo, two rows, a dark card. Layout only: every
  word, drawing and render is ours. The line drawings are `iso.py` and `drawings.py`, the glass is `glass.py`
  (Blender), and `product_pages.py` writes the pages. A drawing carries kinds of thing and never a figure
  (`scripts/home.test.mjs`).
- **The home page is short** (the same day: "it's just so long when it can be compressed the way they do it"). The
  chapters of how it works, alongside, the questions owners ask and the cost are gone. In their place: **Our software**,
  each system's name set large on its own row with its line under it, each opening its page;
  then **Hiring**, one line on a light strip ("Hubris writes the software. Someone still has to make the call.") and a link to /careers, in our own words, never the reference's. Everything that sat between them and the close (the problem, the three steps, the questions, the offer band) left the home page on the same day ("there's still so much fluff"): hero, the featured slides, the picture band (its words kept, labelled "The ontology"), our software, hiring, the close. No testimonials. The close is two blocks side by side: Book a demo, then Start building.
- **Photos, with one line under each** (the same day: "just make showing pictures ... it looks like they even have
  stock images ... and then it just has a short little increment under it explaining what everything is"). Stock
  photos from Unsplash live in `assets/photos/` (`SOURCES.md` lists each), with no stock label on the page (he asked for it
  gone), and no caption that names one as a customer. The home page's **Who we serve** is six of them in a grid of three, each with its name over a black
  hairline and one grey line. `/who-we-serve` shows the same photos a row each; `/careers` opens on one ("Make the
  call."). - **The featured row is photos** (the same day: "the gaps in your words looks terrible. Do it how Palantir does it").
  Five cards under the hero, each a full photo with a dark box holding its system's name and one line: Hubris,
  Poneglyph, Argo, Hermes, Careers. No app screens. The generated footage keeps its label (RULES.md).
- **Smooth, no numbering** (the same day: "the one, two, three, four, five, and then the line, and then you know the
  bracket. It just looks terrible"). The public pages carry no index numbers (`[01]`, `/0.1`, `/01`), no brackets and
  no hairline between rows: space separates them.
- **No price on the site** (the same day, `OFFER.md`). Where a page used to carry the fee or the charge line it now
  says what the demo shows (`VALUE` in `scripts/pages-v2.mjs`, `data-fill="value"`). Only `terms.html` and the
  noindex `start.html` print a figure.

## v10, 2026-12-19: the signed-in product is a workspace

Hagen, 2026-12-19, of the software a customer signs in to: "build that software side, make it look like Palantir's."
Then, of the demo's workspace the same day: "use all the same colors from the palantir site, it doesnt matter if we
stick to blue and black for that part of the software", and on a card he lifted the no-red-no-green rule everywhere.
The reference is an operations workspace. Its structure, restraint and palette are taken; no mark, word or screen of
theirs is copied, and it is never named on a customer surface. This section is about the owner app (`/app`,
`assets/owner.css`, `lib/owner_page.js`); the public site keeps v8.

- **One palette with the demo.** The signed-in product and the demo's workspace use the same `--ws-*` tokens in
  `/assets/hubricon.css`, so a customer who saw the demo signs in to the same colours. Inside `.ow-app` the ink,
  paper, rule and blue tokens take the workspace's values; `assets/owner.css` holds no colour of its own.
- **A thin dark bar, and the tabs in it** (2026-12-21, Hagen: "the top bar looks like AI"). The bar is near-black
  (`--ws-ink`), 40px tall, on a hairline. On the left Hubris's mark, plain at 16px with no tile behind it, and the
  company's name at 13px; no coloured block, no second line of status under the name, no ring that breathes. Then
  Today and Built as plain words, the one you are in white with a blue line under it. The person's name and initial
  (a hairline circle) stay on the right. Hubris's standing state is said on the page under the greeting, and to a
  screen reader from the bar; what it has just done is said once beside the name. On a phone the tabs are a white
  bar along the foot. The sign-in screen wears the same bar with the mark and "Hubricon". On a phone the bar also carries a
  search icon and stays in sight, and every button and box is at least 44px tall.
- **Light grey ground, white panels.** A panel is white on a one-pixel hairline with 3px corners. No shadow, no grey
  fill, no rounded box. A panel's label is small capitals in the text face, never mono.
- **Working type.** The greeting is 20px at 600, a panel's heading 16px. Nothing on a working screen is set as a
  headline. Figures are tabular.
- **A list of things is a table.** Today's customers are a table (customer, last order, the last
  twelve months), largest first, each name opening the customer's page.
- **A state is a word in a small tag, with one colour of the workspace's.** No state is given to a customer (`docs/build/GAPS.md`).
  In Yours, a gap that is built is green, one with a list ready is the blue, one only heard is grey. The word is
  always there, so nothing is told by colour alone. Gold carries ink text and the others white; each pairing passes
  WCAG AA.
- **The engraving leaves the working screen.** The drawn tree is not on Today any more. A customer's own page keeps
  its branch through time.
- **Buttons are small and square:** 32px, blue for the one action, white on a hairline for the rest.

Setup joined it on 2026-12-21 (the four steps of `lib/onboarding.js`). Next on it: a customer's page. (The Record, and its seal for every call, went on 2026-12-21.)

## v9, 2026-12-18: the demo is their workspace

Hagen, shown an enterprise workspace in his reference's documentation: "that is exactly what we need to be having for
ours. It looks sleek. It looks like it wasn't made by AI." Of a first mockup that put a ready-made app and a stand-in
company on it: "if we just give them a template ... then we are doing exactly what the offer fights against." Then:
"use all the same colors from the [reference] site, it doesnt matter if we stick to blue and black for that part of the
software", and on the card, red and green "everywhere": the no-red-no-green rule is lifted for the whole site and the
software. The reference's structure, restraint and palette are taken; its words and marks are not, and it is never named
on a customer surface. This is the demo at `/demo` only (`assets/demo.css`, classes `wk-*`); v8 stands everywhere else.

- **A workspace, not a deck.** A slate bar along the top (`--ws-bar`): the workspace block in its blue (`--ws-block`),
  named for their business; a tab for each thing opened so far; the screen's number between Back and Next. Under it a
  light grey page (`--ws-page`), white cards on hairlines, square corners, small-capital labels, tables with a header row.
- **The workspace's own palette,** read off the reference: the slate, its blues and its greys, and one colour to each kind
  of thing, set as `--ws-*` tokens in `/assets/hubricon.css` (the demo's sheet holds no colour of its own, and inside `.wk`
  the ink, paper, rule and blue tokens take the workspace's values). Each kind keeps its colour wherever it shows, as a
  filled square, or as the icon's colour in a tab: what they run on navy, customers teal, invoices cerulean, items lime,
  supplier bills indigo, their words violet, their list rose, prices behind costs red, customers going quiet gold, late
  invoices orange, the checks green, the documentation cerulean.
- **Three states, said in words.** "Heard" (a wash of the blue) for what they told us, "You keep it" (ink) for what they
  run on, and an outline for what waits on their records ("Fills from your file", "Runs on your file"). A place still
  to fill is a dashed outline. Nothing on it is drawn as running, live or connected.
- **No sample company.** The shared window holds their name, their words and the terms. A place for their records is
  drawn empty and says what fills it. An account appears only from the file they sent. The hindsight aside is the one
  sample screen and wears SAMPLE DATA.
- **Money stays in the blue,** from `data/offer.json` or their own answers. No figure is added up.
- **A tablet runs it.** Back and Next in the bar are 44 px targets; the line of keyboard keys is left out where there
  is no keyboard. Under 760 px a table becomes one card a row, each cell under its column's name.
- **Motion:** each screen's parts rise in once (0.35 s), and never against a request for less motion.

## v8, 2026-12-17 (late evening): paper, ink and fewer moving parts

Hagen, of v7's navy: "this darkness, the dark blue and stuff is not working well. It doesn't look good. It's hard to
read. It looks like it was made by AI. Like literally animations, B-roll, everything. Make it look superb." v7's
structure stays; its colour and motion change.

- **Paper first.** Every public page (`.x-home`, `.x-page`) is white with near-black ink (`#0a0a0a`) and neutral greys.
  The navy is retired everywhere: a dark section is a neutral near-black (`#0a0a0a`, `#151515`), never a blue-black.
- **Black is for weight, not for ground.** The announcement bar, the offer band on the home page, every closing band,
  the demo block and the footer are black. Nothing else is.
- **The button is ink.** Black with white type on paper, white with black type on black. No glow, no shadow.
- **The blue is a mark, not a colour scheme.** It stays for links, at
  `#1d5ee8` on paper and `#7aa5ff` on black.
- **Real-looking film where the reader meets the world; drawn reels where they meet the product.** The hero (a
  warehouse aisle), the image band (a machine shop) and the top of each problem's page (a loading dock, a
  delivery checked in, a stock scan, an owner at a laptop) are film generated for the site, graded down to near-neutral, under
  1.5 MB each, and every one says "Footage generated for this site. Not a customer of ours." The product reels stay
  drawn by code, on paper like the product itself, and say "Illustration". Over film the type is white on a black
  scrim and the header is clear until the page moves.
- **Motion is earned.** The reels, the featured tabs, the statement that fills as it is read and the row of questions
  move. Nothing pulses, bobs, runs along a line or follows the pointer.

## v7, 2026-12-17 (evening): the enterprise layer

Hagen, of the wireframe built on his reference site: "make the site just like [theirs], while still being a booking
funnel at the end of the day. Set the UI exactly like theirs. I don't want the Claude like Mac look. I don't want
boxiness. I don't want AI look. I don't want it to look like it was vibe coded. I want it to look like an enterprise
company with senior software engineers." The reference's structure and restraint are taken; its words, footage and
marks are not, and it is never named on the site. v6's navy ground, the blue bar and the one light band for the offer
stay. `assets/enterprise.css` and `assets/enterprise.js` hold it; the home page and the problem pages use it.

- **Type at a medium weight.** Headlines are Inter 500, large and tight (-0.035em to -0.045em), not 800. Labels are
  mono capitals. A section opens on its name.
- **Footage, not pictures in boxes.** The hero is full bleed over a moving reel, the words at the bottom left, with a
  pause button and a line that says the footage is generated. Every film of the product is the signed-in product
  itself, filmed on an invented machine shop (`node scripts/broll/clips.mjs`, on GitHub's machine, which has the video
  maker) into `assets/broll/` (an MP4 and a poster each, under 1.5 MB), labelled "The signed-in
  product, filmed on an invented company", and plays only while on screen and never against a request for less
  motion. No drawing stands in for the product (2026-12-19, the founder: "make sure the demo videos on the site show
  the actual software").
- **The home page:** the hero (one statement, the button and a link to the engine; the promise rides the bar above
  it); four featured tabs that turn on their own, each a reel and a link; a statement that fills in as it is read; an
  index of the problems we fix (`/0.1` to `/0.4`, each its own page, with its poster); a full-bleed image band; how it
  works as chapters held beside their footage; alongside what they run (kinds of system, never a company); a moving
  row of questions owners ask it, said to be examples; the cost on their own figures; the questions owners ask, from
  the sales manual's objection bank; the offer on the one light band; two closing blocks, the first the demo in blue.
  The footer ends on the name, set to the width of the page.
- **A problem's page** (`/accounts`, `/margin`, `/stock`, `/lists`) is white (`.x-light`, the same tokens turned to
  paper): a large title and one sentence, a sticky
  sub-nav, their week in three lines, what the engineer builds (each line a thing the code does, with `↳`), what it
  needs, what counts toward a month, the other problems, and the same two blocks.
- **How it works and The offer** are white reading pages (`.x-doc`): the title large on the left, the lede and the
  button on the right, a sticky sub-nav, terms as hairline rows with `↳`, the questions beside a sticky heading, and a
  night close.
- **The funnel** keeps its one light sheet. Its type is an ordinary page's (2026-12-23): bold sentence-case labels, boxed
  fields, one filled button, one reading width; no mono capitals and no hairlines. The picture and headline beside it stay.

## v6, 2026-12-17: dark first, and one hand

Hagen, of the site two days after the overhaul: "I want to change the color scheme to something that is more Palantir
like, I want that feel. I want to make the UI feel less like it was vibe coded and more like a senior SWE that has
mastered UI/UX design ... they need to notice the problem and notice that we have a solution ... and we hand them the
power to fix that. We want them to feel the POWER." And, of the hero's picture: "the mac buttons are a tell tale
giveaway, as well as the boxes." This section is newer than v5 below; where they disagree, it wins. The honesty rules
still override it. No other company's page, mark or wording is copied: what is taken is the restraint.

- **Dark first, on a dark main colour, not black (v6.2).** Hagen, of the first dark build: "the black looks terrible
  ... get rid of the black and use a dark main color is what I meant." So the ground is deep navy on the hue of
  Hubricon's blue (`--night #0a1226`, rising through `#0e1830`, `#121e3a` and `#16233f`), with greys that lean the same
  way. A public page opts in with `<body class="site night">`: the navy ground, white for
  what must be read, grey for everything secondary, and the one blue for the button, the key word, the promise and a
  section's index. The blue announcement bar stays. The app and the team's tools keep the light sheet. `.day` turns one
  block back to light.
- **The shading of the first brief stays (v6.1, the same day).** Hagen, re-reading his first notes after the dark
  pages shipped flat: "Remember the old things I said." So the stack still steps from darker to lighter so the eye lands
  on the content: the blue bar, the black header, then a hero easing from charcoal to graphite ("the black goes to grey
  so it pops a little bit more"). Below it the bands alternate black and a raised charcoal, each easing one step, the
  close eases back to black, and the offer is the one light band on the page: the highest contrast there is, because it
  is the section that must pop most. The promise is white, every word. A new direction adds to the earlier ones; it
  retires one only when he says so.
- **No boxes.** No floating card, no shadow, no rounded box, no window chrome (never the three dots of a desktop
  window), no chat bubbles, no pill chips. Structure is drawn with hairlines on one measure. Corners are 2px.
- **Cells, not cards.** Anything that counts or compares (the steps, who is in command, the months, the comparison) is
  a set of cells that share their borders, like a table.
- **A section opens on its label:** a two-digit index in blue, its name in mono capitals, a hairline to the edge. Then
  a headline set large and tight, left aligned. Nothing is centred.
- **The promise is type on a blue rule,** never a box: its lead in white at 1.25 times the line.
- **The hero's picture is a readout:** the owner gives the order in their own words, three lines say what the engineer
  is doing, and the tool it built shows. It plays once as the page opens and is whole without scripts. It says
  "Illustration" in its head.
- **The page makes a visitor see the problem in their own figures** ("Put a number on it"): the software they pay for
  a month, the hours a week their team works by hand, what an hour costs. It opens on an example, said to be one; the
  sum is done in their browser and nothing is sent. It says what their setup costs, never what Hubricon will save.
- **Who is in command** is the terminal band (the founder, the same day, of a section on one of his reference sites:
  "Copy this"). The pattern is taken, in Hubricon's own words, type and blue, and nothing of theirs is reproduced: a
  command line (`$ hubris --about`), the headline in mono capitals with a block cursor ("You give the order. It gets
  built."), one line and the button, then two panes on shared hairlines: what you can build today (your own lists,
  answers from your own numbers, notes in your name: each a thing the connector does) beside a build log of three
  orders and what comes back, which says "Illustration". What is done is said in the blue; there is no green. A demo
  button floats once the hero's own has scrolled away, and hides whenever one of the page's own is on screen.

## v5, 2026-12-15: the overhaul (still in force where v6 does not change it)

Hagen's "Hubricon.com: full public-site overhaul", with his notes on what works on two reference sites. This section is
newer than everything below it; where they disagree, it wins. The honesty rules still override it.

**The idea taken from the references, and nothing else of theirs:** how the important thing is made to pop. Their
layouts, colours, people and capitals are not copied.

- **Layered tonal stacking.** A saturated blue announcement bar on top, a near-black header under it, then a light grey
  hero. Each band steps from darker to lighter so the eye lands on the content. Depth comes from quiet gradients:
  near-black easing to charcoal (the header, the footer, the offer band), grey easing to lighter grey (the hero, the
  light bands).
- **One accent, kept for what matters.** Blue (`--btn`, `#0b5fff`) is on the button, the promise (`.pledge`), the announcement bar and the Hubricon column of a
  comparison. Nothing decorative gets it. As small text on grey it is `--blue-ink` (`#0a4fd6`); on dark it is
  `--night-blue` (`#5b94ff`).
- **The palette:** near-black (`--night #070a11`, `--ink #0a0e17`, `--charcoal #161c28`), a cool grey ramp
  (`--paper #f3f4f6`, `--paper-2 #e7e9ee`, `--rule #dde0e6`, `--rule-2 #c5cad4`, the ink greys), white (`--paper-3`) and
  blue. Nothing else. The warm paper, the marker yellow, the yellow numbered circles and the cream-to-black footer are
  gone; the marker (`--mark`) is a wash of the blue. No red and no green, as before (lifted on 2026-12-18: see v9). Every pairing passes WCAG AA
  (`scripts/site-rules.test.mjs` computes them).
- **Type:** Inter for everything, 800 for h1 and h2 at about -0.04em (`--head-weight`), Geist Mono for small labels.
  The display serif is retired: it did not carry weight.
- **Emphasis:** the most important element of a section is its highest-contrast thing. The promise is never small grey
  text under a button: it is set at 20px or more, in ink on white with a blue rule, and larger still on the offer band.
- **The logo is four roads:** see v22. `node scripts/brand.mjs` writes every file from the one drawing:
  `/assets/logo/hubricon-{light,dark,mark,mark-white,com-light,com-dark}.svg` (the wordmark outlined, so no file needs the
  font), `/favicon.svg`, `/favicon.ico` (16, 32, 48), `/favicon-32.png`, `/apple-touch-icon.png` (180), `/icon-512.png`,
  `/og.png`, the app's icons and `brand/stripe-mark-512.png`.
- **Voice on the public site:** one offer, one voice. Diagnose first, in the reader's own words; then the mechanism;
  facts over adjectives; plain spoken sentences. "We" and "our team", never a person's name; no other company's name;
  no dash; none of the banned words (`docs/foundation/RULES.md`). The tab says `Hubricon.com`.

## /start, the booked call's own page

`/start` stays only as a booked call's own link (`/start?meet=<token>`). No site button leads there.

### /start: read free, pay, set up (2026-12-19)

/start is where an owner who booked a call drops their invoice export before it, and pays once they say yes. Its one
solid button reads **Continue to checkout** and opens Stripe's card page (`POST /api/checkout`); beside it, the card
plan's terms. No figure is printed on the page (2026-12-21): Stripe's checkout is the first place the price is written. Back from Stripe, one button, **Set up your account**, leads into
the owner app. The screens on the way back wear the booking page's look, its picture on the left and its panel on the right (2026-12-23,
`assets/paid.css`; Hagen of the page before: "That looks like the old Hubricon. That is unacceptable"). There is no calendar and no booked call inside the flow: the call already happened. It reads the
invoice export only, and no figure appears that the visitor's own file did not produce. The page's own `<style>`
holds layout only; every face, size and colour is `/assets/hubricon.css`'s. `scripts/start-page.test.mjs` checks it.
The page's earlier design record is in `docs/history/BRAND.md`.
