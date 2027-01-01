# The introduction: how someone new gets used to it

Hagen's words: "Since we won't have forward deployed engineers to teach them how to use the software, we need
to use our own methods. Maybe a contrarian method, or maybe a method that works." (Hagen, by voice, 2026)

Setup ends when Today opens (`docs/build/FDE.md`, "The first hour"). This is what comes next.

## The method

No tour, no video and no tips pointing at buttons. The person does three real jobs on their own business, each worth
doing anyway, and has used every part of the app they need by the end. One job is asked for at a time.

| Job | They do | They now know | Done when |
|---|---|---|---|
| Say the next thing you do by hand | Say one, in Hubris | This is how anything new gets built | It is kept in Hubris, in their words |
| Look up a customer | Search, their biggest customer suggested | One box searches the whole business | A search brought something back |
| Write down something only you know | A note on that customer | What they say is kept and comes back | The note is kept |

- A job counts whenever it happens, started from the card or not, and in any order.
- Today carries the one job to do now and its one button. On the page the job is done on, a line under the bar says
  what to press, the cursor is already in the box, and afterwards the line says what they now know and offers the next.
  It takes its own room and covers nothing.
- Somebody on staff whose Today is empty starts on Your business, where their one job is done: the line stands there from the start, with
  "Put this away" and no way back to an empty Today. The cursor is left alone.
- "Put this away" is always there. The menu behind their initial keeps it as "How to use it", which starts it again.
- **Each person has their own.** Someone the owner adds gets theirs the first time they sign in, with only the jobs their
  role may do (`canOf`): nobody in the business has to train them.
- It teaches the one path: what is missing is said, and their own LLM builds it. The job about a list went on 2026-12-29 with the lists.
- A job with nothing to do it on is left out: no customer on the map, no note.
- A setup sitting shows none, since it has no person yet. It begins with their own sign-in.
- It sends nothing, and uses no AI.

## What was looked at first

| Who | What they do | Taken from it |
|---|---|---|
| Palantir, bootcamps | Customers are "hands-on-keyboard and achieving outcomes with AI in a matter of hours" (Palantir, 2026) [sourced: palantir.com/docs/foundry, platform overview, read 2026-12-22] | The customer does the work, on their own business |
| Palantir, in the product | Walkthroughs: a side panel of steps that moves the user to the right page and keeps their place [sourced: palantir.com/docs/foundry/walkthroughs/overview, read 2026-12-22] | The line under the bar goes with them, and their place is kept |
| Superhuman | Taught every customer by a person, then built it in. Checklists, tooltips and nudges "yielded zero impact"; practice by doing worked, and activation on their own went from 40% to 50% [sourced: First Round Review, "Superhuman onboarding playbook", read 2026-12-22] | Doing, not reading; one opinion on what comes first |
| Nielsen Norman Group | 70 people [count], four phone apps: those shown a tutorial did no better (91% against 94%) and found the tasks harder [sourced: nngroup.com/articles/mobile-tutorials, read 2026-12-22] | No tutorial before the work |
| Chameleon | Tours of three or four steps are finished by 72% and 74%, of seven or more by 16%; ones a person starts by 67%, ones that open by themselves by 31% [sourced: chameleon.io/blog/mastering-product-tours, read 2026-12-22] | Three jobs, and nothing starts until they press |

Where ours differs from Superhuman's: theirs could not be skipped, ours can. An owner who came in to look something up is
never held at a door. [inference] That may mean fewer finish it; the first clients will show.

None of this is measured on our own customers: there are none yet. What to look at once there are: `setup.intro` holds, for
each person, the moment of each job done and whether it was put away.

## Where it is

`lib/intro.js` (whose, which jobs, what is kept), `lib/intro_page.js` (the card and the line), `assets/owner-intro.js` (in
the browser: starts a job, notices it done), `POST /api/owner { intro }` in `lib/owner_route.js`. Kept in `setup.intro`, so there
is no migration. Proved by `lib/intro.test.mjs` and `npm run verify -- app/intro`.

## Next action

Watch the first client's own place in it (`setup.intro`) in their first week, and change the job they stopped at.
