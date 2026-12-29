/**
 * What the owner asked for, set beside what was made (docs/build/BUILDER.md, section 5). Their request is kept word for word on the piece, and each later
 * one after it. Their Claude answers it in answers.json, a file of the version: each thing asked, in the owner's own words, and either how the piece does it
 * and the check that shows so, or that it can't, or not yet. The owner reads those answers before Turn it on, with how each named check went.
 * Nothing here says a piece isn't finished: what reading words can find is advice for their Claude (tips), and the owner is never told of it.
 *
 *   accountOf({ asked, text, manifest, run, odd })   asked: [{ text, from, at }] of the piece; text: answers.json; run: the last report on this version
 *        -> { asked, lines: [{ words, state: "cant" | "not_yet" | "does" | "about", say, check, ran }], left: [words no line speaks of],
 *             general: [{ id, is: "yes" | "no" | "none", say, about: the question, for the owner, no: what a no means }], odd, tips: [for their Claude] }
 *        asked holds what the owner typed in Build under that name, and only that; what their Claude handed in is never said to be typed by them
 *        ran: true, false (it failed, or there is none), null (not run), "broke" (it ended, and the code broke in it), "idle" (it set nothing from the screen or
 *        from hub beside anything), "refused" (it ended, and something was refused in it)
 *   addedTo(asked, text)                        the request tidied, or null where those words are there already
 *   whoseWords(typed, text)                     -> { text, from: "build" } the entry itself, where the text is one the owner typed in Build; else
 *                                                { text, from: "claude", typed: [entries it holds, or is a part of] }
 * Pure: no clock, no storage.
 */
import { checksOf } from "./manifest.js";

export const ACCOUNT = "answers.json";
export const MOST = { text: 20_000, texts: 60, lines: 200, kept: 2000 };
/** Asked of every piece, whatever it is for. "No" is an honest answer, and the owner reads it. One left unanswered is nobody's fault. */
export const GENERAL = [
  { id: "totals", about: "Totals", ask: "Does whatever anybody would add up, down a day, a job or all of it, have its total, on the screen and on paper?", no: "Something you might add up has no total" },
  { id: "later", about: "What was planned or signed, when a list or a rate changes later", ask: "When a list, a rate, a step or a name is changed later, does what was already planned, filled in or signed keep what it said?", no: "Changing a list, a rate or a name later also changes what was already planned or signed" },
  { id: "untouched", about: "A part of a form that nobody touched", ask: "When a form is handed in with a part nobody touched, does it say that part wasn't given, and not the answer that stood there?", no: "A form handed in half filled doesn't say which parts nobody answered" },
  { id: "closed", about: "Changing something once it is closed, signed or sent", ask: "Once something is closed, signed or sent, is it plain whether it can still be added to or changed, and does a late change show?", no: "Once something is closed, it isn't plain whether it can still change" },
  { id: "whole", about: "Seeing all that is kept about one thing", ask: "Picking one thing, is everything that is kept about it there to see?", no: "Picking one thing doesn't show everything kept about it" },
  { id: "paper", about: "What a printed page belongs to", ask: "Does every page that is printed say what it belongs to, the second and third too?", no: "A printed page may not say what it belongs to" },
  { id: "size", about: "Three times as much in it", ask: "With three times what they have now, can one still be found at once, and does the screen still hold?", no: "With three times as much in it, it gets hard to use" },
  { id: "choices", about: "What your lists of choices leave out", ask: "For each list of choices, what else does a shop like this do that has no choice there? Is there a way to enter it?", no: "Something a shop like yours does may have no choice in a list" },
  { id: "mistake", about: "Something entered wrong, or twice", ask: "When somebody enters it wrong, or twice, can they put it right themselves?", no: "Somebody who enters it wrong can't put it right themselves" },
];
export const SHAPE = '{ "asked": [{ "words": "who mixed each batch", "how": "On its card.", "check": "a batch says who mixed it" }, { "words": "...", "cant": "why not" }, { "words": "...", "not_yet": "what is missing" }], "general": { "totals": "yes: ...", "later": "no: ..." } }';
const STATES = ["how", "cant", "not_yet", "about"], NAMED = { how: "does", cant: "cant", not_yet: "not_yet", about: "about" };
/** Words that ask for nothing by themselves, so one left over is no part of the request that was forgotten. */
const LITTLE = new Set("a an and also are as at be but by can cheers could do for from get have hello here hey hi i id if in is it its just like me my need of oh ok on or our please so some something thank thanks thx that the them then there these they this those to too up us want we well what with would you your".split(" "));
const WORD = /[\p{L}\p{N}]+(?:['\u2019.,:/-][\p{L}\p{N}]+)*/gu, fold = (w) => w.toLowerCase().replace(/\u2019/g, "'");
const wordsOf = (t) => [...String(t).matchAll(WORD)].map((m) => ({ w: fold(m[0]), from: m.index, to: m.index + m[0].length }));
const tidy = (x, most) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, most), short = (x, n = 160) => { const t = tidy(x, 10_000); return t.length > n ? `${t.slice(0, n - 1)}\u2026` : t; };
/** Said as the writer of it said it. Only what is far too long for anybody to read ends early, and that shows. */
const whole = (x) => { const t = tidy(x, 100_000); return t.length > MOST.kept ? `${t.slice(0, MOST.kept)}\u2026` : t; };
const isObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x);

