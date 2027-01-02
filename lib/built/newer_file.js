/**
 * A newer file of a list that software of theirs keeps. It lands on the map, as every file does, and the software doesn't have it until the owner brings it in
 * (docs/build/BUILDER.md, section 9). Only whether that is so, and how much of it: the bringing in is sheet_door.js's own look and keep, with its one press back out.
 *
 *   newerFiles({ built, clientId, map, setup, copies, me, at })
 *                                   -> { [kind]: { file, at, by, live, fresh, moved, gone, unsure } } for each of copies (on_map.js) a newer file waits for. fresh: lines the software
 *                                      doesn't have; moved: lines that say something else there, or may be one of them changed, which is asked; gone: those there that are no longer in the file; unsure: its columns are to be matched by hand first. They are the very counts the
 *                                      look shows, so what was changed in the software alone is never counted. A file that changes nothing there is not here
 *
 * The owner's alone, as bringing one in is. Keeps nothing. No clock: at is given.
 */
import { madeDoor, roleSeat } from "./door.js";
import { fileAfter } from "./file_after.js";

export async function newerFiles({ built, clientId, map, setup, copies, me, at }) {
  const out = {};
  for (const c of copies) {
    const last = fileAfter(setup, c.kind, c.since); if (!last) continue;
    const ask = (body) => madeDoor({ built: { store: built.store }, clientId, seat: roleSeat("owner"), me, at, load: async () => ({ map, setup, as: () => map }), body: { piece: c.piece, ...body } });
    try {
      const { status, body: { look } } = await ask({ do: "sheet", n: c.n, list: c.kind, kind: c.live }); if (status !== 200) continue;
      const fresh = look.add.length, moved = new Set([...look.change, ...look.clear].map((x) => x.key)).size + look.ask.length, unsure = Boolean(look.asks), gone = look.missing.filter((m) => !m.why).length;
      if (fresh || moved || gone || unsure) out[c.kind] = { ...last, live: c.live, fresh, moved, gone, unsure };
    } catch (err) { console.error(`newer file: ${err?.message ?? err}`); }
  }
  return out;
}
