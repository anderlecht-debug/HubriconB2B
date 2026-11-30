import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { moneyOnTableAnswer } from "./money.js";
import { TOOLS } from "./server.js";

const file = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const ctx = { now: () => new Date("2026-12-01T12:00:00Z") };

test("money_on_the_table: the made-up shop's year, who owes it past due and which regulars stopped, each with its text", () => {
  const a = moneyOnTableAnswer({ csv: file("scripts/fixtures/money/MADE-UP-jobber-like-year.csv"), owner_name: "Ray", pay_link: "https://square.link/u/x" }, ctx);
  assert.equal(a.data.owed.length, 7);
  assert.equal(a.data.owed.reduce((s, o) => s + o.cents, 0), 119300, "the same total as /money");
  assert.match(a.text, /^Owed to the owner, past due: \$1,193 from 7 customers\. From your file\./);
  assert.equal(a.data.owed[0].text, "Hi Made-up Customer 44, it's Ray. Just a reminder about the $220 for the thermostat install on March 6. You can pay here: https://square.link/u/x Thank you!");
  assert.deepEqual(a.data.quiet.map((q) => q.customer), ["Made-up Customer 14", "Made-up Customer 10", "Made-up Customer 12"]);
  assert.match(a.text, /Hubricon sends nothing and stores none of these names\./);
  for (const o of a.data.owed) assert.ok(o.lines.length >= 1, "each owed amount names its lines");
});

test("money_on_the_table: typed names, a file that can't tell what is owed, a pay link only https", () => {
  const t = moneyOnTableAnswer({ typed: "Johnson 450\nhello" }, ctx);
  assert.deepEqual(t.data.owed.map((o) => [o.customer, o.cents]), [["Johnson", 45000]]);
  assert.match(t.text, /Not read, so not on the list: "hello"\./);
  const billed = moneyOnTableAnswer({ csv: file("scripts/fixtures/invoices/MADE-UP-servicetitan-like-invoices.csv") }, ctx);
  assert.equal(billed.data.owed_known, false);
  assert.match(billed.text, /lists what was billed, not what is still owed/);
  const bad = moneyOnTableAnswer({ typed: "Johnson 450", pay_link: "javascript:alert(1)" }, ctx);
  assert.doesNotMatch(bad.data.owed[0].text, /javascript/);
  assert.throws(() => moneyOnTableAnswer({}, ctx), /Give csv/);
  assert.throws(() => moneyOnTableAnswer({ csv: "Date,Description,Amount\n2026-01-01,DEPOSIT,10.00\n" }, ctx), /customer, a date and an amount/);
  const tool = TOOLS.find((x) => x.name === "money_on_the_table");
  assert.equal(tool.annotations.readOnlyHint, true, "it reads; it sends and stores nothing");
  assert.ok(!("from_upload" in tool.inputSchema.properties), "uploaded files carry no customer names, so it never offers from_upload");
});
