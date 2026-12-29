/**
 * What repeats money, wherever it is copied (docs/build/BUILDER.md, section 7). The owner duplicates a job whose note holds a price, or a second piece
 * carries that note: on the server, every value a save puts anywhere is set beside the boxes of this business that hold money, hidden just now or not, and
 * one that says what stands in one of them is kept with where that money was (bridge.js veil). Whether it is hidden follows from that when it is read
 * (manifest.js box), so what was copied while a price was shown goes with the price when the owner hides it.
 *
 *   hiddenOf({ entries, shape, seat, books })     books: what of it the owner's files hold and this piece reads (./book_money.js). The money there is that this person can read. Somebody who can't read a box can't have copied it, and is never
 *                                          told by what is hidden here that a guess of theirs was right
 *       .holds(v, { self, near, told })    where the money is that v holds the words or the figure of: ["job.fee"], or []
 *       .twin(kind, row)                   the properties in which this new thing repeats a box with money in it, being a copy of the whole thing that has it
 *       .named(v, near, told)              where the figure is that v says: as money, or bare where it is money of the thing itself, of what it is made from or
 *                                          of what its name names. For the name a thing goes by, which everybody reads
 *       .hid(from)                         whether that money is hidden from anybody as things stand
 *
 * near and told are the things bridge.js veil found beside the value: any figure in a line with money there, and the money itself. Beside money a small
 * number the code wrote is a match too. This is the second net: what the code wrote beside hidden money is hidden by default, matching or not, until the
 * owner answers the one question about it (door.js beside), and a match stays hidden whatever they answered.
 *
 * A plain small number is no match by itself: 45 is a price here and a count there. It counts where it is said as money, or where the whole thing was copied.
 */
import { fold } from "../ontology.js";
import { isMoney } from "./manifest.js";
import { MEASURED, saysMoney } from "./figures.js";

