# Decisions

One line for each decision made where `docs/build/SPEC.md` was silent: what, why, and where in the
code. Hagen reads this at the end and reverses anything he disagrees with. Newest at the bottom.

2026-12-02 · 1a · Section 0 re-checked against `main` at 5482b72: 65 migrations, `--hit` and `--miss` in the stylesheet, MCP version 1.9.1, no service worker, every file in the 0.4 table present. Nothing to correct · docs/build/SPEC.md section 0
2026-12-02 · 1a · A call log exists on `auto/2026-11-30-call-log-want` (`lib/call_log.js`, `call.html`), not a separate call sheet; task 9 starts from it · docs/build/TASKS.md task 9
2026-12-02 · setup · The work on `levers/forty-books` (the reader fixes from twelve grader rounds, and every_check, check_a_deal and can_i_afford_this) comes into the build branch as PR #52 before task 2, because the importer grows from those readers; it raises the MCP version to 1.10.0 · PR #52
2026-12-02 · setup · CI already runs on every pull request (`on: pull_request` with no branch filter), so pull requests into the build branch are checked without widening the trigger · .github/workflows/ci.yml
2026-12-02 · 1b · In test mode Stripe takes STRIPE_TEST_SECRET_KEY, or a STRIPE_SECRET_KEY that is itself a test key, so a deploy with only a test key keeps working; a live key is never used · lib/test_mode.js stripeKey, engine test_mode.py stripe_key
2026-12-02 · 1b · With TEST_MODE on and no FOUNDER_EMAIL set, an email is not sent at all rather than reaching its real recipient · lib/tool_email.js sendResend, engine notify.send_email
2026-12-02 · 1b · The existing Node checkout tests and the engine suite describe the live paths, so they run with TEST_MODE off (lib/checkout_fakes.mjs ENV, engine tests/conftest.py); test mode has its own tests. This updates the tests to the new setting; no check is removed · lib/test_mode.test.mjs, engine/tests/test_test_mode.py
