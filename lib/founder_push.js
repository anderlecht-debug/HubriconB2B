/**
 * Push to Hagen (docs/history/SPEC.md section 12, task 8c): a Meet booked, a client paying the first $1,000 at signing, a client's first
 * $1,000 proven, a broken connection, the ordering fallback used, and a client pausing or cancelling,
 * each reaching the devices Hagen turned alerts on for from the Forest.
 *
 *   founderAlerts(rows, { now })                  -> [{ key, at, title, body, url, tag }], newest first
 *   deliverToHagen({ store, env, now, fetchFn })  -> { pushed, emailed, waiting }
 *   deliverToHagenQuietly(args)                   -> the same, or null; never throws
 *   memoryFounderStore(seed), supabaseFounderStore(db)
 *
 * The places these happen write nothing new for it: every alert is read from rows that already exist
 * (funnel_events, the agent's outbox, the graded calls) within the last two days, and each is known by
 * a key claimed in public.founder_alerts before it is sent, so the hourly pass and a pass after an
 * arrival never send one twice. Nothing depends on push alone: when no device takes an alert, it goes
 * by email to FOUNDER_EMAIL; when neither does, its key is let go and the next pass tries again.
 *
 * These are Hagen's own alerts, so TEST_MODE changes nothing here: they reach his devices either way.
 */
import { sendPush, vapidOf } from "./push.js";
import { sendResend } from "./tool_email.js";
import { siteBase } from "./checkout.js";
import { FIRST_PROVEN_CENTS, usd } from "./forest.js";

const DAY = 86400000;
export const WINDOW_DAYS = 2;
const t = (iso) => (iso ? Date.parse(iso) : NaN);
const gradedAt = (c) => c.measured?.at ?? c.updated_at ?? c.issued_at;

/** A call booked from an application: the business, its size, and the answer the call is about, cut to fit an alert. */
function applied(who, p) {
  const about = [p.said?.industry, p.said?.revenue && `${p.said.revenue} a year`, p.said?.team && `team of ${p.said.team.toLowerCase()}`].filter(Boolean).join(", ");
  const pain = typeof p.pain === "string" && p.pain.trim() ? p.pain.trim().replace(/\s+/g, " ") : "";
  const cut = pain.length > 180 ? `${pain.slice(0, 177).trimEnd()}...` : pain;
  const pays = typeof p.said?.software === "string" && p.said.software.trim() ? p.said.software.trim().replace(/\s+/g, " ") : "";
  const paysCut = pays.length > 120 ? `${pays.slice(0, 117).trimEnd()}...` : pays;
  return `${who || "A visitor"} booked a call on the site${about ? ` (${about})` : ""}.${cut ? ` They want gone: "${cut}"` : ""}${paysCut ? ` They pay for today: "${paysCut}"` : ""}`;
}

export const FUNNEL_SAYS = {
  // from the site (task 10a) it carries the range Hubris found in the visitor's file, so Hagen knows the number first
  meet_booked: (who, p = {}) => ({ title: "A Meet was booked",
    body: p.source === "site" && Number.isInteger(p.low) && Number.isInteger(p.high)
      ? `${who || "A visitor"} booked a Meet on the site: ${usd(p.low)} to ${usd(p.high)} a year in their file.`
      // from the application (2026-12-15): who they are and, in their own words, what they want gone
      : p.source === "site" && p.application ? applied(who, p)
      : p.source === "site" ? `${who || "A visitor"} booked a call on the site.`
      : who ? `${who} booked a Meet.` : "A Meet was booked from a call." }),
  // a file dropped on /start (task 10b): the range, so Hagen knows what he is calling about
  file_dropped: (who, p = {}) => ({ title: "A file was dropped",
    body: `${p.meet ? "Invoices added to a booked Meet" : "Invoices dropped on /start"}: ${usd(p.low)} to ${usd(p.high)} a year${Number.isInteger(p.accounts) ? ` across ${p.accounts} accounts` : ""}.${p.phone ? " They said yes to a text." : ""}${p.clears === false ? " Under the bar." : ""}${p.meet ? " Its demo shows them." : ""}` }),
  // the first $1,000 is charged at signing (the founder, 2026-12-06), so a completed checkout is money in
  self_serve_paid: (who) => ({ title: "A client paid $1,000", body: `${who || "A new client"} signed and paid the first $1,000.` }),
  self_serve_paused: (who) => ({ title: "A client paused", body: `${who || "A client"} paused their plan for a month.` }),
  self_serve_cancel_requested: (who) => ({ title: "A client cancelled", body: `${who || "A client"} asked to cancel.` }),
  ordering_fallback: (who) => ({ title: "The ordering fallback was used", body: `A buyer of ${who || "a client"} ordered through the fallback.` }),
};
export const FOUNDER_KINDS = Object.keys(FUNNEL_SAYS);

