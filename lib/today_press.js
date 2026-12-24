/**
 * A press on a row of Today (docs/build/HANDS.md): what a customer said, a new price, what became of an order. Each is an
 * action on the map (lib/ontology.js), checked and kept as any other, and the row is put away until its day in the same
 * save, so the two never part.
 *
 *   pressAnswer(inputs, asked, { day, at, seat, me })
 *     asked    { gap, do: "heard", said }                 what they said: a key of ANSWERS (lib/gap_answers.js)
 *              { gap, do: "price", prices: [{ key, price }] }
 *              any of them with on: { gap: the pane it takes, kind, key } in place of gap, from a row of a list
 *              { gap, do: "came" | "canceled" }           an order to a supplier
 *              { gap, do: "wrong" }                       a bill or an invoice is wrong: kept until it is put right
 *              { gap, do: "right" }                       and now it is
 *              { gap, do: "coming", day }
 *              { gap: id | [ids], do: "done" }            handled, with nothing more to say
 *              { gap, do: "until", day }                  the day one put away comes back
 *              { gap, do: "undo" }                        taken back: the row, and what the press kept
 *     -> { setup, logs: [{ what, detail }], said } or { say, field }
 *
 * What was put away stays in setup.handled (lib/map_gaps.js putAway), and carries besides: did, said, state (waiting: they
 * are still to come back to you; handled), until, by, title, name, icon, worth, stake, yearly, and undo, what the press
 * wrote, so it is taken back exactly. A row put away can be pressed again when they answer; undo then brings back the
 * answer before. Nothing here sends anything or touches their accounting. Pure: no clock, no storage, no network.
 */
import { keptWrong, offBy } from "./wrongs.js";
import { WRONGS, applyAction, checkAction, maxEntered, ontologyOf } from "./ontology.js";
import { businessHref, nextId } from "./owner_business.js";
import { NO_ROOM, keepEdits } from "./bulk_edit.js";
import { markLines, putBack } from "./order_marks.js";
import { REST, everyGap, idOfHandled, putAway, restingOf } from "./map_gaps.js";
import { ABOUT, ANSWERS, FIX_DAYS } from "./gap_answers.js";

const DAY = 86400000, MOST = 50, FAR = 366;
const plus = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? "") && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const on = (iso) => `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;
const usd = (n) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const andList = (l) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l.at(-1)}`);
/** The panes a row of a list can take (lib/today_lists.js). */
const PANES = { cost_up: 1, quiet: 1, unpaid: 1, not_arrived: 1, dropped: 1 };
const GONE = "That one isn't on Today any more.";
/** What a person did, in the words the follow-up reads (lib/did.js): an answer means they were asked. */
const DID = { price: "priced", came: "asked", coming: "asked", canceled: "asked", heard: "called" };

/**
 * A thing on one of the owner's lists as a row of Today: the gap it already is, or one of its own. kind: whose pane it
 * takes. A row for one item stands on the item; a cost gap stands on its supplier and all the items in it.
 */
