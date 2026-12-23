/**
 * What happened to one piece of the owner's software, for the card Argo has on its screen (docs/build/TOGETHER.md): the version
 * on, since when, who changed it last and who asked, what was checked, and the version one press puts back. Every line is
 * from the lists' own versions (lib/argo.js keepVersion) and the client's log; what neither holds is left out, never guessed.
 *
 *   DONE                                  the log lines it reads
 *   historyOf(kept, { log, inputs, asOf, day })   { since, says, state, why, checked, rows, ver, before }
 *        state   "on", "recalled" (the version before it stands in for it), "held" (nothing is shown) or "waits" (on a file)
 *        checked the day all of it was last worked out again, from Argo's own line in the log
 *        rows    newest first: [{ day, what, by, asked, says }], at most SHOWN
 *        before  { says, day, moved }: what putting the earlier one back gives, and how many it shows; null where there is none
 *   daySaid(zone)                         (iso) => "Jun 13, 2026", for day above
 *   lastChange(log, names)                the newest thing done to any list still kept: { name, day, what, by }, or null
 *
 * Pure: no clock, no storage, no network. day(iso) says the business's own day.
 */
import { earlierOf, versionOf } from "./argo.js";
import { localNow } from "./local_time.js";
import { mapShape } from "./ontology.js";
import { dayShort } from "./ontology_page.js";
import { ownSaid, versionsOf, workOut } from "./own.js";
import { aiSaid } from "./worked_out.js";

export const DONE = ["own_kept", "own_shaped", "own_put_back", "own_dropped"];
/** The day a time falls on where the business is, as a person writes it. */
export const daySaid = (zone) => (iso) => dayShort(/T/.test(String(iso)) ? localNow(new Date(iso), zone ?? "America/Chicago").date : String(iso));
const SHOWN = 6;
const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const nameOf = (o) => (typeof o === "string" ? o : o?.name ?? "");
/** Who did it: the owner, or someone they added, by the address they sign in with. */
const handOf = (d) => (d?.by && d.role !== "owner" ? d.by : "You");
const saidOf = (o, map) => { try { return ownSaid(o, map); } catch { return ""; } };

function whatOf(l, first) {
  const d = l.detail ?? {}, ai = d.proposed_by === "assistant" || String(d.own?.proposed ?? "").startsWith("ai:") && !d.was;
  if (l.what === "own_put_back") return { what: "Put back to the version before", ai: false };
  if (l.what === "own_dropped") return { what: "Taken out", ai };
  return { what: l.what === "own_shaped" && d.was ? "Changed by hand" : d.was ? "Changed" : first ? "Turned on" : "Changed", ai };
}

export function historyOf(kept, { log = [], inputs, asOf, day = (iso) => String(iso).slice(0, 10) }) {
  const map = mapShape(inputs?.setup), names = new Set([kept.name.trim().toLowerCase()]), mine = [];
  // backwards, so a list renamed on the way is followed under the name it had
  for (const l of [...log].filter((x) => DONE.includes(x.what) && !x.detail?.grouped).sort((a, b) => String(b.at).localeCompare(String(a.at)))) {
    if (!names.has(nameOf(l.detail?.own).trim().toLowerCase())) continue;
    if (l.what === "own_dropped") break;   // an earlier list of the same name, taken out: not this one's story
    mine.push(l);
    if (typeof l.detail?.was === "string") names.add(l.detail.was.trim().toLowerCase());
  }
  const rows = mine.map((l, i) => { const { what, ai } = whatOf(l, i === mine.length - 1), own = typeof l.detail?.own === "object" ? l.detail.own : null; return { day: day(l.at), what, by: handOf(l.detail), ai, asked: own?.asked ?? "", asked_ai: aiSaid(own, own?.asked), says: own ? saidOf(own, map) : "" }; });
  // kept before the log said so (an older list): its own day stands, and nobody is named
  if (!rows.length && kept.made_at) rows.push({ day: day(kept.made_at), what: "Turned on", by: "", ai: false, asked: kept.asked ?? "", asked_ai: aiSaid(kept, kept.asked), says: "" });
  const now = asOf ? workOut(kept, inputs, asOf, { max: 1 }) : {}, back = earlierOf(kept, map), was = back && asOf ? workOut(back, inputs, asOf, { max: 1 }).shown ?? null : null;
  const state = now.shown ? (now.shown.needs ? "waits" : "on") : versionsOf(kept).length && was ? "recalled" : "held";
  const last = [...log].filter((l) => l.what === "argo").sort((a, b) => String(a.at).localeCompare(String(b.at))).at(-1), seen = last?.detail?.lists?.find?.((x) => same(x.name, kept.name)) ?? null;
  const changed = kept.put_back_at ?? versionsOf(kept).map((v) => v.replaced_at).filter(Boolean).sort().at(-1) ?? kept.made_at ?? null;
  return { since: changed ? day(changed) : "", says: saidOf(kept, map), state, needs: now.shown?.needs ?? null, total: now.shown?.needs ? null : now.shown?.total ?? null, checked: seen ? day(last.at) : "", rows: rows.slice(0, SHOWN), more: Math.max(0, rows.length - SHOWN),
    ver: versionOf(kept), before: back ? { says: saidOf(back, map), until: back.replaced_at ? day(back.replaced_at) : "", total: was && !was.needs ? was.total : null } : null };
}

export function lastChange(log = [], names = [], day = (iso) => String(iso).slice(0, 10)) {
  const l = [...log].filter((x) => DONE.includes(x.what) && !x.detail?.grouped && x.what !== "own_dropped" && names.some((n) => same(n, nameOf(x.detail?.own)))).sort((a, b) => String(a.at).localeCompare(String(b.at))).at(-1);
  if (!l) return null;
  const { what, ai } = whatOf(l, l.what === "own_kept" && !l.detail?.was);
  return { name: nameOf(l.detail.own), day: day(l.at), what: what.charAt(0).toLowerCase() + what.slice(1), by: handOf(l.detail), ai };
}