/** Every alert of the last two days, from rows. */
export function founderAlerts({ clients = [], events = [], outbox = [], calls = [] } = {}, { now = new Date() } = {}) {
  const since = now.getTime() - WINDOW_DAYS * DAY;
  const nameOf = new Map(clients.map((c) => [c.id, c.company_name || ""]));
  const to = (client) => (client ? `/forest#client=${client}` : "/forest");
  const out = [];
  for (const e of events) {
    if (!FUNNEL_SAYS[e.kind] || !(t(e.occurred_at) > since)) continue;
    const who = e.payload?.business || nameOf.get(e.client_id) || "";
    // a Meet opens its booked panel: the invite, the text prepared for Hagen to send, and the demo
    const url = e.kind === "meet_booked" && e.payload?.meet ? `/forest#meet=${encodeURIComponent(e.payload.meet)}`
      : e.kind === "file_dropped" && e.payload?.meet ? `/forest#meet=${encodeURIComponent(e.payload.meet)}`
      : e.kind === "file_dropped" && e.payload?.phone ? `/forest#drop=${encodeURIComponent(e.id)}` : to(e.client_id);
    out.push({ key: `${e.kind}:${e.id}`, at: e.occurred_at, ...FUNNEL_SAYS[e.kind](who, e.payload ?? {}), url, tag: `${e.kind}:${e.id}` });
  }
  for (const o of outbox) {
    if (o.type !== "forest" || !o.body?.broken || !(t(o.at) > since)) continue;
    const who = nameOf.get(o.client_id) || "A client";
    out.push({ key: `broken:${o.id}`, at: o.at, title: "A connection broke", body: `${who}'s last run stopped: ${String(o.body.broken).slice(0, 160)}`, url: to(o.client_id), tag: `broken:${o.client_id}` });
  }
  // the first $1,000: the landed call that carried a client's proven total past it, when it was graded in the window
  const byClient = new Map();
  for (const c of calls) {
    if (c.state !== "landed") continue;
    if (!byClient.has(c.client_id)) byClient.set(c.client_id, []);
    byClient.get(c.client_id).push(c);
  }
  for (const [id, cs] of byClient) {
    let sum = 0;
    for (const c of cs.sort((a, b) => t(gradedAt(a)) - t(gradedAt(b)))) {
      sum += c.credited_cents ?? 0;
      if (sum < FIRST_PROVEN_CENTS) continue;
      if (t(gradedAt(c)) > since) {
        out.push({ key: `first1000:${id}`, at: gradedAt(c), title: "First $1,000 proven", body: `${nameOf.get(id) || "A client"} passed $1,000 proven: ${usd(sum)} so far.`, url: to(id), tag: `first1000:${id}` });
      }
      break;
    }
  }
  return out.sort((a, b) => t(b.at) - t(a.at));
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function emailFor(a, base) {
  const link = `${base}${a.url}`;
  const text = `${a.body}\n\nOpen the Forest: ${link}\n\nThis came by email because no device has the Forest's alerts on.`;
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#0a0e17;max-width:520px">`
    + `<p style="font-size:18px;margin:0 0 8px"><strong>${esc(a.title)}</strong></p><p style="font-size:16px;line-height:1.5;margin:0 0 16px">${esc(a.body)}</p>`
    + `<p style="margin:0 0 24px"><a href="${esc(link)}" style="color:#0b5fff">Open the Forest</a></p>`
    + `<p style="font-size:13px;color:#636b7a;margin:0">This came by email because no device has the Forest's alerts on.</p></div>`;
  return { subject: `${a.title}: ${a.body}`.slice(0, 140), text, html };
}

/** Each alert not yet claimed goes to Hagen's devices, or by email; a device the push service says is gone is forgotten. */
export async function deliverToHagen({ store, env = {}, now = new Date(), fetchFn = fetch }) {
  const out = { pushed: 0, emailed: 0, waiting: 0 };
  const alerts = founderAlerts(await store.sources(new Date(now.getTime() - WINDOW_DAYS * DAY)), { now });
  if (!alerts.length) return out;
  const vapid = vapidOf(env), base = siteBase(env), at = now.toISOString();
  const founder = String(env.FOUNDER_EMAIL ?? "").trim();
  let devices = null;   // read once a pass, and only when there is something to send
  for (const a of alerts.reverse()) {   // oldest first, so they stack on the phone in the order they happened
    if (!(await store.claim(a.key, at, a.title))) continue;
    try {
      if (devices === null) devices = vapid ? await store.devices() : [];
      let reached = 0;
      for (const d of devices) {
        const sent = await sendPush({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } },
          { title: a.title, body: a.body, tag: a.tag, url: a.url, icon: `${base}/assets/app-icon-180.png` }, { vapid, fetchFn, now });
        if (sent.ok) reached++;
        else if (sent.gone) { await store.dropDevice(d.endpoint); devices = devices.filter((x) => x.endpoint !== d.endpoint); }
      }
      if (reached) { out.pushed++; continue; }
      const mail = founder ? await sendResend({
        apiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM || "Hubricon <hagen.simmons@hubricon.com>", to: founder, ...emailFor(a, base), fetchImpl: fetchFn, env,
      }) : { ok: false };
      if (mail.ok) { out.emailed++; continue; }
      await store.unclaim(a.key);
      out.waiting++;
    } catch {
      await store.unclaim(a.key).catch(() => {});
      out.waiting++;
    }
  }
  return out;
}

