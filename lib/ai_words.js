/**
 * The words an owner's own AI puts on a list it proposes (docs/build/TOGETHER.md). They are not judged: whichever words they are,
 * the owner sees that they are their AI's (lib/worked_out.js aiSaid), and beside every figure what it is worked out from. Only what
 * can't be seen is taken out of them.
 *
 *   plainWords(x)      the same text, list or tool with what can't be seen taken out of every word: a name with a hidden
 *                      character in it reads as another list's name and is not that name
 *   wordsIn(own)       the words the AI wrote: [{ is: "name"|"heading"|"label"|"figure"|"value"|"asked", words }]
 *   ownerSay(say)      what is wrong with a proposed change, for the owner: the names an action goes by in code are for the AI alone
 *
 * Pure.
 */
const HIDDEN = /[\p{Cc}\p{Cf}\u115F\u1160\u3164\uFFA0\u034F]/gu;
const seen = (s) => s.normalize("NFKC").replace(/[\t\r\n]+/g, " ").replace(HIDDEN, "").replace(/\s+/g, " ").trim();
export const plainWords = (x) => (typeof x === "string" ? seen(x) : Array.isArray(x) ? x.map(plainWords) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, plainWords(v)])) : x);

const texts = (x) => (typeof x === "string" ? [x] : x && typeof x === "object" ? Object.values(x).flatMap(texts) : []);
const values = (x) => (!x || typeof x !== "object" ? [] : Object.entries(x).flatMap(([k, v]) => (k === "value" && typeof v === "string" ? [v] : values(v))));

export function wordsIn(own) {
  const of = (is, words) => (typeof words === "string" && words ? [{ is, words }] : []), blocks = own?.tool?.blocks ?? [];
  return [...of("name", own?.name), ...(own?.tool?.name !== own?.name ? of("name", own?.tool?.name) : []), ...of("heading", own?.tool?.words),
    ...blocks.flatMap((b) => (b.block === "calculation" ? of("figure", String(b.name ?? "").replace(/_/g, " ")) : (b.figures ?? []).flatMap((f) => of("label", f?.label)))),
    ...[...values(own?.tool), ...values(own?.query), ...texts(own?.inputs)].flatMap((v) => of("value", v)), ...of("asked", own?.asked)];
}

export const ownerSay = (say) => (/[a-z]_[a-z]|YYYY/.test(String(say ?? "")) ? "Your AI sent something Hubris can't keep as it is. Say no to it, and ask your AI again." : say);
