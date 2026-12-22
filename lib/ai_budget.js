/**
 * What the AI costs, one business at a time, and the most it may cost in a month (Hagen, 2026-12-19: "set the limit to
 * $50"). Hubris builds on Hagen's own Anthropic key, so every token is his money: each call is counted against the
 * business it was for, in public.usage_events (the meter's table, supabase/migrations/20260925000004_unit_economics.sql,
 * the same rows engine/src/hubricon_engine/meter.py writes), and a build starts only when its worst case still fits
 * under the month's limit. So the limit is a ceiling, not a warning: a business never passes it, even by one build.
 *
 *   AI                                    data/ai.json: the limit, the builder's model and caps, the prices and their source
 *   rateOf(model, cfg)                    { input, output, cache_write, cache_read } in US dollars per million tokens; a
 *                                         model the list does not price is priced as the dearest one named (unknown_model)
 *   usageRows(usage, model)               an API reply's `usage` as meter rows: [{ unit, quantity, item }]
 *   costOf(rows, cfg)                     what those rows cost, in dollars
 *   monthOf(now)                          { from, to }: the calendar month in Chicago the limit counts in, as ISO times
 *   budgetOf(spent, cfg)                  { spent, limit, left, state: "ok" | "near" | "reached" }
 *   worstCase({ inputChars }, cfg)        the most one build can cost: every turn at max_tokens out, its input counted
 *                                         generously (a token for every 3 characters) and growing turn on turn
 *   fits(spent, worst, cfg)               whether a build of that worst case may start
 *
 * And two that touch the database, never fatally (a failure is logged and the work goes on, like the meter):
 *   spentThisMonth(db, clientId, now)     { spent, rows } or { error }: every Anthropic event of the business this month,
 *                                         from the builder or the engine, priced here
 *   recordUsage(db, clientId, rows, ...)  the rows written to usage_events with service "anthropic"
 *
 * The rest is pure: no clock but the one passed in, no network.
 */
import { readFileSync } from "node:fs";

export const AI = JSON.parse(readFileSync(new URL("../data/ai.json", import.meta.url), "utf8"));
export const TABLE = "usage_events";
export const SERVICE = "anthropic";
const MTOK = 1_000_000;
// usage_events.unit <- the field the API's `usage` reports it under (meter.py TOKEN_UNITS, the same four)
export const TOKEN_UNITS = [["input_tokens", "input_tokens"], ["output_tokens", "output_tokens"],
  ["cache_write_tokens", "cache_creation_input_tokens"], ["cache_read_tokens", "cache_read_input_tokens"]];

const count = (v) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);
const cents = (usd) => Math.round(usd * 100) / 100;

export function rateOf(model, cfg = AI) {
  const p = cfg.prices;
  const r = p.models[model] ?? p.models[p.unknown_model];
  return {
    input: r.input, output: r.output,
    cache_write: r.cache_write ?? r.input * p.cache_write_multiplier,
    cache_read: r.cache_read ?? r.input * p.cache_read_multiplier,
    priced: Boolean(p.models[model]),
  };
}

export function usageRows(usage, model) {
  if (!usage || typeof usage !== "object") return [];
  return TOKEN_UNITS.map(([unit, field]) => ({ unit, quantity: count(usage[field]), item: model || "unknown" })).filter((r) => r.quantity);
}

const RATE_OF_UNIT = { input_tokens: "input", output_tokens: "output", cache_write_tokens: "cache_write", cache_read_tokens: "cache_read" };

export function costOf(rows = [], cfg = AI) {
  let usd = 0;
  for (const r of rows) {
    const key = RATE_OF_UNIT[r?.unit];
    if (!key) continue;
    usd += (count(Number(r.quantity)) * rateOf(r.item, cfg)[key]) / MTOK;
  }
  return usd;
}

/** Hubricon's months are Chicago's, as the private page counts them (lib/admin.js monthOf) and as the engine logs minutes. */
export const TZ = "America/Chicago";
const partsIn = (d, timeZone) => Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" })
  .formatToParts(d).filter((p) => p.type !== "literal").map((p) => [p.type, Number(p.value)]));
/** The instant a wall clock in timeZone reads midnight on the first of month m (0-based) of year y. */
function firstOf(y, m, timeZone) {
  const guess = Date.UTC(y, m, 1);
  const p = partsIn(new Date(guess), timeZone);
  const shown = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return new Date(guess - (shown - guess));
}

export function monthOf(now = new Date(), timeZone = TZ) {
  const p = partsIn(now, timeZone);
  return { from: firstOf(p.year, p.month - 1, timeZone).toISOString(), to: firstOf(p.year, p.month, timeZone).toISOString() };
}

export function budgetOf(spent, cfg = AI) {
  const limit = cfg.limit_usd_per_client_month;
  const s = Math.max(0, Number(spent) || 0);
  const left = Math.max(0, limit - s);
  const state = s >= limit ? "reached" : s >= limit * cfg.near_share ? "near" : "ok";
  return { spent: cents(s), limit, left: cents(left), state };
}

export function worstCase({ inputChars = 0 } = {}, cfg = AI) {
  const b = cfg.builder;
  const r = rateOf(b.model, cfg);
  const firstIn = Math.ceil(Math.max(0, inputChars) / 3);
  let usd = 0;
  for (let turn = 0; turn < b.turns; turn++) {
    // each turn re-reads everything before it, the replies included; none of it is assumed cached
    usd += ((firstIn + turn * b.max_tokens) * r.input + b.max_tokens * r.output) / MTOK;
  }
  return usd;
}

export const fits = (spent, worst, cfg = AI) => (Number(spent) || 0) + worst <= cfg.limit_usd_per_client_month;

export async function spentThisMonth(db, clientId, now = new Date(), cfg = AI) {
  if (!db || !clientId) return { error: "no database" };
  const { from, to } = monthOf(now);
  const rows = [];
  try {
    // paged: a busy month is more than one page of token rows
    for (let page = 0; page < 50; page++) {
      const { data, error } = await db.from(TABLE).select("unit, quantity, item, component")
        .eq("client_id", clientId).eq("service", SERVICE).gte("occurred_at", from).lt("occurred_at", to)
        .order("id", { ascending: true }).range(page * 1000, page * 1000 + 999);
      if (error) return { error: error.message ?? String(error) };
      rows.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
  } catch (err) {
    return { error: err?.message ?? String(err) };
  }
  return { spent: costOf(rows, cfg), rows };
}

export async function recordUsage(db, clientId, rows, { component = "builder", at = new Date(), detail = {} } = {}) {
  if (!db || !rows?.length) return false;
  try {
    const { error } = await db.from(TABLE).insert(rows.map((r) => ({
      occurred_at: at.toISOString(), client_id: clientId ?? null, service: SERVICE, unit: r.unit,
      quantity: Math.round(r.quantity * 1000) / 1000, item: String(r.item ?? "unknown").slice(0, 120), component,
      job: null, runner: "vercel", detail,
    })));
    if (error) { console.error(`  AI usage not recorded (${error.message ?? error}); the work goes on.`); return false; }
    return true;
  } catch (err) {
    console.error(`  AI usage not recorded (${err?.message ?? err}); the work goes on.`);
    return false;
  }
}
