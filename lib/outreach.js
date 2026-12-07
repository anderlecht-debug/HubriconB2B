/**
 * Outreach (docs/build/SPEC.md section 8): the software sends no text messages. A nudge to a buyer
 * goes one of two ways: the share button, which opens the owner's own messaging app with the message
 * already written (lib/money.js smsLink and mailLink), or an email from the client's own sending
 * address, which Hubris may send by itself inside the house rules, with an unsubscribe link in every
 * one. In TEST_MODE every email goes to FOUNDER_EMAIL (lib/test_mode.js).
 *
 *   messageFor(find, { business, owner })    -> the words, in the owner's voice
 *   shareLinks(text, { phone, subject })     -> { sms, mail }: the share button's two doors
 *   sendBuyerEmail({ find, to, business, owner, unsubscribeUrl, fromAddress, apiKey, sent, rules,
 *                    topAccounts, today, env, fetchImpl }) -> { ok, held, why }
 */
import { mailLink, smsLink } from "./money.js";
import { sendResend } from "./tool_email.js";
import { allows } from "./house_rules.js";
import { moveOf } from "./agent.js";

import { messageFor } from "./notes.js";

export { messageFor };

export function shareLinks(text, { phone = null, subject = "Your next order" } = {}) {
  return { sms: smsLink(text, phone), mail: mailLink(text, subject) };
}

/** An email's subject, by what its note is about. */
const SUBJECT = { slipping: "your next order", lapsed: "your next order", cross_sell: "your next order",
  stale_price: "your prices", small_drop: "your deliveries", cost_to_serve: "your deliveries", slow_payer: "your account" };

/**
 * One email to a buyer, from the client's sending address, only inside the house rules. A move the
 * rules hold back is not sent: it waits under "Coming up" for the owner's yes.
 */
export async function sendBuyerEmail({ find, to, business, owner, unsubscribeUrl, fromAddress, apiKey, sent = [], rules, topAccounts = [], today, env, fetchImpl }) {
  // the house rules for the find's own move (a price note meets the raise cap and the heads-up), and
  // every email to a buyer meets the one-message-a-week cap, whatever it is about
  const move = moveOf(find);
  const opts = { rules, topAccounts, sent, today };
  const verdict = [allows(move, opts), allows({ kind: "message", who: find.who }, opts)].find((v) => !v.go) ?? { go: true };
  if (!verdict.go) return { ok: false, held: true, needsYes: verdict.needsYes, why: verdict.why };
  if (!to) return { ok: false, held: true, why: `No email on file for ${find.who}: the share button is the way to reach them.` };
  if (!unsubscribeUrl) return { ok: false, held: true, why: "Every email to a buyer carries an unsubscribe link, and none was given." };
  const words = messageFor(find, { business, owner });
  if (!words) return { ok: false, held: true, why: `Hubris has no note to a buyer for a ${find.kind} find.` };
  const text = `${words}\n\nTo stop these emails: ${unsubscribeUrl}`;
  const res = await sendResend({ apiKey, from: fromAddress, to, subject: `${business}: ${SUBJECT[find.kind] ?? "your account"}`, text, env, fetchImpl,
    headers: { "List-Unsubscribe": `<${unsubscribeUrl}>` } });
  return { ok: res.ok, held: false, why: res.ok ? null : res.error };
}
