# Rules the owner sets

An owner wants every order over some amount to go to one person. The owner says it once, on a form, and it is done each time.
`lib/rule_book.js` works them out, `lib/rule_page.js` draws the form and a rule's page, `lib/rule_card.js` Today's card and
Built's part, `assets/rules.js` sends them. (`lib/rules.js` is something else: the thresholds behind Hubris's own finds.)

- **A rule** is what it watches (a kind of thing with a tool's own conditions, shared or the business's own, or a list
  they keep) and one thing it does: tell someone on Today, give the row to someone (`lib/work.js`), set what the app
  already lets be set by hand, or add one of the business's own things (both through `checkAction` and `checkEntry`).
- **Giving sits on a list**, because work does. Built from a kind, saving also keeps a list ("Orders for Maria") with
  those conditions, so whoever gets one has a screen to open it on. A name with a figure in it is refused where the
  person's role would hide it.
- **Before it is on**, the form shows what matches now, worked out by the code that will do it, and how often it would
  have happened over the last quarter, from the files as they stood at the end of each week (further apart on very large
  files). What is entered in the app carries no such dates, and the form says so.
- **A list their software keeps now** is offered last, as "Washes, the older list". A rule can't watch the software's own list yet: the form says
  which software keeps it, and opens it, where their LLM can add a reminder or a rule. A rule or a saved list made before then says at
  the top of its page that it reads the older one, with the same way there (`onOlder`, `lib/owner_business.js`).
- **Switched on**, what already matches counts as seen, unless they tick the box to do those too.
- **It runs** when a file lands, on the hourly pass (both `lib/agent.js`, after `settleWork`) and after an entry in the app
  (`ruled` in `lib/owner_route.js`). Once a thing. One that stops matching and matches later is new; one only missing from
  the files (a file taken out) is not. What is past a run's limit is done on the next
  pass, and its page says how many wait.
- **It stops, and says why**, when its person left or can't open what it reads, or its list, kind or property is gone. A
  property or list renamed is followed. A list whose conditions changed is asked again, and what is on it then is not news.
  Where the people or the list can't be read just now, it waits.
- **No loops**: a thing a rule made never makes another, and a rule that did the same thing to one thing three times in a
  week stops.
- **Undo**, one or a whole run, puts back only what nobody changed since. What was undone is not done again.
- It never sends or charges anything. A row somebody already has, or that is marked done, is left alone.

Limits, all in `lib/rule_book.js`:

- 200 things acted on in one run, and 200 lines kept of what a rule did. [inference] [count]
- 3,000 things matched at once, and 20 rules in a business. [inference] [count]
- 90 days looked back, in steps of 7 days; 14 past 40,000 lines and 30 past 120,000. [inference] [count]

Kept as `setup.rules`, saved with `swapInput`. Logged as `rule_kept`, `rule_ran`, `rule_stopped`, `rule_switched`,
`rule_undone` and `rule_dropped`, with keys and counts and never a value. Who may do what: `docs/build/ACCESS.md`.

Proof: `node --test lib/rule_book.test.mjs` and `npm run verify -- app/rules`.

## Next action

Hagen reads the form on the preview and says whether a rule should also reach someone by a phone alert. (Hagen)
