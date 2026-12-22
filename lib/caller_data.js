/**
 * What the caller reads and writes (task 9b), behind the private page's door, with the service role: the call
 * list (call_leads, written nightly by the list engine), the do-not-call list (suppressions.phone), every
 * call (call_attempts), and the caller's settings (operator_state 'caller').
 *
 *   callerState(store, { now })          -> what the dashboard draws: the lead to call, the one after it,
 *                                           the day so far, the buffer and the settings
 *   saveCall(store, leadId, call, { now, secret, rep }) -> the call written, the list changed; null when no such lead.
 *                                           A Meet booked (task 9c) also writes the Meet and its pipeline entry,
 *                                           and returns done.booked: the invite, the message and the demo. The
 *                                           message's file link is the Meet's own, sealed with the secret
 *                                           (lib/meet_token.js), so a file dropped on it lands on this Meet
 *   demoFor(store, meetId)               -> the prospect the demo is filled with, or null; a Meet booked on
 *                                           the site, or one whose file link took a drop, carries the totals
 *                                           its file showed (lib/book.js keptOf); its trade is the lead's
 *                                           (lib/trades.js), so the demo is told in their own trade
 *   saveDemo(store, meetId, answers)     -> the demo's discovery answers, as a demo_done event (task 10d)
 *   saveSettings(store, input)           -> the settings, checked; throws Refused when one can't be set
 * A number a team's rep holds (rep_id, lib/team_data.js) is never offered here, and the day's figures are this room's own.
 *   supabaseCaller(db) / memoryCaller(seed)  the two stores, the same shape
 */
import { LEADS_PER_DAY } from "./admin.js";
import { afterCall, closedSay, dayStats, digits, pick, scriptFor, shownPhone, telHref } from "./caller.js";
import { qrSvg } from "./qr.js";
import { invite, message } from "./meet.js";
import { meetFileLink } from "./meet_token.js";
import { tradeOf } from "./trades.js";

export class Refused extends Error {}

const settingsOf = (raw = {}) => ({
  callbackNumber: digits(raw.callbackNumber) ?? null,
  meetLink: typeof raw.meetLink === "string" && /^https:\/\/meet\.google\.com\/[a-z0-9-]+$/i.test(raw.meetLink.trim()) ? raw.meetLink.trim() : null,
  clientsLine: raw.clientsLine === true,
});

function present(lead, settings, history) {
  const tel = telHref(lead.phone);
  return {
    id: lead.id, business: lead.business, first: lead.owner_first || null, owner: lead.owner_name || null, city: lead.city || null,
    sells: lead.sells || null, category: lead.category || null, app: lead.ordering_app || null, fact: lead.fact || null,
    competitor: lead.competitor || null, competitorFact: lead.competitor_fact || null, why: lead.why || null,
    phone: shownPhone(lead.phone), phoneKind: lead.phone_kind || null, tel, qr: tel ? qrSvg(tel, { size: 88 }) : null,
    tz: lead.tz, isCallback: Boolean(lead.isCallback), okToText: Boolean(lead.ok_to_text), notes: lead.notes || null,
    history: history.filter((a) => a.lead_id === lead.id).sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 6).map((a) => ({ at: a.at, outcome: a.outcome })),
    script: scriptFor(lead, settings),
  };
}

export async function callerState(store, { now = new Date() } = {}) {
  const [rows, raw, attempts, waiting, paid] = await Promise.all([store.candidates(now), store.settings(), store.attempts(now), store.waiting(), store.paid()]);
  const settings = settingsOf(raw);
  if (!paid) settings.clientsLine = false;
  const suppressed = await store.suppressed(rows.map((r) => digits(r.phone)).filter(Boolean));
  const [lead, upcoming] = pick(rows, { now, suppressed });
  const history = lead ? await store.history([lead.id, upcoming?.id].filter(Boolean)) : [];
  return {
    lead: lead ? present(lead, settings, history) : null,
    upcoming: upcoming ? present(upcoming, settings, history) : null,
    closed: lead ? null : rows.length ? closedSay(now) : "The call list is empty. Add a state's list under Team.",
    today: dayStats(attempts, { now }),
    bufferDays: waiting == null ? null : Math.round((waiting / LEADS_PER_DAY) * 10) / 10,
    settings: { callbackNumber: settings.callbackNumber ? shownPhone(settings.callbackNumber) : null, meetLink: settings.meetLink, clientsLine: settings.clientsLine, clientsLineAllowed: paid },
  };
}

