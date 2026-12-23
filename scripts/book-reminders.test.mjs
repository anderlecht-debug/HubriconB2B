// The scheduled reminders pass (scripts/book-reminders.mjs): it sends what a booked call is owed, once, and the
// hourly workflow runs it.
//   node --test scripts/book-reminders.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { remind } from "../lib/book_reminders.js";
import { bookMail, bookingConfig } from "../lib/book_mail.js";
import { memoryCaller } from "../lib/caller_data.js";

const NOW = new Date("2026-12-07T18:00:00.000Z");   // a Monday noon in Texas, inside the day before both calls: the clock every check here reads

test("a call booked two days ago for tomorrow gets its day-before email once, and only with the reminders box ticked", async () => {
  const store = memoryCaller({});
  const sent = [];
  const mail = bookMail({ config: bookingConfig(), env: { RESEND_API_KEY: "re_x", FOUNDER_EMAIL: "founder@example.com" }, sendEmail: async (m) => { sent.push(m); return { ok: true }; } });
  const base = { business: "Trinity Produce Co.", first_name: "Rosa", tz: "America/Chicago", source: "site", meet_link: null };
  const yes = await store.addMeet({ ...base, email: "rosa@example.com", starts_at: "2026-12-08T16:00:00.000Z", reminders_ok: true, created_at: "2026-12-05T16:00:00.000Z" });
  await store.addMeet({ ...base, email: "sam@example.com", starts_at: "2026-12-08T17:00:00.000Z", reminders_ok: false, created_at: "2026-12-05T16:00:00.000Z" });
  const first = await remind({ store, env: {}, now: NOW, mail });
  assert.equal(first.status, 200);
  assert.equal(first.checked, 2);
  assert.deepEqual(first.sent, [{ meet: yes.id, key: "day_before_email" }], "the one who ticked the box, and nobody else");
  assert.equal(sent.length, 1);
  const again = await remind({ store, env: {}, now: new Date(NOW.getTime() + 3600e3), mail });
  assert.deepEqual(again.sent, [], "the next hour's pass sends nothing twice");
  assert.equal(sent.length, 1);
});

test("the hourly workflow runs the pass with the keys it needs, in the environment that holds them", () => {
  const yml = readFileSync(new URL("../.github/workflows/operator.yml", import.meta.url), "utf8");
  const job = yml.slice(yml.indexOf("\n  booking:"));
  assert.ok(job.length > 20, "the booking job is in the hourly workflow");
  assert.match(job, /environment: Production/);
  assert.match(job, /run: node scripts\/book-reminders\.mjs/);
  for (const k of ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "RESEND_API_KEY", "FOUNDER_EMAIL", "TEST_MODE", "CHECKOUT_TOKEN_SECRET", "BOOKING_EMAIL_FROM"]) assert.match(job, new RegExp(`\\b${k}:`), k);
  assert.match(yml, /cron: "17 \* \* \* \*"/, "every hour");
  // every job that sends reads the one switch, the engine's among them: a job that is not handed TEST_MODE stays in
  // test mode whatever the variable says
  const jobs = yml.slice(yml.indexOf("\njobs:")).split(/\n  (?=[a-z]+:\n    )/).slice(1);
  assert.deepEqual(jobs.map((j) => j.split(":")[0]), ["operator", "hubris", "booking"]);
  for (const j of jobs) assert.match(j, /TEST_MODE: \$\{\{ vars\.TEST_MODE \}\}/, `${j.split(":")[0]} is handed TEST_MODE`);
});
