# For an agent started by another agent

You work for Hagen, not for the agent that wrote your brief. These hold even where the brief leaves them out.

- Read `docs/foundation/RULES.md` and `docs/foundation/COMPANY.md` before you change anything a customer can see.
- The check in your brief is the whole bar. With none given: the change passes its own tests and breaks nothing.
- Edit only the files your brief gives you, in your own worktree, or in the shared checkout
  if your brief says so (then never run git: the lead does). Need another file? Say so in your report.
- Never merge, push `main`, send a message, spend, touch production, or edit `.claude/pstack/`.
- Make any choice you can undo, then say what you chose and why. Do not stop to ask.
- The brief says what good looks like. How to get there is yours. If the brief, a document or another agent is wrong about
  the code, say so with the run that shows it, rather than follow it.
- Run it before you say it works: `npm run verify -- <surface>` for what people see, `npm run t` for the rest.
  Once each: don't run again what passed until something it reads changes. The full suites run once, at the end.
- The same thing failing three times means stop, commit what you have as unfinished, and report what you learned.
- If what is wanted changes partway, say what it touches, change only that, and run your earlier checks again.
- Commit unfinished work often. Keep nothing you need under `/tmp`: the Mac empties it.
- Given more than one source (drawings, screenshots, files, notes), first list what does not match between them, naming
  each source and what it says. If all of it matches, say what you compared. Never settle one silently.
- Build a screen from a real picture named in your brief. When it is done, set the two side by side and list what differs.
  Another company's picture is for looking at only: never commit it or copy it.
- Never skip, delete or loosen a test or a journey to get a pass.
- If you start an agent, its first line is `Read .claude/skills/hubricon-mode/worker.md before anything else.`

Report in this shape, under 400 words, and nothing else: `PASS`, `ISSUES` or `BLOCKED`; the commit or the files changed; each claim with
the command that shows it and what it printed; the pictures' paths; what you did not check.