export async function saveCall(store, leadId, call, { now = new Date(), secret = null, rep = null } = {}) {
  const lead = await store.lead(leadId);
  if (!lead) return null;
  let meet = null;
  if (call.outcome === "meet_booked") {
    // a time in the next 14 days (the browser offers 2 and 4 today, as the close asks), and the email the owner gave;
    // never one already gone where the lead is (five minutes' grace for a Meet that starts as the call ends)
    const at = Date.parse(call.meet?.at ?? "");
    if (!(at > now.getTime() - 5 * 60e3 && at < now.getTime() + 14 * 86400e3)) throw new Refused("Pick a time for the Meet in the next two weeks.");
    const email = typeof call.meet?.email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(call.meet.email.trim()) ? call.meet.email.trim().slice(0, 200) : null;
    if (call.meet?.email && !email) throw new Refused("That email doesn't look right.");
    const settings = settingsOf(await store.settings());
    meet = { lead_id: lead.id, business: lead.business, first_name: lead.owner_first || null, city: lead.city || null, phone: lead.phone, tz: lead.tz || "America/Chicago",
      email, starts_at: new Date(at).toISOString(), meet_link: settings.meetLink };
  }
  const done = afterCall(lead, call, { now });
  // a call a rep made carries who made it, and so does the demo it booked: that is what pays them (SALES.md)
  if (rep) { done.attempt.rep_id = rep; if (meet) meet.rep_id = rep; }
  await store.save(lead.id, done);
  if (meet) {
    meet = await store.addMeet(meet);
    // the pipeline entry: the private page counts it as Booked, and Hagen's alerts read it
    await store.event({ kind: "meet_booked", payload: { business: lead.business, city: lead.city ?? null, lead: lead.id, meet: meet.id, starts_at: meet.starts_at }, occurred_at: now.toISOString() });
    done.booked = bookedOf(meet, { okToText: done.lead.ok_to_text === true || lead.ok_to_text === true, now, secret, trade: tradeOf(lead) });
  }
  return done;
}

/**
 * A booked Meet as the caller's booked panel shows it: the invite, the text for Hagen to send, and the demo, in the
 * lead's own trade (lib/trades.js; null when no sample fits yet, and the demo shows Henderson Supply's).
 */
export function bookedOf(meet, { okToText = meet.ok_to_text === true, now = new Date(), secret = null, trade = null } = {}) {
  return { meet: { id: meet.id, business: meet.business, first: meet.first_name, city: meet.city, startsAt: meet.starts_at, tz: meet.tz, email: meet.email, link: meet.meet_link, source: meet.source ?? "call",
    accounts: meet.accounts_said ?? null, tools: meet.tools_said ?? null, figures: meet.figures ?? null },
  // a Meet with no figures yet: the invite carries the file link too, so a booking made on a phone adds the file from a computer
  trade, invite: invite({ meet, now, more: meet.figures ? "" : `\nBefore the call, add your invoice export here and Hagen has your own numbers open: ${meetFileLink(secret, meet)}` }),
  message: message({ meet, okToText, now, fileLink: meetFileLink(secret, meet) }), demo: `/demo?meet=${meet.id}` };
}

/** The trade of the lead a Meet was booked with, read when it is needed; a Meet booked on the site has no lead. */
const tradeFor = async (store, m) => (m.lead_id ? tradeOf(await store.lead(m.lead_id)) : null);

