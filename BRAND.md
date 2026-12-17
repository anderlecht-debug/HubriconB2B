# The Hubricon brand

*The brand system, for whoever touches a page, an email, a deck or an asset next.
Read `HUBRICON.md` first: the honesty rules and the vocabulary there bind everything
here. Written 2026-09-25, when the founder's photo came off the home page and the
brand replaced it. The strategy it serves is in `MONOPOLY.md`. Rebuilt 2026-09-30 from
`HUBRICON_SPEC.md`: the spine, the voice and the visual system below are the spec's,
and where this file and the spec disagree, the spec wins.*

---

## Amended by the founder, 2026-12-17: dark first, and one hand (v6)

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

## Amended by the founder, 2026-12-15: the overhaul (v5)

Hagen's "Hubricon.com: full public-site overhaul", with his notes on what works on two reference sites. This section is
newer than everything below it; where they disagree, it wins. The honesty rules still override it.

**The idea taken from the references, and nothing else of theirs:** how the important thing is made to pop. Their
layouts, colours, people and capitals are not copied.

- **Layered tonal stacking.** A saturated blue announcement bar on top, a near-black header under it, then a light grey
  hero. Each band steps from darker to lighter so the eye lands on the content. Depth comes from quiet gradients:
  near-black easing to charcoal (the header, the footer, the offer band), grey easing to lighter grey (the hero, the
  light bands).
- **One accent, kept for what matters.** Blue (`--btn`, `#0b5fff`) is on the button, the key word of a headline
  (`<em class="key">`), the promise (`.pledge`), the announcement bar, a step's number and the Hubricon column of a
  comparison. Nothing decorative gets it. As small text on grey it is `--blue-ink` (`#0a4fd6`); on dark it is
  `--night-blue` (`#5b94ff`).
- **The palette:** near-black (`--night #070a11`, `--ink #0a0e17`, `--charcoal #161c28`), a cool grey ramp
  (`--paper #f3f4f6`, `--paper-2 #e7e9ee`, `--rule #dde0e6`, `--rule-2 #c5cad4`, the ink greys), white (`--paper-3`) and
  blue. Nothing else. The warm paper, the marker yellow, the yellow numbered circles and the cream-to-black footer are
  gone; the marker (`--mark`) is a wash of the blue. No red and no green, as before. Every pairing passes WCAG AA
  (`scripts/site-rules.test.mjs` computes them).
- **Type:** Inter for everything, 800 for h1 and h2 at about -0.04em (`--head-weight`), Geist Mono for small labels.
  The display serif is retired: it did not carry weight.
- **Emphasis:** the most important element of a section is its highest-contrast thing. The promise is never small grey
  text under a button: it is set at 20px or more, in ink on white with a blue rule, and larger still on the offer band.
- **The logo: the forward H.** Two stems and a bar, the right stem brought to a point, so the letter moves forward. One
  path, one colour, readable at 16px, beside "Hubricon" in Inter 800. `node scripts/brand.mjs` writes every file from the
  one drawing: `/assets/logo/hubricon-{light,dark,mark,mark-white,com-light,com-dark}.svg` (the wordmark outlined, so no
  file needs the font), `/favicon.svg`, `/favicon.ico` (16, 32, 48), `/favicon-32.png`, `/apple-touch-icon.png` (180),
  `/icon-512.png`, `/og.png`, and the app's icons. Two alternates wait in `brand/` (never served) for Hagen's pick:
  "the fit" and "the bracket H". The Range H and its blue dot are retired.
- **Voice on the public site:** one offer, one voice. Diagnose first, in the reader's own words; then the mechanism;
  facts over adjectives; plain spoken sentences. "We" and "our team", never a person's name; no other company's name;
  no dash; none of the banned words (CLAUDE.md, the amendment of 2026-12-15). The tab says `Hubricon.com`.

## Amended by the founder, 2026-12-12: the demo's marker

Hagen, on the demo at hubricon.com/demo: "That truly looks like the Claude Code simple design ... use
human-like design elements instead. Design elements that, while still being a demo, also go as a
slideshow and actually explain things to them." So the demo gains a pointing layer, drawn as a person
marking up a printout would: numbered pins on the parts of a screen, a highlighter over the point of a
slide, a pen line under the chapter on screen, a hand-drawn circle and arrow, and the terms on a note
taped to the slide.

- **One colour joins the palette, with one job.** `--mark` #f6d55c, a marker yellow, is pointing: a
  pin, a highlighted phrase, the taped note's tint. It never touches money, which stays blue, and it is
  not red or green (`scripts/visuals.test.mjs`). It lives on the demo and, since 2026-12-12, on the home page's
  "Your business isn't a template." and "Our math, in plain sight." (the highlighted phrase, the numbered stops,
  the business built to fit), the same pointing job.
- The pen lines are ink, drawn once as a slide arrives; with less motion asked for, they are simply there.
- The faces stay three. The hand is in the drawing, not in a handwriting font.

---

## Amended by the founder, 2026-12-02: the engraved world, and no red or green

The design system is now section 9 of `docs/build/SPEC.md`, on the same paper, ink, blue and
three typefaces as today. What changes:

- **No red and no green anywhere.** A problem is shown by texture and words, so blue stays the only
  colour the eye goes to, and it always means money. A landed call gets a ✓ in the blue, a missed
  one a ✗ in ink, and the card-saved tick is ink. This replaces the green and red of 30 November
  (the section below). `--hit` and `--miss` left the stylesheet on 2026-12-03 (task 6a), and
  `scripts/visuals.test.mjs` fails any red or green value in the stylesheet or a served file.
- **Engraving lines** have three tokens beside `--line-hair`: `--line-fine` 0.5px for hatching,
  `--line-branch` 1px for branches, `--line-trunk` 1.5px for the trunk and roots, all in ink.
