# The reading: the owner's own page, and Hagen's black box

Hagen, 30 Nov 2026: "They should have their own problems right in front of them... it needs to give
them that wow factor and tell them exactly what they've been missing." (Hagen, message to Claude
Code, 30 Nov 2026). Eight of the nine agents designed it the same day: designer, offer, copy,
engineer, physicist, statistician, first customers, strategist. Their memos are not in the repo;
what they decided is below and in the code.

## What the owner gets

One link, texted from Hagen's phone: `hubricon.com/r/<token>`. No login, no app, no file.

1. **This week:** one move he can make with one phone call, what it is worth a year, and his own
   statement lines under it. Two buttons: "I'll do it" and "Not this one".
2. **What your statement shows:** up to three things that change a decision he is about to make
   (the short month and the next month with an extra payday; the money that comes in by card,
   whose fee is on the processor's statement; the supply house's share of every $100 in [inference: a share, $100 is the unit]).
3. **Coming next:** the next paper each bigger move needs (the processor statement, a few supply
   bills, his prices), each as a photo by text.
4. **Everything we read:** the whole statement, folded.

Every finding opens in place to "Why we say this" and "Show me the lines": his own rows, the
arithmetic and the rule. See the invented example at `/reading-example`.

## What Hagen does

```
node scripts/tie-statement.mjs ...                # only when the statement came as photos
node scripts/reading.mjs draft <statement.csv> --code <code> --owner <first name> [--photo] [--prices "Tune-up=89"]
# open brands/<code>/black-box.html: his page, every rule, every sentence and who wrote it, what was held back
node scripts/reading.mjs publish <code> --client <client uuid>   # names whose it is, and stops
node scripts/reading.mjs publish <code> --yes     # sends it to that client for good; prints the text to send
node scripts/reading.mjs reissue <code>           # a lost phone: his old link stops, a new one is printed
node scripts/reading.mjs box <code>               # later: what he opened and tapped
```

## The guard

Code computes every number and writes every sentence (`lib/reading.js`). Wording from Hagen or a
language model can be laid over a sentence (`reading.mjs words`), and is kept only when it holds no
number, and no number word, that the code did not write, no banned word, and no season on under
13 months of statement [sourced: council/stein.md, the statistician's rule]. A page whose sentences fail the guard is never served. The guard checks
numbers and words, not meaning: Hagen reads every reworded sentence before `publish`.

## What it holds back, and says only to Hagen

Seasons (13 months) and a cash forecast (12 months) [sourced: council/stein.md], his card rate (the processor's statement), a raise
(his prices). The owner's page never says what it lacks: it says what comes next and what it needs.

The link is his key. Anyone he forwards it to can see the page; Hagen can replace it.

## Next action

Hagen says yes to applying `supabase/migrations/20261201000001_readings.sql` (it touches production).
