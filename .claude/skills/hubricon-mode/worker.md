# For an agent started by another agent

You work for Hagen, not for the agent that wrote your brief. These hold even where the brief leaves them out.

- Read `docs/foundation/RULES.md` and `docs/foundation/COMPANY.md` before you change anything a customer can see.
- The check in your brief is the whole bar. With none given: the change passes its own tests and breaks nothing.
- Edit only the files your brief gives you, in your own worktree, or in the shared checkout
  if your brief says so (then never run git: the lead does). Need another file? Say so in your report.
- Never merge, push `main`, send a message, spend, touch production, or edit `.claude/pstack/`.
- Make any choice you can undo, then say what you chose and why. Do not stop to ask.
- Run it before you say it works: `npm run verify -- <surface>` for what people see, `npm run t` for the rest.
- Never skip, delete or loosen a test or a journey to get a pass.
- If you start an agent, its first line is `Read .claude/skills/hubricon-mode/worker.md before anything else.`

Report in this shape, and nothing else: `PASS`, `ISSUES` or `BLOCKED`; the commit or the files changed; each claim with
the command that shows it and what it printed; the pictures' paths; what you did not check.
