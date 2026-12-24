/**
 * What the owner asked for, set beside what was made (docs/build/BUILDER.md, section 5). Their request is kept word for word on the piece, and each later
 * one after it. Their Claude answers it in answers.json, a file of the version: every part of it in the owner's own words, and either how the piece does
 * it and the check that shows so, or that it can't, or not yet. Here is looked at only what can be looked at: that each quote stands in the request, that
 * nothing in it is left out, and that each named check passed when the draft was last run. Whether a check is a good one, nobody here knows, and the
 * owner is told as much. Nothing of this ever stops them from turning a piece on.
 *
 *   accountOf({ asked, text, manifest, run })   asked: [{ text, from, at }] of the piece; text: answers.json; run: the last report on this version
 *        -> { questions: how many are asked of every piece, asked, lines: [{ words, state: "cant" | "not_yet" | "does" | "about", say, check, ran: true | false | null (not run) | "idle" (it passed and looked at nothing) }], left: [words],
 *             general: [{ id, is: "yes" | "no" | "none", say, no: what a no means, for the owner }], todo: [for their Claude] }        finished when todo is empty
 *   addedTo(asked, text)                        the request tidied, or null where those words are there already
 * Pure: no clock, no storage.
 */
export const ACCOUNT = "answers.json";
export const MOST = { text: 20_000, texts: 60, lines: 200, say: 300 };
/** Asked of every piece, whatever it is for. "No" is an honest answer, and the owner reads it. */
export const GENERAL = [
  { id: "totals", ask: "Does whatever anybody would add up, down a day, a job or all of it, have its total, on the screen and on paper?", no: "Something you might add up has no total" },
  { id: "later", ask: "When a list, a rate, a step or a name is changed later, does what was already planned, filled in or signed keep what it said?", no: "Changing a list, a rate or a name later also changes what was already planned or signed" },
  { id: "untouched", ask: "When a form is handed in with a part nobody touched, does it say that part wasn't given, and not the answer that stood there?", no: "A form handed in half filled doesn't say which parts nobody answered" },
  { id: "closed", ask: "Once something is closed, signed or sent, is it plain whether it can still be added to or changed, and does a late change show?", no: "Once something is closed, it isn't plain whether it can still change" },
  { id: "whole", ask: "Picking one thing, is everything that is kept about it there to see?", no: "Picking one thing doesn't show everything kept about it" },
  { id: "paper", ask: "Does every page that is printed say what it belongs to, the second and third too?", no: "A printed page may not say what it belongs to" },
  { id: "size", ask: "With three times what they have now, can one still be found at once, and does the screen still hold?", no: "With three times as much in it, it gets hard to use" },
  { id: "mistake", ask: "When somebody enters it wrong, or twice, can they put it right themselves?", no: "Somebody who enters it wrong can't put it right themselves" },
];
const STATES = ["how", "cant", "not_yet", "about"], NAMED = { how: "does", cant: "cant", not_yet: "not_yet", about: "about" };
/** Words that ask for nothing by themselves, so one left over is no part of the request that was forgotten. */
const LITTLE = new Set("a an and also are as at be but by can cheers could do for from get have hello here hey hi i id if in is it its just like me my need of oh ok on or our please so some something thank thanks thx that the them then there these they this those to too up us want we well what with would you your".split(" "));
const WORD = /[\p{L}\p{N}]+(?:['\u2019.,:/-][\p{L}\p{N}]+)*/gu, fold = (w) => w.toLowerCase().replace(/\u2019/g, "'");
const wordsOf = (t) => [...String(t).matchAll(WORD)].map((m) => ({ w: fold(m[0]), from: m.index, to: m.index + m[0].length }));
const tidy = (x, most) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, most), short = (x, n = 160) => { const t = tidy(x, 10_000); return t.length > n ? `${t.slice(0, n - 1)}\u2026` : t; };
const isObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x);

export function addedTo(asked, text) {
  const t = String(text ?? "").replace(/\r\n?/g, "\n").trim().slice(0, MOST.text), same = (x) => wordsOf(x).map((y) => y.w).join(" ");
  const w = same(t), whole = w.split(" ").length > 6; return !w || asked.some((x) => same(x.text) === w || (whole && ` ${same(x.text)} `.includes(` ${w} `))) ? null : t;
}

