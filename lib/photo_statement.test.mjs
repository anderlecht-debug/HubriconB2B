import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readStatement } from "./bank.js";
import { verifyBankStatement } from "./intake.js";
import { tieOut } from "./photo_statement.js";
import { main } from "../scripts/tie-statement.mjs";

// An invented statement, copied out the way a photo of one is: money out below zero.
const COPIED = `Date,Description,Amount
10/02/2026,DEPOSIT MOBILE,4200.00
10/03/2026,JOHNSTONE SUPPLY 4417,-1312.40
10/07/2026,SQUARE INC FEES,-118.22
10/15/2026,TXU ENERGY ACH 123456789,-241.10
10/28/2026,DEPOSIT,2650.00
`;
const PRINTED = { opening: "8,000.00", closing: "13,178.28", from: "2026-10-01", to: "2026-10-31" };

test("a statement copied from a photo is used only when its lines move the opening balance to the closing one, to the cent", () => {
  const r = tieOut(readStatement(COPIED), PRINTED);
  assert.equal(r.ok, true, r.problems.join(" "));
  assert.equal(r.sumCents, 517828);
  assert.deepEqual(r.problems, []);
});

test("a lost line, a misread digit or a sign read the wrong way does not tie, and says where to look", () => {
  const lost = tieOut(readStatement(COPIED.replace(/^10\/07.*\n/m, "")), PRINTED);
  assert.equal(lost.ok, false);
  assert.match(lost.problems[0], /\$118\.22 is missing or misread/);
  const digit = tieOut(readStatement(COPIED.replace("1312.40", "1812.40")), PRINTED);
  assert.match(digit.problems[0], /\$500\.00 is missing or misread \(a whole-dollar gap/);
  const sign = tieOut(readStatement(COPIED.replace("-241.10", "241.10")), PRINTED);
  assert.match(sign.problems[0], /A line of \$241\.10 may have its sign the wrong way/);
});

test("a line outside the statement's period, or a balance that is not an amount, stops it", () => {
  const late = tieOut(readStatement(COPIED), { ...PRINTED, to: "2026-10-27" });
  assert.ok(late.problems.some((p) => /dated 2026-10-28, outside the statement's period/.test(p)));
  const bad = tieOut(readStatement(COPIED), { ...PRINTED, closing: "about 13k" });
  assert.equal(bad.ok, false);
  assert.match(bad.problems[0], /closing balance "about 13k" is not an amount/);
});

test("two identical lines are flagged to look at again, never refused: both can be real", () => {
  const twice = COPIED.replace(/^(10\/07.*)\n/m, "$1\n$1\n");
  const r = tieOut(readStatement(twice), { ...PRINTED, closing: "13,060.06" });
  assert.equal(r.ok, true, r.problems.join(" "));
  assert.equal(r.checks.length, 1);
  assert.match(r.checks[0], /same date, description and amount/);
});

test("the tool writes only a tied statement, in the form the upload link accepts, long numbers masked", () => {
  const dir = mkdtempSync(join(tmpdir(), "tie-"));
  const src = join(dir, "copied.csv"), out = join(dir, "up.csv");
  writeFileSync(src, COPIED);
  const flags = ["--from", PRINTED.from, "--to", PRINTED.to, "--opening", PRINTED.opening, "--out", out];
  const miss = main([src, ...flags, "--closing", "13,178.29"]);
  assert.equal(miss.code, 1);
  assert.equal(existsSync(out), false, "nothing written when it does not tie");
  const hit = main([src, ...flags, "--closing", PRINTED.closing]);
  assert.equal(hit.code, 0, hit.lines.join("\n"));
  const text = readFileSync(out, "utf8");
  assert.match(text, /^Date,Description,Amount\n/);
  assert.match(text, /TXU ENERGY ACH \*\*\*\*6789/);
  const server = verifyBankStatement(text);
  assert.equal(server.ok, true, `the server's own check takes it: ${server.problem ?? ""}`);
  assert.equal(server.rows, 5);
  assert.equal(main([src]).code, 2, "the balances and the period are required");
});
