// What a person did in a piece of their own software, set beside what the piece then saves (docs/build/BUILDER.md, section 3): in a draft, what they typed
// is theirs, what is saved close after a press of theirs was written by the piece for them, and the rest is its code's own. The frame tells the page of
// each box as somebody fills it and of each press as they make it (built-frame.html); the piece itself has no way to say so, and no way to read this.
//
//   typing()          { heard(box), of(ops) }
//       heard         box: { id, name, value, says, on, pick, form }, as it stands once they typed. says: the words of what they picked; on: a tick.
//                     And how it came to say that: stood, what was in it just before; at: [from, to], what of that was selected; put: what went in;
//                     change: said as they left the box, when they put nothing in it. What stood there where nobody saw them come to it is the piece's
//       of(ops)       { typed: [[property]], hands: [[property]], back() }: which values of each change a person typed. One box says so of one change, the one with the
//                     most of what was typed in it, and then no more until it is filled again. back(): the save was refused, so nothing is used up.
//                     hands: the same where the question is whether the code could have taken a value from something hidden: a small count by itself
//                     counts too, and a box says so of one value still, the one it is named as: a price typed once and saved twice was typed once
//                     how: [{ property: "own" | "over" | "mixed" | "pick" }], of each value that stands in a box a person filled. "own": nothing in it is but theirs.
//                     "over": they changed what was kept there. "mixed": the piece put something else in that box, before they typed in it or since, so it is
//                     none of hands. "pick": one of the words the piece gave them to pick from
//   hand()            { pressed(at), asked(at) -> done(at), near(at) }: whether what comes now follows a press closely. at: this page's clock, in ms
//       near          less than FOLLOWS of the piece's own time since the press, and never more than AT_MOST whatever it was doing. While it waits for
//                     an answer to something it asked in that time, its own time stands still: a slow line is no reason to say nobody pressed
// Words and figures count wherever they were typed. A pick, a tick and a bare small number say little by themselves: code that numbers its cards 1, 2, 3
// would meet one by chance. They count in a form alone, and there only in a box named as the property is, or beside something else that was typed.

const MOST = 300, plain = (v) => String(v).replace(/\s+/g, " ").trim().toLowerCase(), own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const numberOf = (v) => (typeof v === "number" ? v : typeof v === "string" && /^[$\s]*-?(\d[\d,]*)?\.?\d+\s*$/.test(v) ? Number(v.replace(/[$,\s]/g, "")) : null);
const yesNo = (v) => (/^(yes|true|on)$/i.test(v) ? true : /^(no|false|off)$/i.test(v) ? false : null);

const slight = (v, box) => { const n = numberOf(v); return box.pick || typeof v === "boolean" || (n !== null && Math.abs(n) < 100); };
/** Whether a value that is being saved is what stands in this box. */
export function isIn(value, box) {
  if (value === null || value === undefined || value === "") return false;
  if (typeof value === "boolean") return box.form && (box.on !== null ? box.on === value : box.pick && yesNo(box.value) === value);
  if (box.on === false) return false;
  const n = numberOf(value); if (slight(value, box) && !box.form) return false;
  return [box.value, box.says].some((x) => x !== null && x !== "" && (plain(x) === plain(value) || (n !== null && numberOf(x) === n) || (/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(x) && String(value).startsWith(x))));
}

/**
 * What of a box is a person's: each of its letters is theirs or not. One goes in where they typed it, and stays where it stood. Whatever turned up
 * any other way the piece put there, before they came to the box or since. st: { v, by: [theirs?], base: all that was in it when the piece last changed it, null
 * where that isn't known }.
 */
const EMPTY = { v: "", by: [], base: "" }, ofIts = (st) => st.by.some((mine, i) => !mine && /[\p{L}\p{N}]/u.test(st.v[i])), bareOf = (s) => String(s).replace(/\s+/g, ""), sameLetters = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
function turned(st, v, mine, [from, to] = [Infinity, Infinity]) {
  let a = 0, b = 0; const most = Math.min(st.v.length, v.length), tail = Math.min(most, to === Infinity ? Infinity : st.v.length - to);
  while (a < most && a < from && st.v[a] === v[a]) a += 1; while (b < tail && b < most - a && st.v.at(-1 - b) === v.at(-1 - b)) b += 1;
  const mid = v.slice(a, v.length - b); return { mid, by: [...st.by.slice(0, a), ...Array(mid.length).fill(mine(mid)), ...st.by.slice(st.by.length - b)] };
}
function byThePiece(st, v) {
  if (v === st.v) return st; if (!v.trim()) return { ...EMPTY, v, by: Array(v.length).fill(false) };
  // written another way and still what they typed: capitals, spaces, a comma in the thousands
  if (st.by.every(Boolean) && sameLetters(v) === sameLetters(st.v)) return { v, by: Array(v.length).fill(true), base: st.base };
  return { v, by: turned(st, v, () => false).by, base: v };
}
/** What a person did changed st to v. An arrow on a number moves it by one and says nothing of what went in. */
function byThem(st, { value: v, at, put, number }) {
  if (!v) return EMPTY; const its = st.base !== "", mine = (mid) => (put === null ? !its : bareOf(put).includes(bareOf(mid)) || (number && !its));
  const { mid, by } = turned(st, v, mine, at ?? undefined), step = number && put === null && st.v !== "" && Math.abs(Number(v) - Number(st.v)) <= 1, odd = !step && mid !== "" && !mine(mid) && /[\p{L}\p{N}]/u.test(mid); return { v, by, base: odd ? null : st.base };
}

