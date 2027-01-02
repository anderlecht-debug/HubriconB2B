/**
 * Everything that came in, by whatever way (docs/build/TOGETHER.md): a file sent alone, a pile, a sheet for a list of their own, a paper, and what a live
 * connection reads, the newest first. One list, so no way in is left out of "What came in".
 *
 *   allIn({ setup, recs, live, seat, me, zone })   -> [{ at, name, says: [{ text, thing? }], who, moved?, out?, changed? }]
 *        changed   what that file changed on lines that were there, on the lists of their own (lib/line_changes.js)
 *        recs   the files followed stage by stage (lib/together.js cameIn), each with out where it was taken out again: moved is where that opens
 *        live   the business's connections as lib/owner_live.js liveList shows them, or none; only the owner is given any
 * Only a full seat is told: what came in names prices, suppliers and customers. Pure.
 */
import { sentOf } from "./files_sent.js";
import { filedAt } from "./line_changes.js";
import { KINDS_SAID } from "./pile_door.js";
import { other, title } from "./owner_papers.js";

const lines = (n) => `${Number(n).toLocaleString("en-US")} ${n === 1 ? "line" : "lines"}`;
/** What one table of a file became, as the panel over the map says it. */
const became = (r) => (r.kind ? [{ text: `${r.name}, ${lines(r.lines)}`, thing: r.kind }, ...(r.left ?? []).map((text) => ({ text }))] : [{ text: (r.is && r.tab && r.says ? `${r.tab}: ${r.says}` : r.says) || (KINDS_SAID[r.to] ? `${lines(r.lines)} of ${KINDS_SAID[r.to]}` : lines(r.lines ?? 0)) }]);
const MINUTE = 60000;

export function allIn({ setup, recs = [], live = [], seat, me = null }) {
  if (!seat?.full) return [];
  const who = (by) => (by?.id != null && String(by.id) === String(me) ? "You" : by?.name ?? ""), used = new Set();
  const followed = (f) => { const r = recs.find((x) => !used.has(x) && !x.out && x.name === f.name && Math.abs(Date.parse(x.at) - Date.parse(f.at)) < MINUTE); if (r) used.add(r); return r; };
  const files = sentOf(setup).toReversed().map((f) => { const r = followed(f); return { at: f.at, name: f.name, says: (f.rows ?? []).flatMap(became), who: who(f.by), ...(r ? { moved: r.at } : {}), changed: filedAt(setup, f) }; });
  // followed before every file sent was written down, or taken out again since
  const before = recs.filter((r) => !used.has(r)).map((r) => ({ at: r.at, name: r.name, says: [{ text: `${lines(r.read.lines)} of ${KINDS_SAID[r.kind] ?? "your file"}` }], who: "", moved: r.at, ...(r.out ? { out: r.out } : {}) }));
  const papers = (setup?.papers ?? []).filter((p) => p.at).map((p) => ({ at: p.at, name: `${title(p)}${other(p) ? ` from ${other(p)}` : ""}`, says: [{ text: `${lines(p.lines?.length ?? 0)}${p.state === "asks" ? ", waiting for your answer" : ""}` }], who: "" }));
  const read = live.filter((c) => c.read_at).map((c) => ({ at: c.read_at, name: c.name, says: [{ text: c.said || "Read by itself" }], who: "" }));
  return [...files, ...before, ...papers, ...read].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
