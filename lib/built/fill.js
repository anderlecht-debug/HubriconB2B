/**
 * Software written for a list that is on the map already opens filled from it (docs/build/BUILDER.md, section 9). Run once a version is written: each list that is
 * surely the one (from_map.js listsFor) goes the very road a sheet goes when the owner chooses it and presses Add, so the same rules, links and counts hold, it is in
 * the draft alone, and one press takes it back out. What can't be settled without them is left for the page to ask.
 *
 *   fillFromMap({ built, clientId, pid, map, setup, me, at })   -> { came: [{ name, many, added, said, left }], asks: [{ many, lists: [{ name, lines }] }] }
 */
import { madeDoor, roleSeat } from "./door.js";

const NONE = { came: [], asks: [] };
export async function fillFromMap({ built, clientId, pid, map, setup, me, at }) {
  if (!Object.keys(setup?.kinds ?? {}).length) return NONE;
  const door = (body) => madeDoor({ built, clientId, seat: roleSeat("owner"), me, at, load: async () => ({ map, setup, as: () => map }), body: { piece: pid, ...body } });
  const { status, body: open } = await door({ do: "open", draft: true }); if (status !== 200 || !open.draft) return NONE;
  const out = { came: [], asks: [] };
  for (const k of open.sheet?.lists ?? []) {
    if (k.before) continue;
    const say = () => out.asks.push({ many: k.many, lists: k.lists.map(({ name, lines }) => ({ name, lines })) }); if (!k.sure) { say(); continue; }
    const asked = { n: open.n, list: k.sure, kind: k.kind }, { status: looked, body: { look } } = await door({ do: "sheet", ...asked });
    if (looked !== 200 || look.asks) { say(); continue; }
    const kept = await door({ do: "sheet_keep", ...asked, seal: look.seal }); if (kept.status !== 200) { say(); continue; }
    out.came.push({ name: look.name, many: k.many, added: kept.body.added, said: kept.body.said, left: kept.body.left });
  }
  return out;
}
