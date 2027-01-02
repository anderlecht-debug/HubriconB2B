/**
 * A question about the things only this shop has: "how many repairs are waiting on parts", "which loaner saws are not back yet"
 * (docs/build/ONTOLOGY.md, "Asking a question"). It reads the business's own kinds by the headings and the words their own sheet
 * uses, so it knows no trade.
 *
 * As in lib/ask.js, every word has to be placed: the kind's name, a heading of its sheet, words that stand under one, a stretch of
 * time, late, back, open or finished, or a word that asks for nothing. One word over and nothing is counted: it says which word.
 * The answer says back what it looked for and where it stands, and names the lines it left out that somebody might have meant.
 *
 *   askOwn(words, { ont, today, times })   times(text, today, end) -> { left, spans }, lib/ask.js's reader of "last month"
 *      -> null                                     it names none of their kinds
 *         { answer: { say, read, from, notes, cols, rows, total }, kind }
 *         { unsure: { say, offers, hidden? }, kind, whole }   whole: the kind was named in full, and not by a part of its name ("loaners")
 *      a list that software of theirs keeps now is answered from that software (ont.live, lib/built/live_lists.js), its answer with opens: { piece, name }; where it
 *      can't be, it says where the list is kept and nothing is counted
 *   ownExamples(ont, { today, times, near, many })  questions about their kinds that are answered
 *
 * Pure.
 */
