// No money leaves the sums without a question or an answer (docs/build/TOGETHER.md), as a rule over made-up shops: whatever stands
// under their columns, whichever one is picked, right or wrong, and whatever order their files come in. A line may stop counting
// only where the newer file says it again under the same number, for the same customer, on the same day, or where the owner said
// so of that very line; it is then kept beside the one that took its place, and saying the column is not the number puts it back.
// And for an owner who answers truly, the end is the truth: credits, two credits on one invoice, payments that stand on one line
// of a day, one item twice on an invoice cut across two files, corrections, and shops whose files hold no number at all.
import { test } from "node:test";
import assert from "node:assert/strict";
import { openSales } from "../../lib/one_sale.js";
import { ontologyOf } from "../../lib/ontology.js";
import { appOf } from "./serve.mjs";

const AT = "http://127.0.0.1:9", WHO = ["Ash Mill", "Bay Cab", "Cole Fab", "Dell Works"], THINGS = ["Bolt", "Nut", "Pin"];
const later = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
const HEAD = ["Customer", "Invoice Date", "Due Date", "Paid Date", "Product", "Qty", "Unit Price", "Amount"];
const dice = (seed) => {
  let s = seed;
  const next = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
  return { of: (n) => Math.floor(next() * n), one: (xs) => xs[Math.floor(next() * xs.length)], is: (p) => next() < p };
};

async function company() {
  const app = await appOf({ fresh: true, today: "2026-06-15" }), cookie = (await app.fetch(new Request(`${AT}/`))).headers.get("set-cookie").split(";")[0];
  const post = async (body) => {
    const r = await app.fetch(new Request(`${AT}/api/owner`, { method: "POST", headers: { cookie, origin: AT, "content-type": "application/json" }, body: JSON.stringify(body) }));
    return { status: r.status, data: await r.json() };
  };
  return { post, inputs: () => app.store.inputs(app.id) };
}

/** What a column of theirs holds, by the week, the customer and the line: only the last is the invoice's number. */
const HOLDS = {
  "their customer number": (k, i) => `C-10${i}`,
  "a route": (k, i) => `R${(i % 2) + 1}`,
  "a job four weeks long": (k, i) => `J-${240 + Math.floor(k / 4) * 10 + i}`,
  "the same numbers every other week": (k, i) => `${500 + (k % 2) * 10 + i}`,
  "the invoice's number": (k, i) => `INV-${1000 + k * 10 + i}`,
};
const same = (a, b) => ["who", "when", "what", "cents", "qty"].every((f) => a[f] === b[f]);
const beside = (r) => (r.over ? [r.over.row, ...beside(r.over.row)] : []);
/** A payment belongs to the line it stands on, and a credit comes off. */
const owed = (lines) => lines.filter((x) => !x.paid).reduce((t, x) => t + x.cents, 0) / 100;
const usd = (s) => Math.round(Number(s.replace(/[$,]/g, "")) * 100);

