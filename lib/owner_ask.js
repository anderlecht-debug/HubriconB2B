/**
 * Ask Hubris (docs/build/SPEC.md section 10.3, task 7g): the owner asks about their business in plain
 * English and is answered from their own files, every figure naming the file and lines it came from.
 *
 * Maths for money, language models for words (section 3): the answer, its figures and its sources are
 * worked out here, the same way every time, from the same reads the rooms use. A language model may
 * only reword it, and only when HUBRIS_ASK_MODEL is "on" and a key is set; a rewording that brings in a
 * figure the answer does not hold is thrown away and the plain answer stands. When the files cannot
 * answer, Hubris says so and says what it can answer.
 *
 *   askHubris({ question, inputs, calls, tree, now }) -> { kind, said: [sentence], sources: [{ file, lines, count }] }
 *   itemIn(question, rows) -> { code, what, head, whole } | { said, options: [head] } | null: the item a question names,
 *     from the owner's own invoice lines; when its word fits more than one item, the items it could be
 *   polish(answer, { question, env, fetchFn }) -> { said, model: { used, tokens } }
 *   ASKS_A_DAY: the most questions one business asks in a day (the cost cap of section 3)
 */
import { ordersOf } from "./firstrun.js";
import { RULES } from "./rules.js";

export const ASKS_A_DAY = 40;
const MODEL = "claude-haiku-5-5";
const DAY = 86400000;
const dayNo = (d) => Math.floor(Date.parse(`${String(d).slice(0, 10)}T00:00:00Z`) / DAY);
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const said = (iso) => `${SHORT[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;
const usd = (cents) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };

/** Lines as a reader can find them: "lines 812, 840 and 901", or the first few and how many more. */
export function linesSaid(lines) {
  const ls = [...new Set(lines)].filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (!ls.length) return "";
  const shown = ls.slice(0, 5).map((n) => n.toLocaleString("en-US"));
  if (ls.length > 5) return `lines ${shown.join(", ")} and ${(ls.length - 5).toLocaleString("en-US")} more`;
  return ls.length === 1 ? `line ${shown[0]}` : `lines ${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`;
}
const source = (file, lines) => ({ file, lines: linesSaid(lines), count: new Set(lines).size });

// words in an account's name too common to tell one account from another
const COMMON = new Set(["the", "and", "foods", "food", "cafe", "café", "grill", "bar", "kitchen", "house", "restaurant", "supply", "co", "company", "inc", "llc", "diner", "bistro", "pizza", "catering", "market", "street", "family", "lunch", "box", "shack", "station"]);
const words = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/['’]s\b/g, "").split(/[^a-z0-9]+/).filter(Boolean);

/** The account a question names: its whole name, or a word of it no other account shares. */
export function accountIn(question, names) {
  const q = ` ${words(question).join(" ")} `;
  const whole = names.filter((n) => q.includes(` ${words(n).join(" ")} `)).sort((a, b) => b.length - a.length);
  if (whole.length) return whole[0];
  const count = new Map();
  for (const n of names) for (const w of new Set(words(n))) count.set(w, (count.get(w) ?? 0) + 1);
  const hits = names.filter((n) => words(n).some((w) => !COMMON.has(w) && w.length > 2 && count.get(w) === 1 && q.includes(` ${w} `)));
  return hits.length === 1 ? hits[0] : null;
}

// an item's own name, before its pack size: "Fryer oil, 35 lb jug" is "Fryer oil"
const headOf = (what) => String(what ?? "").split(",")[0].trim();
// one form for "glove" and "gloves", "potato" and "potatoes"
const stem = (w) => (w.length > 4 && w.endsWith("oes") ? w.slice(0, -2) : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
// words a question uses that name no item, even where an item's name holds them
const ASKING = new Set(["who", "what", "which", "when", "show", "list", "tell", "stopped", "stop", "buying", "buy", "bought", "buys", "order", "ordering", "ordered", "orders",
  "account", "accounts", "customer", "customers", "restaurant", "restaurants", "late", "less", "more", "top", "biggest", "most", "lately", "anymore", "still", "last", "year", "month", "week"]);

/**
 * The item a question names, from the owner's own invoice lines: the whole of an item's own name ("fryer oil"),
 * or a word of it no other item's name shares ("gloves"). When the word is in more than one item's name
 * ("chicken": breast or thighs), the items it could be, so Hubris asks which instead of guessing.
 */
export function itemIn(question, rows = []) {
  const items = new Map();
  for (const r of rows) if (r.what) items.set(r.code ?? r.what, r.what);
  const q = words(question).map(stem);
  const qs = ` ${q.join(" ")} `;
  const heads = [...items].map(([code, what]) => ({ code, what, head: headOf(what), w: words(headOf(what)).map(stem) })).filter((h) => h.w.length);
  const whole = heads.filter((h) => qs.includes(` ${h.w.join(" ")} `)).sort((a, b) => b.w.join(" ").length - a.w.join(" ").length);
  if (whole.length) return { code: whole[0].code, what: whole[0].what, head: whole[0].head, whole: true };
  const named = heads.filter((h) => h.w.some((w) => w.length > 3 && !ASKING.has(w) && q.includes(w)));
  if (named.length === 1) return { code: named[0].code, what: named[0].what, head: named[0].head, whole: false };
  if (!named.length) return null;
  const word = q.find((w) => named.every((h) => h.w.includes(w))) ?? null;
  const options = [...new Set(named.map((h) => h.head))];
  if (!word || options.length < 2) return null;
  return { said: words(question).find((w) => stem(w) === word) ?? word, options: options.slice(0, 4) };
}

/** True when the account was found by a word that is also in an item's name ("chicken" in Duncanville Chicken Shack). */
function foundByItemWord(question, name, rows) {
  const q = ` ${words(question).join(" ")} `;
  if (q.includes(` ${words(name).join(" ")} `)) return false;
  const itemWords = new Set(rows.flatMap((r) => words(headOf(r.what)).map(stem)));
  const qw = new Set(words(question).map(stem));
  const hit = words(name).map(stem).filter((w) => qw.has(w) && !COMMON.has(w));
  return hit.length > 0 && hit.every((w) => itemWords.has(w));
}

/**
 * A question about one item, answered from its lines on the invoices: who stopped buying it (ITEM_STOPPED), who is
 * buying less of it (ITEM_LESS), or who buys it. Never the list of late accounts, which is about every item at once.
 */
function itemAnswer(item, kind, rows, asOf, file) {
  const name = item.head.charAt(0).toLowerCase() + item.head.slice(1);
  const today = dayNo(asOf);
  const mine = rows.filter((r) => (r.code ?? r.what) === item.code && dayNo(r.when) <= today && today - dayNo(r.when) < 365);
  const lastAny = new Map();
  for (const r of rows) if (dayNo(r.when) <= today && (lastAny.get(r.who) ?? "") < r.when) lastAny.set(r.who, r.when);
  const by = new Map();
  for (const r of mine) {
    const a = by.get(r.who) ?? { who: r.who, days: new Set(), cents: 0, rows: [] };
    a.days.add(String(r.when).slice(0, 10)); a.cents += r.cents; a.rows.push(r);
    by.set(r.who, a);
  }
  const buyers = [...by.values()].map((a) => {
    const days = [...a.days].sort(), gaps = days.slice(1).map((d, i) => dayNo(d) - dayNo(days[i]));
    const last = days.at(-1);
    return { ...a, n: days.length, gap: gaps.length ? Math.round(median(gaps)) : null, last, since: today - dayNo(last),
      lastLines: a.rows.filter((r) => String(r.when).slice(0, 10) === last).map((r) => r.line) };
  }).sort((a, b) => b.cents - a.cents);
  const sourceOf = (list) => [source(file, list.flatMap((b) => b.lastLines))];
  if (!buyers.length) return { kind: "item", item: item.head, said: [`No account bought ${name} in the year to ${said(asOf)}.`], sources: [] };

  if (kind === "late") {
    const R = RULES.ITEM_STOPPED;
    const stopped = buyers.filter((b) => b.n >= R.minTimes && b.gap && b.since > R.timesGap * b.gap && b.since >= R.minDays);
    if (!stopped.length) return { kind: "item", item: item.head, said: [`No account has stopped buying ${name} as of ${said(asOf)}.`, R.says], sources: [source(file, mine.map((r) => r.line))] };
    const named = stopped.slice(0, 5).map((b) => {
      const other = lastAny.get(b.who);
      const still = other && other.slice(0, 10) > b.last ? `still orders other things from you (last order ${said(other)})` : "has ordered nothing from you since";
      return `${b.who}, last ${said(b.last)}, usually every ${plural(b.gap, "day")}, ${still}`;
    });
    const more = stopped.length > 5 ? ` and ${stopped.length - 5} more` : "";
    return { kind: "item", item: item.head,
      said: [`${stopped.length === 1 ? "One account" : `${stopped.length} accounts`} stopped buying ${name} as of ${said(asOf)}: ${named.join("; ")}${more}.`, R.says],
      sources: sourceOf(stopped.slice(0, 5)) };
  }

  if (kind === "less") {
    const R = RULES.ITEM_LESS;
    const spent = (b, from, to) => b.rows.filter((r) => { const d = today - dayNo(r.when); return d >= from && d < to; }).reduce((s, r) => s + r.cents, 0);
    const less = buyers.map((b) => ({ ...b, now: spent(b, 0, R.days), before: spent(b, R.days, 2 * R.days) }))
      .filter((b) => b.before > 0 && b.now < R.under * b.before).sort((a, b) => (b.before - b.now) - (a.before - a.now));
    if (!less.length) return { kind: "item", item: item.head, said: [`No account is buying less ${name} as of ${said(asOf)}.`, R.says], sources: [source(file, mine.map((r) => r.line))] };
    const named = less.slice(0, 5).map((b) => `${b.who}, ${usd(b.before)} down to ${usd(b.now)}`);
    const more = less.length > 5 ? ` and ${less.length - 5} more` : "";
    return { kind: "item", item: item.head,
      said: [`${less.length === 1 ? "One account" : `${less.length} accounts`} spent less on ${name} in the ${R.days} days to ${said(asOf)} than in the ${R.days} before: ${named.join("; ")}${more}.`, R.says],
      sources: sourceOf(less.slice(0, 5)) };
  }

  const total = buyers.reduce((s, b) => s + b.cents, 0);
  const named = buyers.slice(0, 5).map((b) => `${b.who}, ${usd(b.cents)}${b.gap ? `, about every ${plural(b.gap, "day")}` : ", once"}`);
  return { kind: "item", item: item.head,
    said: [`${buyers.length === 1 ? "One account" : `${buyers.length} accounts`} bought ${name} in the year to ${said(asOf)}, ${usd(total)} in all.`, `${buyers.length > 5 ? "The biggest" : buyers.length === 1 ? "It" : "They"}: ${named.join("; ")}.`],
    sources: sourceOf(buyers.slice(0, 5)) };
}

// "haven't ordered gloves lately" asks who stopped, as "stopped" does
const NOT_SINCE = /\b(haven'?t|hasn'?t|not|no longer|anymore|lately)\b/;

const ASKS = [
  { kind: "less", re: /\b(less|fewer|smaller|down|drop|dropped|dip|slow(?:er)?|shrank|shrink|lower)\b/ },
  { kind: "late", re: /\b(late|slipping|behind|overdue|quiet|stopped|lapsed|gone|missing|lost)\b/ },
  { kind: "top", re: /\b(top|biggest|largest|best|most|main)\b/ },
  { kind: "made", re: /\b(made|make|earned|proven|record|landed|won|worth|paid off|return)\b/ },
];

/** The answer to one question, from this owner's files only. */
export function askHubris({ question, inputs, calls = [], tree, now = new Date() }) {
  const q = String(question ?? "").trim();
  if (!q) return { kind: "empty", said: ["Ask me about an account or an item, who is late, your biggest accounts, or what I have made you."], sources: [] };
  const file = inputs?.files?.invoices ?? "your invoice export";
  const rows = inputs?.rows ?? [];
  const accounts = tree?.accounts ?? [];
  const asOf = tree?.asOf ?? now.toISOString().slice(0, 10);
  const lower = q.toLowerCase();
  const kind = ASKS.find((a) => a.re.test(lower))?.kind ?? null;
  const found = accountIn(q, accounts.map((a) => a.name));
  // an item's name beats one word of an account's name: "less chicken breast" is about the item, not Duncanville Chicken Shack
  const name = found && !foundByItemWord(q, found, rows) ? found : null;
  const orders = name ? ordersOf(rows.filter((r) => r.who === name)).get(name) ?? [] : [];

  if (name && orders.length) {
    const acc = accounts.find((a) => a.name === name);
    const recent = orders.filter((o) => dayNo(asOf) - dayNo(o.when) < 30);
    const year = orders.filter((o) => dayNo(asOf) - dayNo(o.when) < 365);
    const usualMonth = Math.round(year.reduce((s, o) => s + o.cents, 0) / 12);
    const monthCents = recent.reduce((s, o) => s + o.cents, 0);
    const last = orders.at(-1);
    const late = acc?.state === "slipping" ? dayNo(asOf) - dayNo(acc.last) - acc.gap : 0;
    const out = [];
    if (kind === "less" || kind === "late" || acc?.state === "slipping" || acc?.state === "lost") {
      out.push(`In the 30 days to ${said(asOf)}, ${name} ordered ${usd(monthCents)}${recent.length ? ` over ${plural(recent.length, "order")}` : ""}, against about ${usd(usualMonth)} in a usual month this past year.`);
    }
    if (acc?.state === "slipping") out.push(`It usually orders every ${acc.gap} days. Its last order was ${said(last.when)}, ${usd(last.cents)}, so it is ${plural(late, "day")} late.`);
    else if (acc?.state === "lost") out.push(`Its last order was ${said(last.when)}, ${usd(last.cents)}, and nothing has come since: ${plural(dayNo(asOf) - dayNo(last.when), "day")}.`);
    else out.push(`It usually orders every ${acc?.gap ?? "few"} days, about ${usd(median(year.map((o) => o.cents)) ?? last.cents)} an order. Its last order was ${said(last.when)}, ${usd(last.cents)}.`);
    const last3 = orders.slice(-3);
    if (last3.length === 3 && last3[0].cents > last3[1].cents && last3[1].cents > last3[2].cents) {
      out.push(`Its last three orders shrank: ${last3.map((o) => usd(o.cents)).join(", then ")}.`);
    }
    const used = [...recent, ...last3, last];
    return { kind: "account", account: name, said: out, sources: [source(file, used.flatMap((o) => o.lines))] };
  }

  // an item named, and no account: who buys it, who stopped, who buys less. Never the late list, which is about every item.
  const item = name ? null : itemIn(q, rows);
  if (item?.options) {
    const opts = item.options.map((o) => o.charAt(0).toLowerCase() + o.slice(1));
    return { kind: "which", said: [`Which ${item.said} do you mean: ${opts.slice(0, -1).join(", ")} or ${opts.at(-1)}?`], sources: [] };
  }
  if (item) return itemAnswer(item, kind ?? (NOT_SINCE.test(lower) ? "late" : null), rows, asOf, file);

  if (kind === "late") {
    const late = accounts.filter((a) => a.state === "slipping").sort((a, b) => b.yearCents - a.yearCents);
    if (!late.length) return { kind: "late", said: [`No account is late on its usual order as of ${said(asOf)}.`], sources: [source(file, rows.map((r) => r.line))] };
    const named = late.slice(0, 5).map((a) => `${a.name}, ${plural(dayNo(asOf) - dayNo(a.last) - a.gap, "day")} late (${usd(a.yearCents)} a year)`);
    const lines = late.slice(0, 5).flatMap((a) => (ordersOf(rows.filter((r) => r.who === a.name)).get(a.name) ?? []).slice(-1).flatMap((o) => o.lines));
    return { kind: "late", said: [`${plural(late.length, "account is", "accounts are")} late on ${late.length === 1 ? "its" : "their"} usual order as of ${said(asOf)}: ${named.join("; ")}.`.replace(/^1 account is/, "One account is")], sources: [source(file, lines)] };
  }

  if (kind === "top") {
    const top = [...accounts].sort((a, b) => b.yearCents - a.yearCents).slice(0, 3);
    if (!top.length) return none();
    const total = accounts.reduce((s, a) => s + a.yearCents, 0);
    const share = Math.round((top.reduce((s, a) => s + a.yearCents, 0) / (total || 1)) * 100);
    const lines = rows.filter((r) => top.some((a) => a.name === r.who) && dayNo(asOf) - dayNo(r.when) < 365).map((r) => r.line);
    return { kind: "top", said: [`Your biggest accounts this past year: ${top.map((a) => `${a.name}, ${usd(a.yearCents)}`).join("; ")}.`, `Together they are ${share}% of the ${usd(total)} your accounts ordered.`], sources: [source(file, lines)] };
  }

  if (kind === "made") {
    const graded = calls.filter((c) => c.state === "landed" || c.state === "missed");
    const landed = graded.filter((c) => c.state === "landed");
    if (!graded.length) return { kind: "made", said: ["Nothing is graded yet. A call is graded 30 days after it goes out, on the files you send after it."], sources: [] };
    const cents = landed.reduce((s, c) => s + (c.credited_cents ?? 0), 0);
    const since = graded.map((c) => c.issued_at).sort()[0];
    const bySource = new Map();
    for (const c of landed) {
      const ev = c.evidence ?? {};
      const f = ev.file ?? file;
      bySource.set(f, [...(bySource.get(f) ?? []), ...(ev.lines ?? [])]);
    }
    return {
      kind: "made",
      said: [`Since ${said(since)}, ${plural(graded.length, "call")} ${graded.length === 1 ? "was" : "were"} graded: ${landed.length} landed and ${graded.length - landed.length} missed. The ${landed.length === 1 ? "one" : landed.length} that landed made you ${usd(cents)}, counted on your later files.`],
      sources: [...bySource].map(([f, ls]) => source(f, ls)),
    };
  }
  return none();
}

function none() {
  return { kind: "none", said: ["I can only answer from your files, and they don't answer that one.", "Ask me who stopped buying an item, why an account ordered less, who is late, your biggest accounts, or what I have made you."], sources: [] };
}

// every figure in a piece of text: dollars, percentages and counts
const figures = (s) => (String(s).match(/\$?\d[\d,]*(?:\.\d+)?%?/g) ?? []).map((x) => x.replace(/,/g, ""));

/**
 * The plain answer reworded by a language model, if Hagen has switched it on. Every figure in the
 * rewording must already be in the answer; otherwise, or on any failure, the plain answer stands.
 */
export async function polish(answer, { question, env = {}, fetchFn = globalThis.fetch } = {}) {
  const plain = { said: answer.said, model: { used: false, tokens: 0 } };
  if (env.HUBRIS_ASK_MODEL !== "on" || !env.ANTHROPIC_API_KEY || answer.kind === "none" || answer.kind === "empty") return plain;
  try {
    const res = await fetchFn("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: MODEL, max_tokens: 300,
        system: "You are Hubris, a plain-spoken assistant to the owner of a wholesale business. Reword the answer below so it reads naturally as a reply to the owner's question. Use only the figures, names and dates it gives; add no figure, no advice and no claim. At most three short sentences. No exclamation marks.",
        messages: [{ role: "user", content: `Question: ${question}\n\nAnswer:\n${answer.said.join(" ")}` }],
      }),
    });
    if (!res.ok) return plain;
    const body = await res.json();
    const text = String(body?.content?.find?.((c) => c.type === "text")?.text ?? "").trim();
    const tokens = (body?.usage?.input_tokens ?? 0) + (body?.usage?.output_tokens ?? 0);
    const allowed = new Set(figures(answer.said.join(" ")));
    if (!text || text.includes("!") || figures(text).some((x) => !allowed.has(x))) return { ...plain, model: { used: false, tokens } };
    return { said: text.split(/(?<=\.)\s+/), model: { used: true, tokens } };
  } catch {
    return plain;
  }
}
