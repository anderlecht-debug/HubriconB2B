/**
 * What came in and what it changed, drawn (docs/build/TOGETHER.md): the whole business on one drawing, lit where one file
 * moved it, with every stage of the way under it to open. The drawing is lib/build_page.js wiring(), the same one a single
 * piece of software stands on, so the owner meets one picture everywhere.
 *
 *   stagesOf(rec, { asked, href })   each stage as { key, name, line, ms, more }: what was done, in a sentence, and its detail
 *   movedScreen({ files, rec, w, asked, hermes, href, all, outs, first, soft })   the screen. all: everything that came in (lib/came_in.js); outs: what was
 *                                    taken out (lib/files_sent.js outsOf); first: nobody asked for one file, so the list stands over the drawing; soft: how much software is on, null where it is none this person may open
 *   passing(rec, { done, href })     the same while a file is on its way, from what the server has said so far (wayOf)
 *   trailScreen(t, { href })         one thing followed from the lines of the files to Today (lib/together.js trailOf)
 *   secs(ms)                         the time a stage took, as measured
 *
 * Pure: strings in, a string out. The browser loads it, so it imports nothing but the drawing, the icons and the day words.
 */
import { drawn } from "./ai_gate.js";
import { outPanel } from "./pile_page.js";
import { wiring } from "./build_page.js";
import { SYSTEMS, glyph, listTile, tile } from "./icons.js";
import { calledNumber, numberPress } from "./number_words.js";
import { dayShort } from "./ontology_page.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n$ = (n) => Number(n).toLocaleString("en-US"), many = (n, one, more = `${one}s`) => `${n$(n)} ${n === 1 ? one : more}`;
const listed = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const low = (s) => s.charAt(0).toLowerCase() + s.slice(1), up = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const secs = (ms) => (ms == null ? "" : ms < 95 ? "under 0.1 s" : `${(ms / 1000).toFixed(1)} s`);

/** What each kind of file is called, and one of what it holds. */
export const CALLED = { invoices: "Invoices", bills: "Supplier bills", purchase_orders: "Purchase orders", stock_count: "Stock count", receivables: "What customers owe", statement: "Bank statement" };
/** One of them, with what it is of the business on its day. */
const STANDS = { purchase_orders: "A file of purchase orders", stock_count: "A stock count", receivables: "A list of what customers owe" };
/** Said of what was read only: a column nobody reads may well have changed. A picture from an earlier release did not say which it read. */
const whole = (rec) => rec.read?.unread?.length === 0;
/** What a column was read as, in words. */
const HOLDS = { who: "the customer", whoNo: "the customer's number", when: "the day", what: "the product", words: "the product's words", code: "the product code", qty: "how many", unitCents: "the price each", cents: "the amount",
  invoice: "the invoice number", due: "the day it is due", paid: "the day it was paid", open: "what is still open", owing: "what is left to pay", type: "what kind of line it is", status: "whether it was voided", supplier: "the supplier", bill: "the bill number",
  onHand: "how many are on the shelf", counted: "the day it was counted", casePack: "how many to a case", minOrder: "the least you can order", quotedLead: "the days they quote", po: "the order number", ordered: "the day you ordered", received: "the day it arrived", got: "how many arrived", rest: "how many are still to come", unit: "what it is counted in", pack: "how many are in one", state: "whether it still stands" };

/** The stages in the order the work happens, each under the system whose job it is. */
export const STAGES = [["read", "Read", "hubris"], ["beside", "Set beside what you had", "hubris"], ["joined", "Names joined", "poneglyph"], ["map", "Laid on your map", "poneglyph"], ["lists", "Your software worked out again", "argo"], ["today", "On Today", "hubris"]];

