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
 *   polish(answer, { question, env, fetchFn }) -> { said, model: { used, tokens } }
 *   ASKS_A_DAY: the most questions one business asks in a day (the cost cap of section 3)
 */
import { ordersOf } from "./firstrun.js";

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

const ASKS = [
  { kind: "less", re: /\b(less|fewer|smaller|down|drop|dropped|dip|slow(?:er)?|shrank|shrink|lower)\b/ },
  { kind: "late", re: /\b(late|slipping|behind|overdue|quiet|stopped|lapsed|gone|missing|lost)\b/ },
  { kind: "top", re: /\b(top|biggest|largest|best|most|main)\b/ },
  { kind: "made", re: /\b(made|make|earned|proven|record|landed|won|worth|paid off|return)\b/ },
];

/** The answer to one question, from this owner's files only. */
export function askHubris({ question, inputs, calls = [], tree, now = new Date() }) {
  const q = String(question ?? "").trim();
  if (!q) return { kind: "empty", said: ["Ask me about an account, who is late, your biggest accounts, or what I have made you."], sources: [] };
  const file = inputs?.files?.invoices ?? "your invoice export";
  const rows = inputs?.rows ?? [];
  const accounts = tree?.accounts ?? [];
  const asOf = tree?.asOf ?? now.toISOString().slice(0, 10);
  const lower = q.toLowerCase();
  const kind = ASKS.find((a) => a.re.test(lower))?.kind ?? null;
  const name = accountIn(q, accounts.map((a) => a.name));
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
  return { kind: "none", said: ["I can only answer from your files, and they don't answer that one.", "Ask me why an account ordered less, who is late, your biggest accounts, or what I have made you."], sources: [] };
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