/** A Meet booked anywhere (the caller or the site), opened from Hagen's alert. */
export async function bookedFor(store, meetId, { now = new Date(), secret = null } = {}) {
  const m = await store.meet(meetId);
  return m ? bookedOf(m, { now, secret, trade: await tradeFor(store, m) }) : null;
}
export async function demoFor(store, meetId) {
  const m = await store.meet(meetId);
  if (!m) return null;
  // a call booked on the site carries its application (lib/book.js): what they do by hand and what they pay for, in
  // their own words, so the deck's discovery opens on them and nobody is asked twice (lib/demo.js withApplied)
  const app = m.application_id && store.application ? await store.application(m.application_id) : null;
  const applied = app && (app.pain || app.software) ? { pain: app.pain ?? null, software: app.software ?? null } : null;
  return { business: m.business, first: m.first_name, city: m.city, startsAt: m.starts_at, figures: m.figures ?? null, trade: await tradeFor(store, m), ...(applied ? { applied } : {}) };
}

/** The answers typed on the demo, kept where the private page's demos room reads them, with the closer who ran it (by), who is
 * paid for it; null for no such Meet. */
export async function saveDemo(store, meetId, answers, { now = new Date(), by = null } = {}) {
  const m = await store.meet(meetId);
  if (!m) return null;
  await store.event({ kind: "demo_done", payload: { business: m.business, city: m.city ?? null, meet: m.id, answers, ...(by ? { by } : {}) }, occurred_at: now.toISOString() });
  return { saved: answers.length };
}

export async function saveSettings(store, input = {}) {
  const now = settingsOf(await store.settings());
  const next = { ...now };
  if ("callbackNumber" in input) {
    if (input.callbackNumber && !digits(input.callbackNumber)) throw new Refused("That number needs 10 digits.");
    next.callbackNumber = digits(input.callbackNumber) ?? null;
  }
  if ("meetLink" in input) {
    const link = settingsOf({ meetLink: input.meetLink }).meetLink;
    if (input.meetLink && !link) throw new Refused("That isn't a Google Meet link. It starts https://meet.google.com/.");
    next.meetLink = link;
  }
  if ("clientsLine" in input) {
    // the honesty rules cover what Hagen says aloud: "We work with manufacturers" only once one has paid
    if (input.clientsLine === true && !(await store.paid())) throw new Refused("Step 3 says \"We work with manufacturers\" once a client has paid an invoice.");
    next.clientsLine = input.clientsLine === true;
  }
  await store.putSettings(next);
  return next;
}

// ── the stores ──
const must = (r, what) => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data ?? [];
};
const LEAD_COLS = "id, source_key, metro, tz, business, owner_name, owner_first, phone, phone_kind, city, state, category, sells, ordering_app, fact, why, competitor, competitor_fact, competitor_url, qualified, priority, status, attempts, pickups, callback_at, notes, ok_to_text";
const duplicate = (r) => r.error?.code === "23505";