/** So many of a kind; of lines, on how many papers they came as well: "1,098 supplier bill lines from 317 bills". */
const papers = (k, n) => (n ? ` from ${many(n, k.docs.called[0], k.docs.called[1])}` : "");
const counted = (k, n) => `${n$(n)} ${low(n === 1 ? k.called[0] : k.called[1])}${k.docs && n === k.news ? papers(k, k.docs.news) : ""}`;
/** Nothing at all had come in before this file. One kept by an earlier release says only that it was the first of its kind. */
const began = (rec) => Boolean(rec.began ?? rec.first);
/** What a file did to one list. One that stayed on it with another amount changed: it never came on. */
export const movedSaid = (l) => [l.on ? `${n$(l.on)} came on` : "", l.off ? `${n$(l.off)} went off` : "", l.changed ? `${n$(l.changed)} changed` : ""].filter(Boolean).join(", ");
/** How many things Today counted, named here or not. */
export const onToday = (t) => Math.max(t?.all ?? 0, t?.gaps?.length ?? 0);
/** The same in a box of the drawing, where two short lines are all there is room for: "11 today: 5 new, 3 gone, 2 changed". */
export const todaySaid = (n, l) => { const moved = l && [l.on ? `${n$(l.on)} new` : "", l.off ? `${n$(l.off)} gone` : "", l.changed ? `${n$(l.changed)} changed` : ""].filter(Boolean).join(", "); return `${n$(n)} today${moved ? `: ${moved}` : ""}`; };
const names = (xs, kind, href) => xs.map(([key, title]) => `<a href="${esc(href({ thing: kind, key, trail: 1 }))}">${esc(title)}</a>`).join(", ");
const table = (head, rows) => `<table class="mv-t"><thead><tr>${head.map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;

const dayLong = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
/** Lines dated after today, nearly always a slip: how many, for which days, and whether they count yet. */
const aheadSaid = (a) => (a ? ` ${many(a.n, "line")} ${a.n === 1 ? "is" : "are"} dated ahead (${dayLong(a.from)}${a.to > a.from ? ` to ${dayLong(a.to)}` : ""}). ${a.waits ? (a.n === 1 ? "It isn't counted until its day comes." : "They aren't counted until their day comes.") : a.n === 1 ? "It is on your map and in its totals already." : "They are on your map and in its totals already."}` : "");
/** What was not read. A column of numbers of something is said to be that: a change in it is not nothing. */
function unreadSaid(r, said = []) {
  const nums = (r.numbers ?? []).filter((h) => !said.includes(h)), rest = (r.unread ?? []).filter((h) => !nums.includes(h) && !said.includes(h)), more = r.unreadMore ? [`${n$(r.unreadMore)} more`] : [];
  return (rest.length || more.length ? `<p>Not read: ${esc(listed([...rest, ...more]))}. Nothing here uses ${rest.length + more.length === 1 && !r.unreadMore ? "that column, so a change in it is" : "those columns, so a change in them is"} not seen.</p>` : "")
    + (nums.length ? `<p data-numbers>Not read either: ${esc(listed(nums))}, which ${nums.length === 1 ? "looks like a number" : "look like numbers"} for something. ${r.cols.some(([k]) => ["invoice", "bill", "po"].includes(k)) ? "Your lines are told apart by the number that was read." : "Without one, a line you correct later is counted as another line."}</p>` : "");
}
/** A name that could be two companies they have: asked, and counted as neither until they say. */
const eitherSaid = (kinds) => kinds.flatMap((k) => k.asks ?? []).map(([name, of]) => ` ${name} could be ${listed(of).replace(/ and ([^,]*)$/, " or $1")}, so it isn't counted until you say which.`).join("");
/** The number a file's lines go by, where its heading alone can't say, and the way to change what was said of it. */
const choicesSaid = (kind, choices) => choices.map((c) => `<p class="mv-f mv-n"><span>${c.is ? `${esc(c.heading)} is read as ${esc(calledNumber(kind))}, so a line you correct later replaces the old one.` : `${esc(c.heading)} isn't ${esc(calledNumber(kind))}, as you said${choices.some((x) => x.is) ? "" : ", so these lines are read without one"}.`}</span> ${numberPress({ kind, heading: c.heading, is: !c.is })}</p>`).join("") + (choices.length ? `<p class="mv-f" role="status" data-number-said hidden></p>` : "");
const usd = (c) => `${c < 0 ? "-" : ""}$${(Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const lineOf = (x) => [x.who, x.what, x.no].filter(Boolean).join(", ");
/** Every line put right, as it was and as it is now: "1 corrected" alone would leave them to find out which. */
function putSaid(b) {
  const at = (c, day) => esc(`${usd(c)} on ${dayLong(day)}`);
  const rows = (b.put ?? []).map((x) => [esc(lineOf(x)), at(x.wasCents, x.wasDay), at(x.cents, x.day)]);
  return (rows.length ? table(["Corrected", "You had", "Now"], rows) : "") + (b.putMore ? `<p>And ${n$(b.putMore)} more.</p>` : "")
    + (b.apart?.length ? `<p>Both count again: ${esc(b.apart.map((x) => `${lineOf(x)}, ${usd(x.wasCents)} and ${usd(x.cents)}`).join("; "))}.</p>` : "");
}
const many$ = (xs) => esc(xs.map((x) => `${x.what}, ${usd(x.cents)} on ${dayLong(x.day)}`).join("; "));
/** A file with no numbers took the place of its days: what went and what came, by customer (lib/file_picture.js). */
function wentSaid(b) {
  if (!b.out?.length) return "";
  const whos = [...new Set(b.out.map((x) => x.who))];
  return table(["Who", "Went, as it is not in this file", "Came"], whos.map((w) => [esc(w), many$(b.out.filter((x) => x.who === w)), many$((b.came ?? []).filter((x) => x.who === w)) || "Nothing"])) + (b.outN > b.out.length ? `<p>And ${n$(b.outN - b.out.length)} more went.</p>` : "");
}
const SAY = {
  read(r, rec, { choices = [] } = {}) {
    const cols = r.cols.filter(([k]) => HOLDS[k]);
    return { line: `${many(r.lines, "line")} read${r.saw > r.lines ? ` of ${n$(r.saw)} in the file` : ""}${cols.length ? `, by ${r.unread?.length ? `${n$(cols.length)} of its ${many(cols.length + r.unread.length + (r.unreadMore ?? 0), "column")}` : many(cols.length, "column")}` : ""}.`,
      more: (cols.length ? table(["In your file", "Read as"], cols.map(([k, h]) => [esc(h), esc(HOLDS[k])])) : "") + (r.left.length ? `<ul class="mv-l">${r.left.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p>${r.unread?.length === 0 ? "Nothing in it was left out." : "No line was left out."}</p>`)
        + unreadSaid(r, choices.map((c) => c.heading)) };
  },
  beside(b, rec) {
    if (b.first) return { line: `${rec.kind === "invoices" ? "Your first invoices" : "The first of its kind"}: nothing was here before to set beside it.`, more: "" };
    if (b.swap) return { line: `It takes the place of ${b.was || "the last one"}: ${[b.changed ? `${b.changed.toLocaleString("en-US")} changed` : "", b.added ? `${b.added.toLocaleString("en-US")} new` : "", b.gone ? `${b.gone.toLocaleString("en-US")} not in this one` : ""].filter(Boolean).join(", ") || (whole(rec) ? "every line is as it was" : "every line is as it was, in the columns that are read")}.${b.kept ? ` ${many(b.kept, "item")} ${b.kept === 1 ? "was" : "were"} counted later in ${b.was || "the last one"}, so ${b.kept === 1 ? "that figure stays" : "those figures stay"}.` : ""}`, more: `<p>${STANDS[rec.kind] ?? "This file"} is how things stood on its day, so the newest one is the one that counts.</p>` };
    const one = b.changed === 1 && b.put?.length ? b.put[0] : null;
    const said = [b.added ? `${n$(b.added)} new` : "", b.changed ? `${n$(b.changed)} you had, corrected${one && one.cents !== one.wasCents ? ` from ${usd(one.wasCents)} to ${usd(one.cents)}` : ""}` : "", b.outN ? `${n$(b.outN)} you had, not in this file, gone` : "", b.here ? `${n$(b.here)} you had already, counted once` : ""].filter(Boolean);
    return { line: b.added || b.changed || b.outN ? `${up(said.join(", "))}.` : `Every line was here already. Nothing was counted twice, and nothing${whole(rec) ? "" : " that is read"} changed.`,
      more: `${putSaid(b)}${wentSaid(b)}<p>You had ${many(b.had, "line")}, and have ${n$(b.now)} now.${b.stay ? ` ${many(b.stay, "line")} you sent before for those days ${b.stay === 1 ? "is" : "are"} not in this file, and ${b.stay === 1 ? "stays" : "stay"}.` : ""}</p>` };
  },
  joined(j, rec, { asked, href }) {
    const ask = asked ? `${many(asked, "pair")} of names might be one, and ${asked === 1 ? "waits" : "wait"} for you.` : "";
    return { line: j.n ? `${many(j.n, "name")} found to be one you already have.` : `No name was written two ways.`, asks: Boolean(asked),
      more: (j.names.length ? table(["Written as", "Read as"], j.names.map(([k, a, b]) => [esc(a), `${tile(k, "s")}${esc(b)}`])) : "") + (j.n > j.names.length ? `<p>And ${n$(j.n - j.names.length)} more.</p>` : "") + (ask ? `<p>${esc(ask)} <a href="${esc(href({}))}">Say which</a></p>` : "") };
  },
  map(m, rec, { href }) {
    if (!m.kinds.length) return { line: `${rec.kind === "statement" ? "Kept beside your map. A bank statement is not drawn on it yet." : "Nothing on your map comes from this file."}${aheadSaid(m.ahead)}`, more: "" };
    const news = m.kinds.filter((k) => k.news), touched = m.kinds.filter((k) => k.touched);
    return { line: `${news.length ? `${up(listed(news.slice(0, 3).map((k) => counted(k, k.news))))} ${rec.first ? `${news.length === 1 && news[0].news === 1 ? "is" : "are"} on it now` : "it didn't have"}${news.length > 3 ? `, and more` : ""}.` : touched.length ? `Nothing new on it. ${up(listed(touched.slice(0, 3).map((k) => counted(k, k.touched))))} updated.` : rec.beside?.changed || rec.beside?.added ? "What changed in the file is kept with its lines, and moved nothing your map shows." : "Nothing on it moved."}${eitherSaid(m.kinds)}${aheadSaid(m.ahead)}`,
      more: table(["On your map", "Now", "New", "Updated", began(rec) ? "Such as" : "Which"], m.kinds.map((k) => [`${tile(k.kind, "s")}${esc(k.called[1])}`, n$(k.now) + (k.docs ? papers(k, k.docs.now) : ""), k.news ? n$(k.news) : "", k.touched ? n$(k.touched) : "", (k.news || k.touched) && k.names.length ? names(k.names.slice(0, 3), k.kind, href) + ((k.news || k.touched) > 3 ? " and more" : "") : ""]))
        + (m.links.length ? `<p>Joined to each other: ${esc(listed(m.links.map(([, , n, says]) => `${low(says)} (${n$(n)})`)))}.</p>` : "") };
  },
  lists(l, rec, { href, soft = l.soft ?? 0 }) {
    if (!l.of && soft) return { line: soft === 1 ? "Your software works on it." : `Your ${n$(soft)} pieces of software work on it.`, more: `<p><a href="#built">Your software</a></p>` };
    if (!l.of && soft === null) return { line: null, more: "" };   // nothing they may open, which is not the same as nothing built
    if (!l.of) return { line: "Nothing is built yet, so there was nothing to work out again.", more: `<p><a href="#built">Say what you need, in your own words</a></p>` };
    const moved = l.rows.filter((x) => x.on || x.off || x.changed || x.on === null), fresh = !moved.length && l.rows.some((x) => x.start), held = l.rows.filter((x) => ["held", "recalled", "needs"].includes(x.state));
    const how = (x) => (x.state === "held" ? "Held: it can't be worked out on these files" : x.state === "recalled" ? "Showing its earlier version, which still works" : x.state === "needs" ? `Waiting for ${x.why ?? "a file"}` : x.start ? "Followed from this file on" : x.on === null ? "Too long to follow line by line" : movedSaid(x) || "Same as before");
    const who = (x) => [...(x.names ?? []).slice(0, 3).map(([, t]) => t), ...(x.names?.length ? [] : (x.gone ?? []).slice(0, 3).map(([, t]) => `${t} (off)`))].join(", ");
    const some = (xs, one, more) => (xs.length ? ` ${listed(xs.slice(0, 2).map((x) => x.name))}${xs.length > 2 ? ` and ${n$(xs.length - 2)} more` : ""} ${xs.length === 1 ? one : more}.` : ""), is = (st) => held.filter((x) => x.state === st), did = l.of - is("held").length;
    const all = did < l.of ? `${n$(did)} of ${l.of} ${did === 1 ? "was" : "were"}` : l.of === 1 ? "It was" : `All ${l.of} were`;
    return { line: `${fresh ? `${all} worked out on it. From here on, what comes on and goes off is followed` : moved.length ? `${n$(moved.length)} of ${l.of} changed` : `${all} looked at again, and nothing on ${l.of === 1 ? "it" : "them"} changed`}.${some(is("held"), "is held and shows nothing", "are held and show nothing")}${some(is("recalled"), "shows its earlier version", "show their earlier versions")}${some(is("needs"), "waits for a file", "wait for a file")}`,
      more: table(["What we built", "Today", "What changed", "Which"], [...moved, ...l.rows.filter((x) => !moved.includes(x))].map((x) => [`${listTile(x.name, "s")}<a href="${esc(href({ tool: x.name }))}">${esc(x.name)}</a>`, ["held", "needs"].includes(x.state) ? "" : n$(x.n), esc(how(x)), esc(who(x))])) };
  },
  today(t, rec, { href }) {
    const fresh = t.gaps.filter((g) => g[2]), show = fresh.length ? fresh : t.gaps;
    return { line: !t.gaps.length ? (t.gone.length ? `Nothing needs you now. ${many(t.gone.length, "thing")} from before ${t.gone.length === 1 ? "is" : "are"} no longer there.` : "Nothing needs you because of it.")
        : fresh.length ? `${many(fresh.length, "thing")} ${fresh.length === 1 ? "needs you that wasn't" : "need you that weren't"} on Today before.` : t.gaps[0][2] == null ? `${many(onToday(t), "thing")} ${onToday(t) === 1 ? "needs" : "need"} you.` : "Nothing new needs you.",
      more: (show.length ? `<ul class="mv-l">${show.map((g) => `<li>${g[3] ? `<a href="${esc(href({ thing: g[3][0], key: g[3][1], trail: 1 }))}">${esc(g[1])}</a>` : esc(g[1])}</li>`).join("")}</ul>` : "") + (t.gone.length ? `<p>No longer on Today: ${esc(t.gone.map((g) => g[1]).join(", "))}.${t.gaps.length ? " Settled, or a bigger one took its place." : ""}</p>` : "") };
  },
};

export function stagesOf(rec, { asked = 0, href = () => "#", choices = [], soft = rec.lists?.soft } = {}) {
  return STAGES.map(([key, name, by]) => (rec[key] ? { key, name, by, ms: rec[key].ms, ...SAY[key](rec[key], rec, { asked, href, choices, soft }) } : { key, name, by, ms: null, line: null, more: "" }));
}

/** Each stage as a row that opens on what it did. open: those to stand open. */
export const stageRows = (stages, open = null) => `<div class="mv-r">${stages.map((s) => (s.line == null ? `<div class="mv-s is-wait"><span class="mv-k">${esc(s.name)}</span></div>` : s.more
  ? `<details class="mv-s" data-stage="${s.key}"${open?.includes(s.key) ? " open" : ""}><summary><span class="mv-k">${esc(s.name)}</span><span class="mv-w">${esc(s.line)}</span><span class="mv-ms">${esc(secs(s.ms))}</span></summary><div class="mv-more">${s.more}</div></details>`
  : `<div class="mv-s" data-stage="${s.key}"><span class="mv-k">${esc(s.name)}</span><span class="mv-w">${esc(s.line)}</span><span class="mv-ms">${esc(secs(s.ms))}</span></div>`)).join("")}</div>`;

const doing = (key, does) => `<span class="mv-by">${tileOf(key)}<b>${esc(SYSTEMS[key].name)}</b> ${esc(does)}</span>`;
const tileOf = (key) => `<span class="ic-tile is-${SYSTEMS[key].look[1]} is-s" aria-hidden="true">${glyph(SYSTEMS[key].look[0])}</span>`;
/** Under each heading, the system whose work that column is, never its name without its job. */
export const BY = { "Your files": doing("hubris", "reads every line"), "Your business": doing("poneglyph", "maps it"), "What we built": doing("argo", "checks every change") };

/** Their own AI's place in it, for an owner who has connected one: nobody else is shown this line. */
export const hermesLine = ({ last, waits }) => `<p class="mv-f mv-ai">${doing("hermes", `connects your own AI. It last read your business on ${last}.`)}${waits ? ` <a href="#today">${waits === 1 ? "One thing it proposed waits" : `${n$(waits)} things it proposed wait`} for your yes</a>` : ""}</p>`;

const when = (iso, day) => (day ? day(iso) : dayShort(iso.slice(0, 10)));
export const back = `<p class="om-back"><a href="#business" data-back>← Back to Your business</a></p>`;
const page = (body) => `<section class="ob ob-build ob-moved" data-room-body="business">${body}</section>`;

/** Everything that came in, the newest first: the newest dozen stand open, the rest behind one press. */
const OPEN = 12;
function allTable(all, { href, day }) {
  const row = (x) => [x.moved && !x.out ? `<a href="${esc(href({ moved: x.moved }))}">${esc(x.name)}</a>` : esc(x.name), esc(when(x.at, day)), x.out ? `Taken out again ${esc(when(x.out, day))}` : x.says.map((s) => (s.thing ? `<a href="${esc(href({ thing: s.thing }))}">${esc(s.text)}</a>` : esc(s.text))).join("<br>"), esc(x.who)];
  const of = (xs) => `<div class="mv-lines">${table(["What came in", "When", "What it became", "Sent by"], xs.map(row))}</div>`;
  return `<div data-came-in>${of(all.slice(0, OPEN))}${all.length > OPEN ? `<details><summary class="mv-f">${many(all.length - OPEN, "more", "more")} before ${all.length === OPEN + 1 ? "that" : "those"}</summary>${of(all.slice(OPEN))}</details>` : ""}</div>`;
}

export function movedScreen({ files, rec, w, asked = 0, hermes = "", href = () => "#", day = null, full = true, choices = [], waits = "", pairs = "", all = [], outs = [], first = true, soft }) {
  const head = `<header class="mv-h"><h1>What came in, and what it changed</h1></header>${waits ? `<p class="mv-f" data-files-wait>${esc(waits)} <a href="#today">Send ${/^One /.test(waits) ? "it" : "them"} again from Today</a></p>` : ""}${pairs ? `<div class="mv-f">${pairs}</div>` : ""}`;
  const came = all.length ? allTable(all, { href, day }) : "", gone = outPanel(outs, 12);
  if (!rec) return page(`${back}${gone}<div class="ws-card mv-c">${head}${came}<p class="mv-f">${came ? "Your whole business as it stands on all of it." : gone ? "Nothing is in now." : full ? "Nothing has come in since Hubris began keeping this. The next file you send is followed here, from its lines to Today." : "This is what you work from. The files that come in are not open to your role."}</p>${w ? wiring({ ...w, by: BY }, { href }) : ""}</div>`);
  // a stage this person is not shown (Today's own list is the owner's) is left off, not left empty
  const stages = stagesOf(rec, { asked, href, choices, soft }).filter((s) => s.line != null);
  const pick = files.length > 1 ? `<nav class="mv-p" aria-label="Files that came in"><ul>${files.map((f) => `<li><a href="${esc(href({ moved: f.at }))}"${f.at === rec.at ? ' aria-current="true"' : ""}><b>${esc(CALLED[f.kind] ?? "A file")}</b><span>${esc(when(f.at, day))}</span></a></li>`).join("")}</ul></nav>` : "";
  return page(`${back}${gone}<div class="ws-card mv-c">${head}${first ? came : ""}${pick}<p class="mv-f">${esc(rec.name)}, ${esc(when(rec.at, day))}${rec.out ? `. Taken out again ${esc(when(rec.out, day))}` : ""}</p>${choicesSaid(rec.kind, choices)}${wiring({ ...w, by: BY }, { href })}${hermes}${stageRows(stages, rec.beside?.put?.length || rec.beside?.out?.length ? ["beside", "today"] : ["today"])}${first ? "" : came}</div>`);
}

/**
 * One thing followed back: the files it stands on, the thing and what is joined to it, the software it shows on and where
 * on Today, then the lines themselves. t: { title, one, w, lines: [{ file, line, day, what, who, qty, amount }], hidden, more, came }
 */
export function trailScreen(t, { href = () => "#", day = dayShort } = {}) {
  if (!t) return page(`${back}<p class="ws-empty">That one isn't on your map.</p>`);
  const has = (ls, k) => ls.some((l) => l[k] != null && l[k] !== ""), colsOf = (ls) => [["day", "Day"], ["place", "Where it is"], ["who", "Who"], ["what", "What"], ["qty", "How many"], ["amount", "Amount"]].filter(([k]) => k === "place" || has(ls, k));
  const cell = (l, k) => (k === "day" ? (l.day ? day(l.day) : "") : k === "place" ? typeof l.line === "string" ? l.line : `${l.file ?? "Your files"}${l.line == null ? "" : `, line ${n$(l.line)}`}` : k === "qty" ? (l.qty == null ? "" : n$(l.qty)) : l[k] ?? "");
  const laid = (ls) => { const cols = colsOf(ls); return `<div class="mv-lines">${table(cols.map(([, h]) => h), ls.map((l) => cols.map(([k]) => (k === "place" ? `${tile(l.icon, "s")}${esc(cell(l, k))}` : esc(cell(l, k))))))}</div>`; };
  return page(`<p class="om-back"><a href="${esc(href({ thing: t.kind, key: t.key }))}" data-back>← ${esc(t.title)}</a></p><div class="ws-card mv-c"><header class="mv-h"><h1>${esc(t.title)}, from your files to Today</h1></header>${wiring({ ...t.w, by: BY }, { href })}`
    + (t.rests ? `<p class="mv-f" data-trail-rests>${esc(`${t.rests.title}. It stands on ${t.rests.lines.length === 1 ? "this line" : `these ${n$(t.rests.lines.length)} lines`}:`)}</p>${laid(t.rests.lines)}${t.lines.length ? `<p class="mv-f">The newest of the other lines it is on:</p>` : ""}` : "")
    + (t.lines.length ? laid(t.lines) : `<p class="mv-f">It was entered in Hubris, so it stands on no file.</p>`)
    + (t.more || t.hidden || t.came ? `<p class="mv-f">${[t.more ? `The newest of ${n$(t.more)} lines.` : "", t.hidden ? "Dollars are hidden for your role." : ""].filter(Boolean).map(esc).join(" ")}${t.came ? ` <a href="${esc(href({ moved: t.came.at }))}">See everything ${esc(t.came.name)} changed</a>` : ""}</p>` : "") + `</div>`);
}

/** The kind of box each file is on the drawing, before the whole business is asked for. */
const ICON = { invoices: "order", receivables: "order", bills: "supplier_bill", purchase_orders: "purchase_order", stock_count: "stock" };
/** One of theirs with nothing to show, and why: drawn with a broken line, never as nought. */
export const STILL = { held: { state: "stuck", says: "Held, showing nothing" }, needs: { state: "waits", says: "Waits for a file" } };
/** One file's own way, from its record alone: what the page draws while it is on it, each part only once the server has said it. */
export function wayOf(rec) {
  const files = [{ id: "file", name: CALLED[rec.kind] ?? "Your file", icon: ICON[rec.kind] ?? "file", have: true, n: null, moved: true, says: rec.read ? `${many(rec.read.lines, "line")} read` : "Being read" }];
  const kinds = (rec.map?.kinds ?? []).filter((k) => k.news || k.touched).map((k) => ({ kind: k.kind, name: k.called[1], n: k.now, have: true, moved: true, says: [k.news ? `${n$(k.news)} new` : "", k.touched ? `${n$(k.touched)} updated` : ""].filter(Boolean).join(", ") }));
  const rows = rec.lists?.rows ?? [], did = (l) => Boolean(l.on || l.off || l.changed || (l.start && began(rec))), shown = [...rows].sort((a, b) => did(b) - did(a)).slice(0, 6);
  const builds = shown.map((l) => (STILL[l.state] ? { name: l.name, ai: l.ai, moved: false, href: hrefTo({ tool: l.name }), ...STILL[l.state] } : { name: l.name, ai: l.ai, state: "on", moved: did(l), href: hrefTo({ tool: l.name }), says: todaySaid(l.n, l) }));
  const left = rows.length - shown.length;
  const gaps = rec.today?.gaps ?? [], seeks = new Set(gaps.flatMap((g) => [g[3]?.[0], ...(g[4] ?? [])]));
  // lit only where this file put something there, as the kept picture has it (lib/together.js movedWiring)
  const fresh = gaps.filter((g) => g[2]).length, lit = fresh > 0 || began(rec);
  if (gaps.length) builds.push({ name: "What Hubris watches for", state: "on", icon: "alert", moved: lit, says: `${n$(onToday(rec.today))} found today` });
  // six are drawn; the rest are said, so the picture and "7 kept" agree
  if (left) builds.push({ name: `${n$(left)} more ${left === 1 ? "list" : "lists"}`, state: "on", icon: "list", moved: false, says: "Named in the table below" });
  const shows = rec.today ? [...(gaps.length ? [{ icon: "alert", name: "Needs you", says: `${n$(onToday(rec.today))} on Today${fresh ? `, ${n$(fresh)} new` : ""}`, moved: lit }] : []), ...(shown.length ? [{ icon: "list", name: "Your lists", says: `${n$(rows.length)} kept, each looked at again`, moved: shown.some(did) }] : [])] : [];
  const wires = [...kinds.map((k) => ["f:file", `k:${k.kind}`, true, true]), ...shown.flatMap((l, i) => l.reads.filter((x) => kinds.some((k) => k.kind === x)).map((x) => [`k:${x}`, `b:${i}`, true, did(l)])),
    ...(gaps.length ? [...seeks].filter((x) => kinds.some((k) => k.kind === x)).map((x) => [`k:${x}`, `b:${shown.length}`, true, lit]) : []),
    ...(gaps.length && rec.today ? [[`b:${shown.length}`, "s:0", true, lit]] : []), ...(rec.today ? shown.map((l, i) => [`b:${i}`, `s:${gaps.length ? 1 : 0}`, !STILL[l.state], did(l)]) : [])];
  return { files, kinds, builds, shows, wires, whole: true };
}

/** A file on its way through, or just through: the stages the server has told so far, in the drawing and under it. */
const hrefTo = (p = {}) => { const q = new URLSearchParams(p).toString(); return q ? `#business?${q}` : "#business"; };
export function passing(rec, { done = null, open = true, href = hrefTo } = {}) {
  const stages = stagesOf(rec, { href }), at = STAGES.findLast(([k]) => rec[k])?.[0] ?? "start", next = stages.find((x) => x.line == null);
  const html = drawn(`<section class="ws-card ob-build ob-moved mv-c mv-live at-${at}${done ? " is-done" : ""}" data-passing aria-label="${esc(`What ${rec.name} changed`)}"><p class="mv-f">${esc(rec.name)}${done ? (open ? ` <a href="${esc(href({ moved: done }))}">Open this any time</a>` : "") : next ? `. Now: ${esc(low(next.name))}` : ""}</p>${wiring({ ...wayOf(rec), by: BY }, { href })}${stageRows(stages.filter((x) => x.line != null))}</section>`, rec.ai_words);
  // with nowhere to go from it (a setup sitting), the same picture with nothing to press
  return open ? html : html.replace(/<\/?a\b[^>]*>/g, "");
}

