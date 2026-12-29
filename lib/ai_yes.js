/**
 * What follows an owner's yes or no to their own AI's list, once it is given (docs/build/TOGETHER.md). A yes is two saves, the
 * list and then the answer, so another answer can come between them and storage can fail between them. Neither may leave a list
 * on that they said no to, or call an answer that was kept a failure.
 *
 *   turnedOn(own, id)                       the list on now because of this proposal, or null
 *   withoutDone(waiting, own)               the ones still waiting: a list that is on is answered, whatever its row says yet
 *   keepAnswer({ store, clientId, saveSetup, p, was, answer, at })   the answer written after the list went on or off. Where the other
 *                                           answer got in first the list is put back as it was: { lost } the answer that stands, or {}
 *   twice(work)                             done again once where it failed: what comes after an answer was kept
 *   noted(store, line)                      a line of the log, tried twice: false where it could not be written, and never an error
 */
import { answered, olderOf } from "./ai_draft.js";
import { namedLists } from "./own.js";

const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
export const twice = async (work) => { try { return await work(); } catch { return work(); } };
export const noted = (store, line) => twice(() => store.log(line)).then(() => true, (err) => { console.error(`owner: ${line.what} not logged: ${err?.message ?? err}`); return false; });

export const turnedOn = (own, id) => namedLists(own).find((o) => o.proposed === `ai:${id}`) ?? null;
export function withoutDone(waiting, own) {
  const on = waiting.filter((p) => turnedOn(own, p.id));
  if (!on.length) return waiting;
  const done = new Set(on.flatMap((p) => [p.id, ...olderOf(p, waiting.slice(0, waiting.indexOf(p))).map((x) => x.id)]));
  return waiting.filter((p) => !done.has(p.id));
}

/** The list a yes put on, or took out, as it was before it: other lists changed meanwhile stay as they are. */
async function putBack({ store, clientId, p, was, at }) {
  const name = p.change.target?.key, old = (was ?? []).findIndex((o) => same(o?.name, name));
  for (let n = 0; n < 6; n++) {
    const inputs = await store.inputs(clientId), own = inputs.own ?? [], is = own.findIndex((o) => same(o?.name, name));
    if (is >= 0 ? own[is].proposed !== `ai:${p.id}` : old < 0) return;   // changed by them since: theirs stands
    const rows = own.filter((_, i) => i !== is);
    if (old >= 0) rows.splice(Math.min(is >= 0 ? is : old, rows.length), 0, was[old]);
    if (await store.swapInput(clientId, "own", { name: "Your own", rows, at, was: inputs.ownAt })) return;
    store.readAgain?.(clientId);
  }
  throw new Error("a list both answered yes and no could not be put back");
}

export async function keepAnswer({ store, clientId, saveSetup, p, was, answer, at }) {
  let lost = null;
  try {
    await twice(() => saveSetup(store, clientId, at, (setup) => {
      lost = (setup?.ai_answers ?? []).find((a) => a?.id === p.id && a.said !== answer.said) ?? null;
      return lost ? setup : answered(setup, answer);
    }));
  } catch (err) { console.error(`owner: the list is as they said, and their answer was not written: ${err?.message ?? err}`); return {}; }
  if (lost) await putBack({ store, clientId, p, was, at });
  return lost ? { lost } : {};
}