export function supabaseCaller(db) {
  return {
    async candidates(now) {
      const [due, fresh] = await Promise.all([
        db.from("call_leads").select(LEAD_COLS).eq("qualified", true).eq("status", "callback").is("rep_id", null).lte("callback_at", now.toISOString()).order("callback_at").limit(60),
        db.from("call_leads").select(LEAD_COLS).eq("qualified", true).eq("status", "new").is("rep_id", null).order("priority", { ascending: false }).limit(400),
      ]);
      return [...must(due, "reading the callbacks"), ...must(fresh, "reading the list")];
    },
    async suppressed(phones) {
      if (!phones.length) return new Set();
      return new Set(must(await db.from("suppressions").select("phone").in("phone", phones), "reading the do-not-call list").map((r) => r.phone));
    },
    async lead(id) {
      const r = await db.from("call_leads").select(LEAD_COLS).eq("id", id).maybeSingle();
      if (r.error) throw new Error(`reading the lead: ${r.error.message}`);
      return r.data;
    },
    async history(ids) {
      return must(await db.from("call_attempts").select("lead_id, at, outcome").in("lead_id", ids).order("at", { ascending: false }).limit(20), "reading past calls");
    },
    async attempts(now) {
      const since = new Date(now.getTime() - 31 * 86400e3).toISOString();
      return must(await db.from("call_attempts").select("lead_id, at, outcome, picked_up, step, objections, new_objection, block, first_dial").is("rep_id", null).gte("at", since).limit(20000), "reading the calls");
    },
    async waiting() {
      const r = await db.from("call_leads").select("id", { count: "exact", head: true }).eq("qualified", true).eq("status", "new").is("rep_id", null);
      return r.error ? null : r.count ?? 0;
    },
    async paid() {
      const r = await db.from("invoices").select("id").eq("status", "paid").limit(1);
      return !r.error && (r.data ?? []).length > 0;
    },
    async settings() {
      const r = await db.from("operator_state").select("value").eq("key", "caller").maybeSingle();
      return r.data?.value ?? {};
    },
    async putSettings(value) {
      must(await db.from("operator_state").upsert({ key: "caller", value, updated_at: new Date().toISOString() }), "saving the caller's settings");
    },
    async save(id, { lead, attempt, suppress, referral, event }) {
      // the do-not-call number first: whatever fails after it, that number is never offered again
      if (suppress) {
        const s = await db.from("suppressions").insert({ phone: suppress, reason: "do not call: said on a call" });
        if (s.error && !duplicate(s)) throw new Error(`adding to the do-not-call list: ${s.error.message}`);
      }
      must(await db.from("call_leads").update(lead).eq("id", id), "saving the lead");
      must(await db.from("call_attempts").insert(attempt), "logging the call");
      if (referral) {
        const r = await db.from("call_leads").insert(referral);
        if (r.error && !duplicate(r)) throw new Error(`adding the referral: ${r.error.message}`);
      }
      if (event) must(await db.from("funnel_events").insert(event), "logging what was said");
    },
    async addMeet(row) {
      const r = await db.from("meets").insert(row).select("*").single();
      if (r.error) throw new Error(`saving the Meet: ${r.error.message}`);
      return r.data;
    },
    async meet(id) {
      const r = await db.from("meets").select("*").eq("id", id).maybeSingle();
      if (r.error) throw new Error(`reading the Meet: ${r.error.message}`);
      return r.data;
    },
    async event(row) { must(await db.from("funnel_events").insert(row), "adding the Meet to the pipeline"); },
    async dropped(id) {
      const r = await db.from("funnel_events").select("id, occurred_at, payload").eq("id", id).eq("kind", "file_dropped").maybeSingle();
      if (r.error) throw new Error(`reading the drop: ${r.error.message}`);
      return r.data;
    },
    // the Meets that still hold their time: a cancelled one gives its time back (supabase/migrations/20261215000001)
    async meetsFrom(iso) {
      const r = await db.from("meets").select("id, starts_at").gte("starts_at", iso).is("cancelled_at", null).limit(500);
      if (r.error) throw new Error(`reading the Meets ahead: ${r.error.message}`);
      return r.data ?? [];
    },
    // ── the booking funnel (lib/book.js): the application, a booking moved or cancelled, and what was sent for it ──
    async addApplication(row) {
      const r = await db.from("applications").insert(row).select("*").single();
      if (r.error) throw new Error(`saving the application: ${r.error.message}`);
      return r.data;
    },
    async application(id) {
      const r = await db.from("applications").select("*").eq("id", id).maybeSingle();
      if (r.error) throw new Error(`reading the application: ${r.error.message}`);
      return r.data;
    },
    async putApplication(id, patch) {
      const r = await db.from("applications").update(patch).eq("id", id).select("*").maybeSingle();
      if (r.error) throw new Error(`saving the application: ${r.error.message}`);
      return r.data;
    },
    async putMeet(id, patch) {
      const r = await db.from("meets").update(patch).eq("id", id).select("*").maybeSingle();
      if (r.error) throw new Error(`saving the Meet: ${r.error.message}`);
      return r.data;
    },
    // the site's calls near now, whole rows, for the reminders pass
    async meetsAround(from, to) {
      const r = await db.from("meets").select("*").eq("source", "site").gte("starts_at", from).lte("starts_at", to).limit(500);
      if (r.error) throw new Error(`reading the calls to remind: ${r.error.message}`);
      return r.data ?? [];
    },
    // a message is claimed before it is sent, by the call, the kind and the time it is about: a second claim fails
    async claimMessage({ meet_id, kind, slot, channel }) {
      const r = await db.from("meet_messages").insert({ meet_id, kind, slot, channel });
      if (r.error && !duplicate(r)) throw new Error(`claiming the message: ${r.error.message}`);
      return !r.error;
    },
    async releaseMessage({ meet_id, kind, slot }) {
      must(await db.from("meet_messages").delete().eq("meet_id", meet_id).eq("kind", kind).eq("slot", slot), "letting the message go");
    },
    // the figures a file dropped on this Meet's own link showed: that row only, by its id
    async putMeetFigures(id, figures) {
      const r = await db.from("meets").update({ figures }).eq("id", id).select("id");
      if (r.error) throw new Error(`saving the Meet's figures: ${r.error.message}`);
      return (r.data ?? []).length === 1;
    },
  };
}