async function shop(seed) {
  const roll = dice(seed), co = await company();
  const columns = roll.one([["Ref"], ["Ref", "No"], ["Doc No", "Reference"], ["Ref", "No", "Doc"], ["Invoice No", "Ref"], []]);
  const holds = columns.map((h) => (h === "Invoice No" ? "the invoice's number" : roll.one(Object.keys(HOLDS))));
  const told = `shop ${seed}, ${columns.map((h, i) => `${h}: ${holds[i]}`).join(", ")}`;
  const weeks = Array.from({ length: 5 }, (_, k) => WHO.flatMap((who, i) => {
    const when = later("2026-03-02", k * 7 + i), qty = 2 + k * 4 + i;
    const x = { who, when, what: roll.one(THINGS), qty, cents: qty * 1000, paid: k < 2 ? later(when, 3) : null, marks: holds.map((h) => HOLDS[h](k, i)) };
    // some of it comes back within the week: a credit under the same marks, unpaid
    return roll.is(0.15) ? [x, { ...x, when: later(when, roll.of(4)), qty: -1, cents: -1000, paid: null }] : [x];
  }));
  // some weeks are sent again with the one before, and some put one line of the week before right
  const files = weeks.map((w, k) => {
    if (k && roll.is(0.3)) return [...weeks[k - 1], ...w];
    return k && roll.is(0.3) ? [{ ...weeks[k - 1][roll.of(4)], qty: 1, cents: 1000 }, ...w] : w;
  });
  if (roll.is(0.5)) files.reverse(); else if (roll.is(0.5)) files.push(files.splice(1, 1)[0]);
  const mine = roll.one([null, ...columns]), yes = roll.is(0.3), allowed = [], sent = [], declined = [], took = [];
  for (const [n, f] of files.entries()) {
    const name = `${n}.csv`, lines = f.map((x) => [x.who, x.when, later(x.when, 30), x.paid ?? "", x.what, x.qty, 10, x.qty * 10, ...x.marks]);
    const text = [[...HEAD, ...columns], ...lines].map((r) => r.join(",")).join("\n");
    let r = await co.post({ file: { name, text } });
    for (let t = 0; !r.data.moved && t < 5; t++) {
      const { pick } = r.data, key = Object.keys(pick?.also ?? {})[0], picks = { ...pick?.picks };
      if (pick?.numbers) picks.numbers = "yes";
      if (pick?.numbers && mine && pick.headings.includes(mine)) picks[key] = mine;
      // the owner sees each line in doubt, and says of every one whether it is the same
      for (const x of pick?.fixes ?? []) { const [at, line] = String(x.line).includes("_") ? String(x.line).split("_").map(Number) : [0, x.line]; allowed.push({ line: (at ? took[at - 1] : f)[line - 2], yes }); picks[`fix_${x.line}`] = yes ? "yes" : "no"; }
      // and of a file that ends before what they have, whether its figures stand
      // and of a file with no numbers, whether it holds every sale of its days
      if (pick?.whole) picks.whole = yes ? "yes" : "no";
      if (pick?.back) { picks.back = yes ? "yes" : "no"; if (yes) allowed.push(...f.map((line) => ({ line, yes }))); else declined.push(...f); }
      r = await co.post({ file: { name, text, picks } });
    }
    // one with only some of the sales of days they have is not added, and says so
    if (r.data.away) { assert.match(r.data.say, /wasn't added and nothing changed/); continue; }
    assert.equal(r.status, 200, `${told}: ${r.data.say}`);
    sent.push(...f); took.push(f);
    const { rows } = await co.inputs(), all = rows.flatMap((x) => [x, ...beside(x), ...(x.out ?? []).flatMap((o) => [o, ...beside(o)])]), clear = columns[0] === "Invoice No";
    for (const x of sent) if (!declined.some((y) => same(x, y))) assert.ok(all.some((y) => same(x, y)), `${told}, file ${n}: ${x.who}, ${x.when} for $${x.cents / 100} is nowhere`);
    for (const x of rows) {
      const chain = [x, ...beside(x)];
      for (let c = 1; c < chain.length; c++) {
        const took = chain[c - 1], o = chain[c], apart = Math.abs(Date.parse(took.when) - Date.parse(o.when)) / 86400000;
        const plain = took.invoice === o.invoice && took.who === o.who && (apart === 0 || (clear && apart <= 7));
        assert.ok(plain || (yes && !took.invoice) || allowed.some((a) => a.yes && same(a.line, took)), `${told}, file ${n}: ${o.who}, ${o.when} for $${o.cents / 100} left the sums with no word`);
      }
    }
  }
  // a line they said themselves is the old one put right, with no number between the two, stays so
  if (columns[0] === "Invoice No" || !columns.length || yes) return;
  // none of the columns is the number after all: everything they sent counts again, and what is paid is paid
  for (const heading of columns) assert.equal((await co.post({ number: { kind: "invoices", heading, is: false } })).status, 200);
  const is = await co.inputs(), once = sent.filter((x, i) => sent.findIndex((y) => same(x, y)) === i);
  assert.equal(is.rows.reduce((t, r) => t + r.cents, 0), once.reduce((t, x) => t + x.cents, 0), `${told}: everything counts again`);
  assert.equal(ontologyOf(is).things("customer").reduce((t, c) => t + (c.open_usd ?? 0), 0), owed(once), `${told}: what is owed`);
}

test("whatever column is picked, and in whatever order the files come, no line leaves the sums without a question or an answer", async () => {
  // SHOPS=600 FROM=601 for a wide run: every shop that breaks the rule is named, not only the first
  const from = Number(process.env.FROM ?? 1), wrong = [];
  // the shops that broke it in a wide run are walked every time
  const seeds = Array.from({ length: Number(process.env.SHOPS ?? 15) }, (_, i) => from + i), known = process.env.SHOPS ? [] : [79, 222, 1010];
  for (const seed of [...seeds, ...known]) await shop(seed * 7919).catch((err) => wrong.push(err.message));
  assert.deepEqual(wrong, []);
});

/** A shop's true invoices, and its exports as a system cuts them: { files: [[line]], truth: [line], head }. A line's id is what it is, whatever its figure. */
function books(seed) {
  const roll = dice(seed), number = roll.one(["none", "none", "clear", "weak"]), other = number !== "clear" && roll.is(0.6), plan = roll.one(["cut", "week", "two", "since"]);
  let no = 1000, id = 0;
  const all = [], qtys = () => 2 + roll.of(20);
  for (let k = 0; k < 6; k++) for (const [i, who] of WHO.entries()) {
    const when = later("2026-03-02", k * 7 + i), paid = roll.is(0.5) ? later(when, 2 + roll.of(26)) : null, inv = { no: `INV-${++no}`, who, when, mark: `C-10${i}` }, what = roll.one(THINGS);
    const add = (x) => { const l = { ...inv, id: ++id, what, qty: qtys(), paid, at: k, ...x }; all.push(l); return l; }, first = add({});
    if (roll.is(0.2)) add({ qty: first.qty + 1 + roll.of(5) });                                  // the same item twice on it
    if (roll.is(0.3)) add({ what: THINGS[(THINGS.indexOf(what) + 1) % 3] });
    if (roll.is(0.15)) add({ no: `INV-${++no}`, what: THINGS[(THINGS.indexOf(what) + 2) % 3], paid: paid ? null : later(when, 3) });  // another invoice that day, paid or not by itself
    // one credit, or two on one invoice, under its number or one of their own, the same day or later
    if (roll.is(0.25)) for (let c = 0, n = roll.one([1, 1, 2]), own = roll.is(0.5); c < n; c++) add({ no: own ? `CR-${++no}` : inv.no, when: later(when, roll.of(3) + c * 3), qty: -1 - c, paid: null, credit: true });
    // put right the week after
    if (plan !== "cut" && k < 5 && roll.is(0.2)) {
      first.next = { qty: first.qty + 30 };
      // and, as often, the whole invoice dated again some days on
      if (roll.is(0.5)) { const by = 1 + roll.of(12); for (const l of all) if (l.no === first.no && !l.credit) l.moved = by; }
    }
  }
  const on = (l, k) => ({ ...l, qty: l.next && k > l.at ? l.next.qty : l.qty, when: l.moved && k > l.at ? later(l.when, l.moved) : l.when, paid: l.paid && l.moved && k > l.at ? later(l.paid, l.moved) : l.paid });
  const byDay = (xs) => xs.sort((a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : a.no < b.no ? -1 : a.no > b.no ? 1 : a.id - b.id));
  let files;
  if (plan === "cut") {
    // one long export in pieces, wherever they fall: an invoice may stand in two of them
    const list = byDay([...all]);
    files = []; for (let at = 0; at < list.length;) { const n = 6 + roll.of(9); files.push(list.slice(at, at + n)); at += n; }
  } else files = Array.from({ length: 7 }, (_, k) => {
    // what changed since the last one, or every sale dated in the last weeks, by the day each has now
    const first = later("2026-03-02", (k - (plan === "two" ? 2 : 1)) * 7), last = later("2026-03-02", k * 7 + 6), day = (l) => on(l, k).when;
    const mine = all.filter((l) => l.at <= k && (plan === "since" ? l.at === k || (all.some((x) => x.no === l.no && x.next) && l.at === k - 1) : day(l) >= first && day(l) <= last));
    return Object.assign(byDay(mine.map((l) => on(l, k))), { k });
  }).filter((f) => f.length);
  /** Every sale there was between two days when file f was made. */
  const then = (f, from, to) => (f.k == null ? all : all.filter((l) => l.at <= f.k).map((l) => on(l, f.k))).filter((l) => l.when >= from && l.when <= to);
  const heading = number === "clear" ? "Invoice No" : number === "weak" ? roll.one(["No", "Doc No"]) : null;
  return { told: `books ${seed}: ${number}${other ? " and their customer number" : ""}, ${plan}`, heading, other, files, then, truth: all.map((l) => on(l, 9)), roll };
}
const AMOUNT = /(-?\$[\d,.]+\d)(?: on ([A-Z][a-z]{2} \d+, \d{4}))?/g, iso = (s) => new Date(`${s} 12:00 UTC`).toISOString().slice(0, 10);
async function trueShop(seed) {
  const { told, heading, other, files, truth, then, roll } = books(seed), co = await company(), sent = [], took = [];
  const head = ["Customer", "Invoice Date", "Paid Date", "Product", "Qty", "Unit Price", "Amount", ...(heading ? [heading] : []), ...(other ? ["Ref"] : [])];
  const says = (l, m, day) => l.qty * 1000 === usd(m) && (!day || l.when === iso(day));
  const text = (f) => [head, ...f.map((x) => [x.who, x.when, x.paid ?? "", x.what, x.qty, 10, x.qty * 10, ...(heading ? [x.no] : []), ...(other ? [x.mark] : [])])].map((r) => r.join(",")).join("\n");
  const answers = (pick, f) => {
    // each line as the newest of the files here has it
    const picks = { ...pick?.picks }, now = new Map([...took, f].sort((a, b) => (a.k ?? 0) - (b.k ?? 0)).flatMap((x) => x.map((l) => [l.id, l]))), stands = (l) => { const n = now.get(l.id); return n.qty === l.qty && n.when === l.when; };
    if (pick?.numbers) { picks.numbers = "yes"; if (heading && pick.headings.includes(heading)) picks[Object.keys(pick.also)[0]] = heading; }
    if (pick?.whole) { const has = new Set(f.map((l) => l.id)); picks.whole = then(f, pick.whole.from, pick.whole.to).every((l) => has.has(l.id)) ? "yes" : "no"; }
    for (const x of pick?.fixes ?? []) {
      const [at, line] = String(x.line).includes("_") ? String(x.line).split("_").map(Number) : [0, x.line], mine = (at ? took[at - 1] : f)[line - 2], had = /you had (.+?\d{4})\./.exec(x.said)[1];
      const is = ([[, was, on]]) => sent.some((y) => y.id === mine.id && says(y, was, on));
      // of several it may be, the one it is
      const one = (x.of ?? [{ value: "yes", said: had }]).find((o) => is([...o.said.matchAll(AMOUNT)]));
      picks[`fix_${x.line}`] = !one ? "no" : stands(mine) ? one.value : "old";
    }
    // a file that ends before what they have: each line by itself
    pick?.back?.lines.forEach((s, i) => {
      const [[, a, on], b] = [...s.matchAll(AMOUNT)], of = (l) => s.startsWith(`${l.who}, ${l.what}`) && (!/, [A-Z]+-\d+:/.test(s) || s.includes(`, ${l.no}:`)), was = sent.filter((l) => of(l) && says(l, a, on)), mine = b ? f.filter((l) => of(l) && says(l, b[1], b[2])) : [];
      const good = mine.some(stands), kept = was.some((l) => stands(l) && !mine.some((m) => m.id === l.id));
      picks[`back_${pick.back.keys[i]}`] = good && kept && pick.back.two[i] ? "both" : good ? "yes" : b || kept ? "no" : "yes";
    });
    return picks;
  };
  const send = async (f, n, wait) => {
    let name = `${n}.csv`, body = text(f), r = await co.post({ file: { name, text: body } });
    if (wait && !r.data.moved) return false;
    for (let t = 0; !r.data.moved && t < 6; t++) {
      // told that a file with only some of the sales can't be added: every sale of those days, as their books have them that day
      if (r.data.away) { const { from, to } = r.data.away; f = Object.assign(then(f, from, to).sort((a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : a.id - b.id)), { k: f.k }); name = `${n} whole.csv`; body = text(f); r = await co.post({ file: { name, text: body } }); }
      else r = await co.post({ file: { name, text: body, picks: answers(r.data.pick, f) } });
    }
    assert.equal(r.status, 200, `${told}: ${r.data.say}`);
    sent.push(...f); took.push(f);
    for (const p of r.data.read.sales?.pairs ?? []) assert.equal((await co.post({ sale: { kind: "invoices", id: p.id, is: oneOrTwo(p), today: "2026-06-15" } })).status, 200);
    return true;
  };
  // of a sale that may be one they had: is any line of it the same line, on both days, and which of the two stands
  const ids = (p, what, x) => sent.filter((l) => l.who === p.who && l.what === what && l.when === x.day && l.qty * 1000 === x.cents).map((l) => l.id), end = (id) => [...took].sort((a, b) => (a.k ?? 0) - (b.k ?? 0)).flat().findLast((l) => l.id === id);
  const oneOrTwo = (p) => {
    const both = (l, x) => { const now = ids(p, l.what, l.now); return ids(p, l.what, x).find((id) => now.includes(id)); }, or = (p.or ?? []).findIndex((x) => both(p.lines[0], x) != null);
    if (or >= 0) return `or${or}`;
    const l = p.lines.find((y) => both(y, y.was) != null);
    return !l ? "two" : p.either && end(both(l, l.was)).when === l.was.day && end(both(l, l.was)).qty * 1000 === l.was.cents ? "old" : "one";
  };
  // one after another, or all dropped at once: those asked about wait until every other is in
  const left = [...files.entries()], once = roll.is(0.3), wait = [];
  if (once) for (const [n, f] of left.splice(0)) if (!(await send(f, n, true))) wait.push([n, f]);
  for (const [n, f] of [...left, ...wait]) await send(f, n);
  const is = await co.inputs(), line = (x) => [x.who, x.when, x.what, x.cents ?? x.qty * 1000].join("|");
  const list = (xs) => xs.map(line).sort(), got = list(is.rows), want = list(truth), only = (a, b) => { const left = [...b]; return a.filter((x) => { const i = left.indexOf(x); if (i >= 0) left.splice(i, 1); return i < 0; }); };
  // a sale that moved over the edge of a file with no numbers can still be there twice: then it is named, on that customer's page
  const named = new Set(openSales(is.rows, is.setup?.sales, "invoices").flatMap((p) => p.lines.flatMap((l) => [l.was, l.now].map((x) => line({ who: p.who, when: x.day, what: l.what, cents: x.cents })))));
  const all = [...only(got, want), ...only(want, got)], off = all.filter((x) => !named.has(x));
  assert.deepEqual(off, [], `${told}${once ? ", all at once" : ""}: wrong and nobody told`);
  if (all.length) return;
  const owes = new Map(ontologyOf(is).things("customer").map((c) => [c._title, c.open_usd ?? 0]));
  for (const who of WHO) assert.equal(owes.get(who), owed(truth.filter((x) => x.who === who).map((x) => ({ ...x, cents: x.qty * 1000 }))), `${told}: what ${who} owes`);
}

test("an owner who answers truly ends with the truth: credits, payments on one line, an invoice cut across files, corrections, and no number at all", async () => {
  const from = Number(process.env.FROM ?? 1), wrong = [];
  for (let i = 0; i < Number(process.env.SHOPS ?? 20); i++) await trueShop((from + i) * 104729).catch((err) => wrong.push(err.message));
  assert.deepEqual(wrong, []);
});
