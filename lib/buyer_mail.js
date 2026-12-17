/**
 * The emails a buyer gets, and only when they left their address on their ordering page (docs/history/SPEC.md
 * section 11, part two, task 15b). The software sends no text messages, so email is the buyer's only notice.
 *
 *   orderConfirmation(order, ctx)    each order, theirs or their standing order's: what goes when, and the invoice
 *   bookingReceipt(booking, ctx)     each booking they make
 *   standingNote(change, s, ctx)     a standing order going in tomorrow ("reminder"), or stopped by the distributor
 *   offPage({ ok, business })        the page the unsubscribe link opens
 *
 * ctx: { business, phone, postal, account, timeZone, offUrl, every (a standing order's words), date }.
 *
 * The invoice says what the order is and nothing more: from the distributor (name, postal address, phone) to the
 * account, the order number, the day it was placed and the delivery day, each line at the account's own price,
 * the total, and "Payable on your usual terms with <distributor>." Hubricon takes no payment from buyers and is
 * not a party to their orders, so it is not named on the invoice. Every email carries the distributor's postal
 * address and a one-click unsubscribe link (terms, "Your buyers, and the messages sent for you"); none goes
 * without them. These are transactional, answers to what the buyer did, so the weekly cap on messages a buyer
 * gets about their account (the house rules, lib/outreach.js) does not count them.
 */
import { dayWords } from "./ordering.js";
import { timeWords } from "./owner_audience.js";
import { lowerFirst } from "./standing.js";

const money = (c) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const yearOf = (iso) => String(iso).slice(0, 4);
/** "Thursday 3 December 2026". */
const fullDay = (iso) => `${dayWords(iso)} ${yearOf(iso)}`;
const INK = "#0a0e17", INK2 = "#3b4250", RULE = "#e4e7ec";
const FONT = "Inter,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/** What every buyer email ends with: why it came, the distributor's postal address, and the way to stop them. */
function foot({ business, postal, offUrl }) {
  const why = `You get this because you left this address on ${business}'s ordering page.`;
  return {
    text: ["--", `${business} · ${postal}`, why, `To stop these emails: ${offUrl}`].join("\n"),
    html: `<p style="font-size:13px;color:${INK2};margin:28px 0 0;border-top:1px solid ${RULE};padding-top:12px">${esc(business)} · ${esc(postal)}<br>${esc(why)} `
      + `<a href="${esc(offUrl)}" style="color:${INK2}">Unsubscribe</a></p>`,
  };
}
const headersOf = (offUrl) => ({ "List-Unsubscribe": `<${offUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });
const wrap = (inner) => `<div style="font-family:${FONT};color:${INK};max-width:560px;font-size:15px;line-height:1.5">${inner}</div>`;

/** The invoice inside a confirmation: what the order is, and that it is paid on the buyer's usual terms. */
export function invoiceOf(order, { business, phone, postal, account }) {
  return {
    from: `${business}, ${postal}, ${phone}`,
    to: account ?? order.account,
    title: `Invoice for order ${order.number}`,
    placed: fullDay(order.date ?? order.placed_at.slice(0, 10)),
    delivery: fullDay(order.delivery),
    lines: order.lines.map((l) => ({ text: `${l.qty} × ${l.name} at ${money(l.cents)}`, amount: money(l.qty * l.cents) })),
    total: money(order.total),
    terms: `Payable on your usual terms with ${business}.`,
  };
}

export function orderConfirmation(order, ctx) {
  const { business, phone, every = null } = ctx;
  const inv = invoiceOf(order, ctx);
  const left = (order.dropped ?? []).map((d) => `${d.name} (${d.why})`);
  const lead = every ? `Your standing order (${lowerFirst(every)}) went in with ${business}.` : `${business} has your order.`;
  const call = `Need to change it? Call ${business} at ${phone}.`;
  const f = foot(ctx);
  const text = [lead, "", `Order ${order.number} for ${inv.to}`, `Arrives ${fullDay(order.delivery)}`, left.length ? `Left out: ${left.join(", ")}.` : null, order.note ? `Your note: ${order.note}` : null, "",
    "INVOICE", `From: ${inv.from}`, `To: ${inv.to}`, `${inv.title}, placed ${inv.placed}`, `Delivery: ${inv.delivery}`, "",
    ...inv.lines.map((l) => `${l.text} = ${l.amount}`), "", `Total ${inv.total}`, inv.terms, "", call, "", f.text].filter((x) => x !== null).join("\n");
  const cell = `padding:6px 0;border-bottom:1px solid ${RULE}`;
  const html = wrap(`<p style="font-size:16px;margin:0 0 4px">${esc(lead)}</p>`
    + `<p style="margin:0 0 4px">Order ${esc(order.number)} for ${esc(inv.to)}. Arrives <strong>${esc(fullDay(order.delivery))}</strong>.</p>`
    + (left.length ? `<p style="margin:0 0 4px">Left out: ${esc(left.join(", "))}.</p>` : "") + (order.note ? `<p style="margin:0 0 4px">Your note: ${esc(order.note)}</p>` : "")
    + `<div style="border:1px solid ${RULE};border-radius:10px;padding:16px 18px;margin:20px 0">`
    + `<p style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;letter-spacing:.08em;color:${INK2};margin:0 0 10px">INVOICE</p>`
    + `<p style="margin:0">From: ${esc(inv.from)}</p><p style="margin:0">To: ${esc(inv.to)}</p>`
    + `<p style="margin:8px 0 0">${esc(inv.title)}, placed ${esc(inv.placed)}</p><p style="margin:0 0 10px">Delivery: ${esc(inv.delivery)}</p>`
    + `<table style="border-collapse:collapse;width:100%;font-size:15px">${inv.lines.map((l) => `<tr><td style="${cell}">${esc(l.text)}</td><td style="${cell};text-align:right;white-space:nowrap">${esc(l.amount)}</td></tr>`).join("")}`
    + `<tr><td style="padding:10px 0"><strong>Total</strong></td><td style="padding:10px 0;text-align:right"><strong>${esc(inv.total)}</strong></td></tr></table>`
    + `<p style="margin:6px 0 0">${esc(inv.terms)}</p></div>`
    + `<p style="margin:0">${esc(call)}</p>${f.html}`);
  return { subject: `${business}: order ${order.number}, arriving ${dayWords(order.delivery)}`.slice(0, 140), text, html, headers: headersOf(ctx.offUrl) };
}