/** Where a quote stands, and what of the request no quote covers. */
function laid(asked) {
  const texts = asked.map((x) => ({ text: x.text, words: wordsOf(x.text).map((w) => ({ ...w, by: 0 })) }));
  return {
    /** The owner's own words for it, or null. A quote that stands there twice takes the place nobody has spoken for yet. */
    take(quote) {
      const q = wordsOf(quote).map((x) => x.w); if (!q.length) return null;
      const places = texts.flatMap((t) => t.words.flatMap((_, i) => (i + q.length <= t.words.length && q.every((w, j) => t.words[i + j].w === w) ? [{ t, i }] : [])));
      const x = places.find(({ t, i }) => t.words.slice(i, i + q.length).some((w) => !w.by)) ?? places[0]; if (!x) return null;
      const got = x.t.words.slice(x.i, x.i + q.length); for (const w of got) w.by += 1;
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

export function accountOf({ asked = [], text = null, manifest, run = null }) {
  const todo = [], out = { questions: GENERAL.length, asked: asked.map(({ text: t, from, at }) => ({ text: t, from, at })), lines: [], left: [], general: [], todo };
  let got = null; if (text?.trim()) try { got = JSON.parse(text); } catch (err) { todo.push(`${ACCOUNT} isn't JSON: ${err.message}`); }
  if (!asked.length) todo.push("The request isn't here. Send it as the owner wrote it, all of it and not your summary: software_write with asked.");
  if (!isObject(got)) { if (!todo.some((x) => x.startsWith(ACCOUNT))) todo.push(`${ACCOUNT} isn't there: the request taken apart, with an answer to each part.`); got = {}; }
  const all = laid(asked), ran = new Map((Array.isArray(run?.checks) ? run.checks : []).map((k) => [k.name, k])), q = (x) => `"${short(x)}"`;
  for (const [i, x] of (Array.isArray(got.asked) ? got.asked : []).slice(0, MOST.lines).entries()) {
    const at = `asked[${i}]`; if (!isObject(x) || typeof x.words !== "string") { todo.push(`${at} is { words, how, check }, or cant, not_yet or about in place of how.`); continue; }
    const kinds = STATES.filter((s) => typeof x[s] === "string" && x[s].trim()); if (kinds.length !== 1) { todo.push(`${at}, ${q(x.words)}: say one of how, cant, not_yet or about.`); continue; }
    const hit = asked.length ? all.take(x.words) : null; if (!hit) { if (asked.length) todo.push(`${at}: ${q(x.words)} isn't in the request in those words. Quote it as they wrote it.`); continue; }
    if (hit.many) todo.push(`${at}: ${q(hit.words)} asks for more than one thing. Take it apart, one line for each.`);
    const state = NAMED[kinds[0]], line = { words: hit.words, state, say: tidy(x[kinds[0]], MOST.say) };
    if (state === "does") {
      const k = typeof x.check === "string" ? x.check : null, r = k ? ran.get(k) : null; line.check = k; line.ran = !k ? false : !r || r.ok == null ? null : r.ok === true && r.looked === false ? "idle" : r.ok === true;
      if (!k) todo.push(`${q(hit.words)}: name the check that shows it.`); else if (!manifest.checks.includes(k)) { line.ran = false; todo.push(`${q(hit.words)}: there is no check called ${q(k)} in the manifest's checks.`); }
      else if (!r || r.ok == null) todo.push(`${q(hit.words)}: its check ${q(k)} hasn't been run to its end.`); else if (r.ok !== true) todo.push(`${q(hit.words)}: its check ${q(k)} failed.`); else if (r.looked === false) todo.push(`${q(hit.words)}: its check ${q(k)} looks at nothing: no t.sees, t.not or t.is in it, and nothing it throws.`);
    }
    out.lines.push(line);
  }
  if (asked.length) { out.left = all.left(); for (const x of out.left.slice(0, 20)) todo.push(`Nothing is said about ${q(x)}.`); if (out.left.length > 20) todo.push(`Nor about ${out.left.length - 20} more parts of the request.`); }
  const general = isObject(got.general) ? got.general : {}, open = [];
  for (const g of GENERAL) {
    const m = /^\s*(yes|no|doesn't apply)\b[\s:,.\u2013\u2014-]*(.*)$/is.exec(typeof general[g.id] === "string" ? general[g.id].replace(/\u2019/g, "'") : ""), say = tidy(m?.[2], MOST.say);
    if (!m || !say) { open.push(g); continue; } out.general.push({ id: g.id, is: { yes: "yes", no: "no" }[m[1].toLowerCase()] ?? "none", say, no: g.no });
  }
  if (open.length) todo.push(`These are asked of every piece. Answer each under general in one line that starts with yes, no or doesn't apply, once you have looked: ${open.map((g) => `${g.id}: ${g.ask}`).join(" ")}`);
  return out;
}