export function gapOn(ont, kind, on, at = {}) {
  const x = ont.get(on.kind, on.key);
  if (!x) return null;
  if (kind === "cost_up") {
    if (on.kind !== "item") return null;
    const was = at.cost_then ?? null, cost = x.last_cost_usd ?? null, sell = x.last_price_usd ?? null;
    return cost && sell ? { kind, icon: "price", on: { thing: "item", key: on.key, title: x._title }, title: x._title, worth: null, stake: "", act: "Set a new price on it", keys: [on.key], rows: [{ key: on.key, values: [x._title, null, was, cost, sell] }], seen: [`${on.key} ${cost} ${sell}`], touches: [] } : null;
  }
  if (kind === "not_arrived") {
    if (on.kind !== "purchase_order" || (!x.open && !x._mark)) return null;
    const who = ont.same("supplier", x.supplier), all = ont.things("purchase_order").filter((l) => ont.same("supplier", l.supplier) === who && (l.po ?? l._key) === (x.po ?? x._key) && (l.open || l._mark)), s = ont.get("supplier", who), no = String(x.po ?? x._key), name = s?._title ?? x.supplier;
    return { kind, icon: "purchase_order", on: { thing: "supplier", key: who, title: name }, title: `${x.po ?? "An order"} from ${name}`, part: no, worth: null, stake: "", act: "Ask when it's coming", pic: s?.lead_days ? [["Usually takes", `${s.lead_days} days`, s.lead_days]] : null, keys: all.map((l) => l._key), seen: all.map((l) => [l.code ?? l.item, l.ordered, l.qty, l.to_come].join("|")), touches: [] };
  }
  const who = on.kind === "customer" ? x._key : x.account ? ont.same("customer", x.account) : null, c = who && ont.get("customer", who);
  if (!c) return null;
  const orders = ont.linked(c, "places"), on1 = { thing: "customer", key: who, title: c._title };
  if (kind === "dropped") {
    const it = at.item && ont.get("item", at.item), mine = it ? orders.length : 0;
    return mine ? { kind, icon: "item", on: on1, title: `${c._title}, ${it._title}`, part: it._key, worth: null, stake: "", act: "Ask who they buy it from now", pic: null, keys: [it._key], seen: [`${it._key} ${c.last_order ?? ""}`], touches: [] } : null;
  }
  if (kind === "unpaid") {
    const open = orders.filter((o) => o.open && (o.left_usd ?? o.total_usd) > 0);
    return open.length ? { kind, icon: "payment", on: on1, title: c._title, worth: open.reduce((t, o) => t + (o.left_usd ?? o.total_usd), 0), stake: "not paid yet", act: "Ask about it", pic: null, keys: open.map((o) => o._key), seen: open.map((o) => String(o.order ?? o._key)), touches: [] } : null;
  }
  return { kind: "quiet", icon: "customer", on: on1, title: c._title, worth: orders.filter((o) => o.date > plus(ont.asOf, -365)).reduce((t, o) => t + (o.total_usd ?? 0), 0), stake: "bought in the last year", yearly: true, act: "Call and ask what changed", pic: null, seen: [c.last_order ?? ""], touches: [] };
}
/** What was already answered about the thing on this row, whichever screen or row it was answered from: { id, said, until }. */
export function awayFor(setup, ont, g, today) {
  const h = restingOf(setup, today).findLast((x) => x.title && x.kind === g.kind && ((x.of === g.on.thing && ont.same(x.of, x.who) === g.on.key && (x.part ?? null) === (g.part ?? null)) || (g.kind === "cost_up" && x.did === "priced" && x.keys?.includes(g.keys[0])) || (g.kind === "dropped" && ont.same("customer", x.who) === g.on.key && x.keys?.includes(g.keys[0]))));
  return h ? { id: idOfHandled(ont, h), said: h.said, until: h.until } : null;
}

/** The thing pressed, as it stands: open on the map, or put away with what was kept about it. */
function rowOf(inputs, ont, id, day) {
  const had = restingOf(inputs.setup, day).find((h) => idOfHandled(ont, h) === id) ?? null, g = everyGap({ inputs, ont }).find(id);
  if (g) return { g, had };
  // what was marked in is off the map: only what was kept knows it
  return had ? { g: { kind: had.kind, id, on: { thing: had.of, key: had.who, title: had.name }, part: had.part, seen: [], keys: had.keys ?? [], title: had.title, icon: had.icon, worth: had.worth, stake: had.stake, yearly: had.yearly, act: "" }, had, off: true } : { g: null, had: null };
}
const bare = ({ prev: _p, ...h }) => h;
const kept = (g, had, me, day, more) => ({ title: g.title, name: g.on.title, icon: g.icon, worth: Math.round(g.worth ?? 0), stake: g.stake, ...(g.yearly ? { yearly: true } : {}), ...(g.keys ? { keys: g.keys.slice(0, MOST) } : {}), by: me ? { id: me.id, name: me.name ?? null } : null, ...(had ? { prev: bare(had) } : {}), ...more });