- **Motion has no bounce or overshoot:** `--ease-out` everywhere (the card-saved tick's pop too).
- **Engraving on things of value only:** the tree, seals and money. The rosette (one per sealed
  call, drawn from its seal), the Hubricon band, and the seal mark (the Range H, engraved, in a
  ring reading HUBRICON and SEALED). The plain Range H stays the logo.
- **The world tree** (the Today screen) is the home of the owner app: roots are the infrastructure,
  the trunk is Hubris, the branches are accounts.
- **The tree is drawn as an engraver draws an oak** (the founder, 2026-12-04, of the far level: "A child
  could draw this, use design elements to improve it"). Every part is one silhouette, its lines cut where
  another part lies over it, the edge toward the light (upper left) lighter than the edge in shade. The
  trunk flares into its roots and into its top limb, with bark fissures far away and rings nearer; the
  roots flare from the trunk's whole foot in a slow S. Far away and at the middle distance an account's
  orders are masses of foliage, shaded on the side away from the light, larger the more it orders, its
  newest order's leaf standing out from the tip; up close every order is its own leaf, about 20px long, in
  sprays of up to five on short twigs. The frame is double rules with the oak vine between them, a rosette
  in each corner, and the title and motto on ribbons that fold back into swallowtails. Stepping stones
  are slabs with a hatched edge and a cast shadow.
- **Hubris's voice:** first person, short, a name, a dollar figure and a date in almost every line;
  called, sealed, landed, missed, the verdict; never the word "AI".
- **The home page** is the plan's section 14.1 (task 10c, 2026-12-04), and the v4 caps, the reel and
  the card-saved band below give way to it (the v4 page is `archive/index-2026-12-04.html`). The
  headline is the pitch in full, *We build the system that takes your orders and keeps your accounts.*,
  in plain ink (since 2026-12-07: it names what Hubris builds, not money); under it *Your first $1,000 starts it. After that, you only pay in a month we've brought you $1,000 in sales or savings.* (since 2026-12-13, the founder's choice: the Record counts sales and savings, not profit; from 2026-12-12 "a month we've made you $1,000"; from 2026-12-06 it promised the $1,000 back); "See my
  numbers →" as the main button and "Book a Meet" as the quieter ghost beside it; "Your morning, once it's
  built." and, since 2026-12-08, "After you say yes." (three steps, the button and the price line); then a live sample
  tree of Henderson Supply (An invented example), drawn whole and finished in the HTML at build time
  from `assets/demo-henderson.json`, with four stops under it that a visitor taps: the whole tree, a
  slipping branch, a stitched-back one and a grey root. A stop glides the camera to the close level
  (`assets/home-tree.js`), or cuts there when the reader asks for less motion. The close is the one
  blue band: the headline again, the button, the price line.

## Amended by the founder, 2026-11-30 (latest): the mark is the Range H

Hagen Simmons, 30 November 2026, verbatim: "improve the logo, Right now its not memorable, but I don't
want it to be AI slop. It needs to fit well with the business." From four candidates (`lab/logo.html`:
the old H in a ring, the Range H, a Check H, a seal), he chose the **Range H** and kept the wordmark in
Inter. The H's two stems are the two ends of a call's range, the bar between them is the range, and the
dot is where the result landed: the name and the job in one shape.

- **Geometry** (viewBox 0 0 64): one path in `currentColor`
  (`M13 12h5a2 2 0 0 1 2 2v15.5h24V14a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v36a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2V34.5H20V50a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2V14a2 2 0 0 1 2-2z`),
  and a dot, `circle.mark-dot` at 36,32, r 7.5. The dot sits right of centre on purpose: a result lands
  somewhere in its range, not at its middle.
