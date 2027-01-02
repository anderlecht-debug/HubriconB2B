/**
 * Hermes, what the owner has told Hubris (docs/build/MEMORY.md), asked from the owner's own assistant:
 *
 *   recall   the passages that answer a question, quoted word for word, each with where the owner said it: a note, a
 *            line of a document they kept, a gap, the call, or words typed with a quote, a job or an agreed price
 *
 * Found by the same finder as the search box in the app (lib/memory.js), so both quote the same passage. Where nothing
 * told answers it, it says so rather than giving the nearest thing. Nothing here writes, and a note is only ever written
 * by the owner in the app.
 */
import { held, passagesOf, recall as find } from "../memory.js";
import { ontologyOf } from "../ontology.js";
import { businessNow } from "./data.js";
import { APP } from "./objects.js";
import { ToolError } from "./protocol.js";
import { join } from "./report.js";

export const MAX_QUESTION = 300;

export async function recall(ctx, args = {}) {
  const asked = String(args.question ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_QUESTION);
  if (!asked) throw new ToolError("question is what the owner wants to find, in plain words.");
  const h = await businessNow(ctx), ont = ontologyOf(h.inputs, h.asOf), passages = passagesOf({ setup: h.setup });
  // a question that names one customer or supplier is about that one alone
  const names = ["customer", "supplier"].flatMap((k) => ont.things(k)).map((x) => x._title);
  const found = find(passages, asked, { names }).map(({ words, under, about, source, at }) => ({ words, source, ...(under ? { under } : {}), ...(about?.title ? { about: about.title } : {}), ...(at ? { at } : {}) }));
  const { notes, documents } = held(h.setup.memory), page = `${APP}#business?told=1`;
  const has = `${passages.length ? `Hubris holds ${notes.length} ${notes.length === 1 ? "note" : "notes"} and ${documents.length} ${documents.length === 1 ? "document" : "documents"} from the owner.` : "The owner has told Hubris nothing yet."} They add to it in the app: ${page}`;
  const text = found.length
    ? join(`## What Hubris at ${h.business} was told about "${asked}"`, ...found.map((p) => `${p.words.split("\n").map((l) => `> ${l}`).join("\n")}\n\n${p.source}${p.under ? `, under "${p.under}"` : ""}.`), "Under each is where it is from. Quote it as the owner's only where it does not say From your AI: those are yours.")
    : join(`## Nothing the owner told Hubris answers "${asked}"`, has);
  return { text, data: { question: asked, found, page } };
}
