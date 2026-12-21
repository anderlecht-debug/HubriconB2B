/**
 * The owner's own lists, through the connector (docs/build/OWN.md; docs/build/FDE.md, "The connector's building blocks
 * (2026-12-12)"): the owner tells their own assistant what they want to keep an eye on, in their own words; the
 * assistant picks the pieces (one of lib/own.js MEASURES with a line, any query on lib/model.js with an optional line,
 * or one of the shared readings), tries it, reads it back, and keeps it once the owner says that's what they meant.
 * It then shows on the owner's Today on the days they chose. Three tools:
 *
 *   try_list    work a list out on the owner's own files and say what it shows, keeping nothing (read only)
 *   keep_list   keep it on the owner's Today, replacing one of the same name, which it keeps as its earlier version (lib/argo.js keepVersion; at most 12 a business, 10 rows each)
 *   drop_list   take one away, by its name
 *
 * Every figure is worked out by lib/own.js from the files the database hands over for the key's own client only
 * (mcp_hubris). Keeping writes the owner's list and nothing else (mcp_own_save,
 * supabase/migrations/20261212000001_own_watches.sql): no message, seal, charge or change to the owner's books.
 */
import { MAX_OWN, WEEKDAYS, namedLists, ownResult, ownSaid, readOwn } from "../own.js";
import { keepVersion } from "../argo.js";
import { hubrisOf } from "./data.js";
import { ToolError } from "./protocol.js";
import { day, join, table } from "./report.js";
import { cited, whereSaid } from "../cite.js";

const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const when = (every) => (every === "day" ? "every morning" : `every ${WEEKDAYS[every]}`);
// every entry as stored, whatever it is: a save replaces them all, so leaving one out deletes it
const storedOf = (h) => (Array.isArray(h.inputs.own) ? h.inputs.own : []);

/** One list and what it shows today, as text and as data: the text carries every row and figure the data holds. */
function shown(o, h) {
  const r = ownResult(o, h.inputs, h.asOf, { files: true });
  // each row's lines, and how many more (the text shows the same); its file or table is named once a connection brought any
  const at = r.rows.map((x) => cited({ file: x.file ?? h.inputs.files.invoices, lines: x.lines }, h.inputs)), named = at.some((c) => c.files);
  const today = r.rows.map(({ who, value, says }, i) => { const { file, ...c } = at[i]; return { who, value, says, ...(named && !c.files ? { file } : {}), ...c }; });
  const text = r.needs ? `It needs ${r.needs} before it can show anything. The owner sends one from Settings, like the invoices.`
    : r.total ? table(["Who", "Today", "Where"], today.map((x) => [x.who, x.says, whereSaid(x, named ? undefined : (_, lines) => lines)]))
      + (r.total > r.rows.length ? `\n\nAnd ${r.total - r.rows.length} more; Today shows the first ${r.rows.length}.` : "")
    : `Nothing today, as of ${day(h.asOf)}.`;
  const kind = o.query ? "query" : o.reading ? "reading" : "measure";
  return { text, data: { name: o.name, said: ownSaid(o), kind, shows: o.every === "day" ? "every morning" : WEEKDAYS[o.every], today, count: r.total, needs: r.needs } };
}

/** The list as the owner's assistant sent it, checked against the owner's own files. */
async function readIt(ctx, args) {
  const h = await hubrisOf(ctx);
  const r = readOwn(args, { rows: h.inputs.rows });
  if (r.say) throw new ToolError(r.say);
  return { h, own: { ...r.own, made_at: ctx.now().toISOString() } };
}

async function save(ctx, list) {
  const out = await ctx.saveOwn(list);
  if (out?.refused) throw new ToolError(`A business keeps at most ${MAX_OWN} of its own lists. Take one away with drop_list first.`);
  if (out == null) throw new ToolError("This key is not active, so nothing was kept.");
}

// ===================================================================== try_list --
export async function tryList(ctx, args = {}) {
  const { h, own } = await readIt(ctx, args);
  const s = shown(own, h);
  return { text: join(`## Tried, not kept: ${own.name}`, `${s.data.said} On ${h.business}'s own files, as of ${day(h.asOf)}.`, s.text,
    "Read it back to the owner in those words. If it is what they meant, keep it with keep_list, with the same pieces."), data: { kept: false, ...s.data } };
}

// ==================================================================== keep_list --
export async function keepList(ctx, args = {}) {
  const { h, own } = await readIt(ctx, args);
  const s = shown(own, h);
  // a list of the same name is replaced, and kept as its earlier version (Argo, lib/argo.js keepVersion), so one step in
  // Built puts it back
  const { list, replaced, same: already } = keepVersion(storedOf(h), own, ctx.now().toISOString());
  if (list.length > MAX_OWN) throw new ToolError(`${h.business} already keeps ${MAX_OWN} of its own lists. Take one away with drop_list first.`);
  if (!already) await save(ctx, list);
  return { text: join(`## ${already ? "Already kept" : replaced ? "Changed" : "Kept"}: ${own.name}`, `${s.data.said} It shows on the owner's Today ${when(own.every)}, worked out from their own files each time.`,
    "### What it shows today", s.text, "Nothing is sent: it shows on Today, and the owner decides. describe lists every list kept; drop_list takes one away."), data: { kept: true, replaced, ...s.data } };
}

// ==================================================================== drop_list --
export async function dropList(ctx, { name } = {}) {
  const h = await hubrisOf(ctx);
  const list = namedLists(h.inputs.own);
  const gone = list.find((o) => same(o.name, name));
  if (!gone) throw new ToolError(list.length ? `No list is called "${String(name ?? "").slice(0, 60)}". Kept: ${list.map((o) => o.name).join(", ")}.` : "No list is kept yet.");
  const kept = storedOf(h).filter((o) => !same(o?.name, name));
  await save(ctx, kept);
  const left = kept.length;
  return { text: `Taken away: ${gone.name}. It no longer shows on the owner's Today. Lists still kept: ${left} of ${MAX_OWN}.`, data: { dropped: gone.name, left } };
}
