/**
 * The words an owner's own AI puts on a list it proposes (docs/build/TOGETHER.md). Whoever reads them reads them inside Hubris,
 * so a name or a label may not pass for ours, and may not send anyone to a phone number or a web address.
 *
 *   plainWords(x)              the same text, list or tool with what can't be seen taken out of every word: a name with a hidden
 *                              character in it reads as another list's name and is not that name
 *   wordsIn(own)               the words the AI wrote: [{ is: "name"|"heading"|"label"|"figure"|"value"|"asked", words }]
 *   wrongWords(own, inputs)    the first of them that can't stand, or null: { why: "us"|"phone"|"web"|"letters", words, is }
 *   without(words, inputs)     the words with the owner's own names taken out, and lookedAt(s) as they read, whatever letters they are drawn with
 *   ownerSay(say)              what is wrong with a proposed change, for the owner: the names an action goes by in code are for the AI alone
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

/** Their own names, longest first, so what they call a customer or an item is never read as the AI's word. */
export function without(words, inputs) {
  const low = seen(words).toLowerCase(), names = new Set();
  for (const r of [...(inputs?.rows ?? []), ...(inputs?.bills ?? [])]) for (const n of [r.who, r.supplier, r.what, r.code]) if (typeof n === "string" && n.length > 2 && !names.has(n.toLowerCase()) && low.includes(n.toLowerCase())) names.add(n.toLowerCase());
  return [...names].sort((a, b) => b.length - a.length).reduce((s, n) => s.split(n).join(" "), low);
}

export function wrongWords(own, inputs) {
  for (const { is, words } of wordsIn(own)) {
    const label = !["asked", "value"].includes(is), any = (s) => (is === "asked" ? claims(s) : ours(s)) || web(s) || phone(s) || (label && shortPhone(s)) || (is !== "value" && mixed(s));
    if (!any(words)) continue;   // the names are looked through only for one that needs it
    const s = without(words, inputs);
    const why = (is === "asked" ? claims(s) : ours(s)) ? "us" : web(s) ? "web" : phone(s) || (label && shortPhone(s)) ? "phone" : is !== "value" && mixed(s) ? "letters" : null;
    if (why) return { why, words, is };
  }
  return null;
}
const WRONG = { us: "names us, so it could be read as coming from Hubricon", web: "carries a web address", phone: "carries a phone number", letters: "mixes the letters of two alphabets, so it can be read as another name" };
const PART = { name: "Its name", heading: "Its heading", label: "A label on it", figure: "The name of a figure on it", value: "A condition in it", asked: "What it says you asked" };
export const toAi = (w) => `Nothing was proposed. ${w.is === "asked" ? "asked" : w.is === "value" ? "A value in it" : `Its ${w.is}`}, "${seen(w.words).slice(0, 80)}", ${WRONG[w.why]}. Say what the list shows in plain words, and propose it again.`;
export const toOwner = (w) => w.said ? `${w.is === "name" ? "It" : `“${plainWords(w.words)}” on it`} is called ${w.said}, and it is not worked out from what is ${w.said.replace(/^an? /, "")} in your files. We don't show it under that name. Say no to it, and ask your AI for the list again.` : `${PART[w.is]} ${WRONG[w.why]}. We don't show those words. Say no to it, and ask your AI for the list again.`;
export const ownerSay = (say) => (/[a-z]_[a-z]|YYYY/.test(String(say ?? "")) ? "Your AI sent something Hubris can't keep as it is. Say no to it, and ask your AI again." : say);
