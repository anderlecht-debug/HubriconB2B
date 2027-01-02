/**
 * Reminders with nobody looking (docs/build/BUILDER.md, section 11): what each one finds in a business now, who may hear it, the one look a morning the
 * hourly pass takes (lib/hourly.js), and the words of an alert at the moment it goes. What a rule is and which day it falls on is lib/built/remind.js.
 *
 *   reminderPushes({ store, built, now, until })          the mornings step's: { told, left, failed }. One alert a person a morning goes to the outbox, with no
 *                                                         name and no figure in it
 *   reminderWords({ store, built, event, now })           what that alert says to that person as things stand when it is sent: { title, body, to }, or { drop: why }
 *   remindersToday({ built, clientId, setup, now, who, people })    what waits on Today for one person: { on, today }, as lib/today_screen.js draws software
 *   forecast({ piece, manifest, others, map, entries, state, now, zone, people })    before it is on: each rule in words, who hears it, and when it would first go
 *
 * One look a morning, claimed before anything is written (built.store.remind), so two passes at once say it once. What was found and not written out,
 * because a server stopped half way, is written by the next one. Only software that is on is looked at, in the version that is on.
 */
import { GIVEN, ROLES, seatOf } from "../access.js";
import { localNow } from "../local_time.js";
import { mapShape } from "../ontology.js";
import { MORNING } from "../owner_mornings.js";
import { mayShare } from "./alone.js";
import { worldOf } from "./bridge.js";
import { asKept, asLeft, called, isTotal, mayDo, mayOpen, shapeOf } from "./manifest.js";
import { dayShort } from "./time.js";
import { alertSaid, dayAfter, doneSaid, heldWords, inQuotes, itemParts, lookOver, mailSaid, nameSaid, notesOf, outward, ruleSaid, rulesOf, saysOf, totalSaid, usesOf, wordsSaid } from "./remind.js";

const OWNER = { id: "owner", seat: seatOf({ role: "owner" }), name: "You" };
/** The most rows of one piece on Today: the rest are a press away, in the piece. */
export const MOST_ROWS = 50;
const personOf = (p) => ({ id: p.id, seat: seatOf(p), name: p.name, email: p.email ?? null, user_id: p.user_id ?? null, signed_in: p.signed_in });
export const zoneOf = (setup) => setup?.time_zone ?? setup?.timezone ?? "America/Chicago";
const at = (...parts) => JSON.stringify(parts);

// ── who may hear a rule, and which of what it found ──
export const toOf = (piece, rule) => piece?.remind_to?.[rule.key]?.to ?? (rule.r.unsure ? ["owner"] : rule.r.to);
/** Whether the owner opened these very words to this person, in the role they had then. */
const openedTo = (piece, rule, who, held) => { const o = piece?.remind_to?.[rule.key]?.open; return Boolean(o) && JSON.stringify(o.words) === JSON.stringify(held) && o.people.some((p) => p.id === who.id && p.role === who.seat.role); };
const NUMBER = "only hear a number written into it once the owner opens those words to them by name", WAITS = "haven't signed in to Hubricon yet, and hear it once they do";
const chosen = (to, who) => to.includes(who.id) || (who.seat.role !== "owner" && to.includes(who.seat.role));
/** null, or why this person can't be told of this rule at all. x: { m, map, others, shape } */
function shutTo(x, rule, who) {
  if (who.seat.role === "owner") return null;
  if (mayOpen(x.m, who.seat, x.map, x.others, who)) return "can't open it";
  const { seat } = who, kind = rule.r.kind;
  if (x.shape.hides(seat, kind) || usesOf(rule).some((p) => x.shape.hides(seat, kind, p))) return "may not see the money in it";
  const held = seat.costs && seat.prices ? [] : heldWords(rule);
  return held.length && !openedTo(x.p, rule, who, held) ? NUMBER : null;
}
/** The same as the owner is told it: an email goes only to an address somebody has signed in from (lib/owner_push.js). */
const wontHear = (x, rule, who) => shutTo(x, rule, who) ?? (who.signed_in === false ? WAITS : null);
const seesAll = (x, rule, who) => (things) => who.seat.role === "owner" || things.every((t) => !usesOf(rule).some((p) => x.shape.hides(who.seat, rule.r.kind, p, t.entry)));

