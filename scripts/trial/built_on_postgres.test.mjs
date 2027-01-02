// Every test of the builder that keeps something, run again with the store over a real database in place of the one in memory (scripts/trial/built_stores.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { noPostgres } from "./pg_db.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url)), FILES = ["lib/access.test.mjs", "lib/built/alone.test.mjs", "lib/built/book_money.test.mjs", "lib/built/cash.test.mjs", "lib/built/closed.test.mjs", "lib/built/door.test.mjs", "lib/built/examples.test.mjs", "lib/built/file.test.mjs", "lib/built/from_map.test.mjs", "lib/built/lost.test.mjs", "lib/built/names.test.mjs", "lib/built/now_on.test.mjs", "lib/built/remind_run.test.mjs", "lib/built/remind_sheet.test.mjs", "lib/built/rules.test.mjs", "lib/built/rules_stand.test.mjs", "lib/built/whose_request.test.mjs", "lib/built/stands.test.mjs", "lib/came_in.test.mjs", "lib/line_changes.test.mjs", "lib/built/sheet.test.mjs", "lib/built/sheet_kept.test.mjs", "lib/built/turns.test.mjs", "lib/mcp/software.test.mjs", "lib/stands_on.test.mjs"];
for (const f of FILES) test(`${f}, over the database`, { skip: noPostgres() }, async () => {
  const { NODE_TEST_CONTEXT, ...env } = process.env, got = await promisify(execFile)(process.execPath, ["--test", "--test-reporter=tap", f], { cwd: ROOT, env: { ...env, BUILT_STORE: "postgres" }, maxBuffer: 1e8 }).catch((e) => e);
  assert.ok(!(got instanceof Error), `${got.stdout ?? ""}`.split("\n").filter((l) => /^\s*(not ok|error:|actual|expected)/.test(l)).join("\n") || String(got)); const n = /^# pass (\d+)/m.exec(got.stdout)?.[1]; assert.ok(Number(n) > 0, got.stdout.slice(-400));
});
test("a test file that asks for a store is in the list above, and none makes one of its own", () => {
  for (const dir of ["lib", "lib/built", "lib/mcp"]) for (const f of readdirSync(`${ROOT}/${dir}`).filter((x) => x.endsWith(".test.mjs"))) { const s = readFileSync(`${ROOT}/${dir}/${f}`, "utf8"); if (/built_stores\.mjs/.test(s) && f !== "store.test.mjs") assert.ok(FILES.includes(`${dir}/${f}`), `${dir}/${f}`); if (/memoryBuilt\(/.test(s)) assert.ok(["store.test.mjs", "live.test.mjs"].includes(f), `${dir}/${f} makes a store in memory of its own: ask newStore() for one`); }
});