export function bookingReceipt(b, ctx) {
  const { business, phone } = ctx;
  const when = `${fullDay(b.date)} at ${timeWords(b.time)}`;
  const lead = `Booked with ${business}: ${b.type.toLowerCase()}, ${when}.`;
  const call = `To change it, call ${business} at ${phone}.`;
  const f = foot(ctx);
  const text = [lead, b.note ? `Your note: ${b.note}` : null, "", call, "", f.text].filter((x) => x !== null).join("\n");
  const html = wrap(`<p style="font-size:16px;margin:0 0 8px">${esc(lead)}</p>` + (b.note ? `<p style="margin:0 0 8px">Your note: ${esc(b.note)}</p>` : "")
    + `<p style="margin:16px 0 0">${esc(call)}</p>${f.html}`);
  return { subject: `${business}: ${b.type.toLowerCase()} booked for ${dayWords(b.date)} at ${timeWords(b.time)}`.slice(0, 140), text, html, headers: headersOf(ctx.offUrl) };
}

/** A standing order about to go in (change "reminder", with its lines and today's prices), or stopped by the distributor. */
export function standingNote(change, s, ctx) {
  const { business, phone, every, date = null, goes = null } = ctx;
  const f = foot(ctx);
  const lines = (s.lines ?? []).map((l) => `${l.qty} × ${l.name}`);
  const [subject, lead, then] = change === "reminder"
    ? [`${business}: your standing order goes in for ${dayWords(date)}`,
      `Your standing order (${lowerFirst(every)}) goes in ${goes ? `at ${goes}` : "soon"}, for delivery ${fullDay(date)}, at your prices that day:`,
      `To skip or change it before then, open your ordering page from the link ${business} sent you, or call ${business} at ${phone}.`]
    : [`${business} stopped your standing order`, `${business} stopped your standing order (${lowerFirst(every)}):`,
      `Nothing more goes in from it. Your ordering page still works. Questions? Call ${business} at ${phone}.`];
  const text = [lead, ...lines, "", then, "", f.text].join("\n");
  const html = wrap(`<p style="font-size:16px;margin:0 0 8px">${esc(lead)}</p><ul style="margin:0 0 12px;padding-left:22px">${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`
    + `<p style="margin:0">${esc(then)}</p>${f.html}`);
  return { subject: subject.slice(0, 140), text, html, headers: headersOf(ctx.offUrl) };
}

/** The page the unsubscribe link opens: a sentence, in the house style. */
export function offPage({ ok, business = "" }) {
  const said = ok ? `Done. ${business ? `${business}'s ordering page` : "This ordering page"} won't email you any more.` : "That link doesn't stop anything. Ask your supplier to stop the emails.";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">`
    + `<title>Emails</title><link rel="stylesheet" href="/assets/hubricon.css"></head><body class="or-body"><main class="or-main or-done"><h1 class="or-done-h">${esc(said)}</h1></main></body></html>`;
}
