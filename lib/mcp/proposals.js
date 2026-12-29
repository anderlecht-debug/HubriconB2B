/**
 * Hermes, a change with the owner's yes (docs/build/SYSTEMS.md): the owner's own assistant proposes a change to the
 * owner's map (a quote logged, a price agreed, a job done), and the owner's tap in the signed-in app keeps it.
 *
 *   propose   the action checked against the map exactly as `act` checks it, then left waiting for the owner, with the
 *             assistant's reason. The map stays as it is until the owner says yes (lib/owner_proposals.js), and the
 *             yes checks the change again on the owner's files as they stand that day.
 *
 * Only the actions that change the map are proposed (lib/owner_business.js CHANGES_MAP). A note to Hubris is the owner's
 * own words, so only they write one (lib/memory.js). A note to a customer, a price change or an order that would leave the business is a draft (lib/mcp/drafts.js); a watch is a list (keep_list).
 * Stored by mcp_change_propose (supabase/migrations/20261221000002_connector_proposals.sql), which takes
 * the key's hash, never a client id, and holds the limits. What is kept is disclosed on /privacy (#llm) and /your-data.
 */
import { ACTIONS, ontologyOf } from "../ontology.js";
import { CHANGES_MAP } from "../owner_business.js";
import { checkProposed, standsNow } from "../owner_proposals.js";
import { aiText, plainWords } from "../ai_words.js";
import { freeFields } from "../ai_gate.js";
import { cleanChange, exactIn, filesHeld, namesKnown } from "../ai_read_back.js";
import { hubrisOf } from "./data.js";
import { APP } from "./objects.js";
import { ToolError } from "./protocol.js";
import { join, table } from "./report.js";

/** The actions an assistant may propose. */
export const PROPOSABLE = Object.keys(ACTIONS).filter(CHANGES_MAP);
export const MAX_WHY = 300;

const tidy = (s, max) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");

export async function propose(ctx, args = {}) {
  const name = String(args.action ?? "");
  if (!PROPOSABLE.includes(name)) throw new ToolError(`action is one of ${PROPOSABLE.join(", ")}. A note, price change or order to send is a draft; a watch is keep_list.`);
  const h = await hubrisOf(ctx);
  const target = args.target ?? {};
  // its own words are cleaned here, once, before anything is checked or kept (lib/ai_read_back.js)
  const words = cleanChange({ action: name, args: args.args && typeof args.args === "object" ? args.args : {} }, namesKnown(filesHeld(h)));
  const ont = ontologyOf(h.inputs, h.asOf), got = checkProposed({ action: name, target: { kind: target.kind, key: String(target.key ?? "") }, args: words.args }, ont);
  if (got.say) throw new ToolError(`Not proposed: ${got.say}`);
  const a = got.action, why = tidy(plainWords(args.why), MAX_WHY);

  const kept = await ctx.saveProposal({ action: name, target: a.target, args: a.args, why: why || null, was: standsNow(ont, a), ...exactIn(a.args) });
  if (kept?.refused === "said_no") throw new ToolError("Not proposed: the owner already said no to this same change. If they have changed their mind, they can make it themselves in the app.");
  if (kept?.refused === "full") throw new ToolError(`Not proposed: ${kept.cap} changes already wait for the owner's yes. Ask them to answer those first: ${APP}#business`);
  if (kept?.refused === "daily_cap") throw new ToolError(`Not proposed: ${kept.cap} changes a day is the most. Propose it tomorrow.`);
  if (!kept?.id) throw new ToolError("This key is not active, so nothing was kept.");

  const ref = String(kept.id).slice(0, 8), page = `${APP}#business`, free = new Set(freeFields(name, a.args));
  const text = join(
    `## ${kept.already ? "Already waiting" : "Waiting"} for the owner's yes: ${name} on ${a.target.title} (${ref})`,
    table(["Input", "Value"], Object.entries(a.args).map(([k, v]) => [k, free.has(k) ? aiText(v) : typeof v === "number" ? v.toLocaleString("en-US", { maximumFractionDigits: 20 }) : String(v)])),
    why ? `With your reason: "${why}"` : "",
    `The map stays as it is until the owner taps "Keep it" in the signed-in app: ${page}. Tell them it is waiting there.`,
  );
  return { text, data: { proposal: ref, action: name, target: a.target, args: a.args, why: why || null, waiting: true, written: false, page } };
}
