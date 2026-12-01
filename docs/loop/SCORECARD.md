# The scorecard: what 5 out of 5 means

The loop's one target (Hagen, 2026-11-30): "Making sure there's product market fit first and
foremost. And that will be the 5 out of 5. I want 5 out of 5s on every part of the website
across the board. From the homepage to the education to every single part of the website."
And: "completing the cold calling engine and actually sourcing better, more likely to answer,
and more likely to need our product."

The buyer every grade is held to: **the owner of a small DFW A/C (HVAC) contracting business who
answers his own phone, decides alone, and can pay $1,000 a month by card on the call** (see the
goal of 27 Nov 2026 in `docs/agents/CONTEXT.md`, and the offer of 29 Nov in `HUBRICON_SPEC.md`).
A page that would score 5 for an Amazon brand and 2 for him scores 2.

## How a surface is scored

Nine lenses, one per agent in `.claude/agents/`. Each lens is scored 1 to 5 with one line of
evidence labelled measured, sourced or inference. **The surface's score is its lowest lens.**
The nine are reported side by side and never averaged (Hagen, 23 Nov: "Keep the six scores
separate. Do not average them.").

| Lens | Agent | 5 out of 5 means |
|---|---|---|
| Want | `graham-first-customers` | It is built for the A/C owner above, in his words, and it moves him one step closer to paying. A thing nobody on a call would use scores 1. |
| Offer | `hormozi-offer-architect` | Dream outcome named in his words; likelihood shown with proof that exists; time to first value and effort near zero. Nothing he would feel stupid saying no to is missing. |
| Words | `schwartz-copy-chief` | The headline names a pain he already feels, at his awareness level. Short words. A stranger reading it once can say what Hubricon does. |
| Obvious | `jobs-product-designer` | One answer in ten seconds, the reason in a minute, the full maths for the skeptic. He can repeat it back. Nothing on it that changes no decision. |
| Deleted | `musk-first-principles-engineer` | Every element has a reason with a name on it; the fewest steps, clicks and words that still do the job. Loads fast at 390 px. |
| Sound | `factory-physicist` | Every figure obeys the arithmetic it implies; every estimate names its inputs. |
| Honest maths | `stein-estimation-scientist` | No gain without a baseline; uncertainty shown where it exists; invented examples say so. |
| Ours | `thiel-monopoly-strategist` | It says something only Hubricon says, and builds toward what a latecomer cannot copy (the Record of graded calls, the network, the brand). Generic "AI for small business" scores 1. |
| True | `feynman-red-team` | Nothing untrue, nothing that claims more than it is, nothing that announces an absence (CLAUDE.md, "Each thing says what it is"). `npm test` passes, `says-what-it-is.test.mjs` included. Any untrue sentence makes the whole surface 1. |

Anchors for every lens: **1** wrong or harmful, **2** works but a stranger would not get it,
**3** good, **4** better than anything comparable he has seen, **5** nothing left to cut or add
that the evidence supports. A 5 needs the grader's evidence line to say why 4 is not enough.

## The order of work: PMF first

Product-market fit is measured on calls, not on pages. The bar stays the one already set: **3
clients renewed past their first month at full price** (`pmf_scoreboard()`). No code moves that
number. Code moves the odds. So the loop works in this order, and a lower tier is only worked
when every surface above it is at 4 or better or is waiting on Hagen:

0. **The service itself** (Hagen, 2026-11-30: "the issue is the service itself... create a service
   worth that much money. while still giving them what we've already built... What features will
   make it worth $1,000 a month?"). Jobs 3, 4, 5 and 11 showed no page lifts Offer past 2 while the
   money the service finds for a typical shop is under the fee. So the first tier is now features
   that find, collect and prove more than $1,000 a month from the owner's own customers and
   bank, with the Record grading every dollar. The spec is `docs/offer/WORTH_1000.md`.
1. **The cold-calling engine** (the PMF instrument)
   - **Sourcing.** A list of DFW A/C businesses ranked by *likely to answer* (the owner is the
     licence holder, one or two licences, a small shop) and *likely to need it* (signals that
     money is leaking: age of business, size, public complaints or reviews about billing,
     seasonality). Public data only (TDLR licence records, the Texas open-data portal, the
     business's own website). No paid lists (D17). Lists name real people, so they live in the
     gitignored `leads/` folder and never go into git; the code that builds them does.
   - **The call.** What Hagen says, what he shows, and the one link that takes the owner from
     "yes" to a saved card on the same call (/start, /money, the call link). Every step on the
     call that can be deleted is.
   - **The call log.** Dials, answers, pitches, links opened, cards saved, paid, renewed, and
     what the owner said word for word, kept where Hagen can log a call in one tap and read the
     funnel every evening. This is how PMF is measured; until it exists the loop is flying blind.
2. **The money path:** `/` (home), `/start`, `/offer`, `/money`, `/reading-example`, the owner's
   reading page `/r/<token>`, checkout and `/welcome`.
3. **Proof and trust:** `/how-it-works`, `/case-study`, `/verify`, `/honesty`, `/your-data`,
   `/terms`, `/privacy`, `/manifesto`.
4. **Education:** `/learn` and every course and one-page card under `learn/`.
5. **Everything else served:** `/call`, `/lateness`, `/intake`, `/portal`, the MCP connector's
   answers.

## Current scores

The planner keeps this table current from the graders' reports. "—" means not graded yet.
A score only counts when a fresh grader that did not see the work gave it (section 4.1 of
`SUPPLY_VARIABILITY.md`).

| Surface | Want | Offer | Words | Obvious | Deleted | Sound | Honest maths | Ours | True | Score | Graded |
|---|---|---|---|---|---|---|---|---|---|---|---|
| The service: worth $1,000 a month | — | — | — | — | — | — | — | — | — | — | — |
| Sourcing | 3 | 3 | 3 | 4 | 4 | 4 | 4 | 3 | 4 | 3 | job 1, 2026-11-30 (#36, draft) |
| The call | 3 | 2 | 3 | 2 | 2 | 4 | 3 | 2 | 2 | 2 | job 3, 2026-11-30 (True 2: /start says the founder alone reads photos; /privacy says Claude helps) |
| The call log | 4 | 3 | 4 | 4 | 3 | 4 | 3 | 3 | 1 | 1 | job 15, 2026-12-01 (#34; True 1: two untrue sentences, a data-loss path; job 22 on it) |
| / | 3 | 2 | 3 | 3 | 3 | 4 | 3 | 3 | 4 | 2 | job 7, 2026-11-30 |
| /start | 3 | 2 | 3 | 2 | 2 | 3 | 4 | 3 | 3 | 2 | job 9 before-grade, 2026-11-30 (on #33) |
| /offer | 3 | 2 | 2 | 3 | 3 | 3 | 3 | 3 | 4 | 2 | job 11, 2026-11-30 (#35, draft) |
| /money | 3 | 3 | 3 | 3 | 3 | 4 | 4 | 2 | 3 | 2 | job 18, 2026-12-01 (#44, draft) |
| /reading-example | 3 | 2 | 3 | 3 | 3 | 5 | 4 | 3 | 4 | 2 | job 4, 2026-11-30 |
| /how-it-works | — | — | — | — | — | — | — | — | — | — | — |
| /case-study | — | — | — | — | — | — | — | — | — | — | — |
| /verify | — | — | — | — | — | — | — | — | — | — | — |
| /honesty | — | — | — | — | — | — | — | — | — | — | — |
| /learn and courses | — | — | — | — | — | — | — | — | — | — | — |
| Legal and data pages | — | — | — | — | — | — | — | — | — | — | — |

## What no grade may do

- Count a simulation, an invented example or an agent's opinion as evidence of PMF.
- Raise a score because the change was large. A 5 is about the buyer, not the effort.
- Grade work the grader watched being made.