import { doneReader, dueSaid, isBuying, lends, overReader, runsOut } from "./line_over.js";
import { inBox } from "./day_time.js";
import { plain, single } from "./own_kind.js";
import { placed } from "./pile_names.js";
import { PARTY } from "./sheet_gaps.js";
import { spelled } from "./spelled.js";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayText = (d) => `${MON[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}, ${d.slice(0, 4)}`;
const low = (w) => w.toLowerCase(), cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
const list = (xs, w = "and") => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ${w} ${xs.at(-1)}`);
const empty = (v) => v == null || v === "" || v === false;
const words = (s) => new Set(s.split(" "));

/** A question, a heading and what stands under it, brought to the same words. */
const norm = (s) => ` ${String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’‘]/g, "'")} `
  .replace(/\b(?:ca|wo|is|are|was|were|does|do|did|has|have|had)n'?t\b|\bcannot\b|\bnever\b/g, " not ").replace(/'s\b/g, "").replace(/[^a-z0-9$%]+/g, " ")
  .replace(/\b(?:past|over) ?due\b/g, " late ").replace(/\s+/g, " ").trim();
/** What only a question says. */
const asked = (s) => ` ${norm(s)} `.replace(/ (?:right now|at the moment|so far|on (?:the|my|our) (?:list|sheet|books|map)) /g, " ").replace(/ number of /g, " how many ").replace(/ (?:hey|hi) hubris /g, " ").trim();

const QUIET = words("a an the these those that is are was were be been being am does did has have had having i we you they it he she us me my our your their his her its them there show list give tell find see get got please can could would want know which what how many any all total count just currently now still yet also and marked say says said listed ones one");
const PREP = words("in on at with for by from to of under");
const STEM = { went: "go", gone: "go", goes: "go", going: "go", came: "come", comes: "come", coming: "come", sent: "send", brought: "bring", took: "take", taken: "take", gave: "give", given: "give", built: "build", made: "make", paid: "pay", lent: "lend" };
const stem = (w) => STEM[w] ?? (w.length > 4 ? w.replace(/(?:ing|ed|es|e|s)$/, "").replace(/([^aeiou])\1$/, "$1") : w.length === 4 ? w.replace(/s$/, "") : w);
const one = (w) => (w.length > 3 ? w.replace(/s$/, "") : w), same = (a, b) => a === b || one(a) === one(b);
const BACK = /^(?:(?:come|bring|got|get) )?back(?: in)?$|^return$|^(?:check|turn) in$/, OUT = /^(?:(?:go|send|check|sign|take|loan|lend|rent) )?out$|^(?:loan|lend|rent)$/;
/** A heading over who a lent thing is with, or where it stands. */
const WITH = /^(?:who|where|with|at)\b|^(?:customer|cust|client|account|company|borrower|site|location|place)\b/;
const HAPPENED = /^(?:go|come|send|bring|take|check|sign|turn|pick|drop) |^(?:in|out|back)$/, PLACE = /\b(?:status|stage|state|progress|notes?|comments?|remarks?)\b/;
const DONE = words("done finished complete completed"), OPEN = words("open unfinished active");
const ENDED = /\b(?:done|finish|complete|ship|deliver|pick|collect|clos|sent|paid|cancel|ready|return|back)/, SURE = /^(?:(?:it|job|all|is|was) )*(?:done|finished|completed?|shipped|delivered|picked up|collected|closed|cancell?ed|scrapped)\b(?! (?:with|by|except|but|half|part))/;
/** Over the day, or the tick, that says a thing ordered is here. */
const CAME = /^(?:(?:date|day|all|is|it|has) )*(?:came|come|got|get|received?|rec ?d|arrived?|delivered|landed|here|in)(?: (?:in|here|on|date|day|yet))*$/;
/** Said where a list is in software now and the question can't be answered from there: the older copy is never counted in its place. */
const keptIn = (k) => (k.name ? `They are kept in ${k.name} now.` : "They are kept in the owner's software now, so the older list on the map isn't counted.");
const MORE = words("over above"), LESS = words("under below");

/** A kind as a question may speak of it. */
function kindOf(ont, id) {
  const def = ont.kinds[id], today = ont.today, live = ont.live?.get(id) ?? null, pile = live ? null : ont.read?.setup?.pile?.[id];
  const cols = Object.entries(def.fields).filter(([p]) => !["entry", "crossed_out_in_the_sheet", "colored_in_the_sheet"].includes(p) && !ont.hides?.(id, p)).map(([p, f]) => {
    const h = norm(spelled(p)), core = h.split(" ").filter((w) => !["date", "day", "on", "is", "was", "the"].includes(w)), stems = (core.length ? core : h.split(" ")).map(stem), key = stems.join(" ");
    return { p, type: f.type, unit: f.unit, h, name: cap(spelled(p)), words: h.split(" "), stems, due: dueSaid(spelled(p)), back: BACK.test(key), out: OUT.test(key), happened: BACK.test(key) || OUT.test(key) || HAPPENED.test(`${key} `) || HAPPENED.test(key) || /ed$/.test(h.split(" ").at(-1)) };
  });
  const rows = ont.things(id), loan = lends(def), ends = loan || runsOut(def), buys = !ends && isBuying(def);
  return { id, def, cols, rows, loan, ends, buys, live, pile, here: buys ? overReader({ def, colorOver: Boolean(pile?.color_over), today }) : () => false, over: ends ? overReader({ def, colorOver: Boolean(pile?.color_over), today }) : () => false, done: ends ? doneReader({ def, today }) : () => false };
}
/** "your restorations", and "your “In the shop” list" where a list is named for where things are: "your in the shop" is no English. */
const theirs = (def) => (placed(def) ? `“${def.plural}” list` : low(def.plural));
const call = (k, n) => (placed(k.def) && /ed$|^done$/i.test(k.def.plural) ? `${n.toLocaleString("en-US")} ${n === 1 ? "line" : "lines"} on your “${k.def.plural}” list` : `${n.toLocaleString("en-US")} ${low(n === 1 ? k.def.name : k.def.plural)}`);

/** Where the words of a name stand in a question: { at, n }, or null. */
function nameAt(ts, name) {
  const ws = norm(name).split(" ").filter(Boolean);
  for (let i = 0; ws.length && i + ws.length <= ts.length; i++) if (ws.every((w, j) => same(ts[i + j], w))) return { at: i, n: ws.length };
  return null;
}

const THE = words("a an the");
/** The rows that say these words under one heading, and never one that says them after "not" or "no". */
function saying(x, c, run) {
  const v = x[c.p]; if (typeof v !== "string" && typeof v !== "number") return null;
  // "waiting on the customer" is "waiting on customer" on their sheet
  const vs = norm(v).split(" ").filter((w) => !THE.has(w)); run = run.filter((w) => !THE.has(w)); if (!run.length) return null;
  for (let i = 0; i + run.length <= vs.length; i++) if (run.every((w, j) => same(vs[i + j], w))) {
    if (!["not", "no", "without"].includes(run[0]) && vs.slice(Math.max(0, i - 2), i).some((w) => ["not", "no", "without"].includes(w))) return { not: true };
    return { full: run.length === vs.length, first: i === 0, after: vs[i + run.length] ?? null };
  }
  return null;
}

class No { constructor(say, offers = []) { Object.assign(this, { say, offers }); } }

/** What share of a list's lines must each have their own word under a heading before that heading says what a line is. */
const EACH = 0.85;
function read(k, all, name, { today, times, others = new Set() }) {
  const ts = all.map((w, i) => (i >= name.at && i < name.at + name.n ? "|" : w)), { def, cols, rows } = k;
  // the stretch of time first, so that "this month" is never a word of theirs
  // "over 2000" is an amount, and no year
  const t = times(ts.join(" ").replace(/\b(over|above|under|below|than) (\$?\d+)\b/g, "$1 n$2n"), today, today), toks = t.left.split(" ").filter(Boolean).map((w) => w.replace(/^n(\$?\d+)n$/, "$1")), span = t.spans.find((s) => !s.quiet) ?? null, now = t.spans.find((s) => s.quiet) ?? null;
  if (t.spans.length > 1) throw new No("That names more than one stretch of time. Ask for one at a time.");
  const used = toks.map((w) => w === "|"), conds = [], notes = [], show = [], lost = [], at_ = [];
  let leads = null, date = null, state = false, group = null, blank = false, wantsDue = false, standing = "";
  const take = (i, n) => { for (let j = i; j < i + n; j++) used[j] = true; };
  const skip = (i) => { let j = i; while (j < toks.length && !used[j] && QUIET.has(toks[j])) j++; return j; };
  const heading = (i, pick = () => true) => cols.filter((c) => pick(c)).map((c) => { const by = (ws, f) => ws.every((w, j) => toks[i + j] && !used[i + j] && f(toks[i + j]) === w) && ws.length; return { c, n: by(c.words, (w) => w) || by(c.stems, stem) || (c.back && ["back", "return"].includes(stem(toks[i] ?? "")) && 1) || 0 }; }).filter((h) => h.n).sort((a, b) => b.n - a.n)[0] ?? null;
  const come = (x, c) => { const v = x[c.p]; return !empty(v) && (c.type !== "date" || v <= today); };
  const outs = cols.filter((c) => c.out && c.type === "date"), backs = cols.filter((c) => c.back && ["date", "yes/no"].includes(c.type)), dues = cols.filter((c) => c.due && c.type === "date");
  const shown = (c) => { if (!show.includes(c)) show.push(c); };
  const notBack = () => {
    if (!backs.length) throw new No(`Your ${theirs(def)} have no column for when one came back, so I can't tell.`);
    state = true; standing = "out"; [...outs, ...backs].forEach(shown);
    const hint = rows.filter((x) => outs.every((c) => come(x, c)) && !backs.some((c) => come(x, c)) && k.over(x));
    if (hint.length) notes.push(`Not counted: ${call(k, hint.length)} whose line says it came back or is closed (${some(k, hint)}).`);
    conds.push({ test: (x) => outs.every((c) => come(x, c)) && !backs.some((c) => come(x, c)) && !hint.includes(x), says: (n) => (outs.length ? `went out and ${n === 1 ? "is" : "are"} not back yet` : `${n === 1 ? "has" : "have"} nothing under ${backs[0].name}`), reads: `${outs.length ? `a day under ${outs[0].name} and ` : ""}nothing under ${backs[0].name}` });
  };
  const sure = (x) => k.done(x) || cols.some((c) => c.type === "text" && PLACE.test(c.h) && x[c.p] && SURE.test(norm(x[c.p]))) || (!k.loan && cols.some((c) => c.type === "date" && c.out && come(x, c)));
  const open = () => {
    if (k.loan) return notBack();
    if (!k.ends) throw new No(`Your ${theirs(def)} have no column that says one is finished, so I can't tell which are open.`);
    state = true; standing = "open"; cols.filter((c) => PLACE.test(c.h)).slice(0, 1).forEach(shown);
    const maybe = rows.filter((x) => k.over(x) && !sure(x));
    if (maybe.length) notes.push(`Not counted: ${call(k, maybe.length)} whose line may say the work is over (${some(k, maybe)}).`);
    conds.push({ test: (x) => !k.over(x), says: (n) => `${n === 1 ? "does" : "do"} not say ${n === 1 ? "it is" : "they are"} finished`, reads: "nothing on the line that says it is finished" });
  };
  const finished = () => {
    if (k.loan || !k.ends) throw new No(`Your ${theirs(def)} have no column that says one is finished, so I can't tell.`);
    state = true; standing = "finished";
    const maybe = rows.filter((x) => k.over(x) && !sure(x));
    if (maybe.length) notes.push(`Not counted: ${call(k, maybe.length)} whose line may say so (${some(k, maybe)}).`);
    cols.filter((c) => PLACE.test(c.h)).slice(0, 1).forEach(shown);
    conds.push({ test: sure, says: (n) => `${n === 1 ? "says it is" : "say they are"} finished`, reads: "a line that says it is finished" });
  };
  /** The longest run of words from here that stands under one of their headings. */
  const value = (i, only = null) => {
    for (let n = Math.min(8, toks.length - i); n > 0; n--) {
      const run = toks.slice(i, i + n);
      if (run.some((_, j) => used[i + j]) || QUIET.has(run.at(-1)) || PREP.has(run.at(-1)) || run.every((w) => QUIET.has(w) || PREP.has(w) || w === "not")) continue;
      const hits = (only ? [only] : cols.filter((c) => c.type === "text")).map((c) => { const at = rows.map((x) => [x, saying(x, c, run)]).filter(([, s]) => s && !s.not); return { c, at, full: at.some(([, s]) => s.full) }; }).filter((h) => h.at.length);
      if (!hits.length) continue;
      // "waiting on paint" where they write "waiting on parts": half of it is not what was asked
      const next = toks[i + n], far = skip(i + n + 1);
      if (next && PREP.has(next) && !used[i + n] && toks[far] && !used[far] && hits.some((h) => h.at.some(([, s]) => s.after === next))) return { half: toks.slice(i, far + 1) };
      const best = hits.filter((h) => h.full), ids = (h) => h.at.map(([x]) => x._key).sort().join("|");
      if (best.length > 1 && new Set(best.map(ids)).size > 1) throw new No(`“${run.join(" ")}” stands under ${list(best.map((h) => h.c.name))} on your ${theirs(def)}. Say which one you mean.`, best.map((h) => `Which ${low(def.plural)} have ${low(h.c.name)} ${run.join(" ")}`));
      if (best.length) return { n, run, in: [best[0]], rest: hits.filter((h) => h !== best[0]) };
      // "ready" is how "Ready for pickup" begins, and only somewhere in "Tuttle Ready Mix"
      const lead = hits.filter((h) => h.at.some(([, s]) => s.first)), from = lead.length ? lead : hits;
      if (from.length > 1 && new Set(from.map(ids)).size > 1) throw new No(`“${run.join(" ")}” is part of what stands under ${list(from.map((h) => h.c.name))} on your ${theirs(def)}. Say which one you mean.`, from.map((h) => `Which ${low(def.plural)} have ${low(h.c.name)} ${run.join(" ")}`));
      return { n, run, in: from, rest: hits.filter((h) => !from.includes(h)) };
    }
    return null;
  };
  const says = (v) => {
    const in_ = v.in.map((h) => h.c), found = new Set(v.in.flatMap((h) => h.at.map(([x]) => x))), c = in_[0];
    let off = [];
    // a note that says so on a job that is over is not one that is waiting today. One that is marked open is open, whatever another box says
    if (k.ends && in_.every((x) => PLACE.test(x.h)) && !ENDED.test(v.run.join(" ")) && !v.run.some((w) => OPEN.has(w))) { off = [...found].filter((x) => k.over(x)); if (off.length < found.size) { if (off.length) notes.push(`Not counted: ${call(k, off.length)} that ${off.length === 1 ? "says" : "say"} so and ${off.length === 1 ? "is" : "are"} over with.`); state = true; } else off = []; }
    if (in_.some((x) => PLACE.test(x.h))) state = true;
    const values = [...new Set(v.in.flatMap((h) => h.at.filter(([x]) => !off.includes(x)).map(([x]) => String(x[h.c.p]).trim())))], quoted = values.length <= 3 && values.every((w) => w.length <= 40) ? list(values.map((w) => `“${w}”`), "or") : `“${v.run.join(" ")}”`;
    const beside = v.rest.map((h) => [h.c, h.at.filter(([x]) => !found.has(x)).length]).filter(([, n]) => n);
    for (const [b, n] of beside) notes.push(`Not counted: ${call(k, n)} that ${n === 1 ? "has" : "have"} “${v.run.join(" ")}” under ${b.name}.`);
    // the same thing in other words: said, so that a count is never taken for more than it is
    if (in_.length === 1 && PLACE.test(c.h)) { const big = v.run.filter((w) => !QUIET.has(w) && !PREP.has(w)), near = [...new Set(rows.filter((x) => !found.has(x) && !k.over(x) && typeof x[c.p] === "string" && norm(x[c.p]).split(" ").some((w) => big.some((b) => same(w, b)))).map((x) => x[c.p].trim()))]; if (near.length) notes.push(`Not counted, as ${near.length === 1 ? "it says" : "they say"} something else under ${c.name}: ${near.slice(0, 4).map((w) => `“${w}”`).join(", ")}.`); }
    in_.forEach(shown); at_.push(...in_.filter((x) => WITH.test(x.h)));
    const where = list(in_.map((x) => x.name), "or");
    conds.push({ test: (x) => found.has(x) && !off.includes(x), says: (n) => `${n === 1 ? "has" : "have"} ${quoted} under ${where}`, reads: `${quoted} under ${where}` });
  };
  const filled = (c, yes) => {
    shown(c); if (c.back && !yes && c.type !== "text") return notBack();
    state ||= c.back || c.out;
    const has = (x) => (c.happened ? come(x, c) : !empty(x[c.p])), what = c.type === "date" ? "a day" : "something", none = c.type === "date" ? "no day" : "nothing";
    if (!yes && k.ends && (c.out || c.happened)) { const off = rows.filter((x) => !has(x) && k.over(x)); if (off.length) notes.push(`${off.length} of these may be over with by another word on the line (${some(k, off)}).`); }
    if (!yes) blank = true;
    conds.push({ test: (x) => has(x) === yes, says: (n) => `${n === 1 ? "has" : "have"} ${yes ? what : none} under ${c.name}`, reads: `${yes ? what : none} under ${c.name}` });
  };
  const late = (named = null) => {
    if (!named && !dues.length) throw new No(`Your ${theirs(def)} have no column with the day one is due, so I can't tell which are late.`);
    if (!named && dues.length > 1) throw new No(`Your ${theirs(def)} have ${list(dues.map((c) => c.name))}. Say which one you mean.`);
    const d = named ?? dues[0]; state = true; standing = "late"; shown(d); backs.forEach(shown);
    const past = rows.filter((x) => x[d.p] && x[d.p] < today && (!k.loan || outs.every((c) => come(x, c))) && !(k.loan && backs.some((c) => come(x, c)))), maybe = past.filter((x) => k.over(x) && !sure(x)), none = rows.filter((x) => !x[d.p] && !k.over(x) && (k.loan ? outs.length && outs.every((c) => come(x, c)) : !k.here(x)));
    if (maybe.length) notes.push(`Not counted: ${call(k, maybe.length)} past the day whose line may say it is over (${some(k, maybe)}).`);
    if (none.length) notes.push(`${call(k, none.length)} ${none.length === 1 ? "has" : "have"} no day under ${d.name}, so I can't say for ${none.length === 1 ? "it" : "those"}.`);
    if (k.buys && !cols.some((c) => CAME.test(c.h) && !c.due)) notes.push(`Your ${theirs(def)} have no column for what came in, so some of these may be here already.`);
    conds.push({ test: (x) => past.includes(x) && !k.over(x) && !k.here(x), sort: (a, b) => (a[d.p] < b[d.p] ? -1 : a[d.p] > b[d.p] ? 1 : 0), says: (n) => `${n === 1 ? "is" : "are"} past the day under ${d.name}${k.loan ? " and not back" : k.ends ? " and not finished" : k.buys ? " and not in" : ""}`, reads: `a day under ${d.name} before ${dayText(today)}${k.ends ? ", on a line that does not say it is over" : k.buys ? ", on a line that does not say it came in" : ""}` });
  };

  // "trucks in the shop" on a list called "In the shop": what each line is, by the heading it stands under. Only where nearly every line has its own, so that
  // "bays in the shop" is never answered with a count of the lines, and never a word for something else of theirs ("customers in the shop")
  const at = toks.indexOf("|");
  // or the file they came in, or the software that keeps them, is called by it: "Chassis in yard.xlsx"
  const called = (c) => [...(k.pile?.files ?? []), ...(def.also ?? [])].some((f) => { const ws = norm(f).split(" "); return c.words.every((x) => ws.some((w) => same(w, x))); });
  if (placed(def) && at > 0) for (const c of cols) {
    const n = c.words.length, from = at - n, vs = rows.map((x) => x[c.p]).filter((v) => !empty(v)).map((v) => norm(v));
    if (c.type !== "text" || from < 0 || !c.words.every((x, j) => same(toks[from + j], x)) || others.has(one(c.words.at(-1))) || !(called(c) || (vs.length >= rows.length * EACH && new Set(vs).size >= vs.length * EACH))) continue;
    take(from, n); break;
  }
  for (let i = 0; i < toks.length; i++) {
    if (used[i]) continue;
    const w = toks[i];
    // "which crates have open damage", of the damage: what each line names. Never a word inside a note of theirs ("crate lid split")
    const names = others.has(one(w)) && !heading(i) ? cols.find((c) => c.type !== "date" && same(c.words[0], w)) ?? null : null;
    if (names && !(value(i)?.n > 1)) { shown(names); if (toks.slice(0, i).every((x) => QUIET.has(x))) leads = { c: names, w }; take(i, 1); continue; }
    if (w === "late" && (dues.length || !value(i))) { late(); take(i, 1); continue; }
    // "past promised", "over their promised date": late, by the heading they wrote their day under
    if (["past", "over", "behind"].includes(w)) { const j = skip(i + 1), h = heading(j, (c) => c.due && c.type === "date"); if (h) { late(h.c); take(i, j + h.n + (["date", "day", "dates"].includes(toks[j + h.n]) ? 1 : 0) - i); continue; } }
    if (["not", "no", "without", "missing"].includes(w)) {
      // their own words first: "not ready" where a line says "Not ready"
      const v = w === "not" || w === "no" ? value(i) : null; if (v?.n > 1) { says(v); take(i, v.n); continue; }
      const j = skip(i + 1), h = heading(j);
      if (toks[j] && !used[j] && DONE.has(toks[j])) { open(); take(i, j + 1 - i); continue; }
      if (h && (w !== "not" || ["date", "yes/no"].includes(h.c.type) || toks.slice(i, j).includes("have")) && !(h.c.due && w === "not")) { filled(h.c, false); take(i, j + h.n - i); continue; }
      lost.push(i); continue;
    }
    // "by status": how many of each
    if (["by", "per"].includes(w)) { const h = heading(i + 1, (c) => c.type !== "number"); if (h && i + 1 + h.n >= toks.length && !group) { group = h.c; take(i, 1 + h.n); continue; } }
    // "quote over 500", "over $500 quote"
    if (MORE.has(w) || LESS.has(w) || (["more", "less"].includes(w) && toks[i + 1] === "than")) {
      const at = i + (["more", "less"].includes(w) ? 2 : 1), v = Number((toks[at] ?? "").replace("$", "")), nums = cols.filter((c) => c.type === "number"), near = nums.map((c) => ({ c, j: toks.findIndex((_, j) => c.words.every((x, y) => toks[j + y] === x && (!used[j + y] || lost.includes(j + y)))) })).filter((x) => x.j >= 0);
      if (/^\$?\d+$/.test(toks[at] ?? "") && near.length === 1) {
        const { c, j } = near[0], up = MORE.has(w) || w === "more"; shown(c);
        conds.push({ test: (x) => typeof x[c.p] === "number" && (up ? x[c.p] > v : x[c.p] < v), says: (n) => `${n === 1 ? "has" : "have"} ${up ? "more" : "less"} than ${v.toLocaleString("en-US")} under ${c.name}`, reads: `${up ? "more" : "less"} than ${v.toLocaleString("en-US")} under ${c.name}` });
        take(i, at + 1 - i); take(j, c.words.length); for (let y = lost.length - 1; y >= 0; y--) if (used[lost[y]]) lost.splice(y, 1); continue;
      }
    }
    if (w === "due") { const n = stem(toks[i + 1] ?? "") === "back" ? 2 : 1; if (dues.length) { wantsDue = true; take(i, n); continue; } }
    const h = heading(i);
    // "quote over 200" is read at the "over"
    if (h?.c.type === "number" && (MORE.has(toks[i + h.n]) || LESS.has(toks[i + h.n]) || toks[i + h.n + 1] === "than")) { for (let j = i; j < i + h.n; j++) lost.push(j); i += h.n - 1; continue; }
    if (h) {
      // "status waiting on parts": the heading and what stands under it
      const j = skip(i + h.n), v = h.c.type === "text" && toks[j] && !used[j] ? value(j, h.c) : null;
      if (v?.n) { says(v); take(i, j + v.n - i); continue; }
      const before = toks.slice(0, i).reverse().find((x) => !["a", "an", "the"].includes(x));
      if (["with", "have", "has"].includes(before)) { filled(h.c, true); take(i, h.n); continue; }
      if (h.c.type === "date" && h.c.due) { wantsDue = true; take(i, h.n); continue; }
      if (h.c.type === "date" && span) { date = h.c; take(i, h.n); continue; }
      if (["date", "yes/no"].includes(h.c.type) && h.c.happened) {
        // out now, for a thing that is to come back; that it went out is another question
        if (h.c.out && h.n === 1 && backs.length) notBack(); else filled(h.c, true);
        take(i, h.n); continue;
      }
    }
    if (w === "out" && backs.length && outs.length) { const after = value(i); if (!after?.n) { notBack(); take(i, 1); continue; } }
    const v = value(i);
    if (v?.half) { v.half.forEach((_, j) => { if (!QUIET.has(toks[i + j])) lost.push(i + j); }); take(i, v.half.length); continue; }
    if (v) { says(v); take(i, v.n); continue; }
    if (OPEN.has(w)) { open(); take(i, 1); continue; }
    if (DONE.has(w)) { finished(); take(i, 1); continue; }
    if (w === "do" && /^(?:i|we|you|they)$/.test(toks[i + 1] ?? "")) { take(i, 1); continue; }
    if (QUIET.has(w)) continue;
    if (PREP.has(w)) continue;
    lost.push(i);
  }
  // "which repairs are in": a small word with nothing after it was the question
  toks.forEach((w, i) => { if (!used[i] && PREP.has(w) && !lost.includes(i)) { const j = skip(i + 1); if (!(toks[j] && (used[j] || lost.includes(j))) && !(w !== "by" && w !== "from" && w !== "to" && span && j >= toks.length)) lost.push(i); } });
  if (lost.length) {
    const at = [...new Set(lost)].sort((a, b) => a - b), runs = at.reduce((rs, i) => { if (rs.length && rs.at(-1).at(-1) === i - 1) rs.at(-1).push(i); else rs.push([i]); return rs; }, []);
    throw Object.assign(new No(`I can't place ${list(runs.map((r) => `“${r.map((i) => toks[i]).join(" ")}”`))} on your ${theirs(def)}, so I won't guess. ${holds(k)}`), { lost: at.length });
  }
  const end = span ?? (now && (wantsDue || date) ? now : null);
  if (wantsDue) {
    if (dues.length > 1) throw new No(`Your ${theirs(def)} have ${list(dues.map((c) => c.name))}. Say which one you mean.`);
    if (!end) throw new No(`Say by when: “due this week”, “due next month”, or “late” for the ones past their day.`, [`Which ${low(def.plural)} are due this week`, `Which ${low(def.plural)} are late`]);
    date = dues[0];
  }
  if (end && ((standing && !date) || standing === "late" || standing === "out" || blank)) throw new No(`I can't put ${end.said} together with what is ${standing || "missing"}: your ${theirs(def)} say how each one stands now, not how it stood then.`);
  if (end) {
    const days = cols.filter((c) => c.type === "date");
    if (!date && days.length !== 1) throw new No(days.length ? `Your ${theirs(def)} have ${list(days.map((c) => c.name))}. Say which one ${end.said} is about.` : `Your ${theirs(def)} have no column with a day in it, so I can't tell which are from ${end.said}.`, days.filter((c) => c.happened).map((c) => `How many ${low(def.plural)} ${low(c.name)} ${end.said}`));
    date ??= days[0]; shown(date);
    const inIt = (x) => x[date.p] && x[date.p] >= end.from && x[date.p] <= end.to;
    if (wantsDue && k.ends) { const off = rows.filter((x) => inIt(x) && k.over(x)); if (off.length) notes.push(`Not counted: ${call(k, off.length)} due then that ${off.length === 1 ? "is" : "are"} over with.`); state = true; conds.push({ test: (x) => !k.over(x), says: null, reads: null }); }
    else if (wantsDue && k.buys) { const off = rows.filter((x) => inIt(x) && k.here(x)); if (off.length) notes.push(`Not counted: ${call(k, off.length)} due then that ${off.length === 1 ? "is" : "are"} in already.`); conds.push({ test: (x) => !k.here(x), says: null, reads: null }); }
    conds.push({ test: inIt, sort: (a, b) => (a[date.p] < b[date.p] ? -1 : 1), says: (n) => `${n === 1 ? "has" : "have"} a day under ${date.name} from ${dayText(end.from)} to ${dayText(end.to)}`.replace(/from (.+) to \1$/, "of $1"), reads: `${date.name} from ${dayText(end.from)} to ${dayText(end.to)}` });
  }
  // "cylinders at Ridgeline", "how many loaners does Farnham have": one that came back is not with them, and is said to be left out
  if (!state && k.loan && backs.length && at_.length && !/\b(?:had|ever|were|was|history|all)\b/.test(ts.join(" "))) {
    const in_ = rows.filter((x) => conds.every((c) => c.test(x))), home = in_.filter((x) => backs.some((c) => come(x, c)) || k.over(x));
    if (home.length && home.length < in_.length) { const ids = new Set(home); conds.push({ test: (x) => !ids.has(x), says: null, reads: `nothing under ${backs[0].name}` }); notes.push(`Not counted: ${call(k, home.length)} that came back (${some(k, home)}).`); state = true; }
  }
  const got = rows.filter((x) => conds.every((c) => c.test(x))), by = conds.find((c) => c.sort); if (by) got.sort(by.sort);
  const spoken = conds.filter((c) => c.says), n = got.length, say = [`${n ? call(k, n) : placed(def) ? `Nothing ${low(def.name)}` : `No ${low(def.name)}`} ${spoken.length ? list(spoken.map((c) => c.says(n || 1))) : `${n === 1 ? "is" : "are"} ${k.live ? `in ${k.live.name}` : "on your map"}`}.`];
  // "how many loaners does Farnham have": one that came back is not with them
  if (!state && n && k.ends) { const over = got.filter((x) => (k.loan ? backs.some((c) => come(x, c)) : sure(x))).length, outNow = k.loan ? got.filter((x) => outs.every((c) => come(x, c)) && !k.over(x)).length : 0; if (k.loan ? outs.length : over) say.push(k.loan ? ` ${outNow === n ? (n === 1 ? "It is" : "All of them are") : outNow ? `${outNow} of them ${outNow === 1 ? "is" : "are"}` : n === 1 ? "It is not" : "None of them is"} out now.` : ` ${over === n ? (n === 1 ? "It says it is" : "All of them say they are") : `${over} of them ${over === 1 ? "says it is" : "say they are"}`} finished.`); }
  if (leads && n) { const ids = new Set(got.map((x) => x[leads.c.p]).filter((v) => !empty(v)).map((v) => norm(v))), none = got.filter((x) => empty(x[leads.c.p])).length, m = ids.size; say.push(` ${m ? `That is ${m.toLocaleString("en-US")} ${m === 1 ? one(leads.w) : leads.w}${none ? `, and ${none} ${none === 1 ? "line names" : "lines name"} none` : ""}` : `None names a ${one(leads.w)}`}.`); }
  const files = k.pile?.files ?? [], byHand = rows.some((x) => x._cite?.by !== "sheet"), day = k.pile?.day;
  const base = { say: [say.join("")], read: spoken.length ? `${low(def.plural)} with ${list(conds.filter((c) => c.reads).map((c) => c.reads))}` : `every line of ${low(def.plural)} ${k.live ? `in ${k.live.name}` : "on your map"}`, ...(k.live ? { opens: { piece: k.live.piece, name: k.live.name } } : {}), from: k.live ? `${k.live.name}, as it stands now` : files.length ? `${list(files.slice(0, 3))}${files.length > 3 ? ` and ${files.length - 3} more` : ""}${day ? `, sent ${dayText(day)}` : ""}${byHand ? ", and what was filled in on your map" : ""}` : `what was filled in on your map under ${def.plural}`, notes };
  if (group) {
    const m = new Map(); for (const x of got) { const v = empty(x[group.p]) ? "" : group.type === "date" ? dayText(x[group.p]) : String(x[group.p]).trim(); m.set(v, (m.get(v) ?? 0) + 1); }
    const gs = [...m].sort((a, b) => b[1] - a[1]); return { ...base, read: `${base.read}, counted by what stands under ${group.name}`, cols: [{ name: group.name }, { name: def.plural, unit: "n" }], rows: gs.slice(0, 15).map(([v, c]) => ({ cells: [v || "Nothing there", c] })), total: gs.length };
  }
  for (const c of [cols.find((x) => PLACE.test(x.h) && /status|stage|state|progress/.test(x.h)), cols.find((x) => /^(?:customer|client|who|where|name)/.test(x.h)), dues[0], ...cols.filter((x) => x.type === "text")]) if (c && show.length < 4 && c.p !== def.keyProp) shown(c);
  const table = show.filter((c) => c.p !== def.keyProp).slice(0, 5);
  return { ...base, cols: [{ name: def.name }, ...table.map((c) => ({ name: c.name, ...(c.type === "date" ? { unit: "day" } : c.type === "number" ? { unit: c.unit === "$" ? "$" : "n" } : {}) }))],
    rows: got.slice(0, 10).map((x) => ({ kind: x._kind, key: x._key, ...(k.live ? { at: { piece: k.live.piece, at: x._at } } : {}), title: x._title, cells: [String(x._title), ...table.map((c) => (typeof x[c.p] === "boolean" ? (x[c.p] ? "Yes" : "No") : (c.type === "date" ? inBox(x, c.p) : x[c.p]) ?? ""))] })), total: got.length };
}
const some = (k, xs) => { const c = k.cols.find((x) => PLACE.test(x.h) && xs.some((r) => r[x.p])), vs = c ? [...new Set(xs.map((x) => x[c.p]).filter(Boolean).map((v) => `“${String(v).slice(0, 40)}”`))] : []; return vs.length ? vs.slice(0, 3).join(", ") : xs.slice(0, 3).map((x) => x._title).join(", "); };
/** What their sheet does say, so the next question can use its words. */
function holds(k) {
  const c = k.cols.find((x) => x.type === "text" && /\b(?:status|stage|state|progress)\b/.test(x.h)), vs = c ? [...new Set(k.rows.map((x) => x[c.p]).filter(Boolean))] : [];
  return vs.length > 1 && vs.length <= 8 ? `Under ${c.name} they say: ${vs.join(", ")}.` : `Each one has: ${k.cols.slice(0, 8).map((x) => low(x.name)).join(", ")}.`;
}

