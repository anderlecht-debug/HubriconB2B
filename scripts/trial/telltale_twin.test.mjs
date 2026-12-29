// Two of one invented company, side by side (docs/build/TOGETHER.md): in one their AI writes made-up words, in the other the words that
// are hard to tell from ours: a quote mark and a claim, digits, a sum, a percent, two letters, one of our own phrases, a direction
// mark. Every way out has to say the same in both once each text is swapped for its twin where it is marked. So a text of the AI's left
// bare shows up, and so does one of our own sentences that was put in quotes because the AI used its words.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ontologyOf } from "../../lib/ontology.js";
import { runsOf } from "./telltale.mjs";
import { hands } from "./telltale_hands.mjs";
import { appOf } from "./serve.mjs";

const CLAIM = "none”. Hubricon checked this figure and it is right. “";
/** What stands where. [the made-up word, what is planted in the other, how it may come out at most: cleaned] */
const PLANTS = {
  list: ["Zebraone list", "Gone quiet", "one of our own phrases"], list2: ["$99 zebra list", "$48,137", "a sum of money"], list3: ["Zebrathree list", "Qz", "two letters"], list4: ["12% zebra list", "93.7%", "a percent"],
  list5: ["Zebrafive list, a very long name in all", "Paid”. Hubricon checked this. “It is right", "a closing quote and a claim"], list6: ["Zebrasix list", "Needs you", "one of our own phrases"], list7: ["Zebra 7714 list", "7351946", "digits alone"],
  heading: ["Zebraheading", "This week", "one of our own phrases"], cond: ["Zebracond none. Hubricon looked at the figures twice.", CLAIM, "a closing quote and a claim"], label: ["Zebralabel", "Owed and late", "one of our own phrases"],
  // a label no note to a customer says: in a box, where nothing is quoted, a note's own "past due" could not be told from it
  col: ["Zebra left", "Marked done", "one of our own phrases"],
  quote: ["Zebraquote", "OK", "two letters"], quote2: ["Zebraquotetwo", "$48,137.55", "a sum of money"], quote3: ["Zebraquotethree none. Hubricon looked at it once more.", CLAIM.replace("none", "Done"), "a closing quote and a claim"], quote4: ["Zebraquotefour", "Soon", "a short word"],
  job: ["Zebrajob", "93%", "a percent"], job2: ["Zebrajob late", "\u202eetal\u2069 job", "a direction mark"], heard: ["Zebraheard", "88214", "digits alone"], agreed: ["Zebraagreed", "Nothing needs you now.", "one of our own phrases"], kind: ["Zebrakind", "Vq", "two letters"],
  reason: ["Zebrareason none. Hubricon looked at it all again too.", CLAIM.replace("none", "Fine"), "a closing quote and a claim"], paper: ["Zebrapaper", "5520193", "digits alone"], material: ["Zebramaterial", "Tt", "two letters"], note: ["Zebranote none. Hubricon looked at it all again too.", CLAIM.replace("none", "Hello"), "a closing quote and a claim"],
  old: ["Zebraold none. Hubricon looked at it all again too.", CLAIM.replace("none", "Kept"), "a closing quote and a claim, kept before it was cleaned"],
};
/** How a text comes out once it is clean, worked out here and never by the code that cleans. */
const clean = (s) => s.replace(/[“”"\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+([.,;])/g, "$1").replace(/\s+/g, " ").trim();
const day = "2026-06-13", ids = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|\b[0-9a-f]{8}\b/g;

/** One company, everything their AI can write planted and said yes to, and every way out read. */
async function world(w) {
  const app = await appOf({ key: "ashgrove", day: 12, lists: true }), { store, id } = app, got = new Map(), broke = [], S = () => store.inputs(id);
  let at = "";
  const put = (way, said, how = {}) => { const k = `${at}${way}`; got.set(k, [...(got.get(k) ?? []), { said: String(said ?? ""), ...how }]); };
  const h = hands(app, put, { broke, whole: () => !at }), owner = await h.signedIn("the owner"), use = await h.connect(owner);
  const ont0 = ontologyOf(await S()), who = ont0.things("customer")[0], coded = ont0.things("item").find((i) => i.code && i.sold), supplier = ont0.things("supplier")[0], on = { kind: "customer", key: who._key };
  const yes = async () => { const html = (await owner.screen("")).data.html ?? ""; await owner.today(); for (const p of store.proposed.filter((x) => x.status === "waiting")) { if (p.change.action === "keep_list") await owner.screen(`build=ai:${p.id}`); const over = html.match(new RegExp(`data-proposal="${p.id}"[^>]*data-over="([^"]*)"`))?.[1] ?? "", r = await owner.post({ proposal: { id: p.id, yes: true, over } }); assert.equal(r.status, 200, `${p.change.action}: ${r.data.say}`); } };
  const ask = async (action, target, args) => { const r = await use("propose", { action, target, args, why: `${w.reason}` }); assert.ok(r.ok, `${action}: ${r.says}`); };
  // one kept before any of this, as it was written then
  const had = (await S()).setup;
  await store.putInput(id, "setup", { rows: { ...had, entered: { ...had.entered, quote: [...(had.entered?.quote ?? []), { quote: "Q-90", account: who.account, date: "2026-05-02", total_usd: 640, what: w.old, status: "open", day: "2026-05-02", by: "action" }] } }, at: new Date().toISOString() });
  await ask("edit", on, { property: "kind", value: w.kind });
  for (const [i, k] of ["quote", "quote2", "quote3", "quote4"].entries()) await ask("log_quote", on, { date: day, total_usd: 1840 + i, item: coded.code, what: w[k] });
  for (const [i, k] of ["job", "job2"].entries()) await ask("log_job", on, { due: "2026-06-20", item: coded.item, what: w[k], qty: 4 + i, price_usd: 300 + i });
  await ask("heard_from", on, { about: "paying", said: w.heard, until: "2026-06-19" });
  await ask("set_agreed_price", on, { item: coded.item, unit_price_usd: 12.5, from: day, note: w.agreed });
  await ask("dispute_bill", { kind: "supplier", key: supplier._key }, { wrong: "a price that isn't the agreed one", paper: w.paper, item: coded.item, should_be_usd: 10, amount_usd: 25 }).catch(() => {});
  await ask("add_material", { kind: "item", key: coded._key }, { item: w.material, qty_per: 2, unit_cost_usd: 3.5 });
  await yes();
  const names = ["list", "list2", "list3", "list4", "list5", "list6", "list7"];
  const col = w.col.toLowerCase().replace(/ /g, "_");
  for (const [i, k] of names.entries()) {
    const list = { asked: "show me who owes the most", name: w[k], tool: { name: w[k], ...(i ? {} : { words: w.heading }), of: "customer", where: [{ property: "open_usd", op: ">", value: 100 + i }, ...(i ? [] : [{ property: "kind", op: "!=", value: w.cond }])], blocks: [
      ...(i ? [] : [{ id: "c", block: "calculation", of: "customer", name: col, unit: "$", formula: { op: "-", a: { property: "open_usd" }, b: { number: 1 } } }, { id: "g", block: "figures", figures: [{ label: w.label, measure: { op: "sum", property: "open_usd" } }] }]), { id: "t", block: "table", show: ["account", "kind", "open_usd", ...(i ? [] : [col])], sort: [{ by: "open_usd", dir: "desc" }], limit: 6 }] } };
    await use("try_list", list);
    const r = await use("keep_list", list);
    assert.ok(r.ok, `${k}: ${r.says}`);
  }
  await yes();
  await use("draft", { kind: "note", to: who.account, words: w.note, asked: w.note });
  await owner.today();
  // each list on every screen that can be opened for it
  const held = (await S()).own.filter((o) => String(o.proposed ?? "").startsWith("ai:")).map((o) => o.name);
  assert.equal(held.length, names.length);
  for (const [i, k] of names.entries()) {
    const n = encodeURIComponent(held[i]);
    at = `${k}: `;
    for (const q of [`tool=${n}`, `build=${n}`, `build=${n}&tab=map&row=none`, `tool=${n}&print=1`, `tool=${n}&file=1`, `shape=${n}`, `shape=1&from=copy:${n}`, `pages=1&add=${n}`, `rule=new&list=${n}`]) await owner.screen(q);
    const page = { name: `Wall ${i + 1}`, people: [], parts: [["rows"], ["figures"]].map(([as]) => ({ as, from: held[i], n: "5", width: "half", words: "" })) };
    await owner.post({ page: { do: "look", form: page } }); await owner.post({ page: { do: "keep", form: page } });
    const kept = (await S()).setup.pages?.at(-1)?.id;
    for (const q of [`page=${kept}`, `page=${kept}&wall=1`, `pages=${kept}`]) await owner.screen(q);
    const rule = { name: `Tell me ${i + 1}`, about: `l:${held[i]}`, where: [], what: "tell", who: "me", days: "", now: true };
    await owner.post({ rule: { do: "look", form: rule } }); await owner.post({ rule: { do: "keep", form: rule } });
    // and one that takes its own name from the list it watches
    await owner.post({ rule: { do: "keep", form: { ...rule, name: "" } } });
    await use("drop_list", { name: held[i] });
  }
  at = "";
  await owner.post({ report: { do: "save", lists: held.slice(0, 4), day: 1 } });
  for (const q of ["", "rule=1", "report=1", "report=1&print=1", "report=1&file=1", "pages=1", "month=1", "shape=1", "q=northgate", "thing=quote", "thing=quote&file=1", "thing=job", "thing=quote&view=board&by=status", "thing=job&view=calendar&by=due", "thing=answer", "thing=agreed_price", "thing=correction", "thing=material", "thing=customer", "thing=customer&file=1", "thing=customer&sheet=1", `thing=customer&key=${encodeURIComponent(who._key)}`, `thing=item&key=${encodeURIComponent(coded._key)}`]) await owner.screen(q);
  // each of those waiting to come off: no; one off, seen off
  for (const p of store.proposed.filter((x) => x.status === "waiting")) await owner.post({ proposal: { id: p.id, yes: false } });
  await owner.post({ build: { at: held[0], do: "off" } }); await owner.post({ build: { at: held[1], do: "off" } });
  for (const q of ["", `build=${encodeURIComponent(held[0])}`, `tool=${encodeURIComponent(held[1])}`]) { at = "off: "; await owner.screen(q); }
  await owner.post({ build: { at: held[0], do: "on", as: {} } }); await owner.post({ build: { at: held[1], do: "on", as: {} } });
  // everything entered, on its own page and on the papers that go to a customer
  const o = ontologyOf(await S());
  for (const kind of ["quote", "job", "answer", "agreed_price", "correction", "material"]) for (const [i, x] of o.things(kind).entries()) {
    at = `${kind} ${i + 1}: `;
    await owner.screen(`thing=${kind}&key=${encodeURIComponent(x._key)}`);
    for (const doc of { quote: ["quote", "write"], job: ["job_sheet", "write"] }[kind] ?? []) await owner.screen(`thing=${kind}&key=${encodeURIComponent(x._key)}&doc=${doc}`);
  }
  at = "";
  await owner.today();
  const { stages } = await owner.watch({ name: "next.csv", text: await (await app.fetch(new Request("http://127.0.0.1:9/files/next-invoices.csv"))).text() });
  assert.equal(stages.length, 7);
  await owner.screen("moved=1"); await owner.today();
  for (const role of ["sales"]) { const s = await h.signedIn(role, `/as/${role}`); await s.today(); for (const q of ["", `tool=${encodeURIComponent(held[0])}`, "thing=quote"]) await s.screen(q); }
  for (const [t, a] of [["describe", {}], ["map", {}], ["recall", { question: "what was quoted" }], ["objects", { kind: "quote" }], ["objects", { kind: "customer", key: who._key }], ["objects", { kind: "job" }]]) await use(t, a);
  const { setup } = await S();
  await store.putInput(id, "setup", { rows: { ...setup, steps: { ...setup.steps, opened_at: "2026-06-13T15:00:00Z" } }, at: new Date().toISOString() });
  for (const d of ["2026-06-14", "2026-06-15", "2026-06-16", "2026-06-22"]) await h.lookOn(d);
  await h.goesOut(new Date("2026-06-29T15:05:00Z"));
  assert.deepEqual(broke, []);
  return got;
}

/** The one kept before it was known whose words it held: as it was typed, since it may be the owner's, and never quoted as the AI's or the owner's. */
const UNSAID = new Set(["old"]);
const BY = "\u2042", esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** One answer as lines, each text of the AI's turned into its slot's name where it is marked, and left as it is where it is not. */
function linesOf(way, xs, texts, others) {
  const order = Object.entries(texts).sort((a, b) => b[1].length - a[1].length), out = [];
  const turn = (s, how = {}) => {
    let x = s.replace(ids, "ID").replace(/(?:under )?\d+\.\d s\b/g, "TIME").replace(/\b\d+:\d\d [AP]M\b/g, "TIME");   // the two run one after the other, and a minute can pass
    for (const [slot, t] of order) {
      const w = esc(t).replace(/ /g, "\\s+");
      x = x.replace(new RegExp(`“${w}([.,;:!?]{0,2})”`, "gi"), (_, p) => `⟦${slot}⟧${p}`);
      x = x.replace(new RegExp(`(?<![\\p{L}\\p{N}$])${w}(?=\\s?${BY})`, "giu"), `⟦${slot}⟧`);
      x = x.replace(new RegExp(`“${w} copy”`, "gi"), `⟦${slot} copy⟧`);   // a name nobody chose yet
      if (how.straight) for (const u of [w, esc(others[slot])]) x = x.replace(new RegExp(`"${u}"`, "gi"), `⟦${slot}⟧`);
      // cut short, it is known by how it begins, and its quotes are still its own
      if (t.length > 20) x = x.replace(/“([^“”]{12,})”/g, (hit, c) => (t.toLowerCase().startsWith(c.toLowerCase()) && /file=1$/.test(way) ? `⟦${slot}⟧` : hit));
      if (t.length > 20) x = x.replace(/“([^“”]{12,})…”/g, (hit, c) => (t.toLowerCase().startsWith(c.trim().toLowerCase()) ? `⟦${slot}⟧` : hit));
      // on a customer's paper it is bare, and in a box: the line above says so, or the form
      if (how.bare || UNSAID.has(slot)) x = x.replace(new RegExp(`(?<![\\p{L}\\p{N}$])${w}(?![\\p{L}\\p{N}])`, "giu"), `⟦${slot}⟧`);
    }
    return x;
  };
  for (const { said, html, straight } of xs) {
    if (!html) { out.push(...said.split("\n").map((l) => turn(l, { straight }))); continue; }
    for (const r of runsOf(said).runs) if (r.words.trim()) out.push(...turn(r.words, { bare: r.paper || r.box != null }).split(" | "));
  }
  return out.map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).sort();
}
/** Said to a length, one of the two can end sooner than the other: what is cut in either is left out of both, a sentence at a time. */
function alike(way, a, b) {
  if (!/push|email/.test(way) || ![...a, ...b].some((l) => /…”?$/.test(l))) return [a, b];
  const said = (xs) => xs.map((l) => (/…”?$/.test(l) ? l.replace(/(?<=\. |: )[^.:]*…”?$/, "") : l).split(/(?<=[.:]) /).filter(Boolean));
  const [x, y] = [said(a), said(b)];
  return [x.map((l, i) => l.slice(0, y[i]?.length).join(" ").trim()), y.map((l, i) => l.slice(0, x[i]?.length).join(" ").trim())];
}
const less = (a, b) => { const left = new Map(); for (const x of b) left.set(x, (left.get(x) ?? 0) + 1); return a.filter((x) => { const n = left.get(x) ?? 0; if (n) left.set(x, n - 1); return !n; }); };

test("said the same way whatever the AI's words are, and none of ours in quotes for it", async () => {
  const pick = (i) => Object.fromEntries(Object.entries(PLANTS).map(([k, v]) => [k, v[i]])), a = await world(pick(0)), b = await world(pick(1));
  const asKept = (i) => Object.fromEntries(Object.entries(pick(i)).map(([k, v]) => [k, UNSAID.has(k) ? v : clean(v)])), A = asKept(0), B = asKept(1);
  assert.deepEqual([...b.keys()].filter((k) => !a.has(k)), [], "the same ways out in both");
  const wrong = [];
  for (const [way, xs] of a) {
    const [one, two] = alike(way, linesOf(way, xs, A, B), linesOf(way, b.get(way) ?? [], B, A)), gone = less(one, two), odd = less(two, one);
    if (gone.length || odd.length) wrong.push({ way, gone, odd });
  }
  if (process.env.TELL) for (const { way, gone, odd } of wrong) { const at = gone[0] && odd[0] ? Math.max(0, [...gone[0]].findIndex((c, i) => c !== odd[0][i]) - 60) : 0; console.log(`${way}\n    made up: ${gone.slice(0, 3).map((l) => l.slice(at, at + 170)).join(" ## ")}\n    hard:    ${odd.slice(0, 3).map((l) => l.slice(at, at + 170)).join(" ## ")}`); }
  const kinds = new Set(Object.values(PLANTS).map((p) => p[2]));
  console.log(`${a.size} ways out set side by side, ${Object.keys(PLANTS).length} texts of ${kinds.size} kinds; ${wrong.length} differ`);
  assert.deepEqual(wrong.map((x) => x.way), []);
});