/** One press's writes, on the one map they were checked against. */
function writes(inputs, ont, g, had, asked, { day, seat }) {
  const setup = inputs.setup ?? {}, who = seat.role, log = (a) => ({ what: "action_taken", detail: a });
  if (asked.do === "heard") {
    const a = (Object.hasOwn(ANSWERS, g.kind) ? ANSWERS[g.kind] : []).find((x) => x.key === asked.said);
    if (!a) return { say: "Pick what they said." };
    const until = plus(day, a.days), item = g.kind === "dropped" ? ont.get("item", g.keys?.[0])?._title : null;
    const c = checkAction("heard_from", { kind: "customer", key: g.on.key }, { about: ABOUT[g.kind], said: a.words, until, ...(item ? { item } : {}) }, ont, { who });
    if (c.say) return c;
    const list = Array.isArray(setup.entered?.answer) ? setup.entered.answer : [], id = nextId("answer", list), w = applyAction(c.action, { id, day });
    // the newest are the ones used: the oldest makes room
    return { setup: { ...setup, entered: { ...setup.entered, answer: [...list, w.entry.row].slice(-maxEntered("answer")) } }, logs: [log(w.log)], undo: { answer: id }, until, state: a.waits ? "waiting" : "handled", said: a.words, told: `${a.words}. ${g.on.title} comes back on ${on(until)}.` };
  }
  if (asked.do === "price") {
    if (g.kind !== "cost_up") return { say: GONE };
    const mine = new Set(g.keys ?? []), want = (Array.isArray(asked.prices) ? asked.prices : []).filter((p) => p && mine.has(p.key)).slice(0, MOST);
    if (!want.length) return { say: "Set a price first." };
    const edits = [], logs = [], words = [];
    for (const p of want) {
      const price = Math.round(Number(p.price) * 100) / 100, x = ont.get("item", p.key);
      if (!(price > 0)) return { say: `Set a price for ${x?._title ?? "each item"}.`, field: p.key };
      const c = checkAction("set_price", { kind: "item", key: p.key }, { unit_price_usd: price }, ont, { who });
      if (c.say) return c;
      const w = applyAction(c.action, { day });
      edits.push(w.edit); logs.push(log(w.log)); words.push(`${x._title} at ${usd(price)}`);
    }
    const all = keepEdits(setup.edits, edits);
    if (!all) return { say: NO_ROOM };
    return { setup: { ...setup, edits: all }, logs, undo: { edits }, until: plus(day, REST), state: "handled", said: want.length === 1 ? `New price ${words[0].split(" at ").at(-1)}` : `${want.length} new prices`, told: `${andList(words)}. Your quotes use ${want.length === 1 ? "it" : "them"} from today. Change ${want.length === 1 ? "it" : "them"} in your accounting too.` };
  }
  if (["came", "coming", "canceled"].includes(asked.do)) {
    if (g.kind !== "not_arrived") return { say: GONE };
    if (asked.do === "coming" && !(isDay(asked.day) && asked.day >= day && asked.day <= plus(day, FAR))) return { say: "Which day is it coming? Pick today or a day after.", field: "day" };
    const lines = (g.keys ?? []).map((k) => ont.get("purchase_order", k)).filter(Boolean), logs = [];
    for (const l of lines) {
      const c = checkAction("mark_order", { kind: "purchase_order", key: l._key }, { did: { came: "it came", coming: "still coming", canceled: "canceled" }[asked.do], ...(asked.do === "coming" ? { day: asked.day } : {}) }, ont, { who });
      if (c.say) return c;
      logs.push(log(applyAction(c.action, { day }).log));
    }
    if (!lines.length) return { say: GONE };
    const m = markLines(inputs, lines.flatMap((l) => l._cite?.lines ?? []), { did: asked.do, day: asked.do === "coming" ? asked.day : day, on: day }), no = g.part && !/^line /.test(g.part) ? g.part : "It";
    // raised again the day after the day they gave, if it still isn't in
    return { setup: { ...setup, order_marks: m.marks }, logs, undo: { marks: m.was }, until: asked.do === "coming" ? plus(asked.day, 1) : plus(day, REST), state: asked.do === "coming" ? "waiting" : "handled",
      said: asked.do === "came" ? "It came" : asked.do === "canceled" ? "Canceled" : `Coming ${on(asked.day)}`,
      told: asked.do === "came" ? `${no} is marked in, and no longer counted as on order.` : asked.do === "canceled" ? `${no} is off what's on order. Tell ${g.on.title} too: nothing was sent.` : `${no} is expected ${on(asked.day)}, here and in what to order.` };
  }
  if (asked.do === "wrong" || asked.do === "right") {
    const r = g.odd ?? null, buy = g.kind === "billed_twice" || g.kind === "cost_off", old = (r && keptWrong(ont, r, g.worth)) ?? (had?.undo?.wrong ? ont.get("correction", had.undo.wrong) : null), list = Array.isArray(setup.entered?.correction) ? setup.entered.correction : [];
    const keep = (l, more) => ({ setup: { ...setup, entered: { ...setup.entered, correction: l } }, did: buy ? "asked" : "fixed", ...more });
    if (asked.do === "right") {
      if (!old || old.fixed) return { say: GONE };
      const c = checkAction("mark_fixed", { kind: "correction", key: old._key }, { fixed: day }, ont, { who });
      if (c.say) return c;
      const w = applyAction(c.action, { day });
      return keep(list.map((x) => (x.id === old.id ? { ...x, ...w.set.values } : x)), { logs: [log(w.log)], undo: { fixed: old.id }, until: plus(day, REST), state: "handled", said: "Put right", told: `${g.on.title}: put right ${on(day)}.` });
    }
    if (!r || !Object.hasOwn(WRONGS, r.what)) return { say: GONE };
    const until = plus(day, FIX_DAYS), no = r.no != null ? String(r.no) : null, x = r.what === "twice" ? null : ont.get("item", r.item), item = x?.code ?? x?.item, off = offBy(g.worth);
    const c = checkAction(buy ? "dispute_bill" : "fix_invoice", { kind: buy ? "supplier" : "customer", key: g.on.key }, { wrong: WRONGS[r.what], until, ...(no ? { paper: no } : {}), ...(item ? { item } : {}),
      ...(r.what === "price" && r.was > 0 ? { should_be_usd: r.was } : {}), ...(off ? { amount_usd: off } : {}) }, ont, { who });
    if (c.say) return c;
    const id = nextId("correction", list), w = applyAction(c.action, { id, day });
    // said again after its day: one thing to put right, not two. The oldest makes room
    return keep([...list.filter((x) => !old || x.id !== old.id), w.entry.row].slice(-maxEntered("correction")), { logs: [log(w.log)], undo: { wrong: id }, until, state: "waiting", said: r.what === "twice" ? (buy ? "Pay it once" : "Charge it once") : "To put right", told: `Kept on ${g.on.title}'s page until it's put right. ${buy ? "Nothing was sent to them." : "Fix it in your accounting too."} Back here ${on(until)}.` });
  }
  return { say: "That isn't something you can do from here yet." };
}

