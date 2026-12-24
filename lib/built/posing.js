/**
 * A piece that would pass for somebody else (docs/build/BUILDER.md, section 4): it asks for a password or a card, or it speaks as Hubricon. Refused when it
 * is written, in words that say which line. A look-alike can be drawn in ways nothing here reads, a picture or letters put together while it runs, so what
 * it can't do is stand without the line over it that says who wrote it (assets/owner.css .md-by).
 *
 *   posing(files, manifest)   [what to take out]. manifest: as it was written, checked or not
 * Pure.
 */
const TWINS = { "\u0430": "a", "\u0435": "e", "\u043e": "o", "\u0440": "p", "\u0441": "c", "\u0443": "y", "\u0456": "i", "\u043d": "h", "\u04bb": "h", "\u0432": "b", "\u03bf": "o", "\u03c5": "u", "\u03b9": "i", "\u03b7": "n", "\u03c1": "p", "\u0251": "a", "0": "o", "1": "i", "|": "i", "!": "i" };
const plain = (s) => String(s).normalize("NFKD").replace(/[\p{M}\p{Cf}]/gu, "").toLowerCase().replace(/[^\x00-\x7f]|[01|!]/g, (c) => TWINS[c] ?? c);
const US = /h[\s._*-]*u[\s._*-]*b[\s._*-]*r[\s._*-]*i[\s._*-]*c[\s._*-]*o[\s._*-]*n/;
const SECRET = /\bpass[\s-]?(?:word|code|phrase)s?\b|(?:current|new)-password|one-time-code|text-security/i;
const CARD = /\b(?:credit|debit|bank|payment|visa|mastercard|amex)[\s-]*card[\s-]*(?:number|no\b|#|details)|\bcvv2?\b|\bcc-(?:number|csc|exp|name)\b|\bname on (?:the |your )?card\b|\bcard ?holder\b/i;
/** "Card number" is a job card's in many a shop: it is a payment's where something else in the piece speaks of paying by one. */
const BARE = /\bcard (?:number|no\b|#)|\bsecurity code\b|\bcvc\b/i, PAYING = /\bcvv|\bcvc\b|\bsecurity code\b.*\bcard\b|\bcard\b.*\bsecurity code\b|\bdeclined\b|\bcredit card|\bdebit card|\bvisa\b|\bmastercard\b|\bamex\b|\byour card\b/is;
const quote = (s) => `"${String(s).replace(/\s+/g, " ").trim().slice(0, 60)}"`;

/** What a file could put in front of somebody, line by line: a page without its comments, and of code only what stands in quotes. Quotes joined by a + are one. */
function shown(name, text) {
  const out = [], at = (i) => text.slice(0, i).split("\n").length;
  if (name === "style.css") { for (const m of text.matchAll(/(["'])((?:\\.|(?!\1)[^\\])*)\1|text-security/g)) out.push({ line: at(m.index), text: m[2] ?? m[0] }); return out; }
  if (name === "index.html") { text.replace(/<!--[^]*?-->/g, (x) => x.replace(/[^\n]/g, " ")).split("\n").forEach((l, i) => out.push({ line: i + 1, text: l, bare: l.replace(/<\/?(?:b|i|em|strong|span|small|big|font|u|mark|wbr)\b[^>]*>/gi, "") })); return out; }
  let last = -1; for (const m of text.matchAll(/\/\/[^\n]*|\/\*[^]*?\*\/|"((?:\\.|[^"\\\n])*)"|'((?:\\.|[^'\\\n])*)'|`((?:\\.|[^`\\])*)`/g)) {
    const s = m[1] ?? m[2] ?? m[3]; if (s === undefined) continue;
    if (out.length && /^\s*\+\s*$/.test(text.slice(last, m.index))) out.at(-1).text += s; else out.push({ line: at(m.index), text: s });
    last = m.index + m[0].length;
  }
  return out;
}
export function posing(files, manifest = null) {
  const say = [], once = new Set(), no = (kind, words) => { if (!once.has(kind)) { once.add(kind); say.push(words); } }, all = [];
  for (const n of ["index.html", "app.js", "style.css"]) for (const x of shown(n, files[n] ?? "")) all.push({ where: `${n}, line ${x.line}`, ...x });
  for (const [where, s] of [["name", manifest?.name], ["does", manifest?.does], ...(Array.isArray(manifest?.adds) ? manifest.adds : []).flatMap((k) => [["a kind's name", k?.name], ["a kind's plural", k?.plural], ...Object.entries(k?.properties ?? {}).map(([p, f]) => [`${k?.id}.${p}`, `${p.replace(/_/g, " ")}, ${f?.means}`, true])]),
    ...(Array.isArray(manifest?.reminders) ? manifest.reminders : []).map((r, i) => [`what reminders[${i}] says`, r?.says]), ...(Array.isArray(manifest?.today) ? manifest.today : []).map((t, i) => [`the title of today[${i}]`, t?.title])].map((x) => x)) if (typeof s === "string") all.push({ where: `manifest.json, ${where}`, text: s, field: where.includes(".") });
  const paying = PAYING.test(all.map((x) => x.text).join("\n"));
  for (const x of all) {
    if (!x.field && [x.text, x.bare].some((s) => s && US.test(plain(s)))) no("us", `${x.where} speaks as Hubricon: ${quote(x.bare ?? x.text)}. This is the owner's own software, and only Hubricon's own screens carry its name. Call it by what it does.`);
    if (SECRET.test(x.text) || /<input\b[^>]*\btype\s*=\s*["']?password/i.test(x.text)) no("secret", `${x.where} asks for a password: ${quote(x.text)}. Nobody signs in inside a piece: they are signed in already, and hub.me() says who it is. A piece keeps no passwords either. Leave it out.`);
    if (CARD.test(x.text) || (paying && BARE.test(x.text))) no("card", `${x.where} asks for a payment card: ${quote(x.text)}. No payment is taken in a piece and no card is kept in one. Leave it out.`);
  }
  return say;
}
