// The loop's guard: what every session may never do, and what a loop session may never do.
import test from 'node:test';
import assert from 'node:assert/strict';
import { decide } from '../.claude/hooks/loop_guard.mjs';

const bash = (command) => ({ tool_name: 'Bash', tool_input: { command } });

test('no session merges, with or without the loop marker', () => {
  for (const loop of [false, true]) {
    assert.equal(decide(bash('gh pr merge 31 --squash'), loop).block, true);
    assert.equal(decide(bash('gh api -X PUT repos/o/r/pulls/31/merge'), loop).block, true);
  }
});

test('Hagen\'s say-so opens a merge in an interactive session, never in a loop session', () => {
  assert.equal(decide(bash('HUBRICON_MERGE_OK=1 gh pr merge 31 --squash'), false).block, false);
  assert.equal(decide(bash('HUBRICON_MERGE_OK=1 gh pr merge 31 --squash'), true).block, true);
});

test('nothing is pushed to main; loop branches push freely', () => {
  assert.equal(decide(bash('git push origin main'), false).block, true);
  assert.equal(decide(bash('git push origin HEAD:main'), false).block, true);
  assert.equal(decide(bash('git push -u origin auto/2026-11-30-home'), true).block, false);
  assert.equal(decide(bash('git push origin loop/autopilot'), true).block, false);
  assert.equal(decide(bash('git push origin auto/maintenance-fix'), true).block, false);
});

test('no deploys from the command line, but vercel.json is just a file', () => {
  assert.equal(decide(bash('npx vercel deploy --prod'), false).block, true);
  assert.equal(decide(bash('vercel --prod'), false).block, true);
  assert.equal(decide(bash('git add vercel.json && git commit -m x'), true).block, false);
});

test('a loop session reads no secrets and calls no live service', () => {
  assert.equal(decide(bash('cat .env'), true).block, true);
  assert.equal(decide(bash('cat .env.example'), true).block, false);
  assert.equal(decide({ tool_name: 'Read', tool_input: { file_path: 'C:\\x\\.env' } }, true).block, true);
  assert.equal(decide({ tool_name: 'Read', tool_input: { file_path: 'C:\\x\\.env.example' } }, true).block, false);
  assert.equal(decide(bash('curl https://api.stripe.com/v1/customers'), true).block, true);
  assert.equal(decide(bash('node scripts/stripe-setup.mjs'), true).block, true);
  assert.equal(decide(bash('uv run hubricon operator'), true).block, true);
  assert.equal(decide(bash('uv run hubricon operator --dry-run'), true).block, false);
  assert.equal(decide(bash('npx supabase db push'), true).block, true);
});

test('an interactive session keeps its secrets and services', () => {
  assert.equal(decide(bash('cat .env'), false).block, false);
  assert.equal(decide({ tool_name: 'mcp__claude_ai_Supabase__execute_sql', tool_input: {} }, false).block, false);
});

test('a loop session uses no connector but the docs lookups', () => {
  assert.equal(decide({ tool_name: 'mcp__claude_ai_Gmail__send_message', tool_input: {} }, true).block, true);
  assert.equal(decide({ tool_name: 'mcp__claude_ai_Supabase__execute_sql', tool_input: {} }, true).block, true);
  assert.equal(decide({ tool_name: 'mcp__claude_ai_Vercel__search_vercel_documentation', tool_input: {} }, true).block, false);
});

test('a command is refused, prose that mentions it is not', () => {
  const body = "gh pr create --draft --body-file - <<'X'\n- Any session: no `gh pr " + "merge`, no push to `main`.\nX";
  assert.equal(decide(bash(body), false).block, false);
  assert.equal(decide(bash('git fetch && gh pr ' + 'merge 4'), false).block, true);
  assert.equal(decide(bash('echo $(gh pr ' + 'merge 4)'), false).block, true);
  assert.equal(decide(bash("$env:HUBRICON_MERGE_OK='1'; gh pr " + 'merge 4'), true).block, true);
  assert.equal(decide(bash('cd x; git push origin main'), false).block, true);
});

test('a loop session may write about production scripts, not run them', () => {
  assert.equal(decide(bash("python - <<'X'\ns = 'tie-statement.mjs should write tied.json and reading.mjs publish require it'\nX"), true).block, false);
  assert.equal(decide(bash('node scripts/tie-statement.mjs brands/x/a.csv'), true).block, true);
  assert.equal(decide(bash('cd engine && uv run hubricon call --client x'), true).block, true);
});

test('the ordinary work of a loop session goes through', () => {
  for (const c of ['npm test', 'node --test', 'git commit -m "x"', 'gh pr create --draft --base loop/autopilot --fill',
    'node scripts/build-pages.mjs', 'uv run pytest -q', 'git rebase origin/loop/autopilot']) {
    assert.equal(decide(bash(c), true).block, false, c);
  }
});
