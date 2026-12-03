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

const first = (name) => String(name ?? "").trim().split(/\s+/)[0] || "";

/** The note a buyer gets, in the owner's own voice: short, specific, one ask. */
export function messageFor(find, { business, owner } = {}) {
  const sign = [first(owner), business].filter(Boolean).join(", ");
  if (find.kind === "cross_sell") return `Hi, it's ${sign}. A lot of places like yours also order ${String(find.product).replace(/,.*$/, "").toLowerCase()} from us. Want me to add some to your next order?`;
  if (find.kind === "lapsed") return `Hi, it's ${sign}. It's been a while since your last order, and we'd like to have you back. Want me to set up your usual?`;
  return `Hi, it's ${sign}. Your usual order hasn't come in yet this week. Want me to send the same as last time?`;
}

export function shareLinks(text, { phone = null, subject = "Your next order" } = {}) {
  return { sms: smsLink(text, phone), mail: mailLink(text, subject) };
}

/**
 * One email to a buyer, from the client's sending address, only inside the house rules. A move the
 * rules hold back is not sent: it waits under "Coming up" for the owner's yes.
 */
export async function sendBuyerEmail({ find, to, business, owner, unsubscribeUrl, fromAddress, apiKey, sent = [], rules, topAccounts = [], today, env, fetchImpl }) {
  const verdict = allows({ kind: find.kind === "cross_sell" ? "message" : "win_back", who: find.who }, { rules, topAccounts, sent, today });
  if (!verdict.go) return { ok: false, held: true, needsYes: verdict.needsYes, why: verdict.why };
  if (!to) return { ok: false, held: true, why: `No email on file for ${find.who}: the share button is the way to reach them.` };
  if (!unsubscribeUrl) return { ok: false, held: true, why: "Every email to a buyer carries an unsubscribe link, and none was given." };
  const text = `${messageFor(find, { business, owner })}\n\nTo stop these emails: ${unsubscribeUrl}`;
  const res = await sendResend({ apiKey, from: fromAddress, to, subject: `${business}: your next order`, text, env, fetchImpl,
    headers: { "List-Unsubscribe": `<${unsubscribeUrl}>` } });
  return { ok: res.ok, held: false, why: res.ok ? null : res.error };
}
