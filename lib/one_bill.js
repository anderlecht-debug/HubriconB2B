/**
 * One supplier bill, or two (docs/build/ONTOLOGY.md, "A file with no numbers"). Nothing in an export without bill numbers says that a
 * bill put right or moved to another day is the one they had, so of each new bill the likeliest one it may be (lib/file_picture.js
 * twiceOf) is asked about, and both count until the owner presses. Sales with no numbers never come to this (lib/whole_set.js):
 *
 *   one bill    the newer takes the place. The other is kept beside it, out of every sum, and pressing Undo brings it back
 *   two bills   both stay, and those two are never asked about again
 *
 * What waits and what they said is on the setup, bill_pairs: { n, ask: [pair], said: [{ ...pair, is, on }] }, a pair being
 *   { id, who, file, lines: [{ what, was: { day, cents }, now: { day, cents } }], either?, or? }
 * either: what they had came in a file that reaches past this one, so which is the newer is theirs to say too. or: the same item
 * more than once on the day they had, any of which it may be. quiet: as likely the next order, so it is named on that
 * supplier's page, and asked nowhere (lib/file_picture.js mayBeOf). A question stands while both bills do, however either was put right since.
 *
 *   withFound(pairs, twice, file) -> pairs                those a file brought (addFile's did.twice), but what was answered before
 *   toldApart(pairs, rows, last) -> pairs            without those a file settles: it has both
 *   knownDays(pairs) -> (who, day, wasDay) => true where they are asked about those two days, or said they are one
 *   settled(rows, pairs) -> rows                   what they said, held to lines that came back: the same rows where none did
 *   openBills(rows, pairs) -> [pair]               the questions still standing, with their lines as they stand now
 *   pressed(rows, pairs, { id, is, on }) -> { rows, pairs, said } or { say }      is: one, old, or0.., two, undo
 *   keptBills(rows, pairs) -> pairs                without the questions that no longer stand
 *   twiceSaid(rows, pairs) -> one line with no amounts, "" where nothing waits
 *   pairsHtml(inputs, { of, day, may, quiet }) -> the questions, one press each. of: only those of these names, by (who) => true
 * Pure.
 */
