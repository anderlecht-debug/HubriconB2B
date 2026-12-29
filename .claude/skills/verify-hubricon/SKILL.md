---
name: verify-hubricon
description: Prove a change works by driving Hubricon's real site, booking, demo or signed-in app in a browser on this machine, with pictures. Use before saying any change to a page, the demo, booking or the app is done, and to reproduce a bug.
---

# Verify Hubricon

One command drives the real pages and the real handlers on invented companies. Nothing is sent, charged or stored, and
production is never reached. Any number of runs can go side by side: each takes its own free ports.

## Launch and doctor

There is nothing to start: each journey opens its own copy and closes it. After a new clone run `npm ci`. When a run
looks wrong, first: `npm run verify -- doctor`.

## Drive

```
npm run verify -- list                      every journey and what it proves
npm run verify -- demo                      one surface: site, book, demo, app or admin
npm run verify -- app/kept-list site/page-argo    named journeys
npm run verify -- site --width phone        one width (desktop or phone)
npm run verify                              all of it, about a minute
```

Exit 0: every check held. 1: a check failed, and the line under it says what was seen. 2: it could not run.
While you work, run the surface you changed. Run all of it once before the pull request.

To look around by hand: `node scripts/trial/serve.mjs` opens the signed-in app and prints its address.

## As an owner would

A journey clicks what it was told to. For a review, also use the screen like a person who has never seen it: move a real
mouse, drag a card to an exact day, type and change your mind, press Undo, reload. Then compare:

1. Name the picture the screen should match: a drawing, a screenshot, or the last version Hagen said yes to.
2. Take the same screen at the same width, with the same data.
3. Set the two side by side and list every difference: missing, moved, reworded, another size. Say which are meant.
4. Fix what isn't meant, take the picture again, and compare again. Two rounds, then report what is left.

## Evidence

Pictures and `result.json` are in `.cache/verify/<run>/`, and stay after the run. **Look at the pictures.** A pass says
nothing is broken; it does not say the page is good. For a claim in a pull request, name the journey and paste its line.
To show Hagen, give the picture's full path, or copy it somewhere that is kept: `.cache` is not.

## What each surface covers

| Surface | A person | Proved by |
|---|---|---|
| `site` | opens each public page | the title, every link and jump link leads somewhere, no price |
| `book` | applies, is accepted or told no, picks a time, presses the link to join | the times, the confirmation, the one email written, the page an owner waits on and the room Hagen pastes |
| `demo` | walks every screen; types in the presenter | each screen new, readable, and fits a laptop with no scroll; the name appears; a rehearsal sends nothing |
| `app` | opens every room, says a gap and keeps its list, gives its rows to their people, writes a quote, signs out; desktop only | the list is there after a reload; signed out sees nothing |
| `admin` | Hagen's private page: makes a team, adds a list, practices a call, makes a real one | nothing typed is lost; nothing of a practice call is sent or saved |

Every journey also fails on an uncaught error, a failed request, a broken picture, or a page wider than the screen.

## Add or change a journey

`scripts/verify/journeys.mjs`, one entry each. A new feature brings its journey in the same pull request. Prove it can
fail: break the feature, see it fail, put it back. When a journey fails, the product is wrong until shown otherwise.
Never loosen a check to pass; if the product changed on purpose, change the check to the new truth and say so.

## What it cannot see

Stripe's pages, real email, Google Fonts (blocked, so text shows in the fallback face where Inter is missing), Vercel's
own behaviour, and a real phone. Every room of Hagen's private page is drawn by `node scripts/admin-still.mjs`.
