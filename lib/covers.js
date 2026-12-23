/**
 * What a list or a board shows, in one plain sentence, and what of the owner's own words that sentence does not say
 * (docs/build/BUILD.md, "Nothing opens before their press").
 *
 *   showsOf(own, { map, inputs, every })   "Customers with no order in over 60 days. Beside each: ... . On Today every morning."
 *   softShows(spec)                        the same of whole software (lib/compose.js): what is kept in it, and that it starts empty
 *   notCovered(words, shows)               -> { left: ["but were regulars"], took: [{ said, as }], wide, counts: [{ said, as }], said: [{ t, out }] }
 *        left: every phrase of theirs with a word in it that carries meaning and is not in `shows`, as they typed it, in order
 *        took: what they said another way, and the words of the sentence it was taken to mean. wide: a second condition of theirs is left out
 *        counts: a stretch of time or an amount said another way there ("6 months" as "180 days"), to be said beside it
 *        said: their words one by one, out where one is not in the sentence
 *   cantBe(words, shows, { sure, soft })         -> { phrase, why: "opposite" | "compare" | "count" | "thing" }, or null
 *
 * notCovered is strict on purpose. A word is in the sentence when that same word is, or another form of it (order, orders, ordered). Where one
 * way of saying a thing stands for another ("behind on their bills" for "invoices past their due day") it is told back as `took`, in the
 * sentence's own words (lib/taken.js), and never passed over. Anything else is listed as left out.
 *
 * cantBe is the other way round: it only ever takes something away, and only where the words run against the list: an opposite (still buying, and
 * it shows who stopped), a comparison it does not make (less, more, slower), a count it does not give, or another kind of thing. Words that are
 * merely different are held up with what they were taken to mean and what is left out.
 *
 * Pure.
 */
import { counted } from "./figures_said.js";
import { spelled } from "./own_intents.js";
import { ownSaid, toolOf, whenSaid } from "./own.js";
import { stem } from "./trade_words.js";
import { labelOf } from "./knobs.js";
import { propSaid } from "./tool.js";
import { takenAs } from "./taken.js";

const set = (s) => new Set(s.trim().split(/\s+/));
/** Words that carry nothing by themselves: the small words of a sentence, and those that ask for something to be shown. */
const SMALL = set(`a an the these those it its it's they them their theirs he she his her i i'm i've i'd i'll me my mine we we're we've us our ours you your am is are was were be been being do does did has have had having
  will would can could shall should to of in on at for from as into onto who whom whose who's whos which what what's whats that that's thats if whether so because there there's here let let's lets show tell give list see know want wants need needs please
  anybody anyone any somebody someone everybody everyone everything anything something all ones thing things stuff ok okay oh hey well yeah gonna wanna gotta really actually`);
/** The past of a verb that changes its middle: another form of the same word. */
const FORMS = Object.fromEntries(`bought:buy sold:sell paid:pay spent:spend went:go gone:go goes:go came:come got:get gotten:get took:take taken:take made:make kept:keep put:put rose:rise risen:rise fell:fall fallen:fall lost:lose left:leave gave:give given:give
  sent:send won:win wrote:write written:write ran:run grew:grow grown:grow held:hold said:say told:tell thought:think found:find brought:bring hidden:hide owing:owe dying:die shipped:ship`.trim().split(/\s+/).map((x) => x.split(":")));
