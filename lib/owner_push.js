/**
 * Who hears what (docs/history/SPEC.md section 8, task 7g-2). Nothing here decides what to say: the hourly pass writes
 * a push event to the outbox for the first morning and for Monday's lists (lib/owner_mornings.js). This delivers those
 * events: to every device the owner turned alerts on for, as a push; and
 * when no device takes it, by email to the owner, so nothing depends on push alone.
 *
 * TEST_MODE (lib/test_mode.js) holds here too: while it is on, a push goes only to the devices signed
 * in with FOUNDER_EMAIL, whoever it was meant for, its title naming the business it was meant for,
 * and the email stand-in goes to FOUNDER_EMAIL (lib/tool_email.js sendResend).
 *
 *   readSubscription(input)                          -> { endpoint, p256dh, auth }, or throws Said
 *   pushMessage(event, { base, meantFor })  -> { title, body, tag, url, icon }
 *   deliverPushes({ store, env, clientId, fetchFn, now, reminder })  -> { pushed, emailed, waiting }
 *
 * deliverPushes is called the moment the agent has run on an arrival (lib/owner_route.js,
 * lib/agent_route.js) and again by the hourly catch-up (scripts/hubris-catchup.mjs) for anything
 * that could not go out. Each event is claimed before it is sent, so two passes never send it twice;
 * an event that reached nobody is let go again for the next pass.
 *
 * A morning's reminders (lib/built/remind_run.js) lie in the outbox without a name or a figure. reminder(event) says what
 * they are as it goes out: for the owner like any other alert, for somebody the owner chose by email alone, to their own
 * address, and never on a device, because every device here is the owner's. Without it they wait, untouched, for the pass
 * that has it.
 */
import { cutSaid } from "./ai_words.js";
import { pushHostAllowed, sendPush, vapidOf } from "./push.js";
import { isTestMode } from "./test_mode.js";
import { sendResend } from "./tool_email.js";
import { siteBase } from "./checkout.js";
import { outward } from "./built/remind.js";

export class Said extends Error {}

const B64U = /^[A-Za-z0-9_-]+={0,2}$/;

/** A browser's PushSubscription, as toJSON() gives it, checked before it is kept. */
export function readSubscription(input) {
  const endpoint = String(input?.endpoint ?? "");
  const p256dh = String(input?.keys?.p256dh ?? ""), auth = String(input?.keys?.auth ?? "");
  if (endpoint.length > 1000 || !pushHostAllowed(endpoint)) throw new Said("This browser's alerts come from a service I don't know, so I can't turn them on here.");
  if (!B64U.test(p256dh) || Buffer.from(p256dh, "base64url").length !== 65 || !B64U.test(auth) || Buffer.from(auth, "base64url").length !== 16) {
    throw new Said("This browser didn't give me what I need to send to it. Try turning alerts on again.");
  }
  return { endpoint, p256dh, auth };
}