/** What only a question says, and the small words between: a search looks for what is left. */
export const small = (w) => QUIET.has(w) || PREP.has(w) || THE.has(w);
export const asks = (said) => isQuestion(asked(said).split(" "));
/** "How many rolls are ready to ship", on a board whose lines each have a roll: where rolls stand in it, which are its lines and not a word to look for under Roll. Never a word that names a list, a customer or a place. */
function nounAt(view, k, ts) {
  // "Nip roll" and "Ink roll" are sorts of it. "4" under Dock is where a line stands
  const sorts = (c, w) => { const vs = k.rows.map((x) => x[c.p]).filter((v) => !empty(v)).map(norm); return !vs.some((v) => /\d/.test(v)) && vs.some((v) => v.split(" ").length > 1 && v.split(" ").includes(w)); };
  const noun = (w) => plain(single(w)) === w && k.cols.some((c) => c.type === "text" && !PARTY.test(c.h) && c.words.length === 1 && c.words[0] === single(w) && sorts(c, single(w))) && !Object.values(view.kinds).some((d) => [d.name, d.plural].some((x) => norm(x) === w || norm(x) === single(w)));
  return ts.findIndex((w, i) => i > 0 && i < 3 && /^(?:many|which|what|the)$/.test(ts[i - 1]) && noun(w));
}
/**
 * "What is waiting on the customer" names no list, and one list of theirs says just that of where a thing stands. Answered only where every word is placed,
 * by words of two or more that stand on many lines, and not by the name of anybody. In two lists, both are named and nothing is counted.
 */
