/**
 * One pass of the booking funnel's reminders (lib/book.js "reminders", lib/book_mail.js schedule), for the two that run it:
 * the hourly pass (lib/hourly.js) and scripts/book-reminders.mjs. It lives here because Vercel is never sent scripts/ (.vercelignore).
 *
 *   remind({ store, env, now, mail, until })   -> { status, checked, sent, say }; each message is claimed in meet_messages before it goes
 */
import { randomBytes } from "node:crypto";
import { handleBook } from "./book.js";
import { bookMail, bookingConfig } from "./book_mail.js";
import { meetSecret, meetToken, readMeetToken } from "./meet_token.js";

/** One pass, through the endpoint's own handler so the schedule and the page can never disagree. */
export async function remind({ store, env = process.env, now = new Date(), mail = null, until = Infinity }) {
  const config = bookingConfig(), secret = meetSecret(env), pass = randomBytes(24).toString("hex");
  const sender = mail ?? bookMail({ config, env });
  // no time left in this pass: a call not reached yet waits for the next one
  const timed = { ...sender, run: (...a) => (Date.now() > until ? [] : sender.run(...a)) };
  const res = await handleBook(new Request("https://www.hubricon.com/api/book", { method: "POST", headers: { "x-booking-secret": pass }, body: JSON.stringify({ task: "reminders" }) }), {
    store, config, mail: timed, now: () => now, cronSecret: pass, ip: "scheduler",
    meetOf: (token, at) => readMeetToken(secret, token, { now: at }),
    tokenOf: (m) => { try { return secret ? meetToken(secret, { id: m.id, startsAt: m.starts_at }) : null; } catch { return null; } },
  });
  return { status: res.status, ...(await res.json()) };
}
