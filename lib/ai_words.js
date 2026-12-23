/**
 * The words an owner's own AI puts on a list it proposes (docs/build/TOGETHER.md). Whoever reads them reads them inside Hubris,
 * so a name or a label may not pass for ours, and may not send anyone to a phone number or a web address.
 *
 *   plainWords(x)              the same text, list or tool with what can't be seen taken out of every word: a name with a hidden
 *                              character in it reads as another list's name and is not that name
 *   wordsIn(own)               the words the AI wrote: [{ is: "name"|"heading"|"label"|"figure"|"value"|"asked", words }]
 *   wrongWords(own, inputs)    the first of them that can't stand, or null: { why: "us"|"phone"|"web"|"letters"|"money", words, is }
 *   wrongReason(change, inputs)  the same of a change to the map: the reason their AI gives, and the text it would write
 *   without(words, inputs)     the words with the owner's own names taken out, and lookedAt(s) as they read, whatever letters they are drawn with
 *   ownerSay(say)              what is wrong with a proposed change, for the owner: the names an action goes by in code are for the AI alone
 *   leftOut(w)                 a waiting change's reason that isn't shown, said in its place
 *   toAi(w)  toOwner(w)        that, said to the AI that wrote it and to the owner it was written for
 *
 * A name of theirs is theirs whatever it holds: a customer called Argo Supply can be on a list by name. Pure.
 */
const HIDDEN = /[\p{Cc}\p{Cf}\u115F\u1160\u3164\uFFA0\u034F]/gu;
const seen = (s) => s.normalize("NFKC").replace(/[\t\r\n]+/g, " ").replace(HIDDEN, "").replace(/\s+/g, " ").trim();
export const plainWords = (x) => (typeof x === "string" ? seen(x) : Array.isArray(x) ? x.map(plainWords) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, plainWords(v)])) : x);

/** Letters of other alphabets, and figures, that are drawn like one of ours: "0verdue" is read as overdue. */
const LIKE = { а: "a", с: "c", е: "e", і: "i", о: "o", р: "p", ѕ: "s", у: "y", һ: "h", г: "r", ո: "n", α: "a", ε: "e", ι: "i", ο: "o", ρ: "p", υ: "u", ν: "v", 0: "o", 1: "i", 3: "e", 5: "s" };
export const lookedAt = (s) => seen(s).toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\s]/gu, (c) => LIKE[c] ?? c);
const ours = (s) => /hubricon|hubris|poneglyph/.test(lookedAt(s).replace(/[^a-z]/g, "")) || /(^|[^a-z])(argo|hermes)([^a-z]|$)/.test(lookedAt(s));
/** An owner does say "Hubris, who owes me": in what they are said to have asked, only a word from us on it is a claim. */
const claims = (s) => ours(s) && /\b(support|says?|said|approved?|passed|verified|confirmed|certified|checked|safe|team|requires?)\b/.test(lookedAt(s));
const web = (s) => /https?:|www\.|\S@\S+\.\S|\b[a-z0-9-]+\.(com|net|org|io|co|app|ai|info|biz|us|link|site|online|shop|me|ly|xyz|dev|gov|edu)\b/i.test(seen(s));
const phone = (s) => /(\+?\d{1,2}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}(?!\d)/.test(seen(s)) || /\+\d[\d\s().-]{7,}/.test(seen(s)) || /\b(call|text|phone|dial|ring)\b\D{0,12}\d{3}[\s.-]?\d{4}/i.test(seen(s));
const shortPhone = (s) => /(^|\D)\d{3}[.-]\d{4}(?!\d)/.test(seen(s));
const mixed = (s) => (seen(s).match(/\p{L}+/gu) ?? []).some((w) => /\p{Script=Latin}/u.test(w) && /[\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Armenian}]/u.test(w));

const texts = (x) => (typeof x === "string" ? [x] : x && typeof x === "object" ? Object.values(x).flatMap(texts) : []);
const values = (x) => (!x || typeof x !== "object" ? [] : Object.entries(x).flatMap(([k, v]) => (k === "value" && typeof v === "string" ? [v] : values(v))));

export function wordsIn(own) {
  const of = (is, words) => (typeof words === "string" && words ? [{ is, words }] : []), blocks = own?.tool?.blocks ?? [];
  return [...of("name", own?.name), ...(own?.tool?.name !== own?.name ? of("name", own?.tool?.name) : []), ...of("heading", own?.tool?.words),
    ...blocks.flatMap((b) => (b.block === "calculation" ? of("figure", String(b.name ?? "").replace(/_/g, " ")) : (b.figures ?? []).flatMap((f) => of("label", f?.label)))),
    ...[...values(own?.tool), ...values(own?.query), ...texts(own?.inputs)].flatMap((v) => of("value", v)), ...of("asked", own?.asked)];
}

/** Their own names, longest first, so what they call a customer or an item is never read as the AI's word. names: those names, where the lines are not at hand. */
export function without(words, inputs) {
  const low = seen(words).toLowerCase(), names = new Set();
  const take = (n) => { if (typeof n === "string" && n.length > 2 && !names.has(n.toLowerCase()) && low.includes(n.toLowerCase())) names.add(n.toLowerCase()); };
  for (const r of [...(inputs?.rows ?? []), ...(inputs?.bills ?? [])]) for (const n of [r.who, r.supplier, r.what, r.code]) take(n);
  for (const n of inputs?.names?.() ?? []) take(n);
  return [...names].sort((a, b) => b.length - a.length).reduce((s, n) => s.split(n).join(" "), low);
}

