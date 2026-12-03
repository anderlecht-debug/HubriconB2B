# Decisions

One line for each decision made where `docs/build/SPEC.md` was silent: what, why, and where in the
code. Hagen reads this at the end and reverses anything he disagrees with. Newest at the bottom.

2026-12-02 · 1a · Section 0 re-checked against `main` at 5482b72: 65 migrations, `--hit` and `--miss` in the stylesheet, MCP version 1.9.1, no service worker, every file in the 0.4 table present. Nothing to correct · docs/build/SPEC.md section 0
2026-12-02 · 1a · A call log exists on `auto/2026-11-30-call-log-want` (`lib/call_log.js`, `call.html`), not a separate call sheet; task 9 starts from it · docs/build/TASKS.md task 9
2026-12-02 · setup · The work on `levers/forty-books` (the reader fixes from twelve grader rounds, and every_check, check_a_deal and can_i_afford_this) comes into the build branch as PR #52 before task 2, because the importer grows from those readers; it raises the MCP version to 1.10.0 · PR #52
2026-12-02 · setup · CI already runs on every pull request (`on: pull_request` with no branch filter), so pull requests into the build branch are checked without widening the trigger · .github/workflows/ci.yml
