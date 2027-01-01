/**
 * The lists a business already has, through the connector (docs/build/TOGETHER.md). describe reads them out, and one tool asks to
 * take one out, by its name: it stays on until the owner says yes in their app (lib/ai_draft.js).
 *
 * No list is offered, tried or proposed here since 2026-12-29 (docs/build/NEXT.md): what an owner needs is software their own
 * LLM writes for them (lib/mcp/software.js). A list proposed before that still waits in their app and is answered there as
 * it always was. The two tools that proposed them are kept for the tests of that alone: lib/mcp/lists_before.mjs.
 *
 *   dropList(ctx, { name })                       the tool
 *   ask(ctx, h, action, name, args, found)        leaves a list, or taking one out, waiting for the owner's yes
 *                                                 (mcp_change_propose), and writes nothing else
 */
import { filesMark } from "../files_mark.js";
import { namedLists } from "../own.js";
import { hubrisOf } from "./data.js";
import { APP } from "./objects.js";
import { ToolError } from "./protocol.js";
import { day } from "./report.js";
import { exactIn } from "../ai_read_back.js";
import { quoted } from "../worked_out.js";
import { noTo } from "../said_no.js";

export const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();

/** Leaves it in the owner's app, waiting for their yes (lib/ai_draft.js). Nothing here writes the owner's lists: this connector has no way to. */
export async function ask(ctx, h, action, name, args, found = 0) {
  const no = action === "keep_list" ? noTo(h.setup, args, ctx.now().toISOString()) : null;   // the same list in other words (lib/said_no.js)
  if (no) throw new ToolError(`Not proposed: the owner said no to this same list on ${day(no.slice(0, 10))}, whatever it is called. Ask them what they would change, then propose that.`);
  // beside it, for reading it back: the names in it as their files hold them. With it, how many it found when it was tried and on
  // which files: the same trial waits once, and another one is a new proposal, which stands for the ones of its name before it
  const out = await ctx.saveProposal({ action, target: { kind: "list", key: name, title: name }, args: action === "keep_list" ? { ...args, tried: { found, files: filesMark(h.inputs) } } : args, why: null, ...exactIn(args) });
  if (out?.refused === "said_no") throw new ToolError(`Not proposed: the owner said no to this same ${action === "drop_list" ? "request" : "list"} on ${day(String(out.decided_at ?? "").slice(0, 10))}. Ask them what they would change, then propose that.`);
  if (out?.refused === "full") throw new ToolError(`Not proposed: ${out.cap} things already wait for the owner's yes. Ask them to answer those first: ${APP}#home`);
  if (out?.refused === "daily_cap") throw new ToolError(`Not proposed: ${out.cap} a day is the most. Propose it tomorrow.`);
  if (!out?.id) throw new ToolError("This key is not active, so nothing was proposed.");
  return { ref: String(out.id).slice(0, 8), already: Boolean(out.already), page: action === "drop_list" ? `${APP}#home` : `${APP}#business?${new URLSearchParams({ build: `ai:${out.id}` })}` };
}

// ==================================================================== drop_list --
export async function dropList(ctx, { name } = {}) {
  const h = await hubrisOf(ctx), list = namedLists(h.inputs.own), gone = list.find((o) => same(o.name, name));
  if (!gone) throw new ToolError(list.length ? `No list is called "${String(name ?? "").slice(0, 60)}". Kept: ${list.map(quoted).join(", ")}.` : "No list is kept yet.");
  const w = await ask(ctx, h, "drop_list", gone.name, {});
  return { text: `${w.already ? "Already waiting" : "Waiting"} for the owner's yes: take out ${quoted(gone)} (${w.ref}). It stays on until they say so in their app: ${w.page}`, data: { dropped: false, waiting: true, proposal: w.ref, name: gone.name, page: w.page } };
}
