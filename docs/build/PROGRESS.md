# Progress

Newest first. What was done, what was verified, what comes next.

2026-12-02 · 1b passing · TEST_MODE, stacked on 1a (the loop guard refuses merges into the build branch)
Verified: npm test 627 green; engine 1538 passed, 1 skipped; lib/test_mode.test.mjs and
  engine/tests/test_test_mode.py hold the three rules
Next: 1c, Henderson Supply and init.sh

2026-12-02 · 1a ready · the spec, the state files and the founder's amendments
Verified: section 0 re-checked against `main` at 5482b72 (DECISIONS.md); npm test green (624);
  `tools/agent_check.py docs/agents/CONTEXT.md --only numbers` passes
Next: merge PR #52 (the readers from levers/forty-books) into the build branch, then 1b, TEST_MODE
