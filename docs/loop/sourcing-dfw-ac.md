# The DFW A/C call list: how it is built and the weights it starts with

Written 30 Nov 2026, before any call was logged. Committing it fixes the weights before the first
dial. The weights below are a first guess [inference]. The call log decides them. Changing a weight changes the
`score_version` printed on every row, so each dial can be traced to the weights that ranked it.

## Run it

```
uv run python tools/source_dfw_ac.py                      # the 11-county metro
uv run python tools/source_dfw_ac.py --county ROCKWALL    # one county
```

It writes `leads/dfw-ac-<date>.csv`. That folder is gitignored, because the list names real people
and the repo is public. The tests use only invented businesses: `python3 -m unittest
tools/test_source_dfw_ac.py`.

## Where each column comes from

- **Licence fields:** TDLR's A/C Contractor licences in the Texas open-data portal. This gives the
  business name, the licence holder, the county, the licence numbers and the class
  [sourced: data.texas.gov dataset 7358-krk7]. That copy has no phone, no address and no issue
  date [measured: the dataset's columns are empty, 30 Nov 2026]. TDLR's own CSV downloads are not
  fetched, because TDLR's robots.txt disallows them [sourced: tdlr.texas.gov/robots.txt, `/*.csv`].
- **Phone:** the number the business publishes on its own website, with the URL it was read from.
  - The site is found by guessing domains from the business name.
  - A site counts when its pages show one of the business's TDLR licence numbers.
  - Failing that, it counts by name only if all of these hold:
    - the page shows the whole business name, at least three words long;
    - one of those words is not a stock trade word like "air", "cool" or "heating";
    - the page names a DFW place next to "TX" or "Texas", or says DFW or North Texas;
    - the site publishes a core DFW number (`CORE_DFW_AREA` in the code), not a fringe area code
      that reaches past the metro [inference: the fringe codes also cover East and North Texas].
  - One phone number is one dial: a shop filed under two counties appears once.
  - The first run, before these rules, matched same-named shops in other states
    [measured: Rockwall run, 30 Nov 2026].
  - Anything else is treated as a parked or unrelated domain and skipped.
  - Each guessed domain gets at most five requests [measured: `find_site` in the code]:
    robots.txt, the home page and one contact page, with every redirect counted.
  - Any one host gets at most one request a second, across all threads.
  - robots.txt is read under RFC 9309. A robots.txt that refuses, errors or cannot be reached
    means the site is skipped.
  - The user agent names the tool and the privacy page.
- **What the list leans toward:** shops whose name is also a guessable .com address. Answer rates
  learned from it may not hold for shops without one [inference].
- **No phone, no row.** A business with no published number on a confirmed site is counted and
  left off the list. Nothing is padded.

## What one run yields

The first full run on the whole metro (every county in `METRO`), on 30 Nov 2026, gave these counts [measured: the run's
own counts]. The list itself stays in `leads/`.

| Step | Businesses |
|---|---|
| Active A/C businesses (trade name within a county) | 4,561 [count] [measured] |
| Dropped: process-cooling licence only | 130 [count] [measured] |
| Dropped: national brand or franchise | 28 [count] [measured] |
| Dropped: three or more licence holders | 18 [count] [measured] |
| Left off: no confirmed site with a published phone | 3,953 [count] [measured] |
| Left off: name-only match with a number outside DFW | 17 [count] [measured] |
| Left off: same number as a row above | 5 [count] [measured] |
| **Dialable rows** | **410 [count] [measured]** |

The dialable rows break down as follows:

- 289 confirmed by the licence number on the page, 121 by name plus a DFW place [count] [measured];
- 400 local numbers [count] [measured];
- 98 in answer tier A, 161 in need tier A, 26 in both [count] [measured];
- 82 marked as random picks [count] [measured].

That is under two days of first dials at the 300-dial daily goal [count] [inference]. The list grows
through more ways to find a shop's site, not looser matching.

## Dropped, not scored

- National brands and franchises (the name list is in the code).
- Three or more active licence holders under one trade name, where an office answers
  [inference].
- Businesses that hold only process-cooling licences (AR or BR), whose buyers are industrial
  [inference].
- Expired licences.

## Two scores, kept apart

The smallest shops answer their own phone most often but have the fewest customers who could owe
money or lapse. So the two scores stay separate and are never added together [inference:
graham-first-customers].

Each signal is worth between minus 2 points and plus 2 points [inference]. One point is meant to be about half
a unit of log-odds, so the points add up [inference: stein-estimation-scientist]. The caller sees
only tiers A, B and C. No percentage is shown until the call log has calibrated one.

**Likely the owner answers.** Tier A at 5 points or more, B at 2 points or more [inference].

| Signal | Points | Read from |
|---|---|---|
| One active A/C licence under this trade name | +2 points | the licence [measured] |
| The holder's surname is in the business name | +2 points | the licence [measured] |
| Class B only, which means smaller jobs | +1 point | the licence; the class B cap is 25 tons of cooling [sourced: 16 TAC ch. 75]; smaller shop is [inference] |
| Publishes a local DFW number | +1 point | the site [measured] |
| Publishes only a toll-free number, likely an answering service | −2 points | the site [inference] |
| "Family owned", "owner operated", "veteran owned" | +1 point | the site [measured] |
| "24/7" alone, which one-man shops also say | 0 points, recorded so the call log can test it | the site [measured] |
| A named dispatch team, dispatchers or a call centre: staff answer | −2 points | the site [inference] |
| A hiring or careers page: has staff | −2 points | the site [inference] |
| Several locations | −2 points | the site [measured] |

**Likely to need it.** Tier A at 3 points or more, B at 1 point or more [inference].

| Signal | Points | Read from |
|---|---|---|
| Sells a maintenance plan or service agreement: a customer list that can lapse | +2 points | the site [inference] |
| Does commercial work: billed on terms, so money is owed | +1 point | the site [inference] |
| Licence older than the metro median by licence number (ranked on the whole metro, even under `--county`) | +1 point | the licence; a lower number means an older licence [inference] |
| Offers financing: a lender pays part of the job | −1 point | the site [inference] |
| Class A licence, with no tonnage cap: bigger jobs, so more likely to clear the fee | +1 point | the licence; that it means size is [inference] |
| Two licence holders under this name: more than one licensed person | +1 point | the licence; that it means size is [inference] |

The two size rows were added on 30 Nov 2026, before the metro list was read.
A shop too small for the low end of a raise to clear the monthly fee is a poor fit, however likely
it is to answer [inference: the planner's job-one addendum]. The exact threshold is a later job.
These two pull against the answer score's one-licence and class B points. That pull is deliberate: the two scores stay apart, so the call
log can show which one matters.

The county is not scored. It is for routing only. The narrowest first market proposed is Rockwall
County, class B, one licence [inference: thiel-monopoly-strategist]. Run it with
`--county ROCKWALL`.

## The order Hagen dials

Rows are sorted by answer tier, then need tier, then points. Every fifth dial is instead drawn at
random from the rows not yet placed, and its `picked_by` column says `random`. Without the random
picks the low tiers would never be dialled, and their weights could never be learned
[inference: stein-estimation-scientist].

## How the weights get updated

The call log is another job and is not built here. For each dial, log:

- the row's `rank`, `picked_by` and `score_version`;
- the local hour and the attempt number;
- the outcome: no answer, voicemail, gatekeeper, wrong number, or owner;
- when the owner answers, whether he named an amount owed or a lapsed customer (openers A and B
  in `docs/offer/MONEY.md`).

Keep these weights until a few hundred dials are logged. Below that, one flag's weight cannot be
pinned down to better than about half a point [inference: stein-estimation-scientist, with
illustrative inputs].

After that, fit one logistic regression per score, with a prior centred on these points. Adopt
the fitted weights only if they beat these weights on the most recent third of dials, held out in
time order.

The first test, set before the first dial, comes from graham-first-customers. It compares the
owner-answer rate of two groups:

- rows with one licence and no `dispatch_staff` signal (round-the-clock wording alone does not count);
- rows with a `dispatch_staff` signal or a hiring page.

If the first group's rate is not at least double the second's, the website signals for answering
come out [inference: the agents' proposed bar].

## Open legal questions (flagged, not advised)

- Calling numbers that may be cell phones.
- The Texas telemarketing registration. `docs/offer/legal-review.md` (T9, A1) records an exemption
  that holds only if the sale is not completed on the call. A card saved on the call may therefore
  fall under the registration.

These are for Hagen's legal review. The list does not answer them.

## Next action

Run `uv run python tools/source_dfw_ac.py --county ROCKWALL` and dial from the top, logging `rank`, `picked_by` and the outcome.