/** One piece's rules with what each finds on a day. */
function found({ p, m, others, map, entries, day, now, zone, since, told }) {
  const rules = rulesOf(m), mine = new Set(rules.map(({ r }) => r.kind)), world = worldOf({ map, seat: OWNER.seat, manifest: m, others, entries: entries.filter((e) => mine.has(e.kind)), day, at: now.toISOString(), zone });
  return { p, m, others, map, shape: world.shape, rules: rules.map((rule) => ({ ...rule, look: lookOver(rule, world.match(rule.r.kind, rule.r.where), { today: day, since, told: (subject) => told(rule.key, subject) }) })) };
}
/** Every piece of a business that is on and reminds, as it stands this moment. state: from store.reminded. today: those with lines for Today too */
async function standing({ built, clientId, setup, now, state, today = false }) {
  const zone = zoneOf(setup), { date: day } = localNow(now, zone), map = mapShape(setup), { store } = built;
  const [pieces, marks] = await Promise.all([store.pieces(clientId), store.marks(clientId)]);
  const on = await Promise.all(pieces.filter((p) => p.on && !p.taken_out_at).map(async (p) => ({ p, m: asKept((await store.version(clientId, p.id, p.on, { files: false })).manifest, p, marks) })));
  const live = on.filter((x) => x.m.reminders?.length || (today && x.m.today.length)), kinds = [...new Set(live.flatMap((x) => [...(x.m.reminders ?? []).map((r) => r.kind), ...(today ? x.m.today.flatMap((t) => [t.kind, ...t.when.filter(isTotal).map((c) => c.kind)]) : [])]))], entries = live.length ? await store.entries(clientId, kinds) : [], last = new Map(state.said.map((x) => [at(x.piece, x.rule, x.subject), x.due]));
  return { day, zone, entries, pieces: live.map((x) => found({ ...x, others: on.filter((y) => y !== x).map((y) => y.m), map, entries, day, now, zone, since: state.day, told: (rule, subject) => last.get(at(x.p.id, rule, subject)) ?? null })) };
}
/** What of one morning's a person is told: only what was found that morning, still stands, and is theirs to know. */
function linesOf(s, said, who, words) {
  const that = new Set(said.map((x) => at(x.piece, x.rule, x.subject, x.due))), out = [];
  for (const x of s.pieces) for (const rule of x.rules) {
    if (!chosen(toOf(x.p, rule), who) || shutTo(x, rule, who)) continue;
    const sees = seesAll(x, rule, who); for (const i of rule.look.items) if (that.has(at(x.p.id, rule.key, i.subject, i.due)) && sees(i.of)) out.push(words ? { due: i.due, said: mailSaid(rule, i, s.day), words: wordsSaid(rule, i, s.day, outward), from: x.p.name } : i);
  }
  return out.sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
}

