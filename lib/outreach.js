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

const first = (name) => String(name ?? "").trim().split(/\s+/)[0] || "";

/** The note a buyer gets, in the owner's own voice: short, specific, one ask. */
/** Each kind of find that reaches a buyer has its own note; any other kind has none (null), so a call
 *  never goes out with another find's words. The small-drop note asks, and names no fee: the owner sets
 *  any minimum or fee, never the message. */
export function messageFor(find, { business, owner } = {}) {
  const sign = [first(owner), business].filter(Boolean).join(", ");
  switch (find.kind) {
    case "slipping": return `Hi, it's ${sign}. Your usual order hasn't come in yet this week. Want me to send the same as last time?`;
    case "cross_sell": return `Hi, it's ${sign}. A lot of places like yours also order ${String(find.product).replace(/,.*$/, "").toLowerCase()} from us. Want me to add some to your next order?`;
    case "lapsed": return `Hi, it's ${sign}. It's been a while since your last order, and we'd like to have you back. Want me to set up your usual?`;
    case "stale_price": return `Hi, it's ${sign}. Our costs went up this year and your prices are still last year's. From your next order they'll match what our other customers pay. Any questions, just reply.`;
    case "small_drop":
    case "cost_to_serve": return `Hi, it's ${sign}. Delivering small orders out to you costs us more than they bring in. Could we put your orders together into fewer, bigger deliveries? Happy to find a day that suits you.`;
    case "slow_payer": return `Hi, it's ${sign}. A quick note on your account: a few invoices are past their terms. Could you take a look this week? Happy to resend any of them.`;
    default: return null;
  }
}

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