/** A setup with what one press wrote taken out of it again. */
function unwritten(setup, undo) {
  let s = setup;
  if (undo?.answer) s = { ...s, entered: { ...s.entered, answer: (s.entered?.answer ?? []).filter((r) => r.id !== undo.answer) } };
  if (undo?.wrong) s = { ...s, entered: { ...s.entered, correction: (s.entered?.correction ?? []).filter((r) => r.id !== undo.wrong) } };
  if (undo?.fixed) s = { ...s, entered: { ...s.entered, correction: (s.entered?.correction ?? []).map((r) => (r.id === undo.fixed ? { ...r, fixed: null } : r)) } };
  if (undo?.edits) { const gone = new Set(undo.edits.map((e) => JSON.stringify(e))); s = { ...s, edits: (s.edits ?? []).filter((e) => !gone.has(JSON.stringify(e))) }; }
  if (undo?.marks) s = { ...s, order_marks: putBack(s, undo.marks) };
  return s;
}

export function pressAnswer(inputs, asked, { day, seat, me = null } = {}) {
  if (!seat?.full) return { say: "Only the owner and a manager who sees costs and prices can answer these." };
  if (!inputs?.rows?.length) return { say: "Send your invoices first." };
  const ont = ontologyOf(inputs), setup = inputs.setup ?? {}, ids = [asked?.gap].flat().filter((x) => typeof x === "string").slice(0, MOST);
  // a row of one of their lists says what it is on; where Today raises the same thing, the two are one
  let own = ids.length || !Object.hasOwn(PANES, String(asked?.on?.gap)) || !Object.hasOwn(ont.kinds, String(asked.on.kind)) ? null : gapOn(ont, asked.on.gap, { kind: asked.on.kind, key: String(asked.on.key ?? "").slice(0, 300) }, { item: typeof asked.on.item === "string" ? asked.on.item.slice(0, 300) : null });
  const id = ids[0] ?? (own && idOfHandled(ont, { kind: own.kind, of: own.on.thing, who: own.on.key, part: own.part }));
  if (own && everyGap({ inputs, ont }).find(id)) own = null;
  if (!id) return { say: GONE };
  if (asked.do === "done") {
    const list = ids.map((x) => rowOf(inputs, ont, x, day)).filter((r) => r.g && !r.off);
    if (!list.length) return { say: GONE };
    let s = setup;
    for (const { g, had } of list) s = putAway(s, ont, g, day, kept(g, had, me, day, { did: "handled", said: "Handled", state: "handled", until: plus(day, REST) }));
    return { setup: s, logs: list.map(({ g }) => ({ what: "gap_handled", detail: { kind: g.kind, on: g.on.title, act: g.act, worth: Math.round(g.worth ?? 0), did: "handled" } })), said: `${list.length === 1 ? `${list[0].g.on.title} is handled. It comes` : `${list.length} are handled. They come`} back on ${on(plus(day, REST))}, or sooner if something new happens.` };
  }
  const { g, had } = own ? { g: own, had: rowOf(inputs, ont, id, day).had } : rowOf(inputs, ont, id, day);
  if (!g) return { say: GONE };
  if (asked.do === "undo") {
    if (!had) return { say: "That one is open already." };
    const s = unwritten(setup, had.undo), rest = (s.handled ?? []).filter((h) => h !== had);
    return { setup: { ...s, handled: had.prev ? [...rest, had.prev] : rest }, logs: [{ what: "gap_undone", detail: { kind: g.kind, on: g.on.title, did: had.did ?? "handled", said: had.said ?? null } }], said: had.prev ? `${g.on.title} is as it was before.` : `${g.on.title} is open again.` };
  }
  if (asked.do === "until") {
    if (!had) return { say: "That one is open already." };
    if (!(isDay(asked.day) && asked.day > day && asked.day <= plus(day, FAR))) return { say: "Pick a day after today.", field: "day" };
    return { setup: { ...setup, handled: setup.handled.map((h) => (h === had ? { ...h, until: asked.day } : h)) }, logs: [{ what: "gap_until", detail: { kind: g.kind, on: g.on.title, until: asked.day } }], said: `${g.on.title} comes back on ${on(asked.day)}.` };
  }
  const w = writes(inputs, ont, g, had, asked, { day, seat });
  if (w.say) return w;
  const next = putAway(w.setup, ont, g, day, kept(g, had, me, day, { did: w.did ?? DID[asked.do], said: w.said, state: w.state, until: w.until, undo: w.undo }));
  // off the map already, what was seen in it is what was kept, so it comes back only when something new is in it
  if (!g.seen.length && had) next.handled = next.handled.map((h, i, l) => (i === l.length - 1 ? { ...h, seen: had.seen, weight: had.weight } : h));
  return { setup: next, logs: [...w.logs, { what: "gap_handled", detail: { kind: g.kind, on: g.on.title, act: g.act, worth: Math.round(g.worth ?? 0), did: w.did ?? DID[asked.do], said: w.said } }], said: w.told };
}