// ── the morning ──
async function morning({ store, built, id, was, now }) {
  const setup = (await store.input(id, "setup"))?.rows ?? null, { date: day, minutes } = localNow(now, zoneOf(setup));
  if (minutes < MORNING[0] || minutes >= MORNING[1] || (was.day !== null && was.day >= day && !was.waiting)) return 0;
  let state = await built.store.reminded(id); const s = await standing({ built, clientId: id, setup, now, state });
  if (state.day === null || state.day < day) {
    const marks = [], clear = [];
    for (const x of s.pieces) for (const rule of x.rules) {
      for (const i of rule.look.items) if (i.tell) marks.push({ piece: x.p.id, rule: rule.key, subject: i.subject, due: i.due });
      // a total that is back under may be told again the next time it goes over
      if (rule.r.over !== undefined) { const over = new Set(rule.look.items.map((i) => i.subject)); for (const t of state.said) if (t.piece === x.p.id && t.rule === rule.key && !over.has(t.subject)) clear.push({ piece: t.piece, rule: t.rule, subject: t.subject }); }
    }
    if (!(await built.store.remind(id, { day, was: state.day, marks, clear }))) return 0;   // another pass has this morning
    state = await built.store.reminded(id);
  }
  const waiting = state.said.filter((x) => !x.sent); if (!waiting.length) return 0;
  const all = [OWNER, ...((await store.people?.(id)) ?? []).map(personOf)]; let told = 0;
  for (const d of [...new Set(waiting.map((x) => x.day))].sort()) {
    const said = waiting.filter((x) => x.day === d);
    for (const who of all) if (linesOf(s, said, who, false).length && await store.emitOnce({ client_id: id, at: now.toISOString(), type: "push", body: { call: null, kind: "reminders", to: who.id, day: d, title: "Reminders from your software", body: "They are on Today." } }, `reminders ${who.id} ${d}`)) told += 1;
    await built.store.remindSent(id, d);
  }
  return told;
}
export async function reminderPushes({ store, built, now = new Date(), until = Infinity }) {
  const out = { told: 0, left: 0, failed: [] };
  if (!built) return out;
  for (const { client, ...was } of await built.store.reminding()) {
    if (Date.now() > until) { out.left += 1; continue; }   // the next pass of the same morning goes on from here
    try { out.told += await morning({ store, built, id: client, was, now }); } catch (err) { out.failed.push({ clientId: client, error: String(err?.message ?? err) }); }
  }
  return out;
}

/** The alert's own words, worked out as it goes: who they are, what they may see and what is still so are all asked now, not when it was written. */
export async function reminderWords({ store, built, event, now = new Date() }) {
  if (!built) return { drop: "their software is switched off" };
  const id = event.client_id, { to, day } = event.body, state = await built.store.reminded(id, { day });
  const person = to === OWNER.id ? OWNER : ((await store.people?.(id)) ?? []).filter((p) => p.id === to).map(personOf)[0]; if (!person) return { drop: "not one of their people any more" };
  const s = await standing({ built, clientId: id, setup: (await store.input(id, "setup"))?.rows ?? null, now, state }), lines = linesOf(s, state.said, person, true);
  if (state.ended) return { drop: "their plan has ended" };
  if (!lines.length) return { drop: "nothing of it still stands for them" };
  return { ...alertSaid(lines, { owner: person === OWNER }), to: person === OWNER ? null : { name: person.name, email: person.email, user_id: person.user_id } };
}

