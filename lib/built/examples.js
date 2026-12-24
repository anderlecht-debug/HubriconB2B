/**
 * The one place their own Claude can put something into a piece (docs/build/BUILDER.md, section 5): examples, in a draft, so the owner sees it at work
 * before anything of theirs is in it. They go through the bridge like any save, so every rule of hub.save holds, and each says it is one
 * (lib/built/came.js). Nothing here touches what the owner entered, what a sheet brought, or a version that is on.
 *
 *   examplesFor({ store, clientId, pid, add, clear, map, at, zone })  -> { say } or { n, stand, rows: [{ kind, name }], cleared }
 *       add: [{ kind, values }]. A numbered property keeps a name sent for it, and is given "Example 1" and so on where there is none, or what was sent
 *       could be a number of the business's own. Others go on naming it by what was sent, in this call and later ones, and rows says what it is called
 *       now: { kind, name, sent }. clear: the ones that stand go first
 */
import { randomUUID } from "node:crypto";
import { ROLES } from "../access.js";
import { fold } from "../trade_words.js";
import { CLAUDE, exampleIn } from "./came.js";
import { Refused, builtIn, worldOf } from "./bridge.js";
import { standingOf } from "./door.js";
import { restated, seenIn, storable } from "./tried.js";

export const MOST_EXAMPLES = { call: 40, stand: 100 };
const OWNER = { role: "owner", costs: ROLES.owner.costs, prices: ROLES.owner.prices, full: true };

export async function examplesFor({ store, clientId, pid, add = [], clear = false, map, at, zone }) {
  const stamp = await store.stamp(clientId), { piece, others, drafts } = await standingOf(store, clientId, pid); if (!piece) return { say: `There is no piece ${pid}. software_list has what there is.` };
  const n = piece.draft; if (!n) return { say: `${piece.name} has no draft, and examples go only into one: never in among what the business entered.` };
  const { manifest } = await store.version(clientId, pid, n, { files: false }), beside = [...Object.values(others), ...Object.values(drafts)], kinds = builtIn(manifest, beside), mine = new Set(manifest.adds.map((k) => k.id));
  const strange = add.find((x) => !mine.has(x?.kind)); if (strange) return { say: `Examples are of what this piece keeps: ${[...mine].join(", ") || "it keeps nothing"}. ${String(strange?.kind).slice(0, 40)} isn't one.` };
  const tried = await store.tried(clientId), stand = exampleIn(tried, [...mine]).filter((e) => e.piece === pid), gone = clear ? stand : [], left = tried.filter((e) => !gone.includes(e));
  if (add.length + stand.length - gone.length > MOST_EXAMPLES.stand) return { say: `A piece holds at most ${MOST_EXAMPLES.stand} examples, and ${stand.length} are in it. A dozen shows how it works. Send clear: true to start over.` };
  const day = map.day ?? map.asOf ?? at.slice(0, 10), over = left.filter((e) => kinds.includes(e.kind)), entries = seenIn({ real: await store.entries(clientId, kinds), tried: over, manifest, manifests: [...beside, manifest] });
  const world = worldOf({ map, seat: OWNER, manifest, others: beside, entries, me: { id: "claude", name: CLAUDE }, day, at, zone, draft: true, newKey: () => randomUUID() }), defs = new Map(manifest.adds.map((k) => [k.id, k])), named = new Map(gone.length ? [] : stand.filter((e) => e.came.sent).map((e) => [`${e.kind}/${fold(e.came.sent)}`, e.name])), rows = [], calls = new Map();
  try {
    // one at a time, so one can name another that stands before it, by the number it was sent with too
    for (const [i, { kind, values }] of add.entries()) {
      const k = defs.get(kind), given = values && typeof values === "object" && !Array.isArray(values) ? { ...values } : {};
      for (const [p, to] of Object.entries(k.links ?? {})) { const v = named.get(`${to}/${fold(String(given[p] ?? ""))}`); if (v) given[p] = v; }
      let r; try { [r] = world.save([{ do: "add", kind, values: given }], { way: "claude" }).rows; } catch (err) { if (err instanceof Refused) throw new Refused(`add[${i}]: ${err.say.replace(/^Change 1: /, "")}`, err.code); throw err; }
      const e = world.change.puts.find((x) => x.key === r.key), sent = k.properties[k.key].numbered ? given[k.key] : null; if (sent != null && sent !== "" && fold(String(sent)) !== fold(e.name)) { named.set(`${kind}/${fold(String(sent))}`, e.name); calls.set(e.key, String(sent).slice(0, 200)); } rows.push({ kind, name: e.name, ...(calls.has(e.key) ? { sent: calls.get(e.key) } : {}) });
    }
  } catch (err) { if (err instanceof Refused) return { say: `${err.say} Nothing was put in.` }; throw err; }
  const { expect } = world.change, puts = world.change.puts.map((e) => (calls.has(e.key) ? { ...e, came: { ...e.came, sent: calls.get(e.key) } } : e));
  if (!puts.length && !gone.length) return { n: 0, stand: stand.length, rows, cleared: 0 };
  // no history is kept of them: they are nobody's work, and an Undo of theirs would be one more thing to explain. Worked out on what stamp said stood
  if (gone.length) await store.commit(clientId, { tried: pid, stamp, expect: gone.map((e) => ({ kind: e.kind, key: e.key, rev: e.rev })), clear: gone.map((e) => `${e.kind}/${e.key}`) });
  if (puts.length) await store.commit(clientId, { tried: pid, stamp: gone.length ? null : stamp, expect, puts: [...puts, ...restated({ seen: entries, tried: over, puts })].map(storable) });
  return { n: rows.length, stand: stand.length - gone.length + rows.length, rows, cleared: gone.length };
}
