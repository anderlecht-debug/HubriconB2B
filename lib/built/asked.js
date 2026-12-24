/**
 * What the owner asked for, set beside what was made (docs/build/BUILDER.md, section 5). Their request is kept word for word on the piece, and each later
 * one after it. Their Claude answers it in answers.json, a file of the version: every part of it in the owner's own words, and either how the piece does
 * it and the check that shows so, or that it can't, or not yet. Here is looked at only what can be looked at: that each quote stands in the request, that
 * nothing in it is left out, and that each named check ran to its end when the draft was last run, and what it did. Whether a check is a good one, nobody
 * here knows, and the owner is told as much. Nothing of this ever stops them from turning a piece on.
 *
 * Each line that says it is done names what holds it (in) and is held to that (./claims.js). A word of the request nothing in the piece goes by is asked
 * about (called), and so are two sentences about one thing (both), what is said never to happen with nothing behind it, and odd boxes of their sheet (odd).
 *
 *   accountOf({ asked, text, manifest, run, fieldsOf, odd })   asked: [{ text, from, at }] of the piece; text: answers.json; run: the last report on this version
 *        -> { questions: how many are asked of every piece, asked, lines: [{ words, state: "cant" | "not_yet" | "does" | "about", say, check, ran }], left: [words],
 *             general: [{ id, is: "yes" | "no" | "none", say, about: the question, for the owner, no: what a no means, but: it says yes and there is a no in it }],
 *             todo: [for their Claude] }        finished when todo is empty
 *        asked holds what the owner typed in Build under that name, and only that; what their Claude handed in is never said to be typed by them
 *        ran: true, false (it failed, or isn't there), null (not run), "broke" (it ended, and the code broke in it), "idle" (it set nothing from the screen or
 *        from hub beside anything), "refused" (it ended, and something was refused in it)
 *   addedTo(asked, text)                        the request tidied, or null where those words are there already
 *   whoseWords(typed, text)                     -> { text, from: "build" } the entry itself, where the text is one the owner typed in Build; else
 *                                                { text, from: "claude", typed: [entries it holds, or is a part of] }
 * Pure: no clock, no storage.
 */
import { knownTo, nameless, placeOf, sameWords, twoOf, unheld } from "./claims.js";
import { checksOf } from "./manifest.js";