// ── Today ──
export async function remindersToday({ built, clientId, setup, now, who, people = [] }) {
  const s = await standing({ built, clientId, setup, now, state: await built.store.reminded(clientId), today: true }), me = who.seat.role === "owner" ? OWNER : who, on = [], today = [];
  for (const x of s.pieces) {
    if (shut(x, me)) continue;
    const rows = [], notes = [];
    for (const rule of x.rules) {
      const to = toOf(x.p, rule), hears = chosen(to, me) && !shutTo(x, rule, me), sees = seesAll(x, rule, me);
      if (me === OWNER && !hears && !people.map(personOf).some((p) => chosen(to, p) && !shutTo(x, rule, p))) notes.push(mayShare(built.store) ? `Nobody hears this one: ${ruleSaid(rule)} Choose who does in ${x.p.name}.` : `You stopped this one: ${ruleSaid(rule)} You can start it again in ${x.p.name}.`);
      if (!hears) continue;
      const may = rule.r.done && !mayDo(x.m, me.seat, "edit", rule.r.kind, [rule.r.done]);
      for (const i of rule.look.items) if (sees(i.of)) { const words = wordsSaid(rule, i, s.day), { fact } = itemParts(rule, i, s.day, undefined, inQuotes); rows.push({ key: at(x.p.id, rule.key, i.subject), title: nameSaid(i.name || rule.def.plural), why: `${fact.replace(/^\p{Ll}/u, (c) => c.toUpperCase())}${words ? `. \u201c${words}\u201d` : ""}`, day: i.due === "over" ? null : rule.r.every ? i.due : i.day, told: true, late: false, past: false, href: hrefOf(x.p), ...(may ? { note: doneSaid(rule, i, s.day, x.p.name).note } : {}), acts: may ? [{ name: doneSaid(rule, i, s.day, x.p.name).act, body: { made: { do: "done", piece: x.p.id, rule: rule.key, key: i.subject, due: i.due } } }] : [] }); }
      notes.push(...notesOf(rule, rule.look, sees));
    }
    // the lines its writer gave Today, there for as long as they are so: worked out by us as this person, and never by the piece's own code
    if (x.m.today.length) {
      const { lines, cant } = worldOf({ map: x.map, seat: me.seat, manifest: x.m, others: x.others, entries: s.entries, day: s.day, at: now.toISOString(), zone: s.zone }).onToday(0);
      for (const t of lines) rows.push({ key: at(x.p.id, "today", t.rule, t.key), title: nameSaid(t.name || x.shape.kinds[t.kind].name), why: inQuotes(t.says, 200), day: t.by, told: true, late: false, past: false, href: hrefOf(x.p), acts: [] });
      if (me === OWNER) for (const c of cant) notes.push(`Its line ${inQuotes(c.title)} isn't on Today: ${c.why}.`);
    }
    if (!rows.length && !notes.length) continue;
    rows.sort((a, b) => ((a.day ?? "9") < (b.day ?? "9") ? -1 : (a.day ?? "9") > (b.day ?? "9") ? 1 : 0));
    on.push({ id: `made-${x.p.id}`, name: x.p.name, needs: rows.length, href: hrefOf(x.p), notes, claude: true }); today.push({ app: `made-${x.p.id}`, name: x.p.name, href: hrefOf(x.p), n: rows.length, rows: rows.slice(0, MOST_ROWS), notes, claude: true });
  }
  return { on, today };
}
const hrefOf = (p) => `#business?piece=${encodeURIComponent(p.id)}`, shut = (x, who) => who.seat.role !== "owner" && mayOpen(x.m, who.seat, x.map, x.others, who) !== null;

/** What a person presses done on: the rule and the thing as they stand, or null when it isn't waiting any more. */
export function waitingOn({ piece, manifest, others, map, entries, state, now, zone, rule: key, subject, due }) {
  const { date: day } = localNow(now, zone), last = new Map(state.said.filter((x) => x.piece === piece.id).map((x) => [at(x.rule, x.subject), x.due]));
  const rule = found({ p: piece, m: manifest, others, map, entries, day, now, zone, since: state.day, told: (r, s) => last.get(at(r, s)) ?? null }).rules.find((x) => x.key === key), item = rule?.r.done ? rule.look.items.find((i) => i.subject === subject && i.due === due) : null;
  return item ? { rule, item, day } : null;
}

/** Who was chosen to hear one of its reminders and won't: { name, why }. */
export function deafTo({ piece, manifest, others, map, people }) {
  const rules = rulesOf(manifest), x = { p: piece, m: manifest, map, others, shape: rules.length ? shapeOf(map, [...others, manifest]) : null };
  return people.map(personOf).flatMap((p) => { const why = rules.filter((rule) => chosen(toOf(piece, rule), p)).map((rule) => wontHear(x, rule, p)).find(Boolean); return why ? [{ name: p.name, why }] : []; });
}