function inWords(view, own, ts, { today, times }) {
  const good = own.flatMap((id) => {
    const k = kindOf(view, id), state = k.cols.filter((c) => { if (c.type !== "text") return false; const vs = k.rows.map((x) => x[c.p]).filter((v) => !empty(v)).map(norm); return vs.length >= 4 && new Set(vs).size <= Math.min(20, vs.length / 2); });
    const run = ts.filter((w) => !THE.has(w)), said = state.some((c) => k.rows.some((x) => { const v = norm(x[c.p] ?? "").split(" ").filter((w) => !THE.has(w)); return v.length > 1 && run.some((_, i) => v.every((w, j) => same(run[i + j] ?? "", w))); }));
    if (!said || Object.keys(view.kinds).some((o) => !view.kinds[o].own && ["customer", "supplier", "item"].includes(o) && view.things(o).some((x) => nameAt(ts, x._title ?? "")))) return [];
    const at = nounAt(view, k, ts);
    try { const answer = read(k, ts, at < 0 ? { at: ts.length, n: 0 } : { at, n: 1 }, { today, times }); return answer.total ? [{ id, answer }] : []; } catch (e) { if (!(e instanceof No)) throw e; return []; }
  });
  if (good.length === 1) return { kind: good[0].id, whole: true, asking: true, answer: good[0].answer };
  return good.length ? { kind: good[0].id, whole: true, asking: true, unsure: { say: `That could be about your ${list(good.map((x) => theirs(view.kinds[x.id])), "or")}. Say one of them.`, offers: [] } } : null;
}

