#!/usr/bin/env node
// The loop's guard (docs/loop/README.md, "What the loop can never do").
//
// A PreToolUse hook. Claude Code pipes the tool call in as JSON on stdin; exit 2 with a
// reason on stderr refuses the call, exit 0 lets it through. It is code, not a prompt, so
// an agent that forgets its instructions still cannot merge, deploy or spend.
//
// Two tiers:
//   every session   no merge (Hagen, 2026-11-30: "Without merging anything until I say so"),
//                   no push to main, no Vercel deploy from the command line.
//   loop sessions   also no secrets, no live services (Stripe, Instantly, Resend, Supabase),
//                   no connector tools, no production scripts.
//
// A session is a loop session once its transcript carries the loop's marker, which every
// planner and worker prompt opens with. The answer is cached per session, because a
// marker, once sent, is never taken back.
//
// The one way through for a merge is HUBRICON_MERGE_OK=1 on the command, and it is only
// ever typed after Hagen says, in that session, to merge. The loop's prompts forbid it.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const MARKERS = ['HUBRICON-LOOP-' + 'WORKER', 'HUBRICON-LOOP-' + 'PLANNER'];

// A command starts a line or follows ; & | ( or $( , after any VAR=value prefixes. Prose that
// only mentions a command (a PR body in a heredoc) is not a command.
const AT = String.raw`(?:^|[;&|(\n]\s*|\$\(\s*)(?:[A-Za-z_]\w*=\S*\s+|\$env:\w+\s*=\s*\S+;?\s*)*`;
const cmd = (body) => new RegExp(AT + body, 'im');

const ALWAYS = [
  [cmd(String.raw`gh\s+pr\s+merge\b`), 'merging waits for Hagen ("Without merging anything until I say so", 2026-11-30)', true],
  [cmd(String.raw`gh\s+api\b[^\n]*\/(merges|pulls\/\d+\/merge)\b`), 'merging through the API waits for Hagen', true],
  [cmd(String.raw`git\s+push\b[^;&|\n]*(\s|:|refs\/heads\/)main(\s|$|;|&|\|)`), 'nothing is pushed to main: pushing main deploys production (CLAUDE.md)'],
  [/\bgit\s+merge\b[^;&|\n]*\b(origin\/)?main\b[^;&|\n]*&&[^\n]*\bgit\s+push\b/i, 'no merge-and-push toward main'],
  [/\b(npx\s+)?vercel\s+(deploy|promote|alias|rollback|remove|rm|env)\b|\bvercel\s+--prod\b/i, 'no Vercel deploys from the command line'],
];

const LOOP_ONLY = [
  [/(^|[\s"'=/\\])\.env(?![.\w]*example)(\.[\w-]+)?(\s|$|["'])/i, 'loop sessions never read secrets (.env)'],
  [/api\.stripe\.com|api\.instantly\.ai|api\.resend\.com|\.supabase\.co|api\.vercel\.com/i, 'loop sessions never call live services'],
  [cmd(String.raw`(?:node|npx|npm\s+run|bun|deno\s+run)\s+[^\n;&|]*?(stripe[-:]setup|vercel-stripe-env|invite-user\.mjs|mcp-key\.mjs|reading\.mjs\s+(publish|reissue)|tie-statement\.mjs)`), 'loop sessions never run production scripts'],
  [cmd(String.raw`(?:uv\s+run\s+(?:--\S+\s+)*)?hubricon\s+(call|operator(?![^\n]*--dry-run)|teardown|harvest)\b`), 'loop sessions never run the live operator, calls or harvests'],
  [cmd(String.raw`(?:npx\s+)?supabase\s+(db\s+push|migration\s+up|link)\b`), 'loop sessions never touch the production database'],
  [/\bgh\s+(issue|pr)\s+comment\b[^\n]*@/i, 'loop sessions never @-mention anyone'],
  [/\bgh\s+(repo|secret|variable|release|workflow\s+run)\b/i, 'loop sessions never change repo settings, secrets, releases or run workflows'],
];

// Connector tools a loop session may still use: documentation lookups only.
const MCP_ALLOWED = /search_vercel_documentation|search_docs$/;

export function decide(call, isLoop) {
  const tool = String(call.tool_name || '');
  const input = call.tool_input || {};
  if (tool === 'Bash' || tool === 'PowerShell') {
    const cmd = String(input.command || '');
    for (const [re, why, overridable] of ALWAYS) {
      if (re.test(cmd) && !(overridable && /HUBRICON_MERGE_OK\s*=\s*['"]?1/.test(cmd) && !isLoop)) {
        return { block: true, why };
      }
    }
    if (isLoop) {
      for (const [re, why] of LOOP_ONLY) if (re.test(cmd)) return { block: true, why };
    }
    return { block: false };
  }
  if (!isLoop) return { block: false };
  if (tool === 'Read' || tool === 'Edit' || tool === 'Write' || tool === 'Grep') {
    const p = String(input.file_path || input.path || '');
    if (/(^|[\\/])\.env(\.(?!example)[\w-]+)?$/i.test(p)) return { block: true, why: 'loop sessions never read secrets (.env)' };
    return { block: false };
  }
  if (tool.startsWith('mcp__') && !MCP_ALLOWED.test(tool)) {
    return { block: true, why: 'loop sessions use no connectors (email, Stripe, Supabase, Vercel, Apollo and the rest)' };
  }
  return { block: false };
}

const CACHE = path.join(os.tmpdir(), 'hubricon-loop');

export function isLoopSession(call) {
  const id = String(call.session_id || '').replace(/[^\w-]/g, '');
  if (id && fs.existsSync(path.join(CACHE, id))) return true;
  if (process.env.HUBRICON_LOOP === '1') return true;
  const t = call.transcript_path;
  if (!t || !fs.existsSync(t)) return false;
  // The marker arrives with the newest messages, so the tail is enough.
  const size = fs.statSync(t).size;
  const len = Math.min(size, 4 * 1024 * 1024);
  const fd = fs.openSync(t, 'r');
  const buf = Buffer.alloc(len);
  fs.readSync(fd, buf, 0, len, size - len);
  fs.closeSync(fd);
  const text = buf.toString('utf8');
  const hit = MARKERS.some((m) => text.includes(m));
  if (hit && id) {
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(path.join(CACHE, id), new Date().toISOString());
  }
  return hit;
}

function main() {
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (d) => (raw += d));
  process.stdin.on('end', () => {
    let call;
    try {
      call = JSON.parse(raw);
    } catch {
      process.exit(0); // A malformed call is Claude Code's problem, not a reason to brick the session.
    }
    let loop = false;
    try {
      loop = isLoopSession(call);
    } catch {
      loop = false;
    }
    const verdict = decide(call, loop);
    if (verdict.block) {
      process.stderr.write(`Refused by the loop guard (.claude/hooks/loop_guard.mjs): ${verdict.why}.\n`);
      process.exit(2);
    }
    process.exit(0);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
