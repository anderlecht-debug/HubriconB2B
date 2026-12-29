// What staff lose of their own work where a piece's code writes beside hidden money (docs/build/BUILDER.md, section 7): twenty saves in the shape real pieces
// made them, counted by what Sam is really given. "need": the boxes Sam works from. The bar is three after the owner's one press with the ticks as offered.
// Every business and every line here is invented.
import test from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../../scripts/trial/serve.mjs";
import { newStore } from "../../scripts/trial/built_stores.mjs";
import { seatOf } from "../access.js";
import { withDay } from "../local_time.js";
import { checkedNow, madeDoor, writeVersion } from "./door.js";
import { keptBy, mapFor } from "./kept.js";
import { filesFor } from "./sample.mjs";

const app = await appOf({ key: "ashgrove" }), INPUTS = await app.store.inputs(app.id), NOW = new Date("2026-06-05T15:00:00Z"), shared = keptBy(), OWNER = { seat: seatOf({ role: "owner" }), me: { id: "owner", name: "Marcus" } };
const load = () => mapFor(shared, { store: { stamp: async () => "1" }, clientId: "trial", now: NOW, read: async () => ({ inputs: withDay(INPUTS, NOW), setup: INPUTS.setup }) });

/** "pieces:pieces" a count of pieces, "due:date" a day, "tag" words, "job>coat_job" a link. The first is what it goes by. */
const kind = (id, name, line) => {
  const links = {}, properties = Object.fromEntries(line.split(" ").map((x) => { const [p, to] = x.split(">"), [q, unit] = p.split(":"), means = `the ${q.replace(/_/g, " ")} of it`; if (to) links[q] = to; return [q, !unit ? { type: "text", means } : ["date", "time"].includes(unit) ? { type: unit, means } : { type: "number", unit, means }]; }));
  return { id, name, plural: `${name}s`, means: `one ${name.toLowerCase()}`, key: Object.keys(properties)[0], properties, ...(Object.keys(links).length ? { links } : {}) };
};
const PIECES = {
  coat: [kind("coat_job", "Job", "tag job customer what pieces:pieces color rack step po note back:times back_why held:days"), kind("coat_split", "Split", "part job>coat_job pieces:pieces rack back:times back_why")],
  caps: [kind("print_order", "Order", "number customer phone what sizes blanks_for note")],
  rolls: [kind("roll", "Roll", "roll pattern color lot yards:yards bin counted:date note"), kind("sale_fabric", "Fabric", "name pattern color lot")],
  heat: [kind("heat_line", "Line", "ref heat grade size pieces:pieces mill filed job note")],
  greasing: [kind("machine", "Machine", "machine state"), kind("chore", "Chore", "chore what machine>machine every:hours left:hours"), kind("part", "Part", "part machine>machine what place which many:pieces")],
  sauce: [kind("recipe", "Recipe", "recipe max_ph:pH min_fill:°F"), kind("batch", "Batch", "batch product>recipe kettle lots cases:cases ph:pH max_ph:pH min_fill:°F note"), kind("mash_lot", "Lot", "lot from")],
  receiving: [kind("buy", "Buy", "buy supplier note"), kind("buy_line", "Bought line", "line buy>buy item qty:pieces pack per:units unit"), kind("delivery", "Delivery", "delivery buy>buy came:date slip_no signed note"), kind("checked", "Check", "checked delivery>delivery buy>buy line>buy_line item slip:pieces good:pieces broken:pieces per:units pack unit units:units short:pieces extra:pieces note"), kind("put", "Put", "put item units:units unit aisle bin")],
  gages: [kind("gage", "Gage", "gage what range home due:date")],
  trays: [kind("tray_store", "Store", "store route"), kind("tray_visit", "Visit", "name store>tray_store trays_out:trays trays_back:trays note"), kind("tray_charge", "Charge", "name store>tray_store trays:trays dollies:dollies note")],
};
/** start: what stands, [kind, values, the box with a hidden price in it, id]. first: what its code wrote there before. hands: what the page says Sam put in; form: count those too, as an edit form is Sam's work. */
const C1 = ["coat_job", { tag: "C1", job: "4471", customer: "Reyes Fence", pieces: 40, rack: "R2" }], ROLL = ["roll", { pattern: "Fern", color: "Moss", lot: "L-204", yards: 50, bin: "B4" }, "note"], put = (k, values, hands = []) => ({ do: "edit", kind: k, key: k, values, hands }), add = (k, values, hands = []) => ({ do: "add", kind: k, values, hands }), over = (...ps) => Object.fromEntries(ps.map((p) => [p, "over"]));
const CASES = [
  { name: "coat, part of a job sent back", of: "coat", start: [[...C1, "note"]], need: "coat_split.back coat_split.pieces coat_job.pieces coat_split.rack", saves: [put("coat_job", { pieces: 28 }), add("coat_split", { job: "C1", pieces: 12, back: 1, back_why: "runs", rack: "R7" }, ["pieces", "back_why", "rack"])] },
  { name: "coat, whole job sent back", of: "coat", start: [["coat_job", { ...C1[1], back: 1 }, "note"]], need: "coat_job.back", saves: [put("coat_job", { back: 2, back_why: "runs" }, ["back_why"])] },
  { name: "coat, hold taken off", of: "coat", start: [[...C1, "note"]], need: "coat_job.held", saves: [put("coat_job", { held: 6 })] },
  { name: "coat, one spelling of a customer", of: "coat", start: [["coat_job", { tag: "C0", customer: "Reyes Fence Co" }, null, "other"], ["coat_job", { tag: "C1", job: "4471", customer: "Reyes Fnce", pieces: 40 }, "note"]], need: "coat_job.customer", saves: [put("coat_job", { customer: "Reyes Fence Co" })] },
  { name: "caps, blanks split off an order", of: "caps", start: [["print_order", { customer: "Dell Little League", sizes: "S 4, M 10", what: "caps", phone: "555-0142" }, "note"]], need: "print_order.blanks_for", saves: [put("print_order", { blanks_for: "S 4, M 10" })] },
  { name: "rolls, a cut taken off a roll", of: "rolls", start: [ROLL], need: "roll.yards roll.bin", saves: [put("roll", { yards: 37.5, counted: "2026-06-05" })] },
  { name: "rolls, a fabric put on an order", of: "rolls", start: [ROLL], need: "sale_fabric.pattern sale_fabric.color sale_fabric.lot", saves: [add("sale_fabric", { name: "Fern Moss, 1", pattern: "Fern", color: "Moss", lot: "L-204" })] },
  { name: "heat, steel used on a job", of: "heat", start: [["heat_line", { heat: "A8841", grade: "A36", size: "4x4", pieces: 20, mill: "Nucor", filed: "2026 drawer" }, "note"]], need: "heat_line.heat heat_line.grade heat_line.size heat_line.mill heat_line.filed heat_line.pieces", saves: [add("heat_line", { heat: "A8841", grade: "A36", size: "4x4", mill: "Nucor", filed: "2026 drawer", pieces: 6, job: "Gate 12" }, ["pieces", "job"]), put("heat_line", { pieces: 14 })] },
  { name: "greasing, a chore's hours worked out", of: "greasing", start: [["machine", { machine: "Loader 2" }], ["chore", { what: "Grease the boom", machine: "Loader 2", every: 50, left: 12 }]], need: "chore.left", saves: [put("chore", { left: 38 })] },
  { name: "greasing, a machine made like another", of: "greasing", start: [["part", { machine: "Loader 2", what: "Filter", which: "LF-3970", many: 2 }, "place"]], need: "part.what part.which part.many", saves: [add("part", { machine: "Loader 3", what: "Filter", which: "LF-3970", many: 2 }, ["machine"])] },
  { name: "sauce, a pH test", of: "sauce", start: [["batch", { kettle: "K2", cases: 40 }, "note"]], need: "batch.ph", saves: [put("batch", { ph: 3.7 }, ["ph"])], form: true },
  { name: "sauce, limits from the recipe", of: "sauce", start: [["recipe", { recipe: "Red", max_ph: 4, min_fill: 185 }], ["batch", { product: "Red", kettle: "K2", cases: 40 }, "note"]], need: "batch.max_ph batch.min_fill", saves: [put("batch", { max_ph: 4, min_fill: 185 })] },
  { name: "sauce, a mash lot put in", of: "sauce", start: [["mash_lot", { lot: "M-17" }], ["batch", { kettle: "K2", cases: 40, lots: "M-17" }, "note"]], need: "batch.lots", saves: [put("batch", { lots: "M-17, M-22" })] },
  { name: "receiving, a delivery checked", of: "receiving", start: [["buy", { buy: "PO 88", supplier: "Kent Supply" }, "note"], ["buy_line", { buy: "PO 88", item: "Hinge 4in", qty: 10, pack: "box", per: 12, unit: "each" }]], need: "checked.item checked.units checked.short checked.extra checked.per checked.pack checked.unit", saves: [add("delivery", { delivery: "PO 88, delivery 1", buy: "PO 88", came: "2026-06-05", slip_no: "S-4", signed: "Ana" }, ["slip_no", "signed"]), add("checked", { delivery: "PO 88, delivery 1", buy: "PO 88", line: "@buy_line", item: "Hinge 4in", slip: 10, good: 8, broken: 1, per: 12, pack: "box", unit: "each", units: 96, short: 1, extra: 0 }, ["slip", "good", "broken"])] },
  { name: "receiving, put away", of: "receiving", start: [["checked", { item: "Hinge 4in", units: 96, unit: "each" }, "note"]], need: "put.item put.units put.unit put.aisle put.bin", saves: [add("put", { item: "Hinge 4in", units: 96, unit: "each", aisle: "4", bin: "12" }, ["units", "aisle", "bin"])] },
  { name: "gages, a check sets the next one", of: "gages", start: [["gage", { gage: "G-12", what: "Micrometer", home: "Cage" }, "range"]], need: "gage.due", saves: [put("gage", { due: "2027-06-05" })] },
  { name: "trays, a charge from the terms", of: "trays", start: [["tray_visit", { store: "Corner Mkt", trays_out: 40, trays_back: 22 }, "note"]], need: "tray_charge.trays tray_charge.dollies tray_charge.store", saves: [add("tray_charge", { store: "Corner Mkt", trays: 18, dollies: 2 }, ["trays", "dollies"])] },
  // an edit form, over what the code wrote or somebody typed there
  { name: "form: words added to a note the code wrote, a count put right", of: "coat", form: true, start: [[...C1, "what"]], first: put("coat_job", { pieces: 28, note: "28 left after the split" }), need: "coat_job.pieces coat_job.note coat_job.rack", saves: [{ ...put("coat_job", { pieces: 27, note: "28 left after the split, call first", rack: "R2 top" }, ["pieces", "note", "rack"]), how: over("pieces", "note", "rack") }] },
  { name: "form: a roll moved, its typed words added to", of: "rolls", form: true, start: [ROLL], first: put("roll", { yards: 37.5 }), need: "roll.yards roll.bin roll.lot", saves: [{ ...put("roll", { yards: 37, bin: "B4 low", lot: "L-204 end" }, ["yards", "bin", "lot"]), how: over("yards", "bin", "lot") }] },
  { name: "form: a line the code filled in put right by hand", of: "heat", form: true, start: [["heat_line", { heat: "A8841", grade: "A36", size: "4x4", pieces: 20 }, "note"]], first: put("heat_line", { pieces: 14, filed: "2026 drawer" }), need: "heat_line.pieces heat_line.filed heat_line.size", saves: [{ ...put("heat_line", { pieces: 13, filed: "Blue binder", size: "4x4x20" }, ["pieces", "filed", "size"]), how: { ...over("pieces", "size"), filed: "own" } }] },
];