- **Colour.** Stems and bar take the text colour (ink, or white on dark). The dot is the blue (#0b5fff)
  on paper. On the ink tile (the tab icon, `brand/stripe-mark-512.png`) it is the lighter #5b8cff. This
  is the one place blue is not a money figure: the dot is where the money landed.
- **Where.** Every page's bar and footer, the tab icon (an ink tile with rounded corners, the mark at 80%),
  `og.png` (the picture a shared link shows, redrawn from `scripts/og.html` with today's hero), and
  `brand/stripe-mark-512.png` for Stripe's checkout branding (Settings → Branding: icon and logo).
- The archive keeps the old mark as it was.

## Amended by the founder, 2026-11-30 (later): a green and a red for the marks; the card-saved band

Hagen Simmons, 30 November 2026, verbatim, on the marks: "you can add colors if they make sense". On the
home page's third band: "yes follow the recommendation".

Where this section and anything below disagree, this section wins. The honesty rules are not amended.

- **Two colours join the palette, each with one job.** `--hit` #1a7f37, a green, is a call that
  **landed** (✓); `--miss` #c62828, a red, is a call that **missed** (✗). They sit on hit/miss marks and
  nowhere else: the reel's and the Record's ✓ and ✗ (`.verdict`), a call card's mark (`.mark-hit`,
  `.mark-miss`), and /start's done step, the card saved (`.pw-tick`, the rail's ✓). Contrast on the
  paper (#f8f7f3): 4.7:1 and 5.2:1; the white ✓ on the green: 5.1:1. Blue stays the only money colour:
  no figure, word or chart is ever green or red. `scripts/visuals.test.mjs` holds each colour to its
  token and each token to its marks.
- **The home page gains one band**, between the promise and the close: *The second your card is
  saved.* A still of /start's card-saved screen (the flag, the yearly figure, the first call as a card,
  the rail's four steps) in a browser frame labelled "An invented example · a made-up A/C shop's bank
  file". Every figure is lib/start.js run at build time on the made-up file
  (`scripts/fixtures/bank/MADE-UP-chase-checking.csv`) on a fixed day, so the page changes only when the
  code or the file does; none of its figures says "your". Its own words are capped at 77 beside the
  120 that still hold the rest of the page; its headline at 8, its line at 12.

## Amended by the founder, 2026-11-30: v4, painfully obvious

Hagen Simmons, 30 November 2026, verbatim: "the visuals are not quite what they are on Hyros yet. It
looks a lot better, but it needs one more run through. There's still so many words that people don't
want to read, and it's kind of confusing to see what exactly Hubricon does. I want it to be painfully
obvious."

Where this section and anything below disagree, this section wins. The honesty rules are not amended:
every figure on the page is the invented example's own arithmetic and says so ("An invented example").
The reader it is written for: an A/C contractor in DFW who has just hung up on a cold call and opens the
link on his phone, 390 px wide. He gets what Hubricon does in five seconds or not at all.

- **The home page is two bands**, replacing the six of v2: (1) the promise: a headline of at most eight
  words, *See the **dollars** before you raise a price.* (the money word in the blue), one plain line of
  at most thirteen, the reel, and the prompt card ("Free, before any card.", the one button, "How it
  works →"); on a phone the reel sits between the line and the button, on a desktop beside them; (2) the
  close on the page's one blue band: a headline, the button, the price line from `data/offer.json`. No
  eyebrow, no side link, no files strip, no counters (the store study stays on /case-study), no giant
  words, no routing cards. At most **120 words of its own**, the reel's still screen included
  (`scripts/build-pages.test.mjs`).
- **No word he has to look up above the fold.** "Sealed", "graded", "Record" and "called" are not used
  there; the page says "in writing before" and "checked after". The pages behind the tabs keep the
  vocabulary, where it is explained.
- **The reel is three screens, one line a row on a phone**, each labelled "An invented example":
  BEFORE (a raise and its range, giant, in the blue, and the two lines of arithmetic that make it),
  AFTER (what we said beside what it made, a mark on each row, the miss kept), FOUND (the bank file, the
  bill that crept up, what it costs a month). The still frame is BEFORE. Both ends of a range count up
  together; the panel eases to each screen's height instead of holding the tallest; a caption whose
  point names money is set in the money chip.
- **The dock never floats on a phone** (560 px and under): the bar already holds the button, so
  nothing covers the page.
- **/offer is its value stack** (redrawn 2026-12-09, `docs/build/SPEC.md` section 0.8): the price as the
  headline beside the ordering page a customer would use, the five things it builds with one line each, the
  first 30 days as the blue band with its two outcomes side by side, and the close with links to where each
  promise is written. No lede under a headline.

## Amended by the founder, 2026-11-29: v3, Hyros's level of visualization

Hagen Simmons, 29 November 2026, verbatim: "The changes look better, but they're not complete yet.
Really harp on the level of visualization that he adds. I really want it to look just like that. On all
levels of the site."

Where this section and anything below disagree, this section wins. The honesty rules are not amended:
every number a piece shows comes from `data/` or is labelled for what it is ("Modeled from public data",
"Simulated", "An invented example"), and the generators refuse to draw figures without that label.

- **Two rules relaxed, by his instruction, and only these two.**
  (a) *The hero sequence may cycle.* A hero's sequence of product screens (`.reel`) cycles while it is on
  screen, as hyros.com's does, and a headline word bound to it (`.rotor`) changes with its screens. It
  pauses when it is off screen or the tab is hidden, carries a pause button and steps a reader can pick,
  and shows one still frame, its first screen finished, under `prefers-reduced-motion` or without script.
  Everything else still plays once and stays still.
  (b) *One full-bleed band a page may use the blue as its ground* (`.fullbleed`), with soft waves a step
  lighter. Everywhere else the blue stays on money and the leak; where Hyros sets its accent on any word
  (a headline chip, a featured card, a centre tile), we set **ink** (`.chip-ink`, `.mcard-lead`, the lead
  tile), so the blue keeps meaning money.
- **Still the rule:** the finished still frame is in the HTML; nothing is blank before it plays; a rule
  that hides or moves anything names a state only the script sets (`.armed`, `.v-play`, `.is-live`,
  `.is-build`, `.is-point`); colours are the tokens and nothing else (`scripts/visuals.test.mjs`).
- **The pieces** (one generator each in `scripts/visuals.mjs`, styles in `/assets/hubricon.css`, motion in
  `/assets/visuals.js`, every one shown in `lab/visuals.html`, which is never deployed): the hero sequence
  in a browser frame on a waved panel, its screens a table (their number, ours, a mark), a flow (a source,
  wires carrying figures, where they land), a ledger (a big figure counting to its total as the lines
  add up) and a run log (a typed loading state, a command, lines that print), each ending on a caption
  whose second half is the point, set in a chip as the screen lands; the rotor; the prompt card around
  the button; name chips; the ruled eyebrow; the headline chip that wipes in; stat cards with ruler
  gauges inside corner brackets; the isometric layer stack with tiles, a leader line and a callout; giant
  rows; counters; the full-bleed band with numbered routing cards; the blueprint sheet (grid paper,
  numbered and lettered rulers, registration crosshairs, a title block) with an app frame, a night console
  and a worklist; the dashboard (KPI tiles with sparklines, a chart with the reader's own toggle, a
  table); the terminal (prompt, display headline with a block caret, a copyable command, a numbered list
  and a log that prints once, a status bar); the close card; the dock, the one button docked at the
  window's foot once the hero has gone by; glyphs (one line set, 24 × 24), glyph tiles, flags, steps and
  the split button.
- **Content-agnostic.** Every piece takes its rows, captions, tiles and labels as data, because what
  Hubricon sells is being decided in parallel; a page bakes its pieces from its own data the way
  `scripts/build-pages.mjs` bakes the house charts.

## Amended by the founder, 2026-11-28: v2, the Hyros pattern

Hagen Simmons, 28 November 2026, verbatim: "I really need us to change the UI. Right now it's just
so basic. Not eye-catching, too many words. When in reality, a good landing page isn't like that. Do
exactly what Hyros .com does. Alex Becker uses Claude Code to do everything on his landing page, on
his very own. And I want to kind of take what he did and put the Hubricon twist on it." Later the same
day: "make sure you see their main landing page not the email intake. Their landing page is literally
beautiful and perfect for our cold calls. Like I said though, get rid of Calendly. It does not have a
place on our site anymore."

Where this section and anything below disagree, this section wins. The honesty rules in `HUBRICON.md`
are not amended: nothing untrue on the page.

- **The look.** Warm paper (`--paper` #f8f7f3, `--paper-2` #f0eee8, a white `--paper-3` for a sheet
  lifted off it, such as the product mock), warm hairlines (`--rule` #e6e3db, `--rule-2` #d3cfc4). Ink
  stays #0a0e17 and the button stays ink. The blue stays #0b5fff, on money and the leak only: on the home
  page it is the one money word, "kept", and the money chip (a word set in a filled blue box) is for
  money words only.
- **Three faces.** h1 and h2, and the giant words, in **Newsreader** on its display optical size, regular
  weight (`--font-display`); chosen 2026-11-28 over Source Serif 4 and Young Serif on frames of the real
  hero, because its display cut is the sharpest and narrowest of the three, which reads as an instrument
  and fits the headline in two lines. Inter 400/600 for everything a reader reads, unchanged. **Geist Mono**
  (`--font-mono`) for eyebrows, table heads, figure labels, counters' indices and tags. Never mono for a
  hash or for prose.
- **Blueprint, as our own language.** Grid paper behind a figure (`.gridpaper`), a ruler with ticks along
  it (`.ruler`), crosshair marks at a frame's corners (`.xh`, and on every `.exhibit`), and "Fig. 01"
  labels in mono (`.fig-k`). Decoration that measures, never ornament.
- **The pieces v2 adds** (all in `/assets/hubricon.css`): the product mock (`.mock`: a browser frame
  around a page of the Record, holding only real figures, its label on it, a mark per row in
  ink only: a filled mark for a call that landed, an outlined one for a miss, the gap printed beside
  each); the chip strip (`.chips`, `.chip`); numbered counters (`.counters`); giant-word rows (`.giants`);
  routing cards on a full-bleed band (`.route`); the softer "show me" link (`.btn-ghost`, an outline,
  never a second button); the bar's Sign in (`.nav-sign`).
- **The one button.** It reads **See my numbers →** and goes to **/start**, where an owner pays on the
  page, everywhere: the bar, the hero, the close, every other page. It replaces "Book your call →" to
  `/apply`. No call to book and no calendar anywhere on the site.
- **The bar.** The mark, the tabs (Proof · How it works · The offer · Education · Trust), Sign in (to
  /portal), and the ink button. "The guarantee" leaves the Trust panel.
- **The home page** (replaced by v4's two bands, 2026-11-30) is six bands, about a third of the words it had: the promise beside the mock; the
  exports the engine reads, as chips; four counters true today; three giant-word rows on how the Record
  works; a full-bleed band, "Where do you sell?", with a numbered card each for Shopify and Amazon; the
  button again with the price. The course strip moves behind the Education tab. Under 220 words of its
  own, the mock's data aside (`scripts/build-pages.test.mjs`).
- **"Paid on proof." leaves the client surfaces** while the offer is $1,000 a month paid on the page:
  it was true of the $6,000 offer, invoiced only when its Record cleared the fee, and no guarantee is on
  offer at this price until the founder says yes. The footer's motto is *Write the number down first.*, the
  manifesto's headline since the same day and true today: every move is written down with its
  dollars before it goes live. The brand line returns with a pay-on-proof offer.
- **Not taken from Hyros**, because each would be untrue for us today: the countdown sale bar, client
  names and logos, "+ 5,000 more", a testimonial, a tracked-dollars counter, a guarantee. Nor its accent,
  its font, its mascot, its copy or its mock: the same pattern, our identity. The twist is that every
  piece of proof on our page is real and checkable.

## The spine (2026-09-27)

**Precision in service of trust.** What the buyer pays for is trust with someone close
to their money, so every decision gets one test: does this make us more trustworthy to a
skeptical operator, or less? The feeling in the first three seconds is excitement and
relief, and it comes from clarity and exact numbers, never hype. Hubricon is the calm
adult in a room of shouting salesmen: the guru with a course, the agency with a dashboard
of nonsense, the gut feel with no math behind it.

Lead with the after-state, never the category. Not a software, a dashboard or an agency:
what becomes true is that the client always knows exactly where their money is made and
lost, stops losing it, and sees it proven every month or does not pay.

- **Signature line:** Your mental model is linear. Amazon's cost structure is a staircase.
- **The line that removes the shame:** A P&L is an average. A cliff is only visible as a
  counterfactual, and no report anyone sells contains one.
- **Honesty as an asset:** most brands we model from public data show nothing worth fixing,
  and we say so. Measured, not guessed: 1,473 of 1,856 on 2026-09-30
  (`engine/scripts/silence_rate.py`).

## The one idea

**Paid on proof.**

Everything else is that idea said again in a different place. It names the enemy
without naming anyone (agencies are paid on spend, software is paid to report,
consultants are paid by the hour), it states the guarantee in three words, and it
hands every founder a question to ask anyone they pay. A brand owns a category when
it owns the question; ours is *"show me the Record."*

| Layer | Line | Where it lives |
|---|---|---|
| Brand line | **Paid on proof.** | Hero stamp, footer motto, seal ring, share image, manifesto title |
| The creed | Your agency is paid on spend. Your software is paid to report. We're paid on proof. | Home page, manifesto §I |
| The method | Called before. Measured after. | Seal ring, manifesto §III |
| The product | Every move gets a receipt. | The offer section, the receipts |
| The guarantee | Proven or Void. | Unchanged; the guarantee's name |
| The ambition | That "show me the Record" becomes the question every brand asks anyone it pays. | Manifesto §V only |

The offer headline stays the offer: *More profit than our bill every month, or you
don't pay.* Since 2026-09-30 "Paid on proof" is a line in words only: the stamp and the
seal that carried it are retired with the night system. The home page is judged by the
Hormozi standard: one action, and no proof that does not exist. Since 2026-10-01 evening it is
also short, the founder's call ("a short first page, not a lot of scrolling … the rest on the
tabs"): five bands, its own words capped, and every other section on the page under its tab.
The creed opens /offer, in three lines, the third in ink: *Your agency is paid on spend. Your software is paid to report. We're paid on
proof.* The method names the Record's section: *Called before. Measured after.* And
the product is shown, not said: every move on the scoreboard illustration has its receipt.

## Positioning

For private-label brands doing $1M–$30M a year on Amazon and Shopify (the band since
2026-09-27; it was $3M–$20M), who have no
finance function and five tools that report but never decide, Hubricon is the only
service that makes the money decisions inside the account and is paid only on proof:
each move called in writing before it goes live, measured on the owner's own reports,
and no month billed unless its own Record cleared the fee.

## The enemy

Not a company. A way of getting paid. **Percent-of-spend** is to e-commerce what
cost-plus contracting is to defense: the vendor earns more when the client spends
more, so the incentive is broken before any work is done. Anduril built its brand
against cost-plus by building products on its own money and selling what worked;
Hubricon's version is the free Proving Month and the invoice that voids itself.

Second enemy: **the after-the-fact explanation.** The monthly deck, the attribution
screenshot, the story told once the number is known. Our answer is the call made in
writing before the move. Never mock a person or a named competitor; mock the model.

## What we took from the two references

**Anduril** — a mission with a villain, stated in one line; a manifesto long enough
to mean it; product names that sound like objects, not features; cinematic, dark,
exact imagery; confidence without adjectives. Taken: the manifesto (`/manifesto`),
the dark industrial film, the numbered doctrine, the names (the Record, the Seal,
the Proving Month, the Teardown). Not taken: military language, secrecy.

**Liquid Death** — a boring category made into an identity; one visual icon repeated
until it is the brand; humour that is deadpan and exact rather than zany; merch as
media. Taken: the icon (the receipt and the stamp), one dry joke per page at most
("the only invoice that voids itself"), the stamp as something a founder would put on
their desk. Not taken: shock, skulls, anything that makes a $6,000 decision feel like a
novelty. We are a high-ticket service; the humour lives in the precision.

## Voice

- Cold, matter-of-fact, a little unbothered: a doctor reading a scan, not a closer.
- Scarcity and urgency only as facts of how the practice runs and how the client's
  economics work ("one operator means a limited number of accounts at once"; a dated fee
  step, named). Never a countdown, a "spots left", a timer or "act now".
- Short declaratives. Numbers before adjectives. A figure always says what it is
  (our price, a vendor's price list, arithmetic from a named source, demo data).
- Contempt for vagueness, never for people.
- No hype words: revolutionary, unlock, leverage, game-changer, AI-powered, supercharge.
- One dry line per page, at most.
- Future things in the future tense, labelled. Nothing is described as live until it
  is live in production (the manifesto's section V carries a "not live yet" tag and a
  footer line for exactly this reason).
- HUBRICON.md's retired words stay retired: desk, ledger, quantitative, retainer,
  engagement, directive, and the rest of that list.

## The visual system (since 2026-09-30)

Decided in `HUBRICON_SPEC.md` ("Visual direction") and built in `/assets/hubricon.css`,
which every page reads. A page keeps its layout inline and its colours nowhere: no page
has a private palette (`scripts/build-pages.test.mjs` fails the home page if it tries).
Think a quant fund or Stripe, not a private bank.

### Colour

| Token | Value | Role |
|---|---|---|
| `--paper` | `#f8f7f3` (v2; `#ffffff` until 2026-11-28) | Every page's ground. A lot of air |
| `--paper-2` | `#f0eee8` (v2; `#f5f6f8` before) | A quiet panel (the scoreboard). Never a shadow |
| `--paper-3` | `#ffffff` (v2) | A sheet lifted off the paper: the product mock, a card |
| `--ink` | `#0a0e17` | Headlines, the button, every chart's lines |
| `--ink-2` / `--ink-3` | `#3b4250` / `#636b7a` | Body / captions, labels, axes (5.3:1 on paper) |
| `--rule` / `--rule-2` | `#e6e3db` / `#d3cfc4` (v2, warm; `#e4e7ec` / `#cdd2da` before) | Hairlines, gridlines, chip borders |
| `--blue` | `#0b5fff` | **The one accent, used only on money and the leak.** The client's dollars, a range, the riser that is the finding. Never a button, a link, a heading or decoration. 5.1:1 on paper |
| `.night` | `#070a11` ground, `#5b94ff` blue | A dark section is the same tokens swapped; it separates acts and never decorates |

No red, no green. A loss is ink with a minus sign; the cool accent reads as an instrument,
a warm one as retail urgency. Our own price is ink: the blue is for the client's money.

### Type

One sans, two weights: **Inter** 400 and 600, from Google Fonts, always loaded with its
optical-size axis (`family=Inter:opsz,wght@14..32,400;14..32,600`) so text from about 20px
up takes **Inter Display**, the cut Inter draws for large sizes: tighter, crisper. Requested
without that axis, every headline falls back to the small-text cut and reads generic (found
and fixed 2026-09-30, the founder's pick of four on real frames). Headlines at -0.032em,
balanced. Every number tabular (`font-variant-numeric: tabular-nums`) on figures, money,
charts and every `data-fill` value, but not on prose: Inter's tabular feature also widens
the hyphen, and "founder-operated" would read "founder - operated". A figure standing alone
at display size in a film takes proportional digits; tabular digits are for columns.

### Space and layout

One spacing scale (4, 8, 12, 16, 24, 32, 48, 64, 96, 128 px), one content width (1120 px),
one radius (10 px). One idea per screen. The button is ink, always reads **See my numbers →**,
and always goes to `/start` (since 2026-11-28; it read "Book your call →" to `/apply` before).

**The bar (since 2026-10-01, the founder's call: "we are mimicking Apple's .com with the
education tab").** Every public page opens with one bar: the mark, the tabs **Proof · How it
works · The offer · Education · Trust**, each a page of its own (`/case-study`,
`/how-it-works`, `/offer`, `/learn`, and Trust's panel), and the call. No Results tab until a
client fills one (the founder, 2026-10-01 evening). Education and Trust open a
panel the width of the window, Apple's way: large links in the first column, the rest
quieter, the page behind it blurred. On a phone the tabs fold into one menu of large links.
The glass is white over whatever scrolls under it; a hairline appears once the page moves.
`/apply` keeps no bar: once someone is booking, nothing else is offered. The footer is the
same on every page: the mark, *Paid on proof.*, four columns, the one legal line.

### The mark

The ring and geometric H, now in ink; the wordmark is "Hubricon" in Inter 600 with no
coloured letter. Favicon: the white mark on an ink rounded square.

```html
<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="27" fill="none" stroke="currentColor" stroke-width="5"/><path d="M22.5 18h6.5v11h6V18h6.5v28H35V35.5h-6V46h-6.5z" fill="currentColor"/></svg>
```

### Data is the only imagery

No photographs, no stock, no people. The pictures are the house visuals, drawn from real
numbers by `/assets/charts.mjs`:

- **The staircase.** Amazon's published fee card as steps, one real listing as a solid dot,
  the same listing one step down as a hollow dot, and the riser between them in blue: the
  finding is the only thing in the accent.
- **Ten thousand years.** The Monte Carlo: faint paths from today fanning out, settling into
  P10, median and P90 and a soft band that openly includes the bad end. Never converges on
  one triumphant number.
- **The aging cliff.** Storage plus the aged-inventory surcharge by age, the day-271 step in
  blue.

Every chart is baked into the page as its finished still frame (`scripts/build-pages.mjs`),
so a visitor without scripts sees the result. Line weights, the band's wash and timings are
tokens (`--line-*`, `--mc-*`).

### Motion

One draw-in, then still. A chart plays once when it scrolls into view: paths sketch in
left to right over about two seconds on an ease-out, fade back to almost nothing, then the
band fills over 0.4 s. It never loops and never asks for attention again. Under
`prefers-reduced-motion`, or when the page's script never arrives, the still frame is all
there is.

The same rule, since 2026-10-01, for everything else that moves (`/assets/site.js`): a
section's parts rise into place once as they arrive (`data-reveal`, 20 px, under a second,
staggered a beat apart); the true-today numbers and the scoreboard's total count up once to
the figure the page already prints (`data-count`); the scoreboard's bar fills to the bill
and past it; each course cover draws its line. Nothing loops and nothing moves again.

**Nothing is ever blank for want of a scroll** (the spec's contract for the Monte Carlo:
"before it fires, show the finished still frame"). Every chart, section and number is in the
HTML as its finished still frame. The script puts one back to its start only while it is
still below the screen, within a screen of arriving, and plays it as it arrives; what is
on screen at load, or what a visitor jumps past, stays as it is. The hero's chart is the one
that draws as the page opens (`data-play="load"`). `scripts/build-pages.test.mjs` fails any
rule that hides content without that.

### The pieces a page is built from (since 2026-10-01)

In `/assets/hubricon.css`, so every page draws them the same way:

- **The exhibit** (`.exhibit`, `-head`, `-body`, `-cap`): a chart framed as an instrument, with a
  header row that numbers and names it ("Fig. 2 · Ten thousand years of this one listing") and
  carries its label box. A hairline, never a shadow.
- **The proof strip** (`.numbers`): four numbers that are true today, each saying what it counts.
  Never a client count or a result until one exists.
- **The go-card** (`.go-card`, `.go-k`, `.go-to`, `.go-badge`): a card that links somewhere. Only
  the call is a button (`.btn`, `.btn-lg`); everything else that goes somewhere is a card or a link.
- **Two-tone headlines** (`.tone`): the claim in ink, the turn after it a step quieter.
- **The display-xl size** (`--t-display-xl`): the one or two lines a page is remembered by.

The home page's hero carries the Monte Carlo as mood, wide and muted behind the headline, and the
case study's third visual is the aging strip (`agingStripSVG`): one unit's clock from today,
the day-271 band in the accent, the visitor's own calendar dates under the day marks.

Built from data in `scripts/site-blocks.mjs` (since 2026-10-01):

- **The course tile** (`.tile`, `.tile-cover`, `.tile-feature`): a night cover drawn from the
  house visuals in miniature, then the facts. One cover per course, one motif each: the
  staircase (fees), the waterfall with one bar in blue (the money you can't see), the cash
  trough below zero in blue (capital and cash), the profit curve with its peak in blue
  (pricing), the fan (decisions under uncertainty), the margin bars with the gap in blue (the
  operator's math). A live course is a link; a planned one is labelled Planned and links nowhere.
- **The video slot** (`.film`, `.lesson-video`): the space a video will fill. Empty, it says
  what will play there, in the future tense, and names its chapters (the case-study film's
  five beats, from `data/library.json`) rather than redrawing a chart the visitor has just
  read; full, it plays.
- **The results wall** (`.wall-frames`, `.frame`): a client's own words beside their Record,
  with consent. Off every page since 2026-10-01 evening (the founder: a wall that reads zero
  "only hurts us" for now); the piece is kept, and goes up with the first client who says yes.
- **The call** (`.calls`, `.call`): a call the engine made and what happened after, side by
  side in display type, the store study's three on the home page and on `/case-study`. A miss
  is stated beside it, never left out.
- **The course strip** (`.lib-strip`, `.strip-tile`): every live course as a small cover and a
  title, the home page's education band; on a phone, one row that swipes inside its own box.
- **The receipt** (`.rcpt`): a move, how we know, the dollars called before, measured after,
  and what they count for under the rules.
- **A hash** (`.hash`, on `/verify` and the printed Record): set in Inter with
  `font-feature-settings: "zero"` and tabular numerals, in groups of eight; never a monospace face.
- **The course's email field** (`.join-tile`): optional, since every lesson is open (the
  founder's call, 2026-10-01). On /learn's featured course card under "Start lesson 1, no email
  needed", under each course's start and at the end of its last lesson; never on the home page. One field marked
  Optional, its own outline button ("Send it to me →"), one line of what follows and the privacy
  link. It never moves the reader; it says what happened. The call is the only button on the
  home page, which carries no form.

### Labels that never come off

Every proof screen names its source: **Modeled from public data**, **Simulated**, **An invented
example**. It says what the figure is, never what it isn't (the founder, 2026-11-29: "I also
don't want to tell them that it's not"; `CLAUDE.md`, "Each thing says what it is"), so the old
"· Not a client · Not a result" halves are gone. Every estimate says "estimate" beside it. Ranges, never points, rounded down. An
illustration says it is one.

### Email (since 2026-10-01)

Every client email has one look, the site's in an inbox: set in Inter, -apple-system,
'Segoe UI', Roboto, Helvetica, Arial, sans-serif; ink #0a0e17 on white, #3b4250 for what is
secondary; one hairline #e4e7ec before the sign-off; the button in ink with the one 10px
radius; 520px wide; Hagen's signature. No blue except on money. The values live in one place
per language: `lib/tool_email.js` (EMAIL_*) and `engine/src/hubricon_engine/onboarding.py`
(EMAIL_*).

### /start: read free, pay, upload (amended 2026-11-28; the referee, 2026-11-29)

The founder's goal of 27 Nov 2026, in his words (`docs/agents/CONTEXT.md`): "we will need to
have a landing page without calendly where they just pay on the spot and get instant set up
and value." `/start` is that page (`start.html`, `assets/start.js`, `lib/start.js`, and
`lib/bank.js` for a bank statement). On 29 Nov 2026 the founder made Hubricon the referee of an
owner's money moves, starting with what he charges and what he pays. Since 4 Dec 2026 (task 10
fix) /start speaks to a wholesale distributor: it reads his invoice export first and names the
four columns Hubris reads (the customer, the invoice date, the product and the amount), with a
bank's CSV and a Shopify or Amazon export each one fold down. The five typed numbers, an A/C
shop's, are in `archive/start-five-numbers-2026-12-04.html`. On it, the rules above change in
four places, and nowhere else:

- **The button.** On /start the one button reads **Start my Record →** and opens Stripe's card
  page (`POST /api/checkout`); under it, word for word, the price line from `data/offer.json`: *$1,000 a month. $1,000 today, then only a month that's brought you $1,000 in sales or savings.* (since 2026-12-13; from 2026-12-12 "a month that's made you $1,000", which claimed more than the Record counts; from 2026-12-06 it promised the $1,000 back) It does not read "Book your call →"
  and does not go to `/apply`: there is no calendar and no booked call anywhere in the flow.
  After checkout the one button is **Set up Hubris →** for a distributor (an invoice export, or
  the card saved on a Meet's own link: it opens the owner app's setup, and the page asks for no
  file), or the upload's own (**Send my files →** for a bank statement, **Send my Products
  file →** for Shopify, or **Open my upload page →** for Amazon). Every other page's button
  leads here.
- **One page, four states, one button each.** A, arrive: the headline, two short lines, one drop
  zone, the four columns it reads, and a bank's CSV and a store's export, each one fold down.
  B, their numbers: what the file shows, read in this browser and
  nothing uploaded, with the calls Hubricon would make first, beside the button and the payment
  line. C, card saved: for a distributor, the way into setup (01 your sales, 02 your bank, 03
  your rules, in the owner app); for the others, the files, sent (a bank file only as its dates,
  descriptions and amounts).
  D, not paid: their numbers and the button again, under one line that says only what the
  server confirmed. Each state is a headline of at most eight words, at most two short lines
  and one button; what the $1,000 buys and the objections sit below the fold, one line each.
  No bar and no tabs: once someone is paying, nothing else is offered, as on `/apply`.
- **The second the card is saved (amended by the founder, 2026-11-30).** Hagen: "harp on the
  instant value that a customer gets as soon as they pay ... instant wow factor and the instant
  dopamine of what I'm going to be able to do for them." So State C opens on the buyer's own
  reading, kept in his browser from State B, read back as where we start (`lib/start.js`
  `paidModel`):
  - a flag that the card is saved and the first $1,000 charged today (since 2026-12-06; it read *Card saved · $0 charged today*);
  - what goes out on repeat a year, in giant blue (`repeatModel`), but only when it is at least a
    year of the fee (`yearLead`); otherwise the first call leads;
  - the first call as a card, with its payee, its dollars and the move;
  - a four-step rail: card saved and the first $1,000 paid, send your file, the first sealed call
    (which charges nothing), and each month after charged only once $1,000 is proven in it (since
    2026-12-12; from 2026-12-06 it ended on the $1,000 back in full if the first 30 days didn't prove it);
  - then the upload, the next 30 days of autopays "expected from your file's pattern", and the
    next calls on the list.

  B leads with the same yearly figure. Nothing on it is new: every figure is the file's. The
  figure counts only fixed charges that still repeat. It leaves out:
  - payroll, loans and bills that move with use;
  - taxes, and a card's own bill;
  - a processor's own series, because its fees are counted once, as card fees;
  - anything that stopped before the file's end.

  It names one span at most, the first 30 days, which the first $1,000 covers. C is the
  plain upload screen in three cases:
  - nothing was kept (another device, or a reading over a day old);
  - the server says the card was charged;
  - the client is no longer waiting for a first call.

  So no line about today's charge is printed for a client who is past it.
- **Numbers.** No figure the visitor's own file did not produce. Each says which file it came
  from, and "estimate". The price is ink; blue only on a figure that is the visitor's money.
  No refund is promised (the founder, 2026-12-12, replacing the money back of 2026-12-06): the first $1,000
  starts it, and after that only a month that's brought the client $1,000 in sales or savings is charged. Never "guarantee",
  "risk-free" or "money-back guarantee": the term says what it is.
- **Layout only.** The page's own `<style>` holds layout and nothing else. Every face, size,
  colour and line is `/assets/hubricon.css`'s, and the pieces are the shared ones (the course
  pages' "your numbers" box and drop zone, `.steps`, `.numbers`, `.scope`, `.fold`, `.btn`), so
  a change to the system lands on /start without an edit. Each section carries an id and a
  `data-band` (arrive, numbers, paid, not-paid, stack, objections).
  `scripts/start-page.test.mjs` checks all of it.

## Retired 2026-09-30: the night system

From 2026-09-25 to 2026-09-30 the site ran on Night `#050A1F`, Signal amber `#FFC000`,
receipt paper, Anton and IBM Plex Mono, with the stamp, the seal, the receipt and the
low-key still life as its icons. The spec retired it for the funnel ("the Rockefeller
reading a ledger feeling"). The old home page and /apply are in `archive/`; the full
description is in this file's git history (`git show ea46b1b:BRAND.md`). Every served
page is on the tokens now (/manifesto was the last, rebuilt 2026-10-01; /method and /results
redirect). The assets below are kept for the archive and the content pipeline, and since
2026-10-01 they are not deployed (`.vercelignore`: `brand`, and `hagen.jpg`, because the
founder is off camera).

## The asset inventory

All in `brand/`, generated with Higgsfield on 2026-09-25 (≈50 credits in all). Job ids
let anyone regenerate or vary them.

| File | What | Higgsfield job |
|---|---|---|
| `hero-printer.mp4` / `.webm` | The hero film: a receipt printing, 6.5 s seamless loop, 533 / 270 KB | `65e6b47d-0fc0-4a13-8a67-2a6ac4c66b22` (Kling 3.0 pro) |
| `hero-printer.webp`, `-960.webp` | The film's first frame, the poster | from the film |
| `stamp-proven.webp` | A receipt stamped PROVEN | `434319cf-beef-4c62-9540-3b748160a897` |
| `stamp-void.webp` | An invoice stamped VOID | `d29eefbe-555a-4851-aadc-f15697a30f22` |
| `stamp-tool.webp` | The steel hand stamp and red ink | `713ca885-def4-47fc-ab66-98f763f0e0cf` |
| `seal-wax.webp` | An amber wax seal pressed with an H | `72fcf333-3146-44c6-a4e2-fd133fe8b21f` |
| `caliper.webp` | A caliper on a shipping box: measured | `518ef383-fb16-444e-b3a7-7ce7dac52418` |
| `warehouse.webp` | The manifesto's opening, the aisle at night | `b8a20e08-d5f6-4db8-813f-acb617c85b0a` (Soul Cinema) |
| `warehouse-aisle.webp` | The same, symmetric (spare) | `a8ac0b65-fcd7-401d-920b-d68ebcf71b34` |
| `ribbon.webp` | A receipt ribbon in the dark (spare) | `f546607b-5322-4e2c-8a44-e7014e222a86` |
| `film-paid-on-proof.mp4` | The brand film, 22 s, silent, 1280×720, 2.7 MB: receipt → stamp → PROVEN → VOID → warehouse → seal → "Paid on proof." On /manifesto, click to play | shots `f9052bbe-f545-4556-a352-c37fd2bc4849` (the strike, from still `beb5f46c-995f-4779-b859-24318aa700dc`), `8547f933-c2b3-44a5-aa2b-29e44f600490`, `72da9f32-51da-4179-ac74-d753bc0ccd7a`, `91c90609-27a6-454b-ac45-5e30654609db`, `0d83402e-4fea-48af-8012-707c55c52e0b` |
| `film-poster.webp` | The film's poster, the stamp about to strike | from the film |
| `/og.png` | The share card, rendered from `scripts/og.html` | — |

The printer still the film starts from is job `855b9fe1-772c-4b76-89c2-e74923e8ac5e`.

**Masters live outside the repo**, so git stays light: `~/Hubricon/brand-assets/`
holds the film at 1920×1080 (`film/paid-on-proof-1080p.mp4`, 9 MB), a 1080×1080 cut for
square feeds (`film/paid-on-proof-square.mp4`), the hero's source clip, and every still
at full resolution (`stills/`, 2–3K PNG). The film's supers and end card are HTML
rendered in the site's own fonts, not generated text, so they can be re-cut with new
lines in minutes (Anton, white with the key phrase in amber, bottom left).

## The founder

The founder's photograph is off the home page by decision (2026-09-25): Hubricon is
presented as a company with a method, not a person with a pitch. The founder's name
stays where the law and the terms need it (terms, privacy) and in the structured data.
Since 2026-09-30 the face is off camera everywhere (settled in `HUBRICON_SPEC.md`: the
math has no age, the brand carries the authority), so the founder's welcome video is off
/apply too (`archive/apply-2026-09-25.html`). Videos use the founder's voice, recorded
first and later an ElevenLabs clone trained on those recordings, never a stock voice.

## The film's lines

1. Every move gets **a receipt.** (the printer)
2. Called **before** it goes live. (the stamp, about to strike)
3. Measured on **your own** reports. (PROVEN)
4. Short of the Record? **No bill.** (VOID)
5. Managed Profit for Amazon & Shopify brands. (the warehouse)
6. The seal, then the end card: **Paid on proof.** HUBRICON.COM

## Brand plays not yet run

Ideas that fit the system, for when there is budget and a reason. None is live.

- **The stamp in the mail.** A real steel VOID stamp sent to a short list of founders
  with one card: *"For the next invoice that can't prove itself. Ours voids itself."*
  The most Liquid Death thing a B2B service can do without losing its seriousness.
- **The Record, published.** When the first client consents, the case study section
  renders on the home page from `public_case_study()`; that moment is the brand's real
  launch and deserves its own film.
- **The Hubricon Index.** A public, dated index of what Amazon's fees did this quarter,
  built from the fleet detector and the published rate cards (see `MONOPOLY.md`,
  network effects). Owning the reference number is owning the category.
- **"Show me the Record."** The question as a campaign line, once there is a Record to
  show.
