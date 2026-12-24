// What a person did in a piece of their own software, set beside what the piece then saves (docs/build/BUILDER.md, section 3): in a draft, what they typed
// is theirs, what is saved close after a press of theirs was written by the piece for them, and the rest is its code's own. The frame tells the page of
// each box as somebody fills it and of each press as they make it (built-frame.html); the piece itself has no way to say so, and no way to read this.
//
//   typing()          { heard(box), of(ops) }
//       heard         box: { id, name, value, says, on, pick, form }, as it stands once they typed. says: the words of what they picked; on: a tick
//       of(ops)       { typed: [[property]], hands: [[property]], back() }: which values of each change a person typed. One box says so of one change, the one with the
//                     most of what was typed in it, and then no more until it is filled again. back(): the save was refused, so nothing is used up.
//                     hands: the same where the question is whether the code could have taken a value from something hidden: a small count by itself
//                     counts too, and a box says so of one value still, the one it is named as: a price typed once and saved twice was typed once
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

/** Which values each stand in a box of their own: first those whose box goes by the property's name, then the others as they come. */
function filledIn(list, boxes) {
  const out = list.map(() => []), left = new Set(boxes), all = list.flatMap((o, i) => (o?.values && typeof o.values === "object" ? Object.keys(o.values).filter((p) => !(o.was && typeof o.was === "object" && own(o.was, p) && o.was[p] === o.values[p])).map((p) => ({ i, p, v: o.values[p] })) : []));
  for (const byName of [true, false]) for (const x of all) { if (x.done) continue; const b = [...left].find((y) => (!byName || y.name === x.p.toLowerCase()) && isIn(x.v, { ...y, form: true })); if (b) { x.done = true; left.delete(b); out[x.i].push(x.p); } }
  return out;
}

export function typing() {
  const boxes = new Map();
  return {
    heard(b) {
      if (!b || typeof b !== "object" || typeof b.value !== "string") return;
      boxes.delete(b.id); boxes.set(b.id, { name: String(b.name ?? "").toLowerCase(), value: b.value, says: typeof b.says === "string" ? b.says : null, on: typeof b.on === "boolean" ? b.on : null, pick: b.pick === true, form: b.form === true });
      if (boxes.size > MOST) boxes.delete(boxes.keys().next().value);
    },
    of(ops) {
      const list = Array.isArray(ops) ? ops.slice(0, 200) : [], typed = list.map(() => []), used = [], hands = filledIn(list, [...boxes.values()]), open = new Set(list.flatMap((o, i) => (["add", "edit"].includes(o?.do) && o.values && typeof o.values === "object" ? [i] : [])));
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
      return { typed, hands, back: () => { for (const [id, b] of used) if (!boxes.has(id)) boxes.set(id, b); } };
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
