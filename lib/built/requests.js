/**
 * What the owner asked for in Hubris, tied to the software written for it (docs/build/BUILDER.md, section 5). The request goes to their Claude with its id
 * (lib/built_page.js handed), software_write names it, and it is kept with the words on the piece: { text, from, at, request }. A request whose very words
 * stand in what the piece was asked is tied too. Where neither is so the owner says it themselves in one press, or that it isn't so.
 *
 *   requestsIn(setup)                 [{ id, words }] typed in Hubris that no list was picked for, the latest last
 *                                     change: the piece it asks a change of, said on that piece's own screen (assets/made.js), and never a request for a piece of its own
 *   isRequest(setup, id)              whether there is one of that id, or it is an answer they gave on the call
 *   answersIt(piece, { id, words })   whether this piece is the one for it
 *   answerFor(pieces, request)        -> { id, name, on } of the piece for it, one that is on before a draft, or null. One that was taken out answers nothing,
 *                                     and a change asked of one that is out waits for nobody ({ out: true }) until it is put back
 *   writtenFor(pieces, requests, id, since)    the piece for one a screen waits on, or null: the one that answers it. A draft written since that says nothing of what
 *                                     it is for is taken as its answer only where nothing else in Hubris waits for one: with two waiting it would be a guess
 *   standsAs(pieces)                  what is on, waiting to be tried, taken out and asked for, as one short text: another one means a screen that shows them is out of date
 *   tied(asked, request, at), untied(asked, id)    what a piece was asked, with this request tied to it by the owner, or taken off it
 * Pure: no clock, no storage.
 */
import { holds } from "./asked.js";

const CALL = /^call-[a-z]{1,30}$/;
export const requestsIn = (setup) => (Array.isArray(setup?.gaps) ? setup.gaps : []).filter((g) => typeof g?.id === "string" && typeof g.words === "string" && g.words.trim() && !g.picked && !g.software && !g.app).map(({ id, words, change }) => ({ id, words, ...(change ? { change } : {}) }));
export const isRequest = (setup, id) => CALL.test(id) || (Array.isArray(setup?.gaps) ? setup.gaps : []).some((g) => g?.id === id);
export const answersIt = (piece, { id, words }) => { const asked = piece?.asked ?? []; return !asked.some((x) => x.not?.includes(id)) && asked.some((x) => x.request === id || holds(x.text, words)); };
export function answerFor(pieces, request) {
  // a change of software that was taken out has nothing to change: it waits for nobody until that is put back
  const out = request.change ? pieces.find((x) => x.id === request.change && x.taken_out_at) : null; if (out) return { id: out.id, name: out.name, on: true, out: true };
  // a newer version that was still to be tried when a piece was taken out went with it
  const mine = pieces.filter((p) => !p.taken_out_at && (p.on || p.draft) && answersIt(p, request)), p = mine.find((x) => x.on) ?? mine[0];
  // a change of one that is on waits in the newer version until that is turned on
  const waits = Boolean(request.change && p?.on && p.draft);
  return p ? { id: p.id, name: p.name, on: Boolean(p.on) && !waits, ...(waits ? { newer: true } : {}) } : null;
}
export function writtenFor(pieces, requests, id, since) {
  const it = requests.find((x) => x.id === id) ?? { id, words: "" }, said = answerFor(pieces, it); if (said) return said;
  const waits = requests.filter((x) => x.id !== id && !x.change && !answerFor(pieces, x)); if (waits.length || it.change) return null;
  const unsaid = (p) => !(p.asked ?? []).some((x) => x.request || x.not?.includes(id)) && !requests.some((x) => answersIt(p, x));
  return pieces.filter((p) => p.draft && !p.on && p.changed_at > since && unsaid(p)).sort((a, b) => (a.changed_at < b.changed_at ? 1 : -1))[0] ?? null;
}
export const standsAs = (pieces) => pieces.map((p) => [p.id, p.on ?? "", p.draft ?? "", p.taken_out_at ? "out" : "", ...(p.asked ?? []).map((x) => `${x.request ?? ""}${(x.not ?? []).map((n) => `-${n}`).join("")}`)].join(":")).sort().join(" ");
const without = (asked, id) => (asked ?? []).map(({ request, not, ...x }) => { const left = (not ?? []).filter((y) => y !== id); return { ...x, ...(request && request !== id ? { request } : {}), ...(left.length ? { not: left } : {}) }; });
export const tied = (asked, { id, words }, at) => [...without(asked, id), { text: words, from: "build", at, request: id }];
export const untied = (asked, id) => without(asked, id).map((x, i) => (i ? x : { ...x, not: [...(x.not ?? []), id] }));