const same = (x) => wordsOf(x).map((y) => y.w).join(" "), within = (a, b) => ` ${b} `.includes(` ${a} `), long = (w, n) => w.split(" ").length > n;
export function addedTo(asked, text) {
  const t = String(text ?? "").replace(/\r\n?/g, "\n").trim().slice(0, MOST.text), w = same(t), had = asked.map((x) => same(x.text));
  if (!w || had.some((x) => x === w || (long(w, 6) && within(w, x)))) return null;
  // the first request and what was asked after it, sent again in one, is nothing new either
  let rest = ` ${w} `; for (const x of had.filter((x) => long(x, 2)).sort((a, b) => b.length - a.length)) rest = rest.split(` ${x} `).join("  "); return rest.trim() ? t : null;
}
export function whoseWords(typed, text) {
  const w = same(text), all = typed.map((t) => ({ t, w: same(t) })).filter((x) => x.w), is = all.findLast((x) => x.w === w); if (is) return { text: is.t, from: "build" };
  const near = all.filter((x) => (long(x.w, 2) && within(x.w, w)) || (long(w, 6) && within(w, x.w))).slice(-3).map((x) => x.t); return { text, from: "claude", ...(near.length ? { typed: near } : {}) };
}

/** Every place q stands in t, both as numbers for words: one pass through each, however often a word comes back in them. */
function placesOf(t, q) {
  const back = [0], out = []; for (let i = 1, k = 0; i < q.length; i += 1) { while (k && q[i] !== q[k]) k = back[k - 1]; if (q[i] === q[k]) k += 1; back[i] = k; }
  for (let i = 0, k = 0; i < t.length; i += 1) { while (k && (k === q.length || t[i] !== q[k])) k = back[k - 1]; if (t[i] === q[k]) k += 1; if (k === q.length) out.push(i - k + 1); }
  return out;
}

/** Where a quote stands, and what of the request no quote covers. */
function laid(asked) {
  const ids = new Map(), idOf = (w) => { if (!ids.has(w)) ids.set(w, ids.size); return ids.get(w); }, texts = asked.map((x) => { const words = wordsOf(x.text).map((w) => ({ ...w, by: 0 })); return { text: x.text, words, ids: Int32Array.from(words, (w) => idOf(w.w)) }; });
  return {
    /** The owner's own words for it, or null. A quote that stands twice in one request takes the place nobody has spoken for yet. Asked again in a later one, the same words are the same ask. */
    take(quote) {
      const q = wordsOf(quote).map((x) => ids.get(x.w)); if (!q.length || q.includes(undefined)) return null;
      const found = texts.flatMap((t) => {
        const at = placesOf(t.ids, q); if (!at.length) return []; const open = [0]; for (const w of t.words) open.push(open.at(-1) + (w.by ? 0 : 1));
        const i = at.find((p) => open[p + q.length] > open[p]) ?? at[0], fresh = open[i + q.length] > open[i]; return [{ t, fresh, got: t.words.slice(i, i + q.length) }];
      }), x = found.find((f) => f.fresh) ?? found[0]; if (!x) return null;
      const { got } = x; for (const f of found) for (const w of f.got) w.by += 1;
      return x.t.text.slice(got[0].from, got.at(-1).to).replace(/\s+/g, " ");
    },
    left() {
      const out = [];
      for (const { text, words } of texts) {
        let run = [];
        // a clause at either end that asks for nothing ("and I want") goes; what is left is said whole
        const cut = () => { let a = 0, b = run.length; for (let i = 0; i < b - 1 && LITTLE.has(run[i].w); i += 1) if (/[,;:]/.test(text.slice(run[i].to, run[i + 1].from))) a = i + 1; for (let i = b - 1; i > a && LITTLE.has(run[i].w); i -= 1) if (/[,;:]/.test(text.slice(run[i - 1].to, run[i].from))) b = i; while (/^(and|or|then|but)$/.test(run[a].w) && a < b - 1) a += 1; run = run.slice(a, b); };
        const end = () => { if (run.some((x) => !LITTLE.has(x.w))) { cut(); out.push(text.slice(run[0].from, run.at(-1).to).replace(/\s+/g, " ")); } run = []; };
        words.forEach((w, i) => { if (i && /[.!?\n]/.test(text.slice(words[i - 1].to, w.from))) end(); if (w.by) end(); else run.push(w); }); end();
      }
      return out;
    },
  };
}

