/**
 * The words an owner's own AI puts on a list it proposes (docs/build/TOGETHER.md). They are not judged: whichever words they are,
 * the owner sees that they are their AI's (lib/worked_out.js aiSaid), and beside every figure what it is worked out from. Only what
 * can't be seen, or could be taken for our own quote marks, is taken out of them.
 *
 *   plainWords(x, known) the same text, list or tool with what could pass for ours taken out of every word: a quote mark of any kind
 *                      (it would close ours, and what follows would read as our own), a line break, a control, direction or hidden
 *                      character, one no alphabet has. An apostrophe in a word stays, and inches and feet are written out: 6" is 6 in.
 *                      known(s, value): the name their files hold that this is, as the files write it, or null (lib/ai_read_back.js
 *                      namesKnown). value: it is what a condition compares with, where a part of a name counts too
 *   aiText(s)          words of their AI's as a field holds them, between two characters nothing else can hold, so wherever they
 *                      go they are known by where they came from and not by what they say. lib/ai_gate.js turns the two into
 *                      quotes on the way out. fold (lib/trade_words.js) leaves them out, so nothing is matched by them
 *   ownText(s)         words that are the owner's or ours and stay as they are, even where their AI wrote the same
 *   bare(x)            the same text, list or object without those characters: for an address, a hidden value, a comparison
 *   inQuotes(x)        the same with those words in quotes, for what is read as data and not as a screen
 *   aiFields(row)      which fields of something kept their AI filled, an amount or a day as much as words. What it gave is kept
 *                      beside them (row.ai, lib/owner_business.js byAi), so a field someone has changed since is not one of them
 *   wordsIn(own)       the words the AI wrote: [{ is: "name"|"heading"|"label"|"figure"|"value"|"asked", words }]
 *   ownerSay(say)      what is wrong with a proposed change, for the owner: the names an action goes by in code are for the AI alone
 *
 * Pure.
 */
const HIDDEN = /[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Noncharacter_Code_Point}\p{Default_Ignorable_Code_Point}]/gu;
/** Every mark that is read as a quote, in any alphabet, and what only looks like one. */
const QUOTE = "\\p{Quotation_Mark}`\u00B4\u02B9-\u02BD\u02C8\u02CA\u02CB\u02DD\u02EE\u02F4-\u02F6\u0374\u055A\u055D\u05F3\u05F4\u1FBD\u1FBF\u1FEF\u1FFD\u1FFE\u2032-\u2037\u2057\u275B-\u2760\u276E\u276F\u3003\uA78B\uA78C\u{1F676}-\u{1F678}";
const QUOTES = new RegExp(`[${QUOTE}]`, "gu"), INCH = /(\d)\s?["\u201D\u2033\uFF02]|(\d)\s?(?:''|\u2019\u2019|\u2032\u2032)/gu, FEET = /(\d)['\u2019\u2032](?![\p{L}'\u2019\u2032])|(\d)['\u2019\u2032](?=x\s?\d)/giu, IN_WORD = /(?<=\p{L})['\u2019](?=\p{L})|(?<=\p{L}s)['\u2019](?=\s+\p{L}|$)/gu, KEPT = "\uFDD5";
/** 6" is a measure, and the " that shuts "grade 304" is not: one with an open quote before it only closes it. */
const measures = (s) => s.replace(INCH, (hit, a, b, i) => ((s.slice(0, i).match(/(?:^|[\s(])["\u201C\u201E]/g) ?? []).length ? `${a ?? b} ` : `${a ?? b} in `)).replace(FEET, (_h, a, b) => `${a ?? b} ft `);
const noQuotes = (s) => measures(s).replace(IN_WORD, KEPT).replace(QUOTES, "").replaceAll(KEPT, "'");
const seen = (s) => noQuotes(noQuotes(s.replace(/[\p{Noncharacter_Code_Point}]/gu, "")).normalize("NFKC")).replace(/[\s\p{Zl}\p{Zp}]+/gu, " ").replace(HIDDEN, "").replace(/\s+/g, " ").replace(/ (?=[,.;:!?)](?:\s|$))/g, "").trim();
export const plainWords = (x, known = null, value = false) => (typeof x === "string" ? known?.(x, value) || seen(x) : Array.isArray(x) ? x.map((y) => plainWords(y, known, value)) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, plainWords(v, known, k === "value")])) : x);
/** The quote marks of a name, however they were typed: Harlan's and Harlan’s are one. As long as what came in, so a part of it can be found. */
export const anyQuote = (s) => s.replace(QUOTES, "'").toLowerCase();

// ── whose words, carried with them ──
export const AI_OPEN = "\uFDD0", AI_SHUT = "\uFDD1", OWN_OPEN = "\uFDD2", OWN_SHUT = "\uFDD3";
const MARKS = /[\uFDD0-\uFDD3]|%EF%B7%9[0-3]/gi;
export const aiText = (s) => (typeof s === "string" && s && !s.includes(AI_OPEN) ? `${AI_OPEN}${s}${AI_SHUT}` : s);
export const ownText = (s) => (typeof s === "string" && s ? `${OWN_OPEN}${s}${OWN_SHUT}` : s);
export const bare = (x) => (typeof x === "string" ? x.replace(MARKS, "") : Array.isArray(x) ? x.map(bare) : x && typeof x === "object" && Object.getPrototypeOf(x) === Object.prototype ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, bare(v)])) : x);

export const inQuotes = (x) => (typeof x === "string" ? bare(x.replaceAll(AI_OPEN, "“").replaceAll(AI_SHUT, "”")) : Array.isArray(x) ? x.map(inQuotes) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, inQuotes(v)])) : x);
/** Cut to n letters, a quote left open by the cut closed again: half a quote would leave the rest reading as ours. */
export const cutSaid = (s, n) => { const x = String(s ?? ""); if (x.length <= n) return x; const y = x.slice(0, n - 2).trimEnd(); return `${y}${y.lastIndexOf("“") > y.lastIndexOf("”") ? "…”" : "…"}`; };
export const aiFields = (row) => (row?.ai && typeof row.ai === "object" ? Object.keys(row.ai).filter((k) => row[k] != null && row[k] === row.ai[k]) : []);

const texts = (x) => (typeof x === "string" ? [x] : x && typeof x === "object" ? Object.values(x).flatMap(texts) : []);
const values = (x) => (!x || typeof x !== "object" ? [] : Object.entries(x).flatMap(([k, v]) => (k === "value" && typeof v === "string" ? [v] : values(v))));

export function wordsIn(own) {
  const of = (is, words) => (typeof words === "string" && words ? [{ is, words }] : []), blocks = own?.tool?.blocks ?? [];
  return [...of("name", own?.name), ...(own?.tool?.name !== own?.name ? of("name", own?.tool?.name) : []), ...of("heading", own?.tool?.words),
    ...blocks.flatMap((b) => (b.block === "calculation" ? of("figure", String(b.name ?? "").replace(/_/g, " ")) : (b.figures ?? []).flatMap((f) => of("label", f?.label)))),
    ...[...values(own?.tool), ...values(own?.query), ...texts(own?.inputs)].flatMap((v) => of("value", v)), ...of("asked", own?.asked)];
}

export const ownerSay = (say) => (/[a-z]_[a-z]|YYYY/.test(String(say ?? "")) ? "Your AI sent something Hubris can't keep as it is. Say no to it, and ask your AI again." : say);
