/**
 * Hubricon's email: the one look, written once, and the one sender (sendResend).
 *
 * Hubricon's one email look, defined here once for the JavaScript senders
 * (scripts/lib/email.mjs reads it from this file; the engine's
 * onboarding.render_html and supabase/templates/magic-link.html write the same
 * values): one sans, ink #0a0e17 on white, #3b4250 for what is secondary, one
 * hairline rule #e4e7ec before the sign-off, the button in ink with the one
 * radius, 520px, Hagen's signature. Blue (#0b5fff) is for money alone, so a
 * letter of prose carries none.
 */
import { createHash } from "node:crypto";
import { sendLimit } from "./send_limit.js";
import { routeEmail } from "./test_mode.js";

export const EMAIL_FONT = "Inter,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
export const EMAIL_INK = "#0a0e17";
export const EMAIL_INK_2 = "#3b4250";
export const EMAIL_RULE = "#e4e7ec";
export const EMAIL_P = `style="font-size:16px;color:${EMAIL_INK};margin:0 0 20px"`;
export const EMAIL_SMALL = `style="font-size:14px;color:${EMAIL_INK_2};margin:0 0 20px"`;
export const EMAIL_LIST = `style="font-size:15px;color:${EMAIL_INK};padding-left:22px;margin:0 0 20px"`;
export const EMAIL_PANEL = `style="font-size:14px;color:${EMAIL_INK};background:#f5f6f8;border-radius:10px;padding:10px 14px;margin:0 0 20px"`;
export const EMAIL_BUTTON = `style="display:inline-block;background:${EMAIL_INK};color:#ffffff;text-decoration:none;padding:14px 24px;border-radius:10px;font-size:15px;font-weight:600"`;
export const EMAIL_URL = `style="color:${EMAIL_INK_2};word-break:break-all"`;

/** The letter around the blocks: the wordmark, the greeting, the one rule, the signature. */
export function emailLetter(greetingHtml, blockHtml) {
  return [
    `<div style="max-width:520px;margin:0 auto;padding:32px 24px;font-family:${EMAIL_FONT};color:${EMAIL_INK};font-size:16px;line-height:1.6">`,
    `  <p style="font-size:17px;font-weight:600;letter-spacing:-0.01em;color:${EMAIL_INK};margin:0 0 28px">Hubricon</p>`,
    greetingHtml ? `  <p ${EMAIL_P}>${greetingHtml}</p>` : "",
    ...blockHtml,
    `  <hr style="border:0;border-top:1px solid ${EMAIL_RULE};margin:8px 0 20px">`,
    `  <p ${EMAIL_P}>Best,</p>`,
    `  <p style="font-size:14px;color:${EMAIL_INK};margin:0">Our team<br><span style="color:${EMAIL_INK_2}">Hubricon</span></p>`,
    `</div>`,
  ].filter(Boolean).join("\n");
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function htmlBlock(b) {
  if (b.p) return `  <p ${EMAIL_P}>${esc(b.p)}</p>`;
  if (b.li) return `  <ul ${EMAIL_LIST}>\n${b.li.map((i) => `    <li style="margin:0 0 8px">${esc(i)}</li>`).join("\n")}\n  </ul>`;
  if (b.button) return [
    `  <p style="margin:0 0 10px"><a href="${esc(b.url)}" ${EMAIL_BUTTON}>${esc(b.button)}</a></p>`,
    `  <p ${EMAIL_SMALL}><a href="${esc(b.url)}" ${EMAIL_URL}>${esc(b.url)}</a></p>`,
  ].join("\n");
  if (b.small) return `  <p ${EMAIL_SMALL}>${esc(b.small)}${b.link ? ` <a href="${esc(b.link.url)}" style="color:${EMAIL_INK_2}">${esc(b.link.text)}</a>` : ""}</p>`;
  throw new Error(`Unknown email block: ${JSON.stringify(b)}`);
}
const textBlock = (b) => b.p ?? (b.small != null ? b.small + (b.link ? ` ${b.link.text}: ${b.link.url}` : "") : null) ?? (b.li ? b.li.map((i) => `- ${i}`).join("\n") : `  ${b.url}`);

export function renderHtml({ greeting, blocks }) {
  return emailLetter(greeting ? esc(greeting) : "", blocks.map(htmlBlock));
}
export const renderText = ({ greeting, blocks }) => [greeting, ...blocks.map(textBlock), "Best,\nOur team at Hubricon"].filter(Boolean).join("\n\n");

/**
 * One email through Resend's REST API. Resolves to { ok, id, status, error }; never throws. In
 * TEST_MODE (lib/test_mode.js) it goes to FOUNDER_EMAIL instead, the intended recipient named in
 * the subject, and with no FOUNDER_EMAIL it is not sent at all.
 *
 * `once` names the message. A send given up on may still have been taken, so the retry carries the same name and Resend
 * (which keeps it 24 hours) won't send it again. The same name with other words is refused only when the first one went.
 * The address is part of the name, so one whose address was put right in between still goes there.
 */
export async function sendResend({ apiKey, from, to: meantFor, replyTo, subject: meantSubject, text, html, headers, once = null, fetchImpl = fetch, env = globalThis.process?.env ?? {} }) {
  if (!apiKey) return { ok: false, status: 0, error: "RESEND_API_KEY not set" };
  const { to, subject } = routeEmail({ to: meantFor, subject: meantSubject }, env);
  if (!to) return { ok: false, status: 0, error: "TEST_MODE is on and FOUNDER_EMAIL is not set: nothing was sent" };
  try {
    const res = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json", "user-agent": "Hubricon-site/1.0 (+https://www.hubricon.com)", ...(once ? { "idempotency-key": `${String(once).slice(0, 200)}:${createHash("sha256").update(to).digest("hex").slice(0, 16)}` } : {}) },
      body: JSON.stringify({ from, to: [to], subject, text, html, ...(replyTo ? { reply_to: replyTo } : {}), ...(headers ? { headers } : {}) }),
      signal: sendLimit(),
    });
    const body = await res.json().catch(() => ({}));
    if (once && res.status === 409 && body?.name === "invalid_idempotent_request") return { ok: true, status: 409, id: null };   // it went the first time
    if (!res.ok) return { ok: false, status: res.status, error: body?.message || body?.error || `HTTP ${res.status}` };
    return { ok: true, status: res.status, id: body?.id || null };
  } catch (err) {
    return { ok: false, status: 0, error: String(err?.message || err) };
  }
}
