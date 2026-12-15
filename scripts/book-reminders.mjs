#!/usr/bin/env node
// The booking funnel's reminders, on a schedule (lib/book.js "reminders", lib/book_mail.js schedule): every booked
// call near now is asked what it is owed and sent it once. The hourly workflow runs this (.github/workflows/
// operator.yml, job "booking"), which is often enough for email: the day-before reminder is due for 22 hours, and each
// message is claimed in meet_messages before it is sent, so a pass that runs twice sends nothing twice. Texts, when
// they are switched on, need a pass every five minutes (the one that goes 15 minutes before a call): POST /api/book
// { "task": "reminders" } with BOOKING_CRON_SECRET from a scheduler that keeps that pace.
//
//   node --env-file=.env scripts/book-reminders.mjs
//
// While TEST_MODE is on, every email goes to FOUNDER_EMAIL (lib/test_mode.js); with no RESEND_API_KEY nothing is sent.
import { randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";
import { handleBook } from "../lib/book.js";
import { bookMail, bookingConfig } from "../lib/book_mail.js";
import { meetSecret, meetToken, readMeetToken } from "../lib/meet_token.js";

/** One pass, through the endpoint's own handler so the schedule and the page can never disagree. */
export async function remind({ store, env = process.env, now = new Date(), mail = null }) {
  const config = bookingConfig(), secret = meetSecret(env), pass = randomBytes(24).toString("hex");
  const res = await handleBook(new Request("https://www.hubricon.com/api/book", { method: "POST", headers: { "x-booking-secret": pass }, body: JSON.stringify({ task: "reminders" }) }), {
    store, config, mail: mail ?? bookMail({ config, env }), now: () => now, cronSecret: pass, ip: "scheduler",
    meetOf: (token, at) => readMeetToken(secret, token, { now: at }),
    tokenOf: (m) => { try { return secret ? meetToken(secret, { id: m.id, startsAt: m.starts_at }) : null; } catch { return null; } },
  });
  return { status: res.status, ...(await res.json()) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) { console.error("book-reminders: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are needed."); process.exit(1); }
  const { createClient } = await import("@supabase/supabase-js");
  const { supabaseCaller } = await import("../lib/caller_data.js");
  const out = await remind({ store: supabaseCaller(createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })) });
  console.log(`book-reminders: ${out.checked ?? 0} call(s) checked, ${(out.sent ?? []).length} message(s) sent${out.status === 200 ? "" : ` (status ${out.status}: ${out.say ?? ""})`}`);
  if (out.status !== 200) process.exit(1);
}
