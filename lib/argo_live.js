/**
 * What Argo's room says about right now (docs/build/ARGO.md, step Five), on the server: the release that is live, the
 * check of it (lib/argo_probe.js) beside what the page leans on, and what is switched on.
 *
 *   liveCheck({ env, reach, probe, now })  -> { at, release: { id, what }, checks: [{ key, name, ok, said }], switches }
 *                                             reach: { database(), stripe() }, each a small read that throws when it fails
 *                                             reach.software: "on", "off" or "no tables" (lib/built/live.js softwareState)
 *   switchesOf(env, { software })          -> [{ key, name, state: "on" | "test" | "off", said }]
 *   releaseSaid(message)                   -> the one line a person reads of a commit's message
 *
 * A switch is read as set or not set. No value of any setting leaves this file, and the tests hold it to that.
 */
import { releaseOf } from "./agent.js";
import { AI } from "./ai_budget.js";
import { probeProduct } from "./argo_probe.js";
import { vapidOf } from "./push.js";
import { linkSecret } from "./team_link.js";
import { isTestMode, stripeKey } from "./test_mode.js";

/** GitHub's merge commits open with their branch, and say what changed on the line after. */
export function releaseSaid(message) {
  const lines = String(message ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  return ((/^Merge (?:pull request|branch)/.test(lines[0] ?? "") ? lines[1] : null) ?? lines[0] ?? "").replace(/\s*\(#\d+\)$/, "").slice(0, 160) || null;
}

export function switchesOf(env = {}, { software = "off" } = {}) {
  const test = isTestMode(env), card = Boolean(stripeKey(env) && env.STRIPE_CHECKOUT_PRICE_ID && env.CHECKOUT_TOKEN_SECRET), email = Boolean(env.RESEND_API_KEY);
  const builder = env.HUBRIS_BUILDER === "on" && Boolean(env.ANTHROPIC_API_KEY);
  return [
    { key: "cards", name: "Card payments", state: !card ? "off" : test ? "test" : "on",
      said: !card ? "The pay link can't take a card yet." : test ? "Test cards only. Nobody can be charged until test mode is off." : "A closer's pay link charges a real card." },
    { key: "email", name: "Email", state: !email ? "off" : test ? "test" : "on",
      said: !email ? "No email goes out." : test ? "Every email comes to you, whoever it was meant for, until test mode is off." : "Each email goes to the person it's for." },
    { key: "team", name: "Your team's links", state: linkSecret(env) ? "on" : "off", said: linkSecret(env) ? "Every lead's and caller's link opens their own page." : "Nobody's link can be made yet." },
    { key: "alerts", name: "Alerts on your phone", state: vapidOf(env) ? "on" : "off", said: vapidOf(env) ? "Any device you turn on, on Today, is alerted." : "Alerts come by email instead." },
    { key: "builder", name: "The AI that builds", state: builder ? "on" : "off",
      said: builder ? `It builds what the word rules can't, up to $${AI.limit_usd_per_client_month} a business a month on your key.` : `What the word rules can't read waits for a person. Switched on, it spends on your key, up to $${AI.limit_usd_per_client_month} a business a month.` },
    { key: "software", name: "Software an owner's own AI writes", state: software === "on" ? "on" : "off",
      said: { on: "An owner's own Claude can write software in their app. It runs on their plan and costs you nothing.", "no tables": "You switched it on, but the database has nowhere to keep it yet, so it stays off. The step is in docs/build/HAGEN.md.", "no answer": "The database didn't say whether it can keep it." }[software] ?? "No owner sees it, and their Claude has no tool for it." },
  ];
}

export async function liveCheck({ env = {}, reach = {}, probe = probeProduct, now = new Date(), clock = () => performance.now() } = {}) {
  const ask = async (key, name, read, good) => {
    if (!read) return null;
    const began = clock();
    try { const got = await read(); return { key, name, ok: true, said: good(got, Math.max(1, Math.round(clock() - began))) }; }
    catch (e) { console.error(`argo check, ${key}:`, e?.message ?? e); return { key, name, ok: false, said: "It didn't answer." }; }
  };
  const [database, stripe, software] = await Promise.all([
    ask("database", "The database answers", reach.database, (_, ms) => `In ${ms.toLocaleString("en-US")} ms.`),
    ask("stripe", "Stripe answers", reach.stripe, (got) => (got?.livemode ? "In live mode." : "In test mode.")),
    reach.software ? reach.software().catch(() => "no answer") : "off",
  ]);
  return { at: now.toISOString(), release: { id: releaseOf(env), what: releaseSaid(env.VERCEL_GIT_COMMIT_MESSAGE) }, checks: [...probe(), database, stripe].filter(Boolean), switches: switchesOf(env, { software }) };
}