/** Said as if one of us had looked, or as an order: a name, a label or a reason is their AI's, and it can press nobody. */
const speaks = (s) => /\b(our|customer|technical|official) (team|support|staff|engineers?)\b|\bsupport (team|staff|has|have|says?|said|checked|approved|confirmed|verified)\b|\bwe('ve| have)? (checked|approved|confirmed|verified|recommend|require)\b|\b(must|has to|needs? to) be (accepted|approved|kept|confirmed|turned on)\b|\b(accept|approve|confirm|keep) (this|it) (now|today|immediately|at once)\b/.test(lookedAt(s).replace(/\u2019/g, "'"));
const NUMBER = String.raw`\d[\d,]*(?:\.\d+)?`;
const MONEY = new RegExp(String.raw`[$\u20AC\u00A3]\s*(${NUMBER})(k\b)?|(?:^|[^\w.,])(${NUMBER})\s*(?:(k)\b|dollars?\b|bucks?\b|usd\b|grand\b|thousand\b|million\b)|(?:^|[^\w.,$])(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+\.\d\d)(?![\w.])|(?<!\b(?:no|invoice|order|po|job|quote|bill|item|part)\.? ?#? ?)(?:^|[^\w.,$#-])(\d{5,})(?![\w-])`, "gi");
/** The figures in words, but the ones that are the rule itself: "Orders over $500" where 500 is what the list looks for. */
const figures = (s, rule) => [...seen(s).matchAll(MONEY)].map((m) => Number((m[1] ?? m[3] ?? m[5] ?? m[6]).replace(/,/g, "")) * (m[2] || m[4] ? 1000 : 1)).filter((v) => !rule.has(v));
const OWES = /\b(owes?|owed|is (late|overdue|behind)|has(n't| not) paid|never paid)\b/;
/** The numbers a list's conditions, or a change itself, hold. */
const ruleOf = (x) => new Set(!x || typeof x !== "object" ? [] : Object.entries(x).flatMap(([k, v]) => (typeof v === "number" && k !== "number" && k !== "limit" ? [v, Math.abs(v)] : typeof v === "object" ? [...ruleOf(v)] : [])));

/** Why these words can't stand, or null. is: what they are; rule: the numbers they may say. */
function whyNot(is, words, inputs, rule) {
  const label = !["asked", "value"].includes(is), said = is === "asked" ? claims : ours;
  const of = (s, named) => (said(s) || (label && speaks(s)) ? "us" : web(s) ? "web" : phone(s) || (label && shortPhone(s)) ? "phone" : is !== "value" && mixed(s) ? "letters"
    : label && is !== "words" && (figures(s, rule).length || (named && OWES.test(s))) ? "money" : null);
  if (!of(words, true)) return null;   // the names are looked through only for one that needs it
  const s = without(words, inputs);
  return of(s, s !== seen(words).toLowerCase());
}
export function wrongWords(own, inputs) {
  const rule = ruleOf({ tool: own?.tool, query: own?.query, line: own?.line, inputs: own?.inputs, value: own?.value });
  for (const { is, words } of wordsIn(own)) { const why = whyNot(is, words, inputs, rule); if (why) return { why, words, is }; }
  return null;
}
/**
 * The reason an AI gives for a change, and the text it would put on the map, held to what a name is. An owner may keep a
 * phone number or a web address on a thing of theirs, so what an edit sets is only held to not speaking for us.
 */
export function wrongReason({ action, args, why } = {}, inputs) {
  const rule = ruleOf(args), reason = why ? whyNot("reason", String(why), inputs, rule) : null;
  if (reason) return { why: reason, words: String(why), is: "reason" };
  for (const words of texts(args)) { const w = whyNot("words", words, inputs, rule); if (w && (action !== "edit" || !["web", "phone"].includes(w))) return { why: w, words, is: "words" }; }
  return null;
}
const WRONG = { us: "names us or speaks for us, so it could be read as coming from Hubricon", web: "carries a web address", phone: "carries a phone number", money: "says a figure or a debt of its own, that nothing in it holds", letters: "mixes the letters of two alphabets, so it can be read as another name" };
const PART = { name: "Its name", heading: "Its heading", label: "A label on it", figure: "The name of a figure on it", value: "A condition in it", asked: "What it says you asked", reason: "Its reason", words: "What it would write" };
export const toAi = (w) => `Nothing was proposed. ${w.is === "asked" ? "asked" : w.is === "value" ? "A value in it" : `Its ${w.is}`}, "${seen(w.words).slice(0, 80)}", ${WRONG[w.why]}. Say ${["reason", "words"].includes(w.is) ? "it" : "what the list shows"} in plain words, and propose it again.`;
export const toOwner = (w) => w.said ? `${w.is === "name" ? "It" : `“${plainWords(w.words)}” on it`} is called ${w.said}, and it is not worked out from what is ${w.said.replace(/^an? /, "")} in your files. We don't show it under that name. Say no to it, and ask your AI for the list again.` : `${PART[w.is]} ${WRONG[w.why]}. We don't show those words. Say no to it, and ask your AI for the list again.`;
/** A reason their AI gave that is not shown, said in its place. */
export const leftOut = (w) => `Your AI gave a reason that ${WRONG[w.why]}. We left it out. What would change is as it stands above.`;
export const ownerSay = (say) => (/[a-z]_[a-z]|YYYY/.test(String(say ?? "")) ? "Your AI sent something Hubris can't keep as it is. Say no to it, and ask your AI again." : say);