/** Which values each stand in a box of their own: first those whose box goes by the property's name, then the others as they come. took(box): it has said so of one. */
function filledIn(list, boxes, took) {
  const out = list.map(() => ({})), howOf = (b, was, v) => (b.pick && typeof v !== "boolean" ? "pick" : b.its === null ? "over" : !b.its ? "own" : b.base !== null && isIn(was, { value: b.base, says: null, on: null, pick: false, form: true }) ? "over" : "mixed"), left = new Set(boxes), all = list.flatMap((o, i) => (o?.values && typeof o.values === "object" ? Object.keys(o.values).filter((p) => !(o.was && typeof o.was === "object" && own(o.was, p) && o.was[p] === o.values[p])).map((p) => ({ i, p, v: o.values[p], was: o.was && typeof o.was === "object" && own(o.was, p) ? o.was[p] : null })) : []));
  for (const byName of [true, false]) for (const x of all) { if (x.done) continue; const b = [...left].find((y) => (!byName || y.name === x.p.toLowerCase()) && isIn(x.v, { ...y, form: true })); if (b) { x.done = true; left.delete(b); took(b); out[x.i][x.p] = howOf(b, x.was, x.v); } }
  return out;
}

export function typing() {
  const boxes = new Map(), stood = new Map(), told = new WeakSet();   // told: the boxes that said how a value was put in, and say no more of it until they are filled again
  /** null: whoever told of the box doesn't say how it came to hold this. */
  const madeOf = (b) => {
    if (typeof b.stood !== "string" || typeof b.on === "boolean" || b.pick === true) return { its: null };
    let st = byThePiece(stood.get(b.id) ?? EMPTY, b.stood); st = b.change === true ? byThePiece(st, b.value) : byThem(st, { value: b.value, at: Array.isArray(b.at) ? b.at : null, put: typeof b.put === "string" ? b.put : null, number: b.number === true });
    stood.delete(b.id); stood.set(b.id, st); if (stood.size > MOST) stood.delete(stood.keys().next().value); return { its: ofIts(st), base: st.base };
  };
  return {
    heard(b) {
      if (!b || typeof b !== "object" || typeof b.value !== "string") return;
      boxes.delete(b.id); boxes.set(b.id, { name: String(b.name ?? "").toLowerCase(), value: b.value, says: typeof b.says === "string" ? b.says : null, on: typeof b.on === "boolean" ? b.on : null, pick: b.pick === true, form: b.form === true, ...madeOf(b) });
      if (boxes.size > MOST) boxes.delete(boxes.keys().next().value);
    },
    of(ops) {
      const list = Array.isArray(ops) ? ops.slice(0, 200) : [], typed = list.map(() => []), used = [], took = [], how = filledIn(list, [...boxes.values()].filter((b) => !told.has(b)), (b) => { took.push(b); told.add(b); }), hands = how.map((x) => Object.keys(x).filter((p) => x[p] !== "mixed")), open = new Set(list.flatMap((o, i) => (["add", "edit"].includes(o?.do) && o.values && typeof o.values === "object" ? [i] : [])));
      while (open.size && boxes.size) {
        let best = null;
        for (const i of open) {
          const { values, was } = list[i], free = new Map(boxes), hits = []; let near = 0, sure = false;
          for (const p of Object.keys(values)) {
            if (was && typeof was === "object" && own(was, p) && was[p] === values[p]) continue;   // sent along, and not changed
            const fits = [...free].filter(([, b]) => isIn(values[p], b)), hit = fits.find(([, b]) => b.name === p.toLowerCase()) ?? fits.at(-1); if (!hit) continue;
            const same = hit[1].name === p.toLowerCase(); if (same) near += 1; if (same || !slight(values[p], hit[1])) sure = true; free.delete(hit[0]); hits.push([p, hit[0]]);
          }
          if (sure && (!best || hits.length + near > best.of)) best = { i, hits, of: hits.length + near };
        }
        if (!best) break;
        open.delete(best.i); typed[best.i] = best.hits.map(([p]) => p); for (const [, id] of best.hits) { used.push([id, boxes.get(id)]); boxes.delete(id); }
      }
      return { typed, hands, how, back: () => { for (const b of took) told.delete(b); for (const [id, b] of used) if (!boxes.has(id)) boxes.set(id, b); } };
    },
  };
}

export const FOLLOWS = 2000, AT_MOST = 5000;
export function hand() {
  let last = null; const own = (h, at) => h.spent + (h.out ? 0 : at - h.since), near = (h, at) => h !== null && at - h.at < AT_MOST && own(h, at) < FOLLOWS;
  return {
    pressed(at) { last = { at, since: at, spent: 0, out: 0 }; },
    near: (at) => near(last, at),
    /** Something it asked of us: its time stands still until that is answered, where a press was near when it asked. */
    asked(at) { const h = last; if (!near(h, at)) return () => {}; h.spent = own(h, at); h.since = at; h.out += 1; return (then) => { h.out -= 1; h.since = then; }; },
  };
}