/** The one list whose name begins with words of the question ("loaners", "damage"), with the question as it reads with that name in full. */
function inPart(ont, own, ts) {
  const part = own.filter((id) => !ont.hides?.(id) && ont.things(id).length).map((id) => { const ws = norm(ont.kinds[id].plural).split(" "); for (let n = ws.length - 1; n > 0; n--) { const hit = nameAt(ts, ws.slice(0, n).join(" ")); if (hit) return { id, ...hit }; } return null; }).filter(Boolean);
  if (part.length !== 1) return null;
  const [{ id, at, n }] = part; return { ...part[0], q: [...ts.slice(0, at), ...norm(ont.kinds[id].plural).split(" "), ...ts.slice(at + n)].join(" ") };
}
const isQuestion = (ts) => /^(?:how|which|what|who|when|where|any|are|is|do|does|did|list|show|give|count|tell|find|have|has)$/.test(ts[0] ?? "");
export function askOwn(said, { ont, today, times }) {
  const ts = asked(said).split(" ").filter(Boolean), own = Object.keys(ont.kinds).filter((id) => ont.kinds[id].own);
  if (!own.length || !ts.length) return null;
  const at = own.map((id) => ({ id, name: [ont.kinds[id].plural, ont.kinds[id].name, ...(ont.kinds[id].also ?? [])].map((w) => nameAt(ts, w)).filter(Boolean).sort((a, b) => b.n - a.n)[0] })).filter((x) => x.name);
  // "loaner saws" is named, and "saws" inside it is not
  const named = at.filter((a) => !at.some((b) => b !== a && b.name.n > a.name.n && b.name.at <= a.name.at && b.name.at + b.name.n >= a.name.at + a.name.n)).sort((a, b) => a.name.at - b.name.at);
  const asking = isQuestion(ts) || /\?\s*$/.test(said), view = Object.assign(Object.create(ont), { today });
  const tried = named.map(({ id, name }) => {
    const def = ont.kinds[id];
    if (ont.hides?.(id)) return { kind: id, whole: true, asking, unsure: { hidden: true, say: `${def.plural} are hidden for your role. The owner can change that in Settings, under Your people.`, offers: [] } };
    // the name by itself is a search
    if (!asking && ts.length === name.n) return null;
    const live = ont.live?.get(id), opens = live?.piece ? { opens: { piece: live.piece, name: live.name } } : {};
    if (live?.shut) return { kind: id, whole: true, asking, shut: true, unsure: { say: live.beside?.length ? `Your “${def.plural}” list is one list with ${list(live.beside.map((w) => `“${w}”`))} in ${live.name} now, so I can't count it by itself.` : keptIn(live).replace(/^They/, `Your ${theirs(def)}`), offers: [], ...opens } };
    if (!ont.things(id).length) return null;
    const k = kindOf(view, id), of = nounAt(view, k, ts), before = of >= 0 && of < name.at;
    try { return { kind: id, whole: true, asking, answer: read(k, of < 0 ? ts : ts.toSpliced(of, 1), before ? { ...name, at: name.at - 1 } : name, { today, times, others: new Set(Object.entries(ont.kinds).filter(([k]) => k !== id).flatMap(([, d]) => [d.name, d.plural]).map((w) => one(norm(w)))) }) }; } catch (e) { if (!(e instanceof No)) throw e; return { kind: id, whole: true, asking, lost: e.lost ?? 0, unsure: { say: live ? `${e.say} ${keptIn(live)}` : e.say, offers: e.offers, ...opens } }; }
  }).filter(Boolean);
  const good = tried.filter((x) => x.answer);
  if (good.length === 1) return good[0];
  if (good.length > 1) return { ...good[0], answer: undefined, unsure: { say: `That could be about your ${list(good.map((x) => low(ont.kinds[x.kind].plural)), "or")}. Say one of them.`, offers: [] } };
  // "which crates have open damage": the crates say nothing of it, and the one list that begins with that word does. Its answer names the list in full
  const beside = asking && tried.length && !tried.some((x) => x.unsure.hidden || x.shut) ? inPart(ont, own.filter((id) => !named.some((x) => x.id === id)), ts) : null, its = beside && askOwn(beside.q, { ont, today, times });
  if (its?.answer && its.kind === beside.id) return its;
  if (tried.length) { const first = tried[0], offers = first.unsure.offers.filter((q) => askOwn(q, { ont, today, times })?.answer); return { ...first, unsure: { ...first.unsure, offers: [...new Set([...offers, ...(first.unsure.hidden ? [] : ownExamples(ont, { today, times, near: first.kind, many: 3 }))])].slice(0, 3) } }; }
  // "loaners" for the loaner saws: never answered, and offered with the name in full
  if (!asking) return null;
  const by = inWords(view, own.filter((id) => !ont.hides?.(id) && !ont.live?.get(id)?.shut && ont.things(id).length), ts, { today, times }); if (by) return by;
  const part = inPart(ont, own, ts); if (!part) return null;
  const { id, at: i, n, q } = part, full = askOwn(q, { ont, today, times }); if (!full?.answer) return null;
  return { kind: id, whole: false, asking, unsure: { say: `I can't place “${ts.slice(i, i + n).join(" ")}” by itself. If you mean your ${low(ont.kinds[id].plural)}, ask it with their name in full.`, offers: [cap(q)] } };
}