const ranOf = (r) => (!r || r.ok == null ? null : r.ok !== true ? false : r.errors?.length ? "broke" : r.looked === false ? "idle" : r.refused?.length ? "refused" : true);
export function accountOf({ asked = [], text = null, manifest, run = null, odd = [] }) {
  const tips = [], out = { asked: asked.flatMap(({ text: t, from, at, typed = [] }) => [...typed.map((x) => ({ text: x, from: "build", at })), { text: t, from: from === "build" ? "build" : "claude", at }]), lines: [], left: [], general: [], odd: [], tips }, q = (x) => `"${short(x)}"`, some = (xs, n) => `${xs.slice(0, n).map(q).join(", ")}${xs.length > n ? `, and ${xs.length - n} more` : ""}`;
  let got = null; if (text?.trim()) try { got = JSON.parse(text); } catch (err) { tips.push(`${ACCOUNT} isn't JSON: ${err.message}`); }
  if (!asked.length) tips.push("The request isn't kept with it. Send it as the owner wrote it: software_write with asked.");
  if (!isObject(got)) { if (!tips.some((x) => x.startsWith(ACCOUNT))) tips.push(`${ACCOUNT} isn't there, so the owner can't read what you did with each thing they asked for. It is ${SHAPE}.`); got = null; }
  const all = laid(asked), ran = new Map((Array.isArray(run?.checks) ? run.checks : []).map((k) => [k.name, k])), there = checksOf(manifest), none = [], unknown = [];
  let bad = 0; for (const x of (Array.isArray(got?.asked) ? got.asked : []).slice(0, MOST.lines)) {
    const kinds = isObject(x) && typeof x.words === "string" ? STATES.filter((s) => typeof x[s] === "string" && x[s].trim()) : []; if (kinds.length !== 1) { bad += 1; continue; }
    const words = asked.length ? all.take(x.words) : null; if (!words) { if (asked.length) none.push(x.words); continue; }
    const state = NAMED[kinds[0]], line = { words, state, say: whole(x[kinds[0]]) };
    if (state === "does") { const k = typeof x.check === "string" ? x.check : null, is = there.includes(k); if (k && !is) unknown.push(k); line.check = is ? k : null; line.ran = is ? ranOf(ran.get(k)) : false; }
    out.lines.push(line);
  }
  if (bad) tips.push(`${bad === 1 ? "One line" : `${bad} lines`} of asked in ${ACCOUNT} can't be read. Each is { words, how, check }, or cant, not_yet or about in place of how.`);
  if (none.length) tips.push(`Not in the request in these words, so the owner isn't shown them: ${some(none, 5)}.`);
  if (unknown.length) tips.push(`No check or look in the manifest is called ${some(unknown, 5)}.`);
  if (asked.length && got) { out.left = all.left(); if (out.left.length) tips.push(`${ACCOUNT} doesn't speak of ${some(out.left, 8)}. If that is a thing they asked for, add a line.`); }
  const general = isObject(got?.general) ? got.general : {};
  for (const g of GENERAL) {
    const m = /^\s*(yes|no|doesn't apply)\b[\s:,.\u2013\u2014-]*(.*)$/is.exec(typeof general[g.id] === "string" ? general[g.id].replace(/\u2019/g, "'") : ""), say = whole(m?.[2]);
    if (m && say) out.general.push({ id: g.id, is: { yes: "yes", no: "no" }[m[1].toLowerCase()] ?? "none", say, about: g.about, no: g.no });
  }
  out.odd = (Array.isArray(got?.odd) ? got.odd : []).filter((x) => isObject(x) && typeof x.words === "string" && ["how", "ask"].some((k) => typeof x[k] === "string" && x[k].trim())).slice(0, 100).map((x) => ({ words: whole(x.words), ...(x.ask?.trim?.() ? { ask: whole(x.ask) } : { how: whole(x.how) }) }));
  const tame = (x) => tidy(x, 300).toLowerCase(), done = new Set(out.odd.map((x) => tame(x.words))), loose = odd.filter((x, i) => !done.has(tame(x.words)) && odd.findIndex((y) => tame(y.words) === tame(x.words)) === i);
  if (loose.length) tips.push(`Boxes of their sheet that aren't like the rest of their column, to ask the owner about if it matters: ${loose.slice(0, 6).map((x) => `${q(x.words)} (${x.sheet}, ${x.where}${x.heading ? `, under ${q(x.heading)}` : ""})`).join(", ")}${loose.length > 6 ? `, and ${loose.length - 6} more in software_sheets` : ""}. What you do with one goes in ${ACCOUNT}: "odd": [{ "words": "...", "how": "..." }], or "ask".`);
  return out;
}