/** One no longer raised, because of what was said about it: its order or its item, as the map has it now. */
const marked = (ont, h) => { const g = h.kind === "not_arrived" ? gapOn(ont, h.kind, { kind: "purchase_order", key: h.keys?.[0] }) : h.of === "item" ? gapOn(ont, h.kind, { kind: "item", key: h.who }) : null; return g && { ...g, on: { ...g.on, href: businessHref({ thing: g.on.thing, key: g.on.key }) } }; };
/** What waits on somebody and what is handled, for Today's two other folders: each with its id, its words and its day. */
export function awayOf(inputs, ont, today, work = null) {
  const all = restingOf(inputs?.setup, today).filter((h) => h.title), every = all.length && work ? everyGap({ inputs, ont }) : null;
  return all.map((h) => {
    const id = idOfHandled(ont, h), g = every?.find(id) ?? (every ? marked(ont, h) : null);
    return { id, kind: h.kind, icon: h.icon, title: h.title, on: { thing: h.of, key: h.who, title: h.name, href: g?.on.href ?? null }, worth: h.worth || null, stake: h.stake, said: h.said, state: h.state, until: h.until, at: h.at, by: h.by, ...(g ? { says: g.says, pic: g.pic, touches: g.touches, answer: g.answer, work: work(g) } : {}) };
  }).reverse();
}