/** What the notification says: the agent's own title and words, the app's icon, and where a tap goes. */
export function pushMessage(event, { base = "https://www.hubricon.com", meantFor = null } = {}) {
  const title = String(event.body?.title ?? "Hubris");
  return {
    title: meantFor ? `[TEST, meant for ${meantFor}] ${title}` : title,
    body: cutSaid(event.body?.body, 600),
    tag: String(event.id ?? ""),
    // Today: what needs the owner is answered there (three rooms since 2026-12-12). The weekly report opens itself
    url: event.body?.kind === "weekly_report" ? "/app#business?report=1" : "/app#home",
    icon: `${base}/assets/app-icon-180.png`,
  };
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function emailFor(msg, base, { why = "This came by email because alerts aren't on for any of your devices. Turn them on in Settings, under Alerts.", subject = `${msg.title}: ${msg.body}` } = {}) {
  const link = `${base}${msg.url}`;
  const text = `${msg.body}\n\nSee it in your app: ${link}\n\n${why}`;
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#0a0e17;max-width:520px">`
    + `<img src="${esc(msg.icon)}" width="96" height="96" alt="" style="display:block;margin:0 0 16px">`
    + `<p style="font-size:18px;margin:0 0 8px"><strong>${esc(msg.title)}</strong></p><p style="font-size:16px;line-height:1.5;margin:0 0 16px">${esc(msg.body).replace(/\n/g, "<br>")}</p>`
    + `<p style="margin:0 0 24px"><a href="${esc(link)}" style="color:#0b5fff">See it in your app</a></p>`
    + `<p style="font-size:13px;color:#636b7a;margin:0">${esc(why)}</p></div>`;
  return { subject: cutSaid(subject, 140), text, html };
}

/**
 * An alert goes to the owner's devices, and by email when no device took it. The email only ever goes to an address
 * somebody has signed in from (lib/seat.js): in the hours after a card is saved, setup can run straight from the
 * card-saved page (lib/sitting.js) before anyone has shown the typed address is theirs, and an alert's words come
 * from the files sent. Until that first sign-in an alert is on Today, where the owner is looking, and is
 * not mailed: then or later.
 */
export async function deliverPushes({ store, env = {}, clientId = null, fetchFn = fetch, now = new Date(), until = Infinity, reminder = null }) {
  const out = { pushed: 0, emailed: 0, waiting: 0 };
  const events = await store.waiting("push", clientId);
  if (!events.length) return out;
  const vapid = vapidOf(env), test = isTestMode(env), base = siteBase(env), at = now.toISOString();
  const founder = String(env.FOUNDER_EMAIL ?? "").trim();
  const known = new Map();   // a client's contact, read once a pass
  for (const e of events) {
    if (Date.now() > until) { out.waiting++; continue; }   // no time left in this pass: it waits for the next, unmarked
    if (e.body?.kind === "reminders" && !reminder) { out.waiting++; continue; }
    if (!(await store.claim(e.id, at))) continue;
    try {
      // what a reminder says, to whom and whether at all is settled now and not when it was written
      const own = e.body?.kind === "reminders" ? await reminder(e) : null, person = own?.to ?? null;
      if (own?.drop) { await store.log({ client_id: e.client_id, at, trigger: "deliver", what: "not_sent", detail: { call: null, title: e.body.title, why: own.drop, test } }); continue; }
      const said = own ? { ...e, body: { ...e.body, title: own.title, body: own.body } } : e;
      if (!known.has(e.client_id)) {
        known.set(e.client_id, { contact: await store.contact(e.client_id) });
      }
      const { contact } = known.get(e.client_id);
      // written before the plan ended: it stays in the app, and nobody is alerted
      if (contact?.ended) { await store.log({ client_id: e.client_id, at, trigger: "deliver", what: "not_sent", detail: { call: e.body?.call ?? null, title: e.body?.title ?? null, why: "the plan has ended", test } }); continue; }
      const plain = pushMessage(said, { base });
      const msg = test ? { ...plain, title: pushMessage(said, { meantFor: contact?.business || "a client" }).title } : plain;

      // the owner's devices; in test mode, Hagen's alone
      const subs = !vapid || person ? [] : test ? (founder ? await store.pushSubs({ email: founder }) : []) : await store.pushSubs({ clientId: e.client_id });
      let devices = 0;
      for (const s of subs) {
        const sent = await sendPush({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, msg, { vapid, fetchFn, now });
        if (sent.ok) devices++;
        else if (sent.gone) await store.dropPushSub(s.endpoint);
      }
      if (devices) {
        out.pushed++;
        await store.log({ client_id: e.client_id, at, trigger: "deliver", what: "pushed", detail: { call: e.body?.call ?? null, title: msg.title, devices, test } });
        continue;
      }
      // no device took it, and nobody has signed in from the address yet: it stays in the app, and is done with
      const here = known.get(e.client_id), email = person ? person.email : contact?.email, title = person ? e.body.title : msg.title;
      if (!person && email && here.signedIn === undefined) here.signedIn = await store.signedIn(e.client_id);
      if (person ? !email || !(await store.personSignedIn?.(person.user_id)) : email && !here.signedIn) {
        await store.log({ client_id: e.client_id, at, trigger: "deliver", what: "not_emailed", detail: { call: e.body?.call ?? null, title, why: "no sign-in from this address yet", test } });
        continue;
      }
      // no device took it: the same message by email
      // the subject of a reminder is ours alone: no name of a thing, and nothing anybody typed
      const mail = emailFor(plain, base, { ...(own ? { subject: own.title } : {}), ...(person ? { why: `This came to you because the owner${contact?.business ? ` of ${outward(contact.business)}` : ""} chose you to hear it. They can change that in the software it is from.` } : {}) });   // in test mode sendResend names who it was meant for
      const sent = email ? await sendResend({
        apiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM || "Hubricon <hagen.simmons@hubricon.com>", replyTo: env.EMAIL_REPLY_TO || undefined,
        to: email, ...mail, once: `push:${e.id}`, fetchImpl: fetchFn, env,
      }) : { ok: false };
      if (sent.ok) {
        out.emailed++;
        await store.log({ client_id: e.client_id, at, trigger: "deliver", what: "emailed", detail: { call: e.body?.call ?? null, title, ...(person ? { to: person.name } : {}), test } });
        continue;
      }
      await store.unclaim(e.id);
      out.waiting++;
    } catch {
      await store.unclaim(e.id).catch(() => {});
      out.waiting++;
    }
  }
  return out;
}

/** Delivery after a run, never failing the request that triggered it: what could not go out waits for the catch-up. */
export async function deliverQuietly(args) {
  try { return await deliverPushes(args); } catch { return null; }
}
