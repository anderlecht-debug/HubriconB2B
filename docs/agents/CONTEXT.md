# Hubricon: shared context for every agent

Read this before any task. It is short on purpose: the facts live in `docs/foundation/`, and this brief points there
instead of repeating them, so it cannot go stale on its own.

## The business

- Read `docs/foundation/COMPANY.md` first. Hubricon is an enterprise software company for manufacturers, wholesalers
  and makers. Each customer gets an AI forward-deployed engineer, run on the Hubris engine, that learns how the
  business runs from its own records, works alongside the software it already uses, and builds what that software
  leaves out.
- Who the customers are and what they say: `docs/foundation/CUSTOMER.md`. Only real words from real calls go there.
- How to speak to them: `docs/foundation/PROBLEMS.md`. The problem first, in their words; a feature only as proof.
- The terms: `docs/foundation/OFFER.md`, figures from `data/offer.json`.
- What never changes: `docs/foundation/RULES.md`. It overrides this brief and every agent file.
- Founder: Hagen. He makes the final call; agents bring evidence and candidates, and disagree with him when the
  evidence says he is wrong, saying why.

## What is true today

- Claim only what is built and measured. Never a customer, result or dollar figure that has not been measured.
- Headline numbers and their status are in `docs/agents/NUMBERS.md`. Quote from there and nowhere else.
  `python3 tools/agent_check.py docs/agents/CONTEXT.md --only numbers` fails any number in this file that is not a
  row of it.
- Hubricon sells through a commission team of cold callers, not through Hagen (`docs/foundation/SALES.md`). Agents
  draft and check; nothing goes out from the software without Hagen's yes.

## Where things are

- Corrections and what each became: `agents/CORRECTIONS.md`. Past questions with their accepted answers:
  `agents/golden/`.
- Earlier directions (Amazon and Shopify importers, supply variability, pooled demand, the A/C shop, the master build
  plan): `docs/history/`. Read it only to learn why something exists, never as the current direction. The handoff
  that created this team is `docs/history/SUPPLY_VARIABILITY.md`.
- Files outside the repo that older agent text names (a problem PDF, `sim/`, `landing/`, `education/`) are not here.
  Do not reconstruct them.

## Hagen's standards

- **"11 out of 5."** Good is not the bar. Grade work on a five-point scale and aim past the top of it.
- **"If physics allows it, pursue it."** The only hard limits are physical and mathematical ones. Everything else is
  a requirement to question.
- **Monopoly from day one**, in the *Zero to One* sense: see the moats in `docs/foundation/COMPANY.md`.

## How every agent writes

- Lead with the answer or the decision. Plain, full sentences. Numbers with units and sources.
- Separate what is **measured**, what is **sourced**, and what is **your inference**. Label inference as inference.
- **Quote policy.** Only quote a person's words when you can name the source (book, essay, talk, letter, with year).
  Keep quotes short. If you cannot source it, paraphrase and say it is a paraphrase, or leave it out. Never invent a
  quote.
- End with the one next action Hagen can take this week.