export const ACCOUNT = "answers.json";
export const MOST = { text: 20_000, texts: 60, lines: 200, say: 300, kept: 2000 };
/** Asked of every piece, whatever it is for. "No" is an honest answer, and the owner reads it. */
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
const STATES = ["how", "cant", "not_yet", "about"], NAMED = { how: "does", cant: "cant", not_yet: "not_yet", about: "about" };
/** Words that ask for nothing by themselves, so one left over is no part of the request that was forgotten. */
const LITTLE = new Set("a an and also are as at be but by can cheers could do for from get have hello here hey hi i id if in is it its just like me my need of oh ok on or our please so some something thank thanks thx that the them then there these they this those to too up us want we well what with would you your".split(" "));
const WORD = /[\p{L}\p{N}]+(?:['\u2019.,:/-][\p{L}\p{N}]+)*/gu, fold = (w) => w.toLowerCase().replace(/\u2019/g, "'");
const wordsOf = (t) => [...String(t).matchAll(WORD)].map((m) => ({ w: fold(m[0]), from: m.index, to: m.index + m[0].length }));
const tidy = (x, most) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, most), short = (x, n = 160) => { const t = tidy(x, 10_000); return t.length > n ? `${t.slice(0, n - 1)}\u2026` : t; };
/** Said as the writer of it said it. Only what is far too long for anybody to read ends early, and that shows. */
const whole = (x) => { const t = tidy(x, 100_000); return t.length > MOST.kept ? `${t.slice(0, MOST.kept)}\u2026` : t; };
/** A no, in whatever words: an answer that starts with yes and goes on with one of these is read out to the owner like a no. */
const NO = /\b(?:no|not|none|nothing|nobody|never|neither|nor|cannot|cant|wont|doesnt|isnt|without|lose[sd]?|losing|lost|missing|fails?|unless|except|only|yet)\b|n't\b/i;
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
      const said = x.t.text.slice(got[0].from, got.at(-1).to), breaks = got.slice(1).filter((w, j) => /[,;:.!?\n]/.test(x.t.text.slice(got[j].to, w.from))).length;
      return { words: said.replace(/\s+/g, " "), many: got.length > 30 || (breaks > 1 && got.length > 12) };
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
export function accountOf({ asked = [], text = null, manifest, run = null, fieldsOf = () => null, odd = [] }) {
  const todo = [], out = { questions: GENERAL.length, asked: asked.flatMap(({ text: t, from, at, typed = [] }) => [...typed.map((x) => ({ text: x, from: "build", at })), { text: t, from: from === "build" ? "build" : "claude", at }]), lines: [], left: [], general: [], two: [], unheld: [], odd: [], todo };
  let got = null; if (text?.trim()) try { got = JSON.parse(text); } catch (err) { todo.push(`${ACCOUNT} isn't JSON: ${err.message}`); }
  if (!asked.length) todo.push("The request isn't here. Send it as the owner wrote it, all of it and not your summary: software_write with asked.");
  if (!isObject(got)) { if (!todo.some((x) => x.startsWith(ACCOUNT))) todo.push(`${ACCOUNT} isn't there: the request taken apart, with an answer to each part.`); got = {}; }
  const known = knownTo({ manifest, fieldsOf, run }), says = [], all = laid(asked), ran = new Map((Array.isArray(run?.checks) ? run.checks : []).map((k) => [k.name, k])), q = (x) => `"${short(x)}"`;
  for (const [i, x] of (Array.isArray(got.asked) ? got.asked : []).slice(0, MOST.lines).entries()) {
    const at = `asked[${i}]`; if (!isObject(x) || typeof x.words !== "string") { todo.push(`${at} is { words, how, check }, or cant, not_yet or about in place of how.`); continue; }
    const kinds = STATES.filter((s) => typeof x[s] === "string" && x[s].trim()); if (kinds.length !== 1) { todo.push(`${at}, ${q(x.words)}: say one of how, cant, not_yet or about.`); continue; }
    const hit = asked.length ? all.take(x.words) : null; if (!hit) { if (asked.length) todo.push(`${at}: ${q(x.words)} isn't in the request in those words. Quote it as they wrote it.`); continue; }
    if (hit.many && kinds[0] !== "about") todo.push(`${at}: ${q(hit.words)} asks for more than one thing. Take it apart, one line for each.`);
    const state = NAMED[kinds[0]], line = { words: hit.words, state, say: whole(x[kinds[0]]) }; if (line.say.length > MOST.say) todo.push(`${q(hit.words)}: say it in under ${MOST.say} characters, so it is read.`);
    if (state === "does") {
      const k = typeof x.check === "string" ? x.check : null, r = k ? ran.get(k) : null; line.check = k; line.ran = k ? ranOf(r) : false;
      if (!k) todo.push(`${q(hit.words)}: name the check that shows it.`); else if (!checksOf(manifest).includes(k)) { line.ran = false; todo.push(`${q(hit.words)}: there is no check called ${q(k)} in the manifest's checks or looks.`); }
      else if (!r || r.ok == null) todo.push(`${q(hit.words)}: its check ${q(k)} hasn't been run to its end.`); else if (r.ok !== true) todo.push(`${q(hit.words)}: its check ${q(k)} failed.`); else if (line.ran === "broke") todo.push(`${q(hit.words)}: its check ${q(k)} ran, and the code broke in it: ${q(r.errors[0])}`); else if (line.ran === "idle") todo.push(`${q(hit.words)}: its check ${q(k)} compares nothing. Give it a t.sees, a t.not or a t.is on what the screen shows or hub.read gives.`);
    }
    const at_ = [x.in ?? []].flat().filter((y) => typeof y === "string" && y.trim()).slice(0, 8);
    if (state === "does") {
      const wrong = at_.map((y) => placeOf(y, { manifest, run })).filter(Boolean); line.held = !at_.length || wrong.length ? false : run ? true : null;
      if (!at_.length) todo.push(`${q(hit.words)}: say in "in" what holds it: the kind and property ("part.shelf"), "today", "reminders", "rules", or the words on the screen that do.`); for (const w of wrong) todo.push(`${q(hit.words)}: ${w}.`);
      // each word of theirs that nothing goes by: called says what it is called there, or why there is none
      const called = isObject(x.called) ? Object.fromEntries(Object.entries(x.called).map(([w, v]) => [w.toLowerCase(), String(v)])) : {}, none = (run ? nameless(hit.words, known) : []).filter((w) => { const c = called[w]?.trim() ?? ""; if (/^none\b[\s:,-]*\S/i.test(c)) { (line.lacks ??= []).push(w); return false; } return !c || nameless(c, known).length > 0; });
      if (none.length) todo.push(`${q(hit.words)}: nothing in the piece goes by ${none.slice(0, 8).map(q).join(", ")}. Is something they asked for left out? Add it, or say on that line in "called" what each is called there, { "${none[0]}": "its name there" }, or { "${none[0]}": "none: why" }.`);
    }
    says.push({ of: `line ${i}`, text: line.say, no: state === "cant" || state === "not_yet", at: at_ }); out.lines.push(line);
  }
  if (asked.length) { out.left = all.left(); for (const x of out.left.slice(0, 20)) todo.push(`Nothing is said about ${q(x)}.`); if (out.left.length > 20) todo.push(`Nor about ${out.left.length - 20} more parts of the request.`); }
  const general = isObject(got.general) ? got.general : {}, open = [];
  for (const g of GENERAL) {
    const m = /^\s*(yes|no|doesn't apply)\b[\s:,.\u2013\u2014-]*(.*)$/is.exec(typeof general[g.id] === "string" ? general[g.id].replace(/\u2019/g, "'") : ""), say = whole(m?.[2]);
    if (!m || !say) { open.push(g); continue; } out.general.push({ id: g.id, is: { yes: "yes", no: "no" }[m[1].toLowerCase()] ?? "none", say, about: g.about, no: g.no, ...(m[1].toLowerCase() !== "no" && NO.test(say) ? { but: true } : {}) });
  }
  const nots = manifest.not ?? []; for (const [i, t] of nots.entries()) says.push({ of: `not ${i}`, text: t, no: true }); if (manifest.does) says.push({ of: "does", text: manifest.does }); for (const g of out.general) says.push({ of: g.id, text: g.say, no: g.is === "no" });
  const both = (Array.isArray(got.both) ? got.both : []).filter((x) => isObject(x) && Array.isArray(x.of) && x.of.length === 2 && typeof x.so === "string" && x.so.trim()), settled = ([a, b]) => both.some(({ of: [c, d] }) => (sameWords(a, c) && sameWords(b, d)) || (sameWords(a, d) && sameWords(b, c)));
  out.two = twoOf(says, 40).filter((p) => !settled(p)).slice(0, 8); for (const [a, b] of out.two) todo.push(`These are about one thing, and the owner reads both: ${q(a)} and ${q(b)}. Do they say the same, and is it what the piece does? Keep one, or put right the one that isn't so. Where both are true, say how in both: [{ "of": ["the first", "the second"], "so": "..." }].`);
  out.unheld = unheld(manifest, [manifest.does, ...nots, ...out.lines.filter((x) => x.state === "does").map((x) => x.say), ...out.general.filter((g) => g.is === "yes").map((g) => g.say)]).slice(0, 8); for (const x of out.unheld) todo.push(`${q(x)} is said, and no rule, sign-off or role holds it: another form, a sheet or an undo could go round it. Put it in rules in the manifest, or say what the piece really does.`);
  out.odd = (Array.isArray(got.odd) ? got.odd : []).filter((x) => isObject(x) && typeof x.words === "string" && ["how", "ask"].some((k) => typeof x[k] === "string" && x[k].trim())).slice(0, 100).map((x) => ({ words: whole(x.words), ...(x.ask?.trim?.() ? { ask: whole(x.ask) } : { how: whole(x.how) }) }));
  const tame = (x) => tidy(x, 300).toLowerCase(), done = new Set(out.odd.map((x) => tame(x.words))), loose = odd.filter((x, i) => !done.has(tame(x.words)) && odd.findIndex((y) => tame(y.words) === tame(x.words)) === i);
  for (const x of loose.slice(0, 12)) todo.push(`The owner's sheet ${q(x.sheet)}, ${x.where}${x.heading ? `, under ${q(x.heading)}` : ""}, says ${q(x.words)}: ${x.why}. Say in odd how the piece takes it, or what to ask them: { "words": ${JSON.stringify(short(x.words, 60))}, "how": "..." } or "ask".`); if (loose.length > 12) todo.push(`And ${loose.length - 12} more such boxes: software_sheets lists them.`);
  if (open.length) todo.push(`These are asked of every piece. Answer each under general in one line that starts with yes, no or doesn't apply, once you have looked: ${open.map((g) => `${g.id}: ${g.ask}`).join(" ")}`);
  return out;
}
