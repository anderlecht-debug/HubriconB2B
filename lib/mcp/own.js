/**
 * Your own, through the connector (docs/build/OWN.md, task 18): the owner tells their own assistant what they want
 * Hubris to keep an eye on, in their own words; the assistant picks the pieces (lib/own.js MEASURES), tries it, reads
 * it back, and saves it. It then shows on the owner's Today on the days they chose. Three tools:
 *
 *   make_my_own   try a watch on the owner's own files (try_only), or save it, replacing one of the same name
 *   my_own        every watch the owner saved, each with what it shows today
 *   drop_my_own   take one away, by its name
 *
 * Every figure is worked out by lib/own.js from the files the database hands over for the key's own client only
 * (mcp_hubris). Saving writes the owner's list and nothing else (mcp_own_save): no message, seal, charge or change to
 * an account.
 */
import { MAX_OWN, MEASURES, WEEKDAYS, ownResult, ownSaid, readOwn } from "../own.js";
import { hubrisOf } from "./hubris.js";
import { ToolError } from "./protocol.js";
import { day, join, lines, table } from "./report.js";

const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const when = (every) => (every === "day" ? "every morning" : `every ${WEEKDAYS[every]}`);
const listOf = (h) => (Array.isArray(h.inputs.own) ? h.inputs.own.filter((o) => MEASURES[o?.measure]) : []);

/** One watch and what it shows today, as text and as data. */
function shown(o, h) {
  const r = ownResult(o, h.inputs, h.asOf);
  const text = r.needs ? `It needs ${r.needs} before it can show anything. The owner sends one from Settings, like the invoices.`
    : r.total ? table(["Who", "Today", "Where"], r.rows.map((x) => [x.who, x.says, lines(x.lines.filter((n) => typeof n === "number"), 4)]), 10)
      + (r.total > r.rows.length ? `\n\nAnd ${r.total - r.rows.length} more.` : "")
    : `Nothing today, as of ${day(h.asOf)}.`;
  return { text, data: { name: o.name, asked: o.asked, said: ownSaid(o), shows: o.every === "day" ? "every morning" : WEEKDAYS[o.every], today: r.rows, count: r.total, needs: r.needs } };
}

async function save(ctx, list) {
  const out = await ctx.saveOwn(list);
  if (out?.refused) throw new ToolError(`A business keeps at most ${MAX_OWN} of its own. Take one away with drop_my_own first.`);
  if (out == null) throw new ToolError("This key is not active, so nothing was saved.");
}

export async function makeMyOwn(ctx, args = {}) {
  const h = await hubrisOf(ctx);
  const r = readOwn(args, { rows: h.inputs.rows });
  if (r.say) throw new ToolError(r.say);
  const own = { ...r.own, made_at: ctx.now().toISOString() };
  const s = shown(own, h);
  if (args.try_only) {
    return { text: join(`## Tried, not saved: ${own.name}`, `${s.data.said} On ${h.business}'s own files, as of ${day(h.asOf)}.`, s.text,
      "Read it back to the owner in those words. If it is what they meant, call make_my_own again without try_only to save it."), data: { saved: false, ...s.data } };
  }
  const before = listOf(h);
  const replaced = before.some((o) => same(o.name, own.name));
  const list = [...before.filter((o) => !same(o.name, own.name)), own];
  if (list.length > MAX_OWN) throw new ToolError(`${h.business} already keeps ${MAX_OWN} of its own. Take one away with drop_my_own first.`);
  await save(ctx, list);
  return { text: join(`## ${replaced ? "Changed" : "Saved"}: ${own.name}`, `${s.data.said} It shows on the owner's Today ${when(own.every)}, worked out from their own files each time.`,
    `### What it shows today`, s.text, `Nothing is sent: it shows on Today, and the owner decides. my_own lists every one; drop_my_own takes one away.`), data: { saved: true, replaced, ...s.data } };
}

export async function myOwn(ctx) {
  const h = await hubrisOf(ctx);
  const list = listOf(h);
  if (!list.length) {
    return { text: join(`## ${h.business}'s own`, "None saved yet. Ask the owner what they want to keep an eye on, in their words, and make it with make_my_own.",
      `What can be watched: ${Object.keys(MEASURES).join(", ")}.`), data: { business: h.business, own: [] } };
  }
  const each = list.map((o) => ({ o, s: shown(o, h) }));
  return { text: join(`## ${h.business}'s own`, `As of ${day(h.asOf)}, from the owner's own files.`,
    each.map(({ o, s }) => join(`### ${o.name}`, `${s.data.said} The owner asked: "${o.asked}"`, s.text)).join("\n\n")),
  data: { business: h.business, as_of: h.asOf, own: each.map(({ s }) => s.data) } };
}

export async function dropMyOwn(ctx, { name } = {}) {
  const h = await hubrisOf(ctx);
  const list = listOf(h);
  const gone = list.find((o) => same(o.name, name));
  if (!gone) throw new ToolError(list.length ? `No watch is called "${String(name ?? "").slice(0, 60)}". Saved: ${list.map((o) => o.name).join(", ")}.` : "None saved yet.");
  await save(ctx, list.filter((o) => o !== gone));
  return { text: `Taken away: ${gone.name}. It no longer shows on the owner's Today.`, data: { dropped: gone.name, left: list.length - 1 } };
}
