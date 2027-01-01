/**
 * The owner's own AI at work, said while they watch (docs/build/TOGETHER.md; Hermes in docs/build/SYSTEMS.md): what it last
 * asked for, and what it has just put in front of them. Asked for only by an owner who has connected one
 * (assets/ai-here.js), and never shown to one who has not.
 *
 *   hereNow({ llm, proposals, drafts })   what the page asks for every few seconds: { on, seen, last: { at, did }, waits: [{ id, at, what, name, href, list }] }
 *        from the connector's own log (the time and the tool's name, never what was asked) and what waits, by name alone:
 *        no file is read for it, so it costs the same however big their business is
 *   arrivedLine({ last, came, ago, ai_words })       the strip, or "" when there is nothing to say
 *
 * Pure: no clock, no storage. The browser loads it.
 */
import { drawn } from "./ai_gate.js";
import { listTile, systemLine, tile } from "./icons.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
/** What each of the connector's tools does, as something it did. */
export const DID = {
  describe: "looked over your business", map: "read your map", objects: "read your map", query: "read your files", readings: "read your files", recall: "read what you told Hubris",
  act: "checked a change against your map", try_list: "tried a list on your files", keep_list: "asked to turn a list on", drop_list: "asked to take a list out", propose: "proposed a change", draft: "wrote a draft for you", ask_for_a_part: "asked our team for a part",
};
const NOTE = { note: "A note to", price: "New prices for", order: "An order to" };
const text = (v) => (typeof v === "string" ? v.slice(0, 120) : "");

export function hereNow({ llm = null, proposals = [], drafts = [] }) {
  if (!llm?.on) return { on: false };
  const asked = (p) => {
    const c = p.change ?? {}, name = text(c.target?.title ?? c.target?.key);
    return c.action === "keep_list" ? { id: p.id, at: p.created_at ?? null, what: "A list to look at", name, href: `#business?${new URLSearchParams({ build: `ai:${p.id}` })}`, list: true }
      : { id: p.id, at: p.created_at ?? null, what: c.action === "drop_list" ? "A list to take out" : "A change to look at", name, href: "#home", list: c.action === "drop_list" };
  };
  return { on: true, seen: llm.seen ?? llm.last?.at ?? null, last: llm.last ? { at: llm.last.at, did: DID[llm.last.tool] ?? "asked Hubricon something" } : null,
    waits: [...proposals.map(asked), ...drafts.filter((d) => NOTE[d.kind]).map((d) => ({ id: d.id, at: d.created_at ?? null, what: NOTE[d.kind], name: text(d.draft?.to), href: "#home", list: false }))] };
}

/** ago: seconds since its last call, by the server's own clock and the page's. came: what arrived while this page was open. */
export function arrivedLine({ last = null, ago = null, came = [], ai_words = [] }) {
  if (!came.length && !last) return "";
  const when = ago != null && ago < 10 ? "Just now your AI" : ago != null && ago < 60 ? "In the last minute your AI" : "Your AI";
  const items = came.map((c) => `<li>${c.list ? listTile(c.name, "s") : tile("words", "s")}<span class="ah-w">${esc(c.what)}</span><b>${esc(c.name)}</b><a class="ws-btn${c === came[0] ? " ws-btn-1" : ""}" href="${esc(c.href)}">Look at it</a></li>`).join("");
  return drawn(`<section class="ah" data-ai-here role="status">${systemLine("hermes")}${last ? `<p class="ah-s">${when} ${esc(last.did)}.</p>` : ""}${items ? `<ul>${items}</ul>` : ""}</section>`, ai_words);
}