// ── before it is on ──
/** The next morning's look: its day, and what each rule finds. */
function nextLook({ piece, manifest, others, map, entries, state, now, zone }) {
  const { date, minutes } = localNow(now, zone), day = minutes < MORNING[1] && (state.day === null || state.day < date) ? date : dayAfter(date, 1), last = new Map(state.said.filter((x) => x.piece === piece?.id).map((x) => [at(x.rule, x.subject), x.due]));
  return { day, x: found({ p: piece, m: manifest, others, map, entries, day, now, zone, since: state.day, told: (r, s) => last.get(at(r, s)) ?? null }) };
}
/** What a sheet about to be kept would have said of its own lines the next morning, or null. entries: as they would stand; keys: those it fills or changes. */
export function sheetReminds({ keys, draft, ...all }) {
  if (!all.manifest.reminders?.length) return null;
  const { day, x } = nextLook({ others: [], ...all }), dated = x.rules.filter(({ r }) => r.over === undefined).map((rule) => ({ rule, of: rule.look.items.filter((i) => i.tell && keys.has(i.subject)) })).filter((y) => y.of.length), n = new Set(dated.flatMap((y) => y.of.map((i) => i.subject))).size; if (!n) return null;
  const done = [...new Set(dated.filter((y) => y.rule.r.done && !y.rule.r.every).map((y) => called(y.rule.def, y.rule.r.done)))], when = dayShort(day, day);
  return `${draft ? `Once this is on, your reminders would name ${n.toLocaleString("en-US")} of these the next morning` : `Your reminders would name ${n.toLocaleString("en-US")} of these on ${when}`}${n > 1 ? ", all in one alert" : ""}.${done.length ? ` A line with its ${done.map((d) => `"${d}"`).join(" or ")} filled in isn't said.` : ""}`;
}
/** asking: it is about to go on, and who sees the money typed in is still the owner's to tick: ticks says why somebody can't hear one with their role ticked, and without. */
export function forecast({ piece = null, manifest, others = [], map, entries = [], state = { day: null, said: [] }, now, zone, people = [], asking = false }) {
  if (!manifest.reminders?.length) return [];
  const { day, x } = nextLook({ piece, manifest, others, map, entries, state, now, zone }), team = people.map(personOf);
  const with_ = (hide_money) => { const m = asLeft({ ...manifest, hide_money }, people, map, others); return { ...x, m, shape: shapeOf(map, [...others, m]) }; }, [seen, hid] = asking ? [with_([]), with_(manifest.open_to)] : [];
  return x.rules.map((rule) => {
    const { r, look } = rule, to = toOf(piece, rule), named = team.filter((p) => chosen(to, p)), why = new Map(team.map((p) => [p, wontHear(x, rule, p)])), held = heldWords(rule), mayOpenTo = held.length ? team.filter((p) => !(p.seat.costs && p.seat.prices) && [NUMBER, null].includes(shutTo(x, rule, p))) : [], news = look.items.filter((i) => i.tell);
    return { key: rule.key, said: ruleSaid(rule), words: saysOf(rule), unsure: Boolean(r.unsure) && !piece?.remind_to?.[rule.key], waits: WAITS,
      // what has a number in it, whom it could be opened to, and whom it is
      held: mayOpenTo.length ? { words: held, ...(held.some((w) => w !== saysOf(rule, w)) ? { shown: held.map((w) => saysOf(rule, w)) } : {}), people: mayOpenTo.map((p) => ({ id: p.id, role: p.seat.role, name: p.name, open: openedTo(piece, rule, p, held), waits: p.signed_in === false ? WAITS : null })) } : null, done: Boolean(r.done), to, hears: [...(to.includes("owner") ? ["You"] : []), ...named.filter((p) => !why.get(p)).map((p) => p.name)], shut: named.filter((p) => why.get(p)).map((p) => ({ name: p.name, why: why.get(p) })),
      ...(asking ? { ticks: team.map((p) => ({ id: p.id, role: p.seat.role, name: p.name, seen: wontHear(seen, rule, p), hid: wontHear(hid, rule, p) })).filter((p) => p.seen !== p.hid) } : {}),
      cant: team.filter((p) => why.get(p)).map((p) => ({ id: p.id, role: p.seat.role, name: p.name, why: why.get(p) })), empty: to.filter((t) => GIVEN.includes(t) && !team.some((p) => p.seat.role === t)).map((t) => ROLES[t].name),
      first: day, now: news.length, next: r.over !== undefined ? [] : [...news.map((i) => ({ name: i.name, on: day, due: i.due })), ...look.next.map((i) => ({ name: i.name, on: i.due, due: i.due }))].slice(0, 5),
      near: r.over === undefined ? [] : [...look.items, ...look.next].slice(0, 5).map((g) => ({ name: g.name || rule.def.plural, total: r.sum ? totalSaid(rule.def.properties[r.sum], g.total, r.over) : g.total.toLocaleString("en-US"), over: g.due === "over" })), notes: notesOf(rule, look) };
  });
}