const NOTS = /^(?:not|no|none|nobody|nothing|cannot|\w+n't)$/;
const bare = (t) => t.toLowerCase().replace(/[’]/g, "'").replace(/^[^\p{L}\p{N}$]+|[^\p{L}\p{N}%]+$/gu, "");
/** A word with its endings off: "ordering", "ordered" and "orders" are one. */
function root(w) {
  const x = w.replace(/'s$/, "");
  if (NOTS.test(x)) return "not";
  if (FORMS[x]) return root0(FORMS[x]);
  return root0(x);
}
function root0(x) {
  let s = stem(x);
  if (s.length > 5 && /ing$/.test(s)) s = s.slice(0, -3); else if (s.length > 3 && /[^e]ed$/.test(s)) s = s.slice(0, -2);
  if (s !== stem(x) && /([^aeiousl])\1$/.test(s)) s = s.slice(0, -1);
  return s.length > 3 ? s.replace(/e$/, "").replace(/y$/, "i") : s.replace(/^(ow|du|us)e$/, "$1");
}
const wordsIn = (s) => (s.toLowerCase().replace(/[’]/g, "'").match(/[\p{L}\p{N}']+/gu) ?? []).map((w) => w.replace(/^'+|'+$/g, "")).filter(Boolean);

const UNIT = { day: 1, week: 7, month: 30, quarter: 90, year: 365 };
const unitOf = (w) => Object.keys(UNIT).find((u) => w === u || w === `${u}s`);
const MONTHS = /^(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)$/;
const PERIOD = /^(?:day|week|month|quarter|year|spring|summer|fall|autumn|winter|season|morning|night|weekend|(?:mon|tues|wednes|thurs|fri|satur|sun)day)s?$/;

/**
 * Every figure in a sentence with what it is of: { v, kind: "days" | "$" | "%" | "n", side: "over" | "under" | null, of, i, to } (i, to: its words).
 * A stretch of time is in days.
 */
const ONE = Object.fromEntries("one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ").map((w, i) => [w, i + 1]));
const TEN = Object.fromEntries("twenty thirty forty fifty sixty seventy eighty ninety".split(" ").map((w, i) => [w, (i + 2) * 10])), SCALE = { hundred: 100, thousand: 1000, grand: 1000, k: 1000 };
const FRACTION = { half: 50, third: 33, quarter: 25 };
function figuresOf(toks) {
  const out = [];
  for (let i = 0; i < toks.length; i++) {
    const w = toks[i], m = /^(\$?)(\d[\d,]*(?:\.\d+)?)(k?)(%?)(?:st|nd|rd|th)?$/.exec(w);
    let v = null, to = i, money = false, pct = false;
    if (m) { v = Number(m[2].replace(/,/g, "")) * (m[3] ? 1000 : 1); money = m[1] === "$"; pct = m[4] === "%"; while (toks[to + 1] in SCALE) v *= SCALE[toks[++to]]; }
    else if (w === "twice" || w === "both") v = 2; else if (w === "once") v = 1;
    else if (["a", "an", "one"].includes(w) && (unitOf(toks[i + 1] ?? "") || toks[i + 1] === "couple" || toks[i + 1] === "hundred" || toks[i + 1] === "thousand" || toks[i + 1] === "grand")) { v = 1; if (toks[i + 1] === "couple") { v = 2; to = i + 1; if (toks[to + 1] === "of") to++; } while (toks[to + 1] in SCALE) v *= SCALE[toks[++to]]; }
    else if (w === "couple") { v = 2; if (toks[to + 1] === "of") to++; }
    else if (w === "a" && toks[i + 1] in FRACTION && !unitOf(toks[i + 2] ?? "")) { v = FRACTION[toks[i + 1]]; pct = true; to = i + 1; }
    else {
      const parts = w.split("-");
      if (parts.every((p) => p in ONE || p in TEN)) {
        let cur = parts.reduce((n, p) => n + (ONE[p] ?? TEN[p]), 0), total = 0;
        for (let j = i + 1; j < toks.length; j++) {
          const ps = toks[j].split("-");
          if (toks[j] === "hundred") { cur *= 100; to = j; } else if (toks[j] === "thousand" || toks[j] === "grand") { total += cur * 1000; cur = 0; to = j; }
          else if ((toks[j - 1] === "hundred" || toks[j - 1] === "thousand" || (toks[j - 1] in TEN && toks[j] in ONE)) && ps.every((p) => p in ONE || p in TEN)) { cur += ps.reduce((n, p) => n + (ONE[p] ?? TEN[p]), 0); to = j; } else break;
        }
        // "one" by itself is nobody's number unless something is counted by it: "one item", "one order ever"
        if (!(w === "one" && to === i && (/^(?:the|this|that|which|each|every|no)$/.test(toks[i - 1] ?? "") || !toks[i + 1] || SMALL.has(toks[i + 1])))) v = total + cur;
      }
    }
    if (v == null) continue;
    let kind = money ? "$" : pct ? "%" : "n", of = null, unit = null;
    const next = toks[to + 1] ?? "";
    if (unitOf(next)) { kind = "days"; unit = unitOf(next); v = Math.round(v * UNIT[unit]); to++; } else if (/^(?:percent|pct)$/.test(next)) { kind = "%"; to++; } else if (/^(?:dollars?|bucks)$/.test(next)) { kind = "$"; to++; }
    else if (kind === "n" && next && !SMALL.has(next)) of = next;
    const a = toks[i - 1] ?? "", b = toks[i - 2] ?? "", c = toks[i - 3] ?? "", than = /^(?:than|then|by)$/.test(a) ? b : a, word = than === "than" ? c : than;
    const side = /^(?:over|above|past|more|longer|greater|exceeding)$/.test(word) || (a === "least" && b === "at") ? "over" : /^(?:under|below|less|fewer|within|inside|shorter)$/.test(word) || (a === "most" && b === "at") ? "under" : null;
    out.push({ v, kind, side, of, i, to, unit, said: money || pct ? kind === "%" && FRACTION[toks[i + 1]] === v : false });
    i = to;
  }
  return out;
}

/** Their words one by one, each as typed and as it is read. */
function tokensOf(words) {
  const raw = String(words ?? "").replace(/[’]/g, "'").trim().split(/\s+/).filter(Boolean), put = spelled(raw.join(" ")).split(/\s+/), as = put.length === raw.length ? put : raw;
  // "aint" and "dont" are typed as often as not
  return raw.map((typed, i) => ({ typed, w: bare(as[i]).replace(/^(ai|do|does|did|have|has|had|is|are|was|were|wo|ca|could|should|would)nt$/, "$1n't") }));
}

/** Where a new part of a sentence starts. A part with one word in it that is not covered is shown whole, so what is left out reads as they said it. */
const STARTS = set("and but or nor with without except excluding unless versus vs against than compared by for since before after until during who whos who's that which whose whether where when if because plus minus");
const partsOf = (toks) => {
  const out = [];
  let open = true;
  toks.forEach((t, i) => {
    const prev = toks[i - 1], next = toks[i + 1]?.w ?? "", time = PERIOD.test(next) || MONTHS.test(next) || /^\d/.test(next) || next in ONE;
    const starts = !prev || open || (STARTS.has(t.w) && !(/^(?:than|then)$/.test(t.w) && /^(?:more|less|fewer|longer|greater)$/.test(prev.w)) && !(STARTS.has(prev.w) && i && out.at(-1).length === 1)) || (/^(?:in|on|at|from|over|under)$/.test(t.w) && !(t.w === "in" && prev.w === "come") && !/^(?:more|by)$/.test(prev.w)) || (/^(?:this|last|next|every|each|per)$/.test(t.w) && time && !/^(?:the|in|on|for|by|since|than|over|from)$/.test(prev.w))
      || (/^(?:more|less|fewer|longer|greater)$/.test(t.w) && /^(?:than|then)$/.test(next) && prev.w !== "by") || (t.w === "then" && /^(?:more|less|fewer|longer|slower|faster|smaller|bigger)\b/.test(toks.slice(0, i).map((x) => x.w).filter((w) => /^(?:more|less|fewer|longer|slower|faster|smaller|bigger)$/.test(w)).at(-1) ?? ""));
    if (starts) out.push([]);
    out.at(-1).push(i);
    open = /[.?!;:,]$/.test(t.typed);
  });
  return out;
};

export function notCovered(words, shows) {
  const toks = tokensOf(words), ws = toks.map((t) => t.w), text = wordsIn(shows), has = new Set(text.map(root)), flat = ` ${text.join(" ")} `;
  const mine = figuresOf(ws), theirs = figuresOf(shows.toLowerCase().split(/\s+/).map(bare).filter(Boolean)), missing = new Set(), done = new Set(), counts = [];
  const lit = (...xs) => flat.includes(` ${xs.join(" ")} `);
  // a size as it is written in an item's name: "4-1/2", "1/8"
  toks.forEach(({ w }, i) => { if (/^\d[\d-]*\/\d+$/.test(w) && shows.toLowerCase().split(/[\s,()]+/).includes(w)) done.add(i); });
  for (const f of mine) {
    if (done.has(f.i)) continue;
    const span = Array.from({ length: f.to - f.i + 1 }, (_, k) => f.i + k), same = theirs.find((x) => x.v === f.v && (x.kind === f.kind || (f.kind === "n" && !f.of && f.side && x.kind === "$")) && (f.side ? x.side === f.side : f.kind === "days" || !x.side) && (f.kind !== "n" || !f.of || !x.of || root(f.of) === root(x.of) || text.map(root).includes(root(f.of))));
    span.forEach((i) => done.add(i));
    if (!same) { span.forEach((i) => missing.add(i)); continue; }
    // the same figure said another way is said beside it, so nothing is turned into something else unseen
    const from = f.side ? Math.max(0, f.i - (/^(?:than|then|by|least|most)$/.test(ws[f.i - 1] ?? "") ? 2 : 1)) : f.i;
    for (let i = from; i < f.i; i++) done.add(i);
    if (f.kind === "days" ? f.unit !== same.unit : f.said && !lit(...ws.slice(f.i, f.to + 1).flatMap(wordsIn))) counts.push({ said: toks.slice(from, f.to + 1).map((t) => t.typed).join(" ").replace(/[.,;:?!]+$/, ""), as: figureSaid(same) });
    // "or more", "or less", after it
    if (ws[f.to + 1] === "or" && /^(?:more|less|better|longer|over)$/.test(ws[f.to + 2] ?? "") && !lit("or", ws[f.to + 2])) { missing.add(f.to + 1); missing.add(f.to + 2); }
  }
  toks.forEach(({ w }, i) => {
    if (done.has(i) || !w) return;
    const next = ws[i + 1] ?? "", prev = ws[i - 1] ?? "";
    // the calendar: "last month" is only ever last month
    if (/^(?:this|last|next|past|previous|every|each|per)$/.test(w)) {
      if (PERIOD.test(next) || MONTHS.test(next)) { if (!lit(w, next)) { missing.add(i); missing.add(i + 1); } done.add(i + 1); return; }
      if (/^(?:last|past|next|previous)$/.test(w)) { if (mine.some((f) => f.i === i + 1) ? w === "next" && !has.has("next") : !lit(w)) missing.add(i); return; }
      if (w === "per" && !has.has("per")) missing.add(i);
      return;
    }
    if (w === "may" && !/^M/.test(toks[i].typed) && !/^(?:in|since|from|of|until|before|after|than)$/.test(prev)) return;
    if (w === "used" && next === "to") { if (!lit("used", "to")) missing.add(i); return; }
    if (/^(?:when|why|where|how)$/.test(w)) { if (w === "how" || w === "why" || i === 0) { if (!has.has(root(w))) missing.add(i); } return; }
    if (w === "one") { if (!/^(?:the|this|that|which|each|every|no)$/.test(prev) && !lit("one")) missing.add(i); return; }
    if (SMALL.has(w) || (w === "off" && next === "us") || (w === "by" && (/^(?:more|less|over|at)$/.test(next) || mine.some((f) => f.i === i + 1)))) return;
    if (has.has(root(w)) || (w.includes("-") && w.split("-").every((x) => !x || has.has(root(x))))) return;
    missing.add(i);
  });
  // said another way: told back in the sentence's own words, where any word of it is not there as it stands
  const took = [], runs = takenAs(ws, shows);
  for (const t of runs) {
    // "got billed twice" is said back whole
    const from = !t.noun && missing.has(t.from - 1) && /^(?:get|gets|got|getting)$/.test(ws[t.from - 1]) ? t.from - 1 : t.from, run = Array.from({ length: t.to - from + 1 }, (_, i) => from + i);
    if (!run.some((i) => missing.has(i))) continue;
    run.forEach((i) => missing.delete(i));
    const said = clean(run.map((i) => toks[i].typed).join(" "));
    if (!took.some((x) => x.said.toLowerCase() === said.toLowerCase())) took.push({ said, as: t.as, at: from });
  }
  for (const c of clausesOf(toks, shows)) if (/^(?:and|but)$/.test(ws[c.at[0]]) && c.at.slice(1).every((i) => !missing.has(i)) && runs.some((t) => c.at.includes(t.from))) {
    // a clause taken whole is told back whole, with the word that joins it
    const x = took.find((t) => t.at === c.at[1]);
    if (x && missing.has(c.at[0])) x.said = `${ws[c.at[0]]} ${x.said}`;
    if (took.length) missing.delete(c.at[0]);
  }
  for (const t of took) delete t.at;
  // whole parts, those beside each other as one; a second ask after "and" or "but" stands on its own
  const out = [];
  for (const p of partsOf(toks)) {
    if (!p.some((i) => missing.has(i))) continue;
    const last = out.at(-1);
    if (last && last.at(-1) === p[0] - 1 && !/[.?!;:,]$/.test(toks[p[0] - 1].typed) && !(toks.length - p[0] > 3 && /^(?:and|but|or)$/.test(ws[p[0]]))) last.push(...p); else out.push([...p]);
  }
  // what was taken for the list's own words is not left out as well, where a part starts or ends with it
  const given = new Set(runs.filter((t) => !t.noun).flatMap((t) => Array.from({ length: t.to - t.from + 1 }, (_, i) => t.from + i)).filter((i) => !missing.has(i)));
  for (const p of out) { while (given.has(p[0])) p.shift(); while (given.has(p.at(-1))) p.pop(); }
  // a second condition left out makes the list wider than they asked; a remark beside it ("and it scares me") does not
  const asks = clausesOf(toks, shows).filter((c) => !c.aside).flatMap((c) => c.at);
  const wide = out.some((p) => p.some((i) => missing.has(i) && asks.includes(i)) && (NARROWS.test(ws[p[0]]) || clausesOf(toks, shows).some((c) => !c.met && !c.aside && p.some((i) => c.at.includes(i)))));
  return { said: toks.map((t, i) => ({ t: t.typed, ...(missing.has(i) ? { out: true } : {}) })), left: out.map((p) => clean(p.map((i) => toks[i].typed).join(" "))), took, wide, counts };
}
const clean = (s) => s.replace(/^["'(“]+|[.,;:?!"')”]+$/g, "");
const NARROWS = /^(?:and|but|by|with|without|except|only|who|that|in|over|under|not|just|for|since|at)$/;
/** Their sentence in clauses, each with whether the list meets it at all (a word of it is in the rule, or was taken for it), and whether it is only said beside the ask. */
// ("and nobody chases them" is about the ones on the list, so it is a condition and no remark)
const ASIDE = /^(?!(?:(?:and|but|so|yet) )*(?:nobody|no one)\b.* them$)(?:(?:and|but|because|cause|so|yet|just) )*(?:i|i'm|i've|i'd|we|we're|it|it's|that's|thats|nobody|nobody's|no one|my|he|she|they gotta|by the time|by pure|until|um|couldn't|couldnt|god|lol|somebody else|since|until|til|(?:which )?(?:before|after|while) (?:i|we))\b/;
/** What stands before an ask and is no part of it. */
const LEADS = /^(?:(?:and|but|also|so|because) )*(?:(?:nobody|no one)(?: here)? (?:notices|knows|tells me|says|catches it|sees)(?: it)? (?:when|if)|(?:i |we )?(?:have )?no (?:clue|idea)(?: on)? (?=what|who|which|if|how)|couldn't tell you (?=what|who|which)|(?:i|we) (?:don't|do not|never|can't|cannot|couldn't|just|also|really|swear|think|find|got|get|have)* ?(?:need to|want to|want|need|know|see|tell|wish|out|like to)*(?: know| see| have| tell you)?(?: a list of| if| when)?) (?=(?:which|who|what|how|where|when|customers?|accounts?|items?)\b)/;
const timely = (w) => PERIOD.test(w) || MONTHS.test(w) || /^(?:\d.*|a|an|last|this|the|then|we)$/.test(w) || w in ONE;
/** Words every list of customers or items has: naming one of them is not yet asking for this list. */
const ANY_LIST = new Set("customer account client buyer item product part sku order".split(" ").map((w) => root(w)));
function clausesOf(toks, whole) {
  const rule = whole.split(" Beside each:")[0], has = new Set(wordsIn(rule).map(root)), ws = toks.map((t) => t.w), took = takenAs(ws, whole).filter((t) => !t.noun), out = [];
  toks.forEach((t, i) => { if (!i || /[.?!;:,]$/.test(toks[i - 1].typed) || (/^(?:and|but|because|cause|except|plus)$/.test(t.w) && toks.length - i > 1) || (t.w === "so" && /^(?:i|we|they|he|she|nobody)$/.test(ws[i + 1] ?? "")) || (/^(?:since|until|til)$/.test(t.w) && !timely(ws[i + 1] ?? "") && toks.length - i > 2) || (/^(?:before|after|while)$/.test(t.w) && /^(?:i|we)$/.test(ws[i + 1] ?? ""))) out.push([]); out.at(-1).push(i); });
  const all = out.map((at) => {
    const say = at.map((i) => ws[i]).join(" "), asked = LEADS.test(say);
    // "no order" is as plain as it gets, though neither word alone says which list
    const plain = at.some((i) => NOTS.test(ws[i]) && ws[i + 1] && has.has(root(ws[i + 1])) && whole.toLowerCase().includes(` ${ws[i]} ${ws[i + 1]}`));
    return { at, say, met: plain || took.some((t) => at.includes(t.from)) || at.some((i) => ws[i] && !SMALL.has(ws[i]) && !/^\d/.test(ws[i]) && !PERIOD.test(ws[i]) && !ANY_LIST.has(root(ws[i])) && !STARTS.has(ws[i]) && !NOTS.test(ws[i]) && has.has(root(ws[i]))), aside: !asked && ASIDE.test(say) };
  });
  // with nothing else to go by, what looks like a remark is the ask
  return all.some((c) => c.met || !c.aside) ? all.map((c) => ({ ...c, aside: c.aside && !c.met })) : all.map((c) => ({ ...c, aside: false }));
}
const figureSaid = ({ v, kind, side }) => `${side ? (side === "over" ? "more than " : "less than ") : ""}${kind === "$" ? `$${v.toLocaleString("en-US")}` : kind === "%" ? `${v}%` : kind === "days" ? `${v} ${v === 1 ? "day" : "days"}` : v.toLocaleString("en-US")}`;

// ── what makes a list no answer at all ──
const DOWN = /\b(?:less|fewer|lower|smaller|slower|shorter|worse|shrink\w*|drop\w*|fell|(?<!this |last |the |in |next |every |by )fall(?:s|ing|en)?|declin\w*|down|cut(?:s|ting)? (?:back|down)|slow(?:s|ed|ing)? (?:down|up|off)|slipp?\w*|half(?! an? (?:day|week|month|year|dozen|hour))|below|haven't moved|not moved|hasn't kept up)\b/;
const UP = /\b(?:more|higher|bigger|larger|faster|longer|better|above|ris(?:e|es|en|ing)|rose|rais\w*|increas\w*|grow\w*|grew|doubl\w*|tripl\w*|jump\w*|climb\w*|bump\w*|hik\w*|(?:went|go|going|goes|gone|are|is|was|were|been|or|ticking) up)\b/;
const CHANGED = /\b(?:than|versus|vs|compared|used to|different|changed?|beside|before|usual|usually)\b/;
const NEVER = /\b(?:not|no|none|never|nobody|nothing|without|cannot|\w+n't)\b/;
const STOPS = /\b(?:stop\w*|quit\w*|quiet\w*|lapsed?|silent|lost|gone|disappear\w*|vanish\w*|left us|drift\w*|dead|dust|idle|sitting|sits|used to|usually|late|overdue|slow\w*|missing|miss|lately|a while|heard from)\b/;
/** What a list says when it is about something that is not there: who has not bought, what has not sold, what never came. */
const ABSENT = /\b(?:no order|none of it|never bought|not sold|quiet|silent|hasn't come|not bought|no [\w -]+ on any|past their own usual|past their usual)\b/;
const OPEN = /\b(?:open invoices?|still open|past due|past their due|owed|unpaid)\b/;
const AHEAD = /\b(?:next|upcoming|coming|tomorrow|about to|going to|gonna|will|before (?:the next|mon|tue|wed|thu|fri|sat|sun))\b/, TO_COME = /\b(?:next|about to|in the next|will)\b/;
/** Things of one kind on their map, by the words for that kind (lib/ontology.js): a list of one is no answer about another. */
const KINDS = [["customer", "account", "client", "buyer"], ["supplier", "vendor"], ["item", "product", "part", "sku", "material"], ["invoice"], ["order"], ["job"], ["machine"], ["rep", "salesman", "salesperson", "driver"], ["bill"], ["quote"], ["batch", "lot"]];
const GENERAL = set("customer account order buy item product invoice supplier sell day week month year time price cost pay owe money ship go");
/** Figures held to a line are not a change: "less than 30 days" is no drop. */
const noLines = (s) => ` ${s} `.replace(/\b(?:(?:more|less|fewer|longer|greater) (?:than|then)|over|under|above|below|at (?:least|most)|by more than)(?: by)? (?:\$ ?)?(?:a |an )?(?:\d[\d,.]*k?%?|(?:a|one|couple of|few) (?:days?|weeks?|months?|years?)|(?:one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|sixty|ninety|once|twice)\b)/g, " ").replace(/\b\d+(?:%| (?:days?|weeks?|months?|years?)) or (?:more|less|longer|better)\b/g, " ");
const HALVES = /[.?!;,]|\b(?:and|but|or|yet|except|who|that|which)\b/;

/** What they call their own customers: "steel shops", "trailer guys". For this check alone: what they said is still listed as left out. */
const THEIRS = /\b(?!(?:which|the|my|any|all|big|biggest|new|best|worst)\b)[a-z]+ (?:shops?|guys|companies|contractors|fabricators|stores|dealers)\b/g;

/** Said to have stopped: never the same as buying less, and never the same as still buying. */
const HALTED = /\b(?:stopp?(?:ed|ing|s)?|quit\w*|no longer|any ?more|gone (?:quiet|silent|cold)|went (?:quiet|silent|cold))\b/;

const WELL = /\b(?:on time|early|promptly|right away|quick(?:ly)?|fast(?:est)?|soonest|always pays?)\b/, STEADY = /\b(?:still (?:buy|order|com|call|active|around|here|with us)\w*|like clockwork|steady|steadily|loyal|every time)\b/;

export function cantBe(words, whole, { sure = 1, soft = false, goods = null } = {}) {
  const shows = whole.split(" Beside each:")[0], toks = tokensOf(words), ws = toks.map((t) => t.w), full = notCovered(words, whole), { left } = full;
  const text = shows.toLowerCase().replace(/[’]/g, "'"), it = noLines(text.replace(/[^\p{L}\p{N}$%'.,-]+/gu, " ")), has = new Set(wordsIn(text).map(root));
  const took = takenAs(ws, whole), clauses = clausesOf(toks, whole), met = clauses.some((c) => c.met), taken = took.filter((t) => !t.noun);
  const tidy = (s) => s.replace(THEIRS, "customers").replace(/\b(?:bigger|larger|smaller|better) (?=(?:customer|account|client|buyer)s?\b)/g, "").replace(/\bthen (?=(?:they|he|she|we|i|last|usual|before|everybody|everyone|any)\b)/g, "than ");
  // their words are the list's own sentence, near enough word for word: nothing in it can run against it
  const own = [...new Set(wordsIn(shows.split(/\. | Beside each:/)[0]).map(root))], asked = new Set(ws.flatMap(wordsIn).map(root));
  if (!left.length && !full.took.length && own.filter((w) => asked.has(w)).length >= own.length * 0.7) return null;
  // what is left of the ask once what was taken for the list's own words is out of it, less the remarks beside it
  const over = (cs) => tidy(cs.flatMap((c) => c.at).filter((i) => !taken.some((t) => i >= t.from && i <= t.to)).map((i) => ws[i]).join(" "));
  // a sentence of its own beside the one the list answers is another thing said: it is left out, and rules nothing out
  const line = (c) => toks.slice(0, c.at[0]).filter((t) => /[.?!]$/.test(t.typed)).length, on = new Set(clauses.filter((c) => c.met).map(line));
  const mine = clauses.filter((c) => !c.aside && (!on.size || on.has(line(c)))), core = met ? mine.filter((c) => c.met) : mine, say = over(mine), main = noLines(over(core));
  // "is each one up or down?" picks no side: a column that says how far up or down each is answers it whole
  const ask = noLines(/\bup or down\b/.test(whole) ? say.replace(/\b(?:up or down|down or up)\b/g, " ") : say);
  const no = (why, re) => ({ why, phrase: left.find((p) => re.test(` ${p.toLowerCase()} `)) ?? clean(words) });
  // the thing they asked to have counted, or the stretch to count it by. How many of what is listed is how long the list is
  const many = /\bhow (many|much|long|often|far|old)(?:(?: of)?(?: (?:my|our|the))? (\w+))?/.exec(tidy(ws.join(" "))), listed = wordsIn(text).slice(0, 4).map(root);
  if (many && !(many[2] && (listed.includes(root(many[2])) || new RegExp(`\\bhow many ${stem(many[2])}`).test(whole.toLowerCase()) || (many[1] === "many" && took.some((t) => t.noun && ws[t.from] === many[2])))) && !(many[1] === "much" && left.every((p) => !/how much/i.test(p) || p.split(" ").every((w) => /^(?:how|much|did|do|we|i|does|have)$/i.test(w) || has.has(root(bare(w))))))) return no("count", /how (?:many|much|long|often|far|old)/);
  const each = /\b(?:by|per|each|every|a) (month|week|quarter|year|day)\b/.exec(say.replace(/\b(?:in|over|for|within|than|like over|like) (?:over )?a (?:month|week|quarter|year|day)\b|\ba (?:month|week|quarter|year|day) ago\b|\b(?:\d\w*|half|once) a (?:month|week|quarter|year|day)\b/g, " "));
  if (each && !(/^(?:each|every)/.test(each[0]) && /day/.test(each[1])) && !new RegExp(`\\b(?:by|per|each|every|a) ${each[1]}\\b`).test(text)) return no("count", new RegExp(`\\b(?:by|per|each|every|a) ${each[1]}\\b`));
  // so many of something: "more than 3 open invoices", "twice"
  const some = soft ? null : figuresOf(ws).find((f) => f.kind === "n" && mine.some((c) => c.at.includes(f.i)) && !taken.some((t) => f.i >= t.from && f.i <= t.to) && (f.side && f.of || /^(?:once|twice)$/.test(ws[f.i])) && notCovered(toks.slice(Math.max(0, f.i - (f.side ? 2 : 0)), f.to + 2).map((t) => t.typed).join(" "), shows).left.length);
  if (some) return no("count", new RegExp(`(?:^|\\W)${toks[some.i].typed.toLowerCase().replace(/[^\w]/g, ".")}`));
  // a comparison it does not make, or makes the other way
  const down = DOWN.test(ask), up = !down && UP.test(ask), dn2 = DOWN.test(it), up2 = UP.test(it), told = taken.length > 0;
  // (one with none of it left on the list has stopped, which is not buying less of it)
  if (down && !dn2) return no(ABSENT.test(it) || up2 ? "opposite" : "compare", DOWN);
  if (up && !up2) return no(ABSENT.test(it) || dn2 ? "opposite" : "compare", UP);
  // "more on Fridays than Mondays": a "than" of theirs that nothing was taken for is a comparison of its own
  if (/\bthan\b/.test(ask)) return no("compare", /\bthan\b|\bthen\b/);
  if (!down && !up && !told && CHANGED.test(ask.replace(/\bused to\b(?!.*\bthan\b)/, " ").replace(/\bbefore\b/, " ")) && !CHANGED.test(it) && !dn2 && !up2) return no("compare", CHANGED);
  if (!soft) {
    const nots = NEVER.test(main), stops = STOPS.test(main), absent = ABSENT.test(it), open = OPEN.test(it);
    const all = ws.join(" "), halts = HALTED.test(all) || NEVER.test(all);
    // less is not stopped, and still is neither
    if (HALTED.test(main) && !absent && !/\bstopped\b/.test(it)) return no("opposite", HALTED);
    // paying well is not paying late, and buying as ever is not buying less
    if (/\b(?:pay|past due|past their due)\b/.test(it) && !/\bnot on time\b/.test(ask) && !nots && WELL.test(ask)) return no("opposite", WELL);
    if ((dn2 || absent) && !nots && !halts && STEADY.test(ask)) return no("opposite", STEADY);
    if (nots && !told && !absent && !dn2 && !open && !NEVER.test(it)) return no("opposite", NEVER);
    // "but not this month" is still about the thing they bought; "but never bought tips" is about another
    const same = all.split(HALVES).some((h) => NEVER.test(` ${h} `) && !wordsIn(h).some((w) => !SMALL.has(w) && !NOTS.test(w) && !PERIOD.test(w) && !MONTHS.test(w) && !/^(?:\d.*|this|last|past|since|yet)$/.test(w)));
    if (absent && !told && !nots && !stops && !same && !down && /\b(?:buy|buys|buying|bought|order|orders|ordered|ordering|get|gets|sell|sells|sold|selling|take|takes)\b/.test(ask)) return no("opposite", /./);
    // what they say has not happened has to be what the list says has not happened, and what still does must not be
    const say1 = over(core), halves = say1.split(HALVES).map((h) => ` ${h.trim()} `).filter((h) => h.trim()), against = tidy(ws.join(" ")).split(HALVES).map((h) => ` ${h.trim()} `).filter((h) => NEVER.test(h) || STOPS.test(h));
    const said = (h) => wordsIn(h).filter((w) => !SMALL.has(w) && !NOTS.test(w) && !/^\d/.test(w) && !PERIOD.test(w) && !/^(?:never|ever|every|yet|still|without|since|than|this|last|past|over|more|been|when|while)$/.test(w) && !MONTHS.test(w));
    for (const h of nots && !told ? halves.filter((x) => NEVER.test(x)) : []) {
      const after = h.slice(h.search(NEVER)).split(/ (?:in|since|for|on|from|by|with|lately|while|than|before|after|until) /)[0], gone = said(after).filter((w) => !has.has(root(w.replace(/^re-?(?=order)/, ""))));
      if (gone.length && !(open && /\b(?:pay|paid)\b/.test(after))) return no("opposite", new RegExp(`\\b${gone[0].replace(/[^\w]/g, ".")}\\b`));
    }
    const other = against.some((h) => said(h).some((w) => !GENERAL.has(root(w)) && !/^(?:buy\w*|bought|order\w*|stop\w*|quit\w*|quiet|gone|late|slow\w*|used|usually|now)$/.test(w)));
    if (other && /none of it|never bought/.test(it)) for (const h of tidy(ws.join(" ")).split(HALVES)) if (!NEVER.test(h) && !STOPS.test(h) && said(h).some((w) => !GENERAL.has(root(w)) && !/^(?:buy\w*|bought|order\w*)$/.test(w) && has.has(root(w)))) return { why: "opposite", phrase: h.trim() };
    // a list of one kind of thing is no answer about another
    const kindOf = (w) => KINDS.findIndex((k) => k.some((x) => root(x) === root(w))), first = wordsIn(main).map(kindOf).find((k) => k >= 0);
    if (first > 0 && !told && !wordsIn(text).some((w) => kindOf(w) === first)) return no("thing", new RegExp(`\\b(?:${KINDS[first].join("|")})s?\\b`));
    if (AHEAD.test(main) && !TO_COME.test(it)) return no("opposite", AHEAD);
    // what it is ranked by
    const rank = !told && /\b(?:top|most|least|biggest|smallest|best|worst|highest|lowest)\b/.test(main) && (/\bby (?:the )?([a-z]+)\b/.exec(main)?.[1] ?? (down || up ? null : /\b([a-z]+)(?: (?:me|us|on|for))* the (?:most|least)\b/.exec(main)?.[1]));
    if (rank && !SMALL.has(rank) && !PERIOD.test(rank) && !has.has(root(rank)) && !DOWN.test(rank) && !UP.test(rank)) return no("compare", new RegExp(`\\b${rank}\\b`));
  }
  // one item's buying is not all of a customer's
  if (!soft && goods && /^customers\b/i.test(shows) && !wordsIn(text).some((w) => goods.has(root(w)))) { const nouns = new Set(took.filter((t) => t.noun).map((t) => ws[t.from])), named = wordsIn(over(core)).find((w) => !nouns.has(w) && goods.has(root(w))); if (named) return no("thing", new RegExp(`\\b${named}\\b`)); }
  // software is held to the sentence that asks for it: how they get by today is often said in another, and is listed as left out
  if (soft && sure < 0.6) {
    const far = (s) => { const own = [...new Set(wordsIn(s).filter((w) => !SMALL.has(w) && !/^\d/.test(w)).map(root))]; return own.length > 0 && own.filter((w) => has.has(w)).length * 2 < own.length; };
    const parts = words.split(/[.?!;]+(?:\s|$)/).filter((s) => wordsIn(s).length > 2);
    if ((parts.length ? parts : [words]).every(far)) return no("thing", /./);
  }
  return null;
}
/** Whether the list meets their words anywhere at all: where it doesn't, it is a guess, and is only ever offered as one. */
export const meets = (words, shows) => clausesOf(tokensOf(words), shows).some((c) => c.met);

// ── the sentence ──
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const and = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0] ?? "");
/** What a list does, as a sentence with no day before it: "customers with invoices past their due day, the most owed first". */
export const doesSaid = (own, map) => ownSaid(own, map).replace(/^[^:]{3,40}: /, "").replace(/\.$/, "");
/** What stands beside each name where the list's own figures are not columns. A count over every invoice they sent says so. */
const BESIDE = { days_since_order: "their last order and what they spent in the last year", days_past_usual: "their usual gap and their last order", spend_change_pct: "their last 4 weeks and their usual 4 weeks, in dollars", days_since_item: "the last day they bought it, and how many orders of it are in all your invoices, however old",
  item_fit_pct: "which of the items its buyers buy they buy too", days_to_pay: "their usual days to pay and what they owe now" };
/** Columns that count everything they sent, whatever stretch the list itself is of. */
const ALL_TIME = { orders: "orders in all your invoices", spend_usd: "what they have spent in all your invoices", sales_usd: "what it has sold in all your invoices", accounts: "customers in all your invoices", times_bought: "how many orders of it are in all your invoices", days_left: "days left", change_pct: "how far up or down that is" };
const columnSaid = (p, id = null) => ALL_TIME[p] ?? (/^orders_with_/.test(p) ? `how many ${propSaid(p)}` : labelOf(p, id).replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()).replace(/%/g, "percent"));
/** The words of what they sell, for telling an item from any other word: { root } of each, less the ones any sentence has. */
export const goodsOf = (rows = []) => new Set([...new Set(rows.map((r) => String(r.what ?? "").split(",")[0]))].flatMap(wordsIn).filter((w) => w.length > 3 && !/\d/.test(w)).map(root).filter((w) => !GENERAL.has(w)));

export function showsOf(own, { map, inputs = null } = {}) {
  const tool = own.recipe || own.tool ? toolOf(own, inputs) : null, b = tool?.blocks?.find((x) => ["table", "pivot"].includes(x.block)), names = set("account customer item supplier order quote job");
  const rule = doesSaid(own, map).replace(/\baccounts\b/g, "customers").replace(/\baccount\b/g, "customer").replace(/^your /, "");
  const grid = b?.block === "pivot" && own.tool ? `, ${and(b.measures.map((m) => (m.op === "count" ? "how many" : m.op === "sum" ? `what they come to` : propSaid(m.property))))}, by ${and(b.rows.map((r) => r.bucket ?? columnSaid(r.property ?? r).replace(/^customers? .*/, "customer")))}` : "";
  const first = own.tool && b?.block === "table" && b.sort?.[0] && !own.order ? `, the ${b.sort[0].dir === "asc" ? "least" : "most"} ${b.sort[0].by === "made_usd" ? "money made" : /_usd$/.test(b.sort[0].by) ? "money" : propSaid(b.sort[0].by)} first` : "";
  const beside = own.measure ? BESIDE[own.measure] : b?.block === "table" ? and((b.show ?? []).filter((p, i) => i || !names.has(p)).map((p) => columnSaid(p, own.recipe))) : "";
  return `${cap(rule)}${grid}${first}.${beside ? ` Beside each: ${beside}.` : ""} ${own.every === 0 ? "Only when you open it." : `On Today ${whenSaid(own.every).toLowerCase().replace(/\b(mon|tues|wednes|thurs|fri|satur|sun)day/, cap)}.`}`;
}

/** Whole software: what one of its things is, what is kept on each, how it is looked at, and that nothing is in it yet. */
export function softShows(spec) {
  const main = spec.kinds.find((k) => k.id === spec.of) ?? spec.kinds[0], props = Object.entries(main.def.properties ?? {}).filter(([id]) => id !== main.def.key).map(([id, p]) => `${propSaid(id === "state" ? "how far along it is" : id)}${p.choices?.length ? ` (${p.choices.join(", ")})` : ""}`);
  const others = spec.kinds.filter((k) => k !== main).map((k) => (k.def.plural ?? k.def.name).toLowerCase()), marks = (spec.needs ?? []).map((n) => n.name.toLowerCase());
  return `${cap(spec.many)} you ${main.new === false ? "keep" : "type in yourself"}, one by one, each with its ${and(props)}${others.length ? `, beside your ${and(others)}` : ""}. You look at them as ${and(spec.screens.map((s) => (/^All /.test(s.name) ? "a list" : `a ${s.name.toLowerCase()} screen`)))}.${marks.length ? ` It marks the ones that are: ${and(marks)}.` : ""} It starts empty: nothing in it comes from your files.`;
}

/** The first of the lists their words picked that these rules let stand, or the phrase that ruled the nearest one out: what the
 *  owner's own AI is told (lib/mcp/lists.js), so the same words get the same answer there as in the app. */
export function firstThatFits(words, ps, { inputs, map }) {
  const goods = goodsOf(inputs.rows);
  let stop = null;
  for (const p of ps) {
    const c = checkOf(words, { own: p.own, map, inputs, sure: p.guess ? 0 : 1, part: p.part ?? null, goods });
    if (!c.stop && !(c.far && p.guess)) return { p: c.far ? { ...p, guess: true } : p, left: c.left, took: c.took, stop: null };
    stop ??= c.stop;
  }
  return { p: null, left: [], took: [], stop };
}

/** All of it for one list or board: { shows, said, left, took, wide, counts, stop, why, far }. far: none of their words is in it or was taken for it. trusted: words we wrote ourselves, for a list we tested them on. */
export function checkOf(words, { own = null, spec = null, map, inputs = null, sure = 1, trusted = false, part = null, goods = null }) {
  const shows = own ? showsOf(own, { map, inputs }) : softShows(spec);
  if (trusted) return { shows, said: String(words).split(/\s+/).map((t) => ({ t })), left: [], took: [], wide: false, counts: [], stop: null, why: null, far: false };
  // held to its own half of what they said, unless the rest of it asks for something to be counted: "…, with how many boxes" is about the first half
  const rest = part ? words.replace(part, " ") : "";
  const no = cantBe(part && !/\bhow (?:many|much|long|often|far|old)\b/i.test(rest) ? part : words, shows, { sure, soft: !own, goods }), c = notCovered(words, shows);
  return { shows, ...c, wide: Boolean(own) && c.wide, stop: no?.phrase ?? null, why: no?.why ?? null, far: Boolean(own) && c.left.length > 0 && !meets(part ?? words, shows) };
}
