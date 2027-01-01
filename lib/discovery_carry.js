/**
 * The demo's answers, carried to the client (docs/build/FDE.md, "Ready on day one", 2026-12-13), so the owner's Built
 * is ready before they lift a finger (lib/own_propose.js). The path, end to end:
 *
 *   1. On the Meet, Hagen types what the owner says to the discovery questions (lib/demo.js DISCOVERY) and saves them:
 *      the private page keeps them as a funnel_events row of kind "demo_done", { business, city, meet, answers }, for a booked
 *      Meet (lib/admin_route.js demoDone, lib/caller_data.js saveDemo).
 *   2. At the close he drops the pay link, hubricon.com/pay/<their business> (lib/demo.js payLink). Its Checkout Session
 *      carries the business as hubricon_business (lib/checkout.js prospectMetadata), and nothing else: no Meet id rides
 *      in the link (the founder, 2026-12-12).
 *   3. When that session sets the client up (lib/provision.js provisionSelfServe: the webhook and the card-saved page,
 *      either first), carryDiscovery finds the newest demo_done from the last CARRY_DAYS whose business is the same
 *      business as the link's (lib/demo.js paySlug: the same words, whatever the capitals and punctuation), and writes
 *      a funnel_events row of kind "demo_carried" for the client: { meet, business, answers }.
 *   4. The owner app reads it (lib/agent_store.js discovery: the newest demo_carried for the client), and Hubris proposes
 *      lists from it (lib/owner_route.js viewFor, Keep).
 *
 * Why a row of its own and not the client's setup: a setup row before any file would put the client in the agent's
 * hourly pass with nothing to read, and every pass would report it broken (lib/agent.js runAll, lib/agent_store.js
 * clients). No migration: funnel_events takes any kind.
 *
 * What it never does: carry anything when no demo matches the link's business (a card saved on /start has none), carry
 * another business's answers (the business must match), or fail the setup it runs inside (every error is swallowed and
 * said in the result). A second call for the same client carries nothing new.
 *
 *   demoFor(events, business, now)              -> the matching demo_done row, or null (pure)
 *   carryDiscovery({ db, clientId, session, now }) -> { carried, why, business }   business: as typed on the demo, once carried
 */
import { paySlug, readAnswers } from "./demo.js";

export const CARRY_DAYS = 30;
export const CARRIED = "demo_carried";
const DAY = 86400000;

/** The newest demo for this business in the last CARRY_DAYS, among demo_done rows; null when none matches. */
export function demoFor(events = [], business = "", now = new Date()) {
  const slug = paySlug(business);
  if (!slug) return null;
  const since = now.getTime() - CARRY_DAYS * DAY;
  return [...events]
    .filter((e) => e?.kind === "demo_done" && paySlug(e.payload?.business) === slug && Date.parse(e.occurred_at) >= since && Date.parse(e.occurred_at) <= now.getTime() + 60_000)
    .sort((a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at))
    .find((e) => readAnswers(e.payload?.answers)) ?? null;
}

export async function carryDiscovery({ db, clientId, session, now = new Date() }) {
  try {
    const business = String(session?.metadata?.hubricon_business ?? "").trim();
    if (!business) return { carried: false, why: "the pay link named no business" };
    const had = await db.from("funnel_events").select("id").eq("kind", CARRIED).eq("client_id", clientId).limit(1);
    if (had.error) return { carried: false, why: had.error.message };
    if (had.data?.length) return { carried: false, why: "already carried" };
    const { data, error } = await db.from("funnel_events").select("kind, payload, occurred_at, note").eq("kind", "demo_done").order("occurred_at", { ascending: false }).limit(200);
    if (error) return { carried: false, why: error.message };
    const demo = demoFor(data ?? [], business, now);
    if (!demo) return { carried: false, why: "no demo for this business" };
    const answers = readAnswers(demo.payload.answers);
    const put = await db.from("funnel_events").insert({ kind: CARRIED, client_id: clientId, note: demo.payload.meet ?? null,
      payload: { meet: demo.payload.meet ?? null, business: demo.payload.business, answers }, occurred_at: now.toISOString() });
    if (put.error) return { carried: false, why: put.error.message };
    return { carried: true, why: null, answers: answers.length, business: String(demo.payload.business ?? "").trim() || null };
  } catch (err) {
    return { carried: false, why: String(err?.message ?? err) };
  }
}