/** What Sam works from and isn't given, before the owner's press and after it. books: the piece reads a cost in the owner's books too. */
async function lost(c, books) {
  let clock = NOW.getTime(); const store = newStore(), people = async () => [{ id: "warehouse", name: "Sam", role: "warehouse", sees_costs: false, sees_prices: false }], good = async (body) => { const r = await madeDoor({ built: { store }, clientId: "trial", ...OWNER, at: new Date(clock += 1000), load, people, body }); assert.equal(r.status, 200, `${c.name}: ${JSON.stringify(r.body)}`); return r.body; };
  const adds = PIECES[c.of], f = filesFor({ name: "Shop", does: "Runs the floor.", open_to: ["warehouse"], checks: [], reads: books ? { item: ["item", "last_cost_usd"] } : {}, adds, changes: adds.map((k) => ({ kind: k.id, may: ["add", "edit"], roles: ["warehouse"] })) }), k = await checkedNow(store, "trial", null, f, (await load()).map); assert.deepEqual(k.say ?? [], []);
  const r = await writeVersion(store, "trial", { piece: null, was: null, manifest: k.manifest, files: f, said: "", at: NOW.toISOString() }), at = { piece: r.piece.id, n: r.version.n }, rows = async (id, as) => (await good({ do: "read", ...at, ...(as ? { as } : {}), asks: [{ kind: id }] })).read[0].rows, keys = {}; await good({ do: "on", ...at });
  const save = async (ops) => { const all = []; for (const { hands, how, key, ...op } of ops) all.push({ ...op, values: Object.fromEntries(await Promise.all(Object.entries(op.values).map(async ([p, v]) => [p, String(v)[0] === "@" ? (await rows(v.slice(1)))[0].title : v]))), ...(key ? { key: keys[key], was: ((row) => Object.fromEntries(Object.keys(op.values).map((p) => [p, row[p] ?? null])))((await rows(op.kind)).find((x) => x.key === keys[key])) } : {}) }); return (await good({ do: "save", ...at, ops: all, hands: ops.map((o) => o.hands), how: ops.map((o) => o.how ?? Object.fromEntries(o.hands.map((p) => [p, "own"]))) })).saved.rows; };
  for (const [id, values, hid, as] of c.start) {
    if (!hid) { keys[as ?? id] = (await save([add(id, values, Object.keys(values))]))[0].key; continue; }
    const all = { ...values, [hid]: "$7,319 agreed with Lou" }, ps = Object.keys(all), had = new Set((await rows(id)).map((x) => x.key)), S = { name: "book.csv", kind: id, sheets: [{ name: "", text: `${ps.join(",")}\n${ps.map((p) => `"${all[p]}"`).join(",")}\n` }], picks: Object.fromEntries(ps.map((p, i) => [p, i])) }, { look } = await good({ do: "sheet", ...at, ...S }); await good({ do: "sheet_keep", ...at, ...S, seal: look.seal }); keys[id] = (await rows(id)).find((x) => !had.has(x.key)).key;
  }
  if (c.first) await save([c.first]); const saved = await save(c.saves), need = c.need.split(" ");
  const gone = async () => { const out = []; for (const [i, o] of c.saves.entries()) { const key = o.key ? keys[o.key] : saved[i].key, mine = (await rows(o.kind)).find((x) => x.key === key), sams = (await rows(o.kind, "warehouse")).find((x) => x.key === key); for (const p of Object.keys(o.values)) if (need.includes(`${o.kind}.${p}`) && (c.form || !o.hands.includes(p)) && mine[p] != null && sams[p] == null) out.push(`${o.kind}.${p}`); } return out; };
  const before = await gone(), { beside } = (await good({ do: "open", piece: at.piece })).said; if (beside?.ask.length) await good({ do: "cash", piece: at.piece, answers: Object.fromEntries(beside.ask.map((x) => [x.id, x.read ? "show" : "hide"])) });
  return { before, after: await gone(), price: (await rows(c.saves[0].kind, "warehouse")).some((x) => JSON.stringify(x).includes("7,319")) };
}

for (const books of [false, true]) test(`of what staff work from, at most three values in twenty saves stay hidden after the owner's one press${books ? ", in a piece that reads a cost from the books too" : ""}`, async (t) => {
  const all = []; for (const c of CASES) all.push([c.name, await lost(c, books)]); assert.ok(all.every(([, x]) => !x.price), "and the price itself is given to nobody");
  const before = all.flatMap(([, x]) => x.before), after = all.flatMap(([name, x]) => x.after.map((p) => `${name}: ${p}`)); t.diagnostic(`${CASES.length} saves: ${before.length} hidden before the press, ${after.length} after it`);
  // words the code wrote whole where staff could read no such words before: a name spelled another way, one lot more, and a person's words added to a line it wrote
  assert.deepEqual(after, ["coat, one spelling of a customer: coat_job.customer", "sauce, a mash lot put in: batch.lots", "form: words added to a note the code wrote, a count put right: coat_job.note"]); assert.ok(after.length <= 3);
});