/** The same store in memory, for the tests and the still frames. */
export function memoryCaller({ leads = [], suppressed = [], attempts = [], settings = {}, paid = false, meets = [] } = {}) {
  const s = { leads: leads.map((l) => ({ ...l })), suppressed: new Set(suppressed), attempts: [...attempts], settings: { ...settings }, events: [], meets: meets.map((m) => ({ ...m })), paid,
    applications: [], messages: [] };
  const live = (l) => l.qualified !== false;
  return {
    state: s,
    async candidates(now) { return s.leads.filter((l) => live(l) && (l.status === "new" || (l.status === "callback" && new Date(l.callback_at) <= now))).map((l) => ({ ...l })); },
    async suppressed(phones) { return new Set(phones.filter((p) => s.suppressed.has(p))); },
    async lead(id) { const l = s.leads.find((x) => x.id === id); return l ? { ...l } : null; },
    async history(ids) { return s.attempts.filter((a) => ids.includes(a.lead_id)); },
    async attempts() { return s.attempts; },
    async waiting() { return s.leads.filter((l) => live(l) && l.status === "new").length; },
    async paid() { return s.paid; },
    async settings() { return s.settings; },
    async putSettings(v) { s.settings = { ...v }; },
    async save(id, { lead, attempt, suppress, referral, event }) {
      if (suppress) s.suppressed.add(suppress);
      Object.assign(s.leads.find((l) => l.id === id), lead);
      s.attempts.push(attempt);
      if (referral && !s.leads.some((l) => l.phone === referral.phone)) s.leads.push({ id: `ref-${s.leads.length}`, attempts: 0, pickups: 0, ...referral });
      if (event) s.events.push(event);
    },
    async addMeet(row) { const m = { id: `00000000-0000-4000-a000-${String(s.meets.length + 1).padStart(12, "0")}`, ...row }; s.meets.push(m); return m; },
    async meet(id) { return s.meets.find((m) => m.id === id) ?? null; },
    async event(row) { s.events.push({ id: s.events.length + 1, ...row }); },
    async dropped(id) { return s.events.find((e) => String(e.id) === String(id) && e.kind === "file_dropped") ?? null; },
    async meetsFrom(iso) { return s.meets.filter((m) => m.starts_at >= iso && !m.cancelled_at); },
    async addApplication(row) { const a = { id: `00000000-0000-4000-b000-${String(s.applications.length + 1).padStart(12, "0")}`, ...row }; s.applications.push(a); return { ...a }; },
    async application(id) { const a = s.applications.find((x) => x.id === id); return a ? { ...a } : null; },
    async putApplication(id, patch) { const a = s.applications.find((x) => x.id === id); if (a) Object.assign(a, patch); return a ? { ...a } : null; },
    async putMeet(id, patch) { const m = s.meets.find((x) => x.id === id); if (m) Object.assign(m, patch); return m ? { ...m } : null; },
    async meetsAround(from, to) { return s.meets.filter((m) => m.source === "site" && m.starts_at >= from && m.starts_at <= to).map((m) => ({ ...m })); },
    async claimMessage({ meet_id, kind, slot, channel }) {
      if (s.messages.some((x) => x.meet_id === meet_id && x.kind === kind && x.slot === slot)) return false;
      s.messages.push({ meet_id, kind, slot, channel }); return true;
    },
    async releaseMessage({ meet_id, kind, slot }) { s.messages = s.messages.filter((x) => !(x.meet_id === meet_id && x.kind === kind && x.slot === slot)); },
    async putMeetFigures(id, figures) { const m = s.meets.find((x) => x.id === id); if (m) m.figures = figures; return Boolean(m); },
  };
}