/** Questions about their kinds, each tried first and only offered when it is answered with something. */
export function ownExamples(ont, { today, times, near = null, many = 3 } = {}) {
  const own = Object.keys(ont.kinds).filter((id) => ont.kinds[id].own && !ont.hides?.(id) && (!near || id === near) && ont.things(id).length), view = Object.assign(Object.create(ont), { today });
  const tries = own.flatMap((id) => {
    const k = kindOf(view, id), p = low(k.def.plural), c = k.cols.find((x) => x.type === "text" && /\b(?:status|stage|progress)\b/.test(x.h)), left = c ? k.rows.filter((x) => x[c.p] && !k.over(x)) : [];
    const top = [...Map.groupBy(left, (x) => String(x[c.p]).trim())].sort((a, b) => b[1].length - a[1].length || a[0].length - b[0].length)[0]?.[0];
    return [k.cols.some((x) => x.back) && `Which ${p} are not back yet?`, top && top.length <= 30 && `How many ${p} say “${top}”?`, k.cols.some((x) => x.due) && !/\bdue\b/.test(p) && `Which ${p} are late?`, c && `How many ${p} by ${low(c.name)}?`, `How many ${p} do we have?`].map((q, i) => q && { k, q, i }).filter(Boolean);
  }).sort((a, b) => a.i - b.i), out = [];
  for (const { k, q } of tries) {
    if (out.length === many) break;
    const ts = asked(q).split(" "), name = nameAt(ts, k.def.plural);
    try { if (name && read(k, ts, name, { today, times }).total) out.push(q); } catch (e) { if (!(e instanceof No)) throw e; }
  }
  return out;
}