/** After an arrival or a plan change, never failing the request: what cannot go out waits for the hourly pass. */
export async function deliverToHagenQuietly(args) {
  try { return await deliverToHagen(args); } catch { return null; }
}

export function memoryFounderStore({ clients = [], events = [], outbox = [], calls = [], devices = [] } = {}) {
  const claimed = new Map(), devs = new Map(devices.map((d) => [d.endpoint, { ...d }]));
  return {
    claimed, events, outbox, calls,
    async sources() { return { clients, events, outbox, calls }; },
    async claim(key, at, title) { if (claimed.has(key)) return false; claimed.set(key, { at, title }); return true; },
    async unclaim(key) { claimed.delete(key); },
    async devices() { return [...devs.values()]; },
    async putDevice(d) { devs.set(d.endpoint, { ...d }); },
    async dropDevice(endpoint) { devs.delete(endpoint); },
  };
}

const must = (r, what) => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data ?? [];
};

export function supabaseFounderStore(db) {
  return {
    async sources(since) {
      const s = since.toISOString();
      const [clients, events, outbox, calls] = await Promise.all([
        db.from("clients").select("id, company_name").then((r) => must(r, "reading the clients")),
        db.from("funnel_events").select("id, kind, client_id, payload, occurred_at").in("kind", FOUNDER_KINDS).gte("occurred_at", s).then((r) => must(r, "reading the funnel")),
        db.from("hubris_outbox").select("id, client_id, at, type, body").eq("type", "forest").gte("at", s).then((r) => must(r, "reading the outbox")),
        // every landed call, so each client's running total is whole
        db.from("hubris_calls").select("client_id, state, call").eq("state", "landed").then((r) => must(r, "reading the calls").map((x) => ({ ...x.call, client_id: x.client_id, state: x.state }))),
      ]);
      return { clients, events, outbox, calls };
    },
    async claim(key, at, title) {
      const { error } = await db.from("founder_alerts").insert({ key, at, title });
      if (!error) return true;
      if (error.code === "23505") return false;   // another pass has it
      throw new Error(`claiming an alert: ${error.message}`);
    },
    async unclaim(key) { must(await db.from("founder_alerts").delete().eq("key", key), "letting an alert go"); },
    async devices() { return must(await db.from("founder_push").select("endpoint, p256dh, auth, device"), "reading Hagen's devices"); },
    async putDevice(d) {
      must(await db.from("founder_push").upsert({ endpoint: d.endpoint, p256dh: d.p256dh, auth: d.auth, device: d.device ?? null }, { onConflict: "endpoint" }), "keeping Hagen's device");
    },
    async dropDevice(endpoint) { must(await db.from("founder_push").delete().eq("endpoint", endpoint), "forgetting Hagen's device"); },
  };
}