const FIGURE = /(?<![\d.,])\d[\d,]*(?:\.\d+)?/g, flat = (v) => fold(String(v)).replace(/\s+/g, " ").trim();
/** What makes a number the name of something, a place or a size: "PO 7319", "#7319", "555-7319", "7319 Elm St", "7319 pcs". */
const NAMES = /(?:#|\p{L}[-/]?|\d[-/]|\b(?:p\.?o|no|nr|job|order|inv|invoice|so|wo|lot|batch|serial|sn|s\/n|part|pn|item|sku|ticket|tel|ph|phone|ext|zip|unit|suite|ste|heat|bin|bay|rack|dwg|drawing|rev|truck|route|model|tag|acct|account|box|room|gate|dock|year|since|in)\.?[\s:#]*)$/iu, AFTER = /^(?:[-/][\p{L}\d]|\p{L}|\s+(?:[NSEW]\.?\s+)?(?:\p{L}+\s+){1,2}(?:st|street|ave|avenue|rd|road|dr|drive|ln|lane|blvd|hwy|way|ct)\b)/iu;
/** 7 319 with a thin or fixed space, or 7'319, is 7,319. An ordinary space may stand between two numbers, so it is read as one figure only beside the very money it repeats. */
const THIN = /(\d)[\u00a0\u2007\u2009\u202f'\u2019](?=\d{3}(?!\d))/g, repeats = (v, any) => (any ? [...figuresOf(v), ...figuresOf(v.replace(/(\d) (?=\d{3}(?!\d))/g, "$1,"))] : []);
/** The figures of a text: { n, said: with a sign or a word for money of its own, plain: nothing around it says it is something else, long: with a thousands mark or cents }. */
export const figuresOf = (text) => [...text.replace(THIN, "$1,").matchAll(FIGURE)].map((m) => {
  const n = Number(m[0].replace(/,/g, "")), before = text.slice(0, m.index), after = text.slice(m.index + m[0].length), alone = (s) => s.replace(/\d/g, "x");
  return { n, end: m.index + m[0].length, said: saysMoney(alone(before) + m[0] + alone(after)), plain: !NAMES.test(before) && !AFTER.test(after) && !MEASURED.test(after), long: /,\d{3}|\.\d\d$/.test(m[0]) };
}).filter((x) => Number.isFinite(x.n) && x.n > 0);
const cents = (n) => Math.round(n * 100) / 100, isYear = (n) => Number.isInteger(n) && n >= 1900 && n < 2100, digits = (n) => String(Math.round(n * 100)).replace(/0+$/, "").length;
/** Told apart from any other number by itself, in words that say nothing of it: thousands, or to the cent. */
const byItself = (x) => (x.n >= 1000 && (x.long || !isYear(x.n))) || (x.long && !Number.isInteger(x.n) && digits(x.n) >= 4);
/** The same of a number in a box of its own, where nothing stands around it to say what it is: no round thousand, which is a count as often. */
const alone = (n) => (n >= 1000 && n % 500 !== 0 && !isYear(n)) || (!Number.isInteger(n) && digits(n) >= 4);

/** Whether a figure of a thousand or more can stand in it at all. */
const THOUSAND = /\d{4}|\d[,'\u2019\s]\d{3}/;
/** What follows a figure that is told by itself: "quoted 45 to Ana", "45 net". Before any other word it counts something: "4 stops". */
const GOES_ON = /^\s*(?:$|[^\s\p{L}]|(?:to|for|with|net|flat|each|ea|a|an|per|and|or|on|at|if|from|by|cash|total|now|then|less|plus|gross|even|firm|max|min|paid|due|is|was|but|until|till|as|in (?:all|total|full|cash|advance|hand|credit))(?!\p{L}))/iu;
/** The figures a hidden box tells. */
const toldBy = (v) => {
  if (typeof v === "number") return [cents(Math.abs(v))];
  const all = figuresOf(v), said = all.filter((x) => x.said), mine = said.length ? said : all.filter((x) => (x.plain && byItself(x)) || flat(v).replace(/[^\d.]/g, "") === flat(v).replace(/,/g, ""));
  return mine.map((x) => x.n);
};
/** 7,319.42 told as 7,319 is the same figure. */
const withRound = (xs) => xs.flatMap((n) => (n >= 1000 && !Number.isInteger(n) ? [n, Math.round(n), Math.floor(n)] : [n]));

/**
 * What money stands in the kinds a save can reach, hidden just now or not, and what repeats it. from: where some of it is kept (manifest.js shape.tells).
 * Every answer here is where the money was, so who may read a repeat of it is decided when it is read.
 */
export function hiddenOf({ entries, shape, seat, books = null }) {
  const fieldsOf = new Map(Object.entries(shape.kinds).filter(([, d]) => d.built).map(([k, d]) => [k, Object.keys(d.fields).filter((p) => d.fields[p].type !== "yes/no")]));
  const always = new Map([...fieldsOf].map(([k, ps]) => [k, new Set(ps.filter((p) => shape.kinds[k].fields[p].cash || isMoney(shape.kinds[k].fields[p])))]));
  /** What the owner says of money as it comes in, before it stands on its property: of a sheet being kept. */
  const saidNow = new Map(), hid = (from) => saidNow.get(from) ?? shape.moneyAt(from).hid;
  const figures = new Map(), words = new Map(), whole = new Map(), holders = new Map(), byName = new Map(), byLink = new Map();
  const index = (m, k, id) => { if (k) (m.get(k) ?? m.set(k, new Set()).get(k)).add(id); }, tell = (m, n, box, from) => (m.get(n) ?? m.set(n, new Map()).get(n)).set(box, from);
  /** This thing holds some, found again by its name and by what it names. */
  function hold(e, id, p, from) {
    let it = holders.get(id); if (!it) holders.set(id, it = { e: null, figures: new Map(), told: new Map(), from: new Map() }); it.from.set(p, from); if (it.e === e) return it; it.e = e; it.said = null; index(byName, fold(e.name ?? ""), id);
    for (const [q, to] of Object.entries(shape.kinds[e.kind].links ?? {})) if (e.row[q] != null) index(byLink, e.ties?.[q] ? `${to}/${e.ties[q]}` : `${to}\n${fold(String(e.row[q]))}`, id);
    return it;
  }
  /** One more thing that may hold money. mine: the properties this very save wrote, so who saves knows what they say. hides: what this save is about to hide beside what is marked, true, false, or null where the marks say. */
  function add(e, { mine = null, hides = null } = {}) {
    if (e.gone) return; const id = `${e.kind}/${e.key}`, marked = (e.books ?? []).some((m) => m.startsWith("cashc:") || (m.startsWith("by:") && MONEYED.test(m)));
    for (const p of fieldsOf.get(e.kind) ?? []) {
      const ours = Boolean(mine?.has(p)); if (!ours && !marked && !always.get(e.kind).has(p)) continue; const v = e.row[p]; if (v == null || typeof v === "boolean") continue;
      const say = hides?.(e, p) ?? null, it_ = shape.tells(e.kind, p, e) ?? (say === null ? null : { from: [`${e.kind}.${p}`], made: false }); if (!it_ || (!ours && shape.hides(seat, e.kind, p, e))) continue;
      const { from, made } = it_; if (made && typeof v === "string" && !THOUSAND.test(v)) { hold(e, id, p, from); continue; } if (say !== null) for (const x of from) if (x.startsWith(`${e.kind}.${p}`)) saidNow.set(x, say);
      const box = `${id}/${p}`, at = `${e.kind}\n${p}\n${flat(v)}`, it = hold(e, id, p, from), all = withRound(toldBy(v));
      // what its code wrote near a price may be one, and its words are nobody's secret by themselves
      if (made) { for (const n of all) if (n >= 1000) { tell(figures, n, box, from); tell(it.figures, n, box, from); } continue; }
      whole.set(at, [...(whole.get(at) ?? []).filter((x) => x.e.key !== e.key), { e, from }]); for (const n of all) { tell(figures, n, box, from); tell(it.figures, n, box, from); if (n > 0) tell(it.told, n, box, from); }
      // told apart from what stands there now: any figure in a line with money in it is one beside the thing it stands on
      if (typeof v === "string") for (const x of figuresOf(v)) if (x.plain) tell(it.figures, x.n, box, from);
      if (typeof v === "string" && /\d/.test(v) && /\p{L}/u.test(v) && flat(v).length >= 6) tell(words, flat(v), box, from);
    }
  }
  for (const e of entries) add(e);
  /** Those of the books that these words name, as holders like any other. */
  const booked = (texts) => (books?.from.length ? books.near(texts) : []).map((x) => {
    if (!holders.has(x.id)) { const it = { e: { kind: x.kind, key: x.key, name: x.title, row: Object.fromEntries(x.says), book: true }, figures: new Map(), told: new Map(), from: new Map() }; holders.set(x.id, it); for (const [from, n] of x.money) { it.from.set(from, [from]); for (const y of withRound([n])) for (const at of [it.figures, it.told]) tell(at, y, `${x.id}/${from}`, [from]); } }
    return x.id;
  });
  /** Wherever this figure of money stands: in what software keeps, or in the books. */
  const anywhere = (n, self) => [...at_(figures.get(n), self), ...(books?.figures(n) ?? [])];
  /** Where a figure stands: near and told are things (ids of holders), self is the box it is asked of, which repeats nothing by saying what it says. */
  const among = (ids, which, n, self) => [...ids].flatMap((id) => at_(holders.get(id)?.[which].get(n), self)), at_ = (m, self) => (m ? [...m].filter(([box]) => box !== self).flatMap(([, from]) => from) : []);
  const inWords = (v, self) => { const f = flat(v), out = []; for (const [w, m] of words) for (let i = f.indexOf(w); i >= 0; i = f.indexOf(w, i + 1)) if (!/[\p{L}\d]$/u.test(f.slice(0, i)) && !/^[\p{L}\d]/u.test(f.slice(i + w.length))) { out.push(...at_(m, self)); break; } return out; };
  const asMoney = (v, x) => x.said || (x.plain && (x.n >= 1000 || x.long || GOES_ON.test(v.slice(x.end))));
  return {
    add, holders, hid, booked, get any() { return holders.size > 0; },
    /** Where all the money of these things is kept. */
    from: (ids) => [...new Set([...ids].flatMap((id) => [...(holders.get(id)?.from.values() ?? [])].flat()))],
    /** Those of these names that hold money. */
    called: (name) => byName.get(fold(String(name))) ?? NONE,
    /** Those whose name stands in this one, "J1" in "J1 7500". */
    within: (name) => { const f = ` ${fold(String(name)).replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `, out = []; for (const [n, ids] of byName) { const x = n.replace(/[^\p{L}\p{N}]+/gu, " ").trim(); if (x.length > 1 && f.includes(` ${x} `)) out.push(...ids); } return out; },
    /** Those that name this one. */
    naming: (e) => [...(byLink.get(`${e.kind}/${e.key}`) ?? NONE), ...(byLink.get(`${e.kind}\n${fold(e.name)}`) ?? NONE)],
    /** Those that say two or more of these: what the code wrote may have been taken from one. */
    saying: (words) => (words.length < 2 ? [] : [...holders].filter(([, x]) => { const all = (x.said ??= new Set(Object.values(x.e.row).filter((v) => typeof v === "string").map(fold))); return words.filter((w) => all.has(w)).length > 1; }).map(([id]) => id)),
    /** Whether a figure of these things' money is this number. */
    counts: (ids, n) => [...ids].some((id) => holders.get(id)?.figures.has(Math.abs(n))),
    /** told: of what the code wrote, the things whose money itself stands beside it: of any size, as nobody typed it. */
    holds(v, { self = null, near = NONE, told = NONE } = {}) {
      if (typeof v === "number") { const n = cents(Math.abs(v)); return [...(alone(n) ? anywhere(n, self) : []), ...(n >= 100 ? among(near, "figures", n, self) : []), ...among(told, "told", n, self)]; }
      if (typeof v !== "string" || !/\d/.test(v)) return [];
      return [...figuresOf(v).flatMap((x) => [...(x.said || (x.plain && byItself(x)) ? anywhere(x.n, self) : []), ...(asMoney(v, x) ? among(near, "figures", x.n, self) : [])]), ...inWords(v, self), ...repeats(v, told.size !== 0).filter((x) => x.plain).flatMap((x) => among(told, "told", x.n, self))];
    },
    /** The properties in which this new thing repeats a box with money in it, being a copy of the whole thing that has it: { p: where that money is }. */
    twin(kind, row, key = null) {
      const def = shape.kinds[kind], other = Object.keys(def.fields).filter((p) => p !== def.keyProp && !def.fields[p].numbered);
      return Object.fromEntries((fieldsOf.get(kind) ?? []).filter((p) => row[p] != null).map((p) => [p, (whole.get(`${kind}\n${p}\n${flat(row[p])}`) ?? []).filter(({ e }) => { if (e.key === key) return false; const rest = other.filter((q) => q !== p && e.row[q] != null), same = rest.filter((q) => row[q] != null && flat(row[q]) === flat(e.row[q])); return same.length > 0 && same.length >= rest.length - (rest.length > 2 ? 1 : 0); }).flatMap((x) => x.from)]).filter(([, from]) => from.length));
    },
    /** What a thing of the books goes by, or says to everybody: said again whole, it tells nothing. */
    says: (ids, v) => typeof v === "string" && [...ids].some((id) => { const e = holders.get(id)?.e; return e?.book === true && (fold(e.name) === fold(v) || Object.values(e.row).includes(v)); }),
    /** near: what stands beside it, where its code gave it that name. told: the thing itself, what it is made from and what its name names, whoever gave it. */
    named: (v, near = NONE, told = NONE) => (typeof v !== "string" ? [] : [...figuresOf(v).flatMap((x) => [...(x.said ? anywhere(x.n) : []), ...(x.n >= 100 && x.plain ? among(near, "figures", x.n) : [])]), ...repeats(v, true).filter((x) => x.n >= 100 || x.plain).flatMap((x) => among(x.n >= 100 || !Number.isInteger(x.n) ? told : [...told].filter((id) => !holders.get(id)?.e.book), "told", x.n))]),
  };
}
/** Said without figures: enough of it to tell one. */
const IN_WORDS = /(?<!\p{L})(?:(?:eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|twenty|thirty|forty|fou?rty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|grand|half|double|twice)(?!\p{L}))/giu;
/**
 * Whether anything the software put in a box is left in what stands there now, told from the two values alone: a figure of it, a number in words, or three
 * of its words together. What was said that is wholly another value has none of it left.
 */
export function leftIn(had, now) {
  if (typeof had !== "string" || typeof now !== "string") return String(had) === String(now);
  const nums = (s) => new Set([...s.replace(THIN, "$1,").matchAll(FIGURE)].filter((m) => !/\p{L}$/u.test(s.slice(0, m.index))).map((m) => Number(m[0].replace(/,/g, "")))), a = nums(had); for (const n of nums(now)) if (a.has(n)) return true;
  const said = (s) => new Set((s.match(IN_WORDS) ?? []).map((w) => w.toLowerCase())), b = said(had); for (const w of said(now)) if (b.has(w)) return true;
  const words = (s) => fold(s).replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" "), w = words(had), all = ` ${words(now).join(" ")} `; return w.some((_, i) => i + 3 <= w.length && all.includes(` ${w.slice(i, i + 3).join(" ")} `));
}
/** Words picked from what the software offers, with a figure in them that could be money: no name, place or size. */
export const tellsFigure = (v) => (typeof v === "number" ? Math.abs(v) >= 10 : figuresOf(String(v)).some((x) => x.said || (x.plain && x.n >= 10)));
/** The notes that say money: repeats some, or was written beside some (manifest.js noteOf). */
const MONEYED = /^by:[^:]*:[^:]*:[cn]/, NONE = new Set();