import { businessKey } from "./importer.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
/** So many wait or are remembered, at most: the oldest go first. */
const MOST = 400, MOST_QUIET = 1000;
const fold = (s) => String(s ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const usd = (c) => `${c < 0 ? "-" : ""}$${(Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dayOf = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const sigOf = (who, what, x) => [businessKey(who), fold(what), x.day, x.cents].join("|");
const rowSig = (r) => sigOf(r.supplier, r.what, { day: r.when, cents: r.cents });
const pairSig = (who, l) => `${sigOf(who, l.what, l.was)}>${sigOf(who, l.what, l.now)}`;
const of = (pairs) => ({ n: 0, ask: [], said: [], ...pairs });

/** Where each line stands: at its own place, or in the one that took it, whether put right since or said to be one bill. */
function placesOf(rows) {
  const own = new Map(), under = new Map(), put = (m, k, i) => (m.get(k) ?? m.set(k, []).get(k)).push(i);
  const below = (r, i) => { for (const x of [r.over?.row, ...(r.out ?? []).filter((o) => o.one)]) if (x) { put(under, rowSig(x), i); below(x, i); } };
  rows.forEach((r, i) => { put(own, rowSig(r), i); below(r, i); });
  return { own, under };
}
const placeOf = (at, sig, taken) => (at.own.get(sig) ?? []).find((i) => !taken.has(i)) ?? (at.under.get(sig) ?? []).find((i) => !taken.has(i));

/** The pair's lines as they stand, each with the place of both: a line one of whose sides is gone is left out. */
function standing(rows, at, p) {
  const taken = new Set(), as = (i) => ({ day: rows[i].when, cents: rows[i].cents });
  const find = (what, x) => { const i = placeOf(at, sigOf(p.who, what, x), taken); if (i != null) taken.add(i); return i; };
  const lines = p.lines.flatMap((l) => { const now = find(l.what, l.now), was = now == null ? null : find(l.what, l.was); return was == null ? [] : [{ what: l.what, was: as(was), now: as(now), at: [was, now] }]; });
  const or = (p.or ?? []).flatMap((x) => { const i = find(p.lines[0].what, x); return i == null ? [] : [{ ...as(i), at: i }]; });
  return lines.length ? { ...p, lines, or } : null;
}
export function openBills(rows, pairs) {
  const { ask } = of(pairs);
  if (!ask.length || !rows?.length) return [];
  const at = placesOf(rows);
  return ask.map((p) => standing(rows, at, p)).filter(Boolean);
}
const plain = ({ or, ...p }) => ({ ...p, lines: p.lines.map(({ at: _at, ...l }) => l), ...(or?.length ? { or: or.map(({ at: _at, ...x }) => x) } : {}) });
export function keptBills(rows, pairs) {
  return pairs?.ask?.length ? { ...pairs, ask: openBills(rows, pairs).map(plain) } : pairs;
}

export function withFound(pairs, found, file) {
  const had = of(pairs), known = new Set([...had.ask, ...had.said].flatMap((p) => p.lines.map((l) => pairSig(p.who, l))));
  const news = (found ?? []).filter((p) => !p.lines.every((l) => known.has(pairSig(p.who, l)))).map((p, i) => ({ id: `s${had.n + i + 1}`, file, ...p }));
  if (!news.length) return pairs;
  // one asked about now is no longer only named
  const loud = new Set(news.filter((p) => !p.quiet).flatMap((p) => p.lines.map((l) => sigOf(p.who, l.what, l.now)))), ask = [...news, ...had.ask].filter((p) => !p.quiet || !p.lines.some((l) => loud.has(sigOf(p.who, l.what, l.now))));
  return { ...had, n: had.n + news.length, ask: [...ask.filter((p) => !p.quiet).slice(0, MOST), ...ask.filter((p) => p.quiet).slice(0, MOST_QUIET)] };
}

/**
 * Without those a file answers by itself, rows being its own lines: one that has both, each as it stands, has two. So has one that goes on
 * past every day they had (last) and still has the earlier of a pair only named.
 */
export function toldApart(pairs, rows, last = "") {
  const had = of(pairs);
  if (!had.ask.length) return pairs;
  const has = new Set(rows.map((r) => rowSig(r))), later = Boolean(last) && rows.some((r) => r.when > last);
  const ask = had.ask.filter((p) => !p.lines.every((l) => has.has(sigOf(p.who, l.what, l.was)) && ((later && p.quiet) || has.has(sigOf(p.who, l.what, l.now)))));
  return ask.length === had.ask.length ? pairs : { ...had, ask };
}

/** Of two places the one that goes is kept in the one that stays. */
function join(rows, stay, go) {
  const k = rows[stay], first = { ...rows[go], one: true }, row = { ...k, out: [first, ...(k.out ?? [])] };
  // what the last file did to it is still taken back out by itself (lib/file_history.js takeOut)
  if (k.last && k.last !== "new" && "out" in k.last) row.last = { ...k.last, out: [first, ...(k.last.out ?? [])] };
  rows[stay] = row; rows[go] = null;
}
/** The two days of a customer they are asked about, or said are one: what else comes for those days is most likely the rest of it. */
export function knownDays(pairs) {
  const { ask, said } = of(pairs), days = new Set([...ask.filter((p) => !p.quiet), ...said.filter((p) => p.is !== "two")].map((p) => `${businessKey(p.who)}|${p.lines[0].now.day}|${p.lines[0].was.day}`));
  return (who, day, wasDay) => days.has(`${who}|${day}|${wasDay}`);
}
/** Which side of a line stays, and which goes, by what they pressed. */
const other = (is) => (/^or\d$/.test(is) ? +is.slice(2) : null);
const sides = (p, is) => p.lines.map((l) => (is === "old" ? [l.was, l.now] : [l.now, other(is) == null ? l.was : p.or?.[other(is)]]));
const inDays = (rows) => rows.filter(Boolean).sort((a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : a.line - b.line));

export function settled(rows, pairs) {
  const said = of(pairs).said.filter((p) => p.is !== "two");
  if (!said.length || !rows?.length) return rows;
  let next = rows, at = placesOf(rows), any = false;
  for (const p of said) for (const [i, [stays, goes]] of sides(p, p.is).entries()) {
    if (!stays || !goes) continue;
    const what = p.lines[i].what, stay = placeOf(at, sigOf(p.who, what, stays), new Set()), sig = sigOf(p.who, what, goes);
    if (stay == null) continue;
    // one that went before is gone already: another just like it is only that one again where the last file brought it
    const gone = (at.under.get(sig) ?? []).includes(stay), go = (at.own.get(sig) ?? []).find((k) => k !== stay && (!gone || rows[k].last === "new"));
    if (go == null) continue;
    if (!any) { next = [...rows]; any = true; }
    join(next, stay, go);
    next = next.filter(Boolean); at = placesOf(next); rows = next;
  }
  return any ? inDays(next) : rows;
}

export function pressed(rows, pairs, { id, is, on }) {
  const had = of(pairs), gone = { say: "That is answered already." };
  if (is === "undo") {
    const p = had.said.find((x) => x.id === id);
    if (!p) return gone;
    const { is: was, on: _on, ...ask } = p, next = [...rows];
    if (was !== "two") for (const [i, [, goes]] of sides(p, was).entries()) {
      const sig = sigOf(p.who, p.lines[i].what, goes ?? {}), here = next.findIndex((r) => r.out?.some((o) => o.one && rowSig(o) === sig));
      if (here < 0) return { say: "One of the two has changed since, so I can't bring the other back. Send the file it came in again." };
      const k = next[here], n = k.out.findIndex((o) => o.one && rowSig(o) === sig), { one: _one, ...back } = k.out[n], without = (xs) => { const out = xs.filter((o) => !(o.one && rowSig(o) === sig)); return out.length ? out : null; };
      const row = { ...k }, out = without(k.out);
      if (out) row.out = out; else delete row.out;
      if (k.last && k.last !== "new" && k.last.out) row.last = { ...k.last, out: without(k.last.out) };
      next[here] = row; next.push(back);
    }
    return { rows: was === "two" ? rows : inDays(next), pairs: { ...had, ask: [ask, ...had.ask], said: had.said.filter((x) => x !== p) }, said: "Both count again, until you say." };
  }
  const p = openBills(rows, { ...had, ask: had.ask.filter((x) => x.id === id) })[0];
  if (!p || !(is === "one" || is === "old" || is === "two" || p.or[other(String(is))])) return gone;
  const next = [...rows];
  if (is !== "two") for (const l of p.lines) { const [was, now] = l.at, go = other(is) != null ? p.or[other(is)].at : is === "old" ? now : was; join(next, is === "old" ? was : now, go); }
  const after = is === "two" ? rows : inDays(next), kept = { ...had, ask: had.ask.filter((x) => x.id !== id), said: [{ ...plain(p), is, on }, ...had.said].slice(0, MOST) };
  return { rows: after, pairs: keptBills(after, kept), said: outcome(p, is) };
}

const total = (xs) => usd(xs.reduce((t, x) => t + x.cents, 0));
const side = (p, k) => `${total(p.lines.map((l) => l[k]))} on ${dayOf(p.lines[0][k].day)}`;
const orSide = (x) => `${usd(x.cents)} on ${dayOf(x.day)}`;
function outcome(p, is) {
  if (is === "two") return `Two bills, and both count: ${p.who}, ${side(p, "was")} and ${side(p, "now")}.`;
  const out = other(is) != null ? orSide(p.or[other(is)]) : side(p, is === "old" ? "now" : "was");
  return `One bill: ${p.who}, ${side(p, is === "old" ? "was" : "now")}. ${out} no longer counts.`;
}
const listed = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
/** Those that are asked, not only named. */
export const asked = (open) => open.filter((p) => !p.quiet);
export function twiceSaid(rows, pairs) {
  const open = asked(openBills(rows, pairs));
  if (!open.length) return "";
  const who = [...new Set(open.map((p) => p.who))], n = open.length;
  return `${n.toLocaleString("en-US")} ${n === 1 ? "bill" : "bills"} may be counted twice, for ${who.length > 4 ? `${who.slice(0, 3).join(", ")} and ${who.length - 3} more` : listed(who)}, so the total may be too high. ${who.length === 1 ? "The question is on that page" : "The questions are on their pages"}.`;
}

const press = (p, is, says) => `<button type="button" class="ow-save" data-bill="${esc(p.id)}" data-bill-is="${is}">${esc(says)}</button>`;
function question(p) {
  const what = [...new Set(p.lines.map((l) => l.what))], items = what.length > 4 ? `${what.slice(0, 3).join(", ")} and ${what.length - 3} more` : listed(what);
  const had = listed([side(p, "was"), ...(p.or ?? []).map(orSide)]).replace(/ and ([^,]*)$/, p.or?.length ? " or $1" : " and $1");
  const one = p.or?.length ? [["one", `One bill, in place of ${side(p, "was")}`], ...p.or.map((x, i) => [`or${i}`, `One bill, in place of ${orSide(x)}`])]
    : p.either ? [["one", `One bill, ${side(p, "now")}`], ["old", `One bill, ${side(p, "was")}`]] : [["one", "One bill"]];
  const takes = p.or?.length || p.either ? "" : ` If it is one, ${side(p, "now")} takes the place.`;
  return `<li><p><b>${esc(p.who)}</b>, ${esc(items)}: you had ${esc(had)}, and ${esc(p.file ?? "a newer file")} has ${esc(side(p, "now"))}.${esc(takes)}</p><p class="ow-row">${one.map(([is, says]) => press(p, is, says)).join(" ")} ${press(p, "two", "Two bills")}</p></li>`;
}
/** Named, not asked: one line each, folded where there are more than two. */
function quietly(open, may) {
  const short = (d) => dayOf(d).replace(/, \d{4}$/, "");
  const day = (l, k) => (l.was.day.slice(0, 4) === l.now.day.slice(0, 4) ? short(l[k].day) : dayOf(l[k].day));
  const line = (p) => { const [l] = p.lines; return may ? `<li><p>${esc(day(l, "now"))}, ${total(p.lines.map((x) => x.now))} came with no bill number. If it's the ${esc(day(l, "was"))} bill of ${total(p.lines.map((x) => x.was))} changed, it's counted twice.</p><p class="ow-row">${press(p, "one", "One bill")} ${press(p, "two", "Two bills")}</p></li>`
    : `<li><p>${esc(day(l, "now"))} came with no bill number. If it's the ${esc(day(l, "was"))} bill changed, it's counted twice.</p></li>`; };
  if (!open.length) return "";
  const list = `<ul class="os-q">${open.map(line).join("")}</ul>`;
  return open.length > 2 ? `<details class="os-q-d"><summary>${open.length.toLocaleString("en-US")} bills came with no bill number and may be earlier ones changed</summary>${list}</details>` : list;
}
export function pairsHtml(inputs, { of: mine = null, day = null, may = true, quiet = false } = {}) {
  const pairs = inputs?.setup?.bill_pairs;
  if (!pairs) return "";
  const rows = (inputs.bills ?? []).filter((r) => !r.paper && !r.made), here = (p) => !mine || mine(p.who), all = openBills(rows, pairs).filter(here), open = asked(all), named = quiet ? all.filter((p) => p.quiet) : [];
  const done = may && day ? of(pairs).said.filter((p) => p.on === day && here(p)).slice(0, 3) : [];
  if (!open.length && !named.length && !done.length) return "";
  return `<div class="os" data-bills>${open.length ? `<p>${open.length === 1 ? "This may be one bill, counted twice." : `Each of these ${open.length} may be one bill, counted twice.`} The file has no numbers to tell by, so both count until ${may ? "you say" : "the owner says"}.</p>` : ""}`
    + (open.length && may ? `<ul>${open.map(question).join("")}</ul>` : "")
    + quietly(named, may)
    + done.map((p) => `<p class="os-done">${esc(outcome(p, p.is))} ${press(p, "undo", "Undo")}</p>`).join("")
    + '<p role="status" data-bill-said hidden></p></div>';
}
