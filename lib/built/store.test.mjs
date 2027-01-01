// One set of cases for the store in memory and the store over the database (lib/built/store.js, db_store.js): the same calls, the same answers, on a
// throwaway Postgres with every migration applied that hands over 1,000 lines a read and no more, as the live one does.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { over } from "../../scripts/trial/built_stores.mjs";
import { noPostgres, openTestDatabase } from "../../scripts/trial/pg_db.mjs";
import { fold } from "../trade_words.js";
import { Changed, Signed, memoryBuilt } from "./store.js";

const pg = noPostgres() ? null : await openTestDatabase(); after(() => pg?.close());
const makers = { "in memory": () => memoryBuilt(undefined, { sharing: true }), "over the database": pg && over(pg).newStore };
const AT = "2026-06-05T15:00:00.000Z", LATER = "2026-06-05T16:00:00.000Z", A = "a business", B = "another";
const manifest = (name = "Jobs") => ({ name, does: "Holds the jobs.", adds: [{ id: "job", properties: { zebra: { type: "text" }, apple: { type: "text" }, "10": { type: "text" } } }] }), files = { "index.html": "<p>hi</p>", "app.js": "const a = \"\\u0000\"; // 😀" };
const entry = (key, name = key, row = {}, more = {}) => ({ kind: "job", key, name, row: { number: name, price: null, ...row }, by: "Pat", day: "2026-06-05", made_at: AT, gone: false, ...more });
const add = (...es) => ({ expect: es.map((e) => ({ kind: e.kind, key: e.key, rev: null })), puts: es, save: { piece: "p1", version: 1, person: "u1", by: "Pat", at: AT, changes: es.map((e) => ({ kind: e.kind, key: e.key, before: null, after: { name: e.name, row: e.row } })) } });
const change = (e, now, save = {}) => ({ expect: [{ kind: e.kind, key: e.key, rev: e.rev }], puts: [{ ...e, ...now }], save: { piece: "p1", version: 1, person: "u1", by: "Pat", at: LATER, ...save, changes: [{ kind: e.kind, key: e.key, before: { name: e.name, row: e.row }, after: now.gone ? null : { name: now.name ?? e.name, row: now.row ?? e.row } }] } });
const is = (Kind, what) => (err) => { assert.ok(err instanceof Kind, String(err)); if (what) assert.equal(err.what, what); return true; };
const said = (x) => JSON.stringify(x), whole = async (s, id = A) => said([await s.all(id), await s.stamp(id)]);

const CASES = {
  async "a piece and its versions, in the order a manifest says things"(s) {
    assert.deepEqual([await s.pieces(A), await s.piece(A, "p1"), await s.version(A, "p1", 1), await s.stamp(A)], [[], null, null, "built 0"]);
    const { piece, version } = await s.addVersion(A, { manifest: manifest(), files, said: "first", at: AT });
    assert.deepEqual(piece, { id: "p1", name: "Jobs", does: "Holds the jobs.", on: null, draft: 1, before: [], latest: 1, rev: 1, made_at: AT, changed_at: AT, taken_out_at: null });
    assert.deepEqual(version, { n: 1, manifest: manifest(), files, said: "first", had: null, made_at: AT }); assert.equal(said(version.manifest), said(manifest())); assert.equal(said((await s.version(A, "p1", 1)).files), said(files));
    assert.equal("files" in await s.version(A, "p1", 1, { files: false }), false);
    await s.addVersion(A, { piece: "p1", was: 1, manifest: manifest("Shop jobs"), files, at: LATER }); await s.addVersion(A, { manifest: manifest("Other"), files, at: LATER });
    assert.deepEqual((await s.pieces(A)).map((p) => [p.id, p.name, p.latest, p.rev, p.made_at, p.changed_at]), [["p1", "Shop jobs", 2, 2, AT, LATER], ["p2", "Other", 1, 1, LATER, LATER]]);
    await assert.rejects(s.addVersion(A, { piece: "p1", was: 1, manifest: manifest(), files, at: LATER }), is(Changed, "p1")); await assert.rejects(s.addVersion(A, { piece: "p9", manifest: manifest(), files, at: LATER }), is(Changed, "p9"));
    assert.equal((await s.piece(A, "p1")).latest, 2); assert.equal(await s.version(A, "p1", 3), null); assert.equal(await s.stamp(A), "built 3");
  },
  async "a piece is turned on, out and back by its rev, with what the version had"(s) {
    await s.addVersion(A, { manifest: manifest(), files, at: AT }); const set = { on: 1, draft: null, before: [], hide_money: ["office"], name: "Jobs", does: "x", taken_out_at: null };
    await s.commit(A, { piece: { id: "p1", rev: 1, set }, version: { piece: "p1", n: 1, set: { manifest: manifest("Checked"), had: { job: ["number"] } } } });
    const p = await s.piece(A, "p1"); assert.deepEqual([p.on, p.draft, p.rev, p.hide_money, p.does], [1, null, 2, ["office"], "x"]); assert.deepEqual([(await s.version(A, "p1", 1)).had, (await s.version(A, "p1", 1)).manifest.name], [{ job: ["number"] }, "Checked"]);
    await assert.rejects(s.commit(A, { piece: { id: "p1", rev: 1, set: { on: null } } }), is(Changed, "p1")); await assert.rejects(s.commit(A, { piece: { id: "p7", rev: 1, set: { on: null } } }), is(Changed, "p7"));
    await s.commit(A, { piece: { id: "p1", rev: 2, set: { on: null, before: [1, 1], taken_out_at: LATER } } }); assert.deepEqual([(await s.piece(A, "p1")).before, (await s.piece(A, "p1")).taken_out_at, (await s.piece(A, "p1")).hide_money], [[1, 1], LATER, ["office"]]);
  },
  async "what the owner asked for is kept word for word, and what they ask later comes after it"(s) {
    const one = { text: "A board, please.\nWith \"quotes\" and \ud83d\ude00", from: "claude", at: AT }, two = { text: "And a total", from: "build", at: LATER }, three = { text: "And paper", from: "claude", at: LATER };
    assert.deepEqual((await s.addVersion(A, { manifest: manifest(), files, at: AT, asked: [one] })).piece.asked, [one]);
    await s.addVersion(A, { piece: "p1", was: 1, manifest: manifest(), files, at: LATER }); assert.deepEqual((await s.piece(A, "p1")).asked, [one], "a version without a request changes none");
    await s.addVersion(A, { piece: "p1", was: 2, manifest: manifest(), files, at: LATER, asked: [two] }); const p = await s.piece(A, "p1"); assert.deepEqual(p.asked, [one, two]);
    await s.commit(A, { piece: { id: "p1", rev: p.rev, set: { asked: [...p.asked, three] } } }); assert.deepEqual((await s.piece(A, "p1")).asked, [one, two, three]);
    await s.commit(A, { piece: { id: "p1", rev: p.rev + 1, set: { on: 3, draft: null } } }); assert.deepEqual((await s.piece(A, "p1")).asked, [one, two, three]);
    assert.equal("asked" in (await s.addVersion(A, { manifest: manifest("Other"), files, at: LATER })).piece, false);
  },
  async "entries go in, change by their rev, and stay when they are taken out"(s) {
    assert.deepEqual(await s.commit(A, add(entry("k2", "J-2", { z: 1, a: "x" }), entry("k1", "J-1", {}, { books: ["costs"], signed: { ok: { by: "Pat", id: "u1", at: AT, locks: false } } }))), { save: "s1" });
    const es = await s.entries(A, ["job"]); assert.deepEqual(es, [{ ...entry("k2", "J-2", { z: 1, a: "x" }), rev: 1 }, { ...entry("k1", "J-1", {}, { books: ["costs"], signed: { ok: { by: "Pat", id: "u1", at: AT, locks: false } } }), rev: 1 }]); assert.equal(said(es[0].row), said({ number: "J-2", price: null, z: 1, a: "x" }));
    assert.deepEqual([await s.entries(A, []), await s.entries(A, ["other"])], [[], []]);
    await s.commit(A, change(es[0], { row: { ...es[0].row, a: "y" } })); await assert.rejects(s.commit(A, change(es[0], { row: { a: "late" } })), is(Changed, "job/k2"));
    const now = (await s.entries(A, ["job"]))[0]; assert.deepEqual([now.rev, now.row.a], [2, "y"]);
    await s.commit(A, change(now, { gone: true })); assert.deepEqual((await s.entries(A, ["job"])).map((e) => e.key), ["k1"]); await assert.rejects(s.commit(A, change({ ...now, rev: 3 }, { gone: false })), is(Changed, "job/k2"));
    assert.deepEqual((await s.all(A)).entries.map((e) => [e.key, e.gone]), [["k2", true], ["k1", false]]);
    // brought back by an undo: expected gone, and its rev goes on from where it was
    await s.commit(A, { expect: [{ kind: "job", key: "k2", rev: null }], puts: [{ ...now, gone: false }] }); assert.equal((await s.entries(A, ["job"])).find((e) => e.key === "k2").rev, 4);
  },
  async "what those who saved a thing could see stays on it for good, and so does a number of the owner's own"(s) {
    await s.commit(A, add(entry("k1", "J-1", {}, { books: ["costs"] }), entry("k2", "J-2", {}, { brought: ["number"] }), { ...entry("k3", "J-3"), kind: "other" })); await s.commit(B, add(entry("k9", "J-9", {}, { books: ["prices"] })));
    const at = async (key) => (await s.entries(A, ["job"])).find((e) => e.key === key), one = await at("k1"), { books, ...bare } = one; assert.deepEqual((await at("k2")).brought, ["number"]);
    await s.commit(A, change(bare, { row: { number: "J-1", a: 1 }, books: ["prices", "words:costs"] })); assert.deepEqual((await at("k1")).books, ["costs", "prices", "words:costs"]);
    await s.commit(A, change({ ...bare, rev: 2 }, { gone: true })); assert.deepEqual((await s.all(A)).entries.find((e) => e.key === "k1").books, ["costs", "prices", "words:costs"]); assert.deepEqual(await s.marks(A), {}, "of the kind it says nothing: that is kept when a piece goes on");
    await s.commit(A, { ...add(entry("t1", "T-1", {}, { books: ["costs"], brought: ["number"] })), tried: "p1" }); assert.deepEqual((await s.tried(A)).map((e) => [e.books, e.brought]), [[["costs"], ["number"]]]);
    await s.addVersion(A, { manifest: manifest(), files, at: AT }); const let_in = [{ id: "u2", role: "sales", costs: false, prices: true, of: ["costs"], at: AT }]; await s.commit(A, { piece: { id: "p1", rev: 1, set: { let_in } } }); assert.deepEqual((await s.piece(A, "p1")).let_in, let_in); assert.deepEqual((await s.pieces(A))[0].let_in, let_in);
  },
  async "one name, one thing: whatever way it is written, and let go of when the thing is"(s) {
    await s.commit(A, add(entry("k1", "Gate"), entry("k2", "Rail")));
    await assert.rejects(s.commit(A, add(entry("k3", " GATE "))), is(Changed, `job/${fold(" GATE ")}`)); await assert.rejects(s.commit(A, add(entry("k3", "New"), entry("k4", "new"))), is(Changed, `job/${fold("new")}`));
    const [a, b] = await s.entries(A, ["job"]);
    // two that change names with each other in one save
    await s.commit(A, { expect: [a, b].map((e) => ({ kind: "job", key: e.key, rev: e.rev })), puts: [{ ...a, name: "Rail" }, { ...b, name: "Gate" }] }); assert.deepEqual((await s.entries(A, ["job"])).map((e) => [e.key, e.name]), [["k1", "Rail"], ["k2", "Gate"]]);
    const c = (await s.entries(A, ["job"]))[0]; await s.commit(A, { expect: [{ kind: "job", key: "k1", rev: c.rev }], puts: [entry("k5", "Rail"), { ...c, gone: true }] }); assert.deepEqual((await s.entries(A, ["job"])).map((e) => [e.key, e.name]), [["k2", "Gate"], ["k5", "Rail"]]);
    await assert.rejects(s.commit(A, { puts: [{ ...c, gone: false, name: "Rail" }] }), is(Changed)); await s.commit(A, { puts: [{ ...entry("k1", "Gate"), kind: "other" }] });
  },
  async "all of a save or none of it"(s) {
    await s.addVersion(A, { manifest: manifest(), files, at: AT }); await s.commit(A, { ...add(entry("k1", "J-1")), numbers: [{ at: "job/number", was: null, next: 2 }] });
    const before = await whole(s), good = { ...add(entry("k2", "J-2")), numbers: [{ at: "job/number", was: 2, next: 3 }], piece: { id: "p1", rev: 1, set: { on: 1 } }, version: { piece: "p1", n: 1, set: { had: { x: 1 } } } };
    for (const [bad, what] of [[{ expect: [{ kind: "job", key: "k1", rev: 9 }] }, "job/k1"], [{ numbers: [{ at: "job/number", was: 1, next: 5 }] }, "job/number"], [{ numbers: [{ at: "job/number", was: 2, next: 2 }] }, "job/number"], [{ piece: { id: "p1", rev: 7, set: { on: 1 } } }, "p1"], [{ puts: [entry("k2", "J-2"), entry("k3", "j-1")] }, `job/${fold("j-1")}`]]) await assert.rejects(s.commit(A, { ...good, ...bad }), is(Changed, what));
    assert.equal(await whole(s), before); await s.commit(A, good); assert.deepEqual([(await s.piece(A, "p1")).on, (await s.numbers(A))["job/number"], (await s.entries(A, ["job"])).length], [1, 3, 2]);
  },
  async "numbers only go up"(s) {
    assert.deepEqual(await s.numbers(A), {}); await s.commit(A, { numbers: [{ at: "job/number", was: null, next: 1043 }, { at: "bill/no", was: null, next: 7 }] }); assert.deepEqual(await s.numbers(A), { "bill/no": 7, "job/number": 1043 });
    for (const [was, next] of [[null, 2000], [1043, 1043], [1043, 9], [1042, 1050]]) await assert.rejects(s.commit(A, { numbers: [{ at: "job/number", was, next }] }), is(Changed, "job/number"));
    await s.commit(A, { tried: "p1", numbers: [{ at: "job/number", was: 1043, next: 1044 }], puts: [entry("t", "J-1043")] }); assert.equal((await s.numbers(A))["job/number"], 1043, "a number given while trying is not taken from the business");
  },
  async "words of a sheet that couldn't be read stay with the entry, on and in a draft, page by page, and go when it is put without them"(s) {
    const wrote = { due: "every yr by March 1", qty: "240 or \"up\"\n2nd line" }; await s.commit(A, add(entry("k1", "J-1", {}, { wrote }), entry("k2", "J-2"))); await s.commit(A, { tried: "p1", puts: [entry("t1", "J-3", {}, { wrote })] });
    const by = async () => Object.fromEntries((await s.entries(A, ["job"])).map((e) => [e.key, e])); const one = await by(); assert.deepEqual([one.k1.wrote, one.k2.wrote, (await s.tried(A)).find((e) => e.key === "t1").wrote], [wrote, undefined, wrote]); assert.deepEqual((await s.all(A)).entries.find((e) => e.key === "k1").wrote, wrote);
    const { wrote: _, ...less } = one.k1; await s.commit(A, { expect: [{ kind: "job", key: "k1", rev: one.k1.rev }], puts: [less] }); assert.equal((await by()).k1.wrote, undefined);
  },
  async "a counter goes back only when it is said to, and only from where it was left"(s) {
    await s.commit(A, { numbers: [{ at: "job/number", was: null, next: 1053 }] }); await s.commit(A, { numbers: [{ at: "job/number", was: 1053, next: 104200001 }] }); const before = await whole(s);
    for (const x of [{ was: 104200001, next: 1053 }, { was: 104200001, next: 1053, back: false }, { was: 1053, next: 1000, back: true }, { was: null, next: 7, back: true }, { was: 104200001, next: 0, back: true }]) await assert.rejects(s.commit(A, { numbers: [{ at: "job/number", ...x }], puts: [entry("k1", "J-1")] }), is(Changed, "job/number"), said(x));
    assert.equal(await whole(s), before); await s.commit(A, { numbers: [{ at: "job/number", was: 104200001, next: 1053, back: true }] }); assert.deepEqual(await s.numbers(A), { "job/number": 1053 });
    await assert.rejects(s.commit(A, { numbers: [{ at: "job/number", was: 104200001, next: 1053, back: true }] }), is(Changed, "job/number")); await s.commit(A, { numbers: [{ at: "job/number", was: 1053, next: 1054 }] }); assert.deepEqual(await s.numbers(A), { "job/number": 1054 });
  },
  async "a save says which versions it was made under, and is refused when those aren't the ones any more"(s) {
    const two = s.open(); await s.addVersion(A, { manifest: manifest(), files, at: AT }); await s.addVersion(A, { manifest: manifest("Other"), files, at: AT });
    await s.commit(A, { under: { on: {} }, ...add(entry("k1", "J-1")) });
    await two.commit(A, { under: { on: {}, draft: { p1: 1, p2: 1 } }, piece: { id: "p1", rev: 1, set: { on: 1, draft: null } } }); const before = await whole(s);
    for (const under of [{ on: {} }, { on: { p1: 2 } }, { on: { p1: 1, p2: 1 } }, { on: { p2: 1 } }, { on: { p1: 1 }, draft: {} }, { on: { p1: 1 }, draft: { p2: 2 } }, { on: { p1: 1 }, draft: { p1: 1, p2: 1 } }]) for (const more of [{}, { tried: "p2" }]) await assert.rejects(s.commit(A, { under, ...add(entry("k2", "J-2")), ...more }), is(Changed, "versions"), said(under));
    assert.equal(await whole(s), before); await s.commit(A, { under: { on: { p1: 1 } }, ...add(entry("k2", "J-2")) }); await s.commit(A, { under: { on: { p1: 1 }, draft: { p2: 1 } }, tried: "p2", ...add(entry("k3", "J-3")) });
    // and another business's are its own
    await s.commit(B, { under: { on: {} }, ...add(entry("k1", "J-1")) });
  },
  async "a change made from what was read at one moment is refused when anything was kept since"(s) {
    await s.addVersion(A, { manifest: manifest(), files, at: AT }); const at = await s.stamp(A); await s.commit(A, add(entry("k1", "J-1"))); const before = await whole(s);
    await assert.rejects(s.commit(A, { stamp: at, piece: { id: "p1", rev: 1, set: { on: 1, draft: null } } }), is(Changed, "stamp")); assert.equal(await whole(s), before);
    await s.commit(A, { stamp: await s.stamp(A), piece: { id: "p1", rev: 1, set: { on: 1, draft: null } } }); assert.equal((await s.piece(A, "p1")).on, 1); await s.commit(B, { stamp: "built 0", ...add(entry("k1", "J-1")) });
    await assert.rejects(s.addVersion(A, { piece: "p1", was: 1, manifest: manifest(), files, at: LATER, stamp: at }), is(Changed, "stamp")); await s.addVersion(A, { piece: "p1", was: 1, manifest: manifest(), files, at: LATER, stamp: await s.stamp(A) }); assert.equal((await s.piece(A, "p1")).latest, 2);
  },
  async "what software that touched a kind could see stays on the kind, whatever is entered in it and whoever is gone"(s) {
    await s.commit(A, { kinds: { job: ["prices:order.total_usd", "costs:item.last_cost_usd"], crew: ["role:sales:job.fee"] } }); await s.commit(A, add(entry("k1", "J-1", {}, { books: ["costs"] }))); await s.commit(B, { kinds: { job: ["costs:theirs"] } });
    const all = { crew: ["role:sales:job.fee"], job: ["costs:item.last_cost_usd", "prices:order.total_usd"] }; assert.deepEqual(await s.marks(A), all); assert.deepEqual([await s.marks(A, ["crew"]), await s.marks(A, [])], [{ crew: all.crew }, {}]);
    await s.commit(A, { kinds: { job: ["costs:item.last_cost_usd", "costs:one_more"], crew: [] } }); assert.deepEqual((await s.marks(A, ["job"])).job, ["costs:item.last_cost_usd", "costs:one_more", "prices:order.total_usd"]);
    assert.deepEqual((await s.all(A)).kinds, { crew: ["role:sales:job.fee"], job: ["costs:item.last_cost_usd", "costs:one_more", "prices:order.total_usd"] });
    await assert.rejects(s.commit(A, { stamp: "built 0", kinds: { crew: ["costs:late"] } }), is(Changed)); assert.deepEqual((await s.marks(A, ["crew"])).crew, all.crew); await s.wipe(A); assert.deepEqual([await s.marks(A), await s.marks(B)], [{}, { job: ["costs:theirs"] }]);
  },
  async "what is signed is closed to every save: the row, the name and taking it out, and a sign-off alone may go"(s) {
    const locked = (locks) => ({ ok: { by: "Pat", id: "u1", at: AT, locks } });
    await s.commit(A, add(entry("all", "All", { price: 1 }, { signed: locked(true) }), entry("part", "Part", { price: 1, note: "a" }, { signed: locked(["price"]) }), entry("free", "Free", { price: 1 }, { signed: locked(false) }), entry("plain", "Plain", { price: 1 })));
    const by = Object.fromEntries((await s.entries(A, ["job"])).map((e) => [e.key, e])), before = await whole(s);
    for (const [e, now] of [[by.all, { row: { ...by.all.row, price: 2 } }], [by.all, { row: { ...by.all.row, more: "x" } }], [by.all, { name: "Other" }], [by.all, { gone: true }], [by.all, { row: { ...by.all.row, price: 2 }, signed: undefined }], [by.part, { row: { ...by.part.row, price: 2 } }], [by.part, { gone: true }], [by.part, { signed: undefined, row: { note: "a", number: "Part" } }]])
      await assert.rejects(s.commit(A, { ...change(e, now), expect: [{ kind: "job", key: e.key, rev: e.rev }, { kind: "job", key: "plain", rev: 1 }], puts: [{ ...by.plain, row: { price: 5 } }, { ...e, ...now }] }), is(Signed, `job/${e.key}`), said([e.key, now]));
    assert.equal(await whole(s), before, "nothing of a refused save is written");
    await s.commit(A, change(by.part, { row: { ...by.part.row, note: "b" }, name: "Part 2" })); await s.commit(A, change(by.free, { gone: true })); await s.commit(A, change(by.all, { row: { ...by.all.row, empty: null } }));
    const all = (await s.entries(A, ["job"])).find((e) => e.key === "all"), { signed, ...off } = all; await s.commit(A, { expect: [{ kind: "job", key: "all", rev: all.rev }], puts: [off] }); await s.commit(A, { expect: [{ kind: "job", key: "all", rev: all.rev + 1 }], puts: [{ ...off, row: { ...off.row, price: 9 } }] });
    assert.equal((await s.entries(A, ["job"])).find((e) => e.key === "all").row.price, 9);
  },
  async "what is tried lies over what is real and touches none of it"(s) {
    await s.addVersion(A, { manifest: manifest(), files, at: AT }); await s.commit(A, add(entry("k1", "J-1"), entry("k2", "J-2")));
    assert.deepEqual(await s.commit(A, { tried: "p1", ...change({ ...entry("k1", "J-1"), rev: 1 }, { row: { price: 5 } }) }), { save: "s2" }); await s.commit(A, { tried: "p1", expect: [{ kind: "job", key: "n", rev: null }], puts: [entry("n", "New")] });
    const [a, n] = await s.tried(A); assert.deepEqual([a.key, a.rev, a.base, a.piece, a.row], ["k1", "t1", 1, "p1", { price: 5 }]); assert.deepEqual([n.key, n.rev, n.base], ["n", "t2", null]); assert.equal((await s.entries(A, ["job"]))[0].row.price, null);
    await assert.rejects(s.commit(A, { tried: "p1", expect: [{ kind: "job", key: "k1", rev: 1 }], puts: [] }), is(Changed, "job/k1")); await assert.rejects(s.commit(A, { tried: "p1", puts: [entry("m", "J-2")] }), is(Changed)); await assert.rejects(s.commit(A, { tried: "p1", puts: [entry("m", "new")] }), is(Changed));
    await s.commit(A, { tried: "p1", expect: [{ kind: "job", key: "k1", rev: "t1" }], puts: [{ ...a, gone: true }] }); const gone = (await s.tried(A)).find((e) => e.key === "k1"); assert.deepEqual([gone.gone, gone.base, gone.rev], [true, 1, "t3"]);
    await s.commit(A, { tried: "p1", puts: [entry("m", "J-1")], expect: [{ kind: "job", key: "k1", rev: null }] });   // the real J-1 is taken out in the draft, so its name is free there
    // a newer version moves what was tried, but only what nobody changed since
    const m = (await s.tried(A)).find((e) => e.key === "m"); await s.addVersion(A, { piece: "p1", was: 1, manifest: manifest(), files, at: LATER, moved: [{ ...m, row: { price: 1 } }, { ...n, rev: "t99", row: { price: 1 } }] });
    const now = Object.fromEntries((await s.tried(A)).map((e) => [e.key, e])); assert.deepEqual([now.m.row, now.m.rev !== m.rev, now.n.row, now.n.rev], [{ price: 1 }, true, n.row, n.rev]);
    assert.deepEqual((await s.history(A, "job", "k1")).map((x) => x.id), ["s1"]); assert.deepEqual((await s.history(A, "job", "k1", { tried: true })).map((x) => [x.id, x.tried ?? false, x.revs]), [["s2", true, { "job/k1": "t1" }], ["s1", false, { "job/k1": 1 }]]);
    await s.commit(A, { tried: "p1", clear: ["job/k1", "job/m", "job/n"], save: { piece: "p1", version: 2, person: "u1", by: "Pat", at: LATER, what: "clear", changes: [] } }); assert.deepEqual(await s.tried(A), []); assert.deepEqual((await s.history(A, "job", "k1", { tried: true })).map((x) => x.id), ["s1"]); assert.equal((await s.entries(A, ["job"])).length, 2);
  },
  async "what was kept, newest first, whole or in brief, by sort, and the one asked for"(s) {
    await s.commit(A, add(entry("k1", "J-1"), entry("k2", "J-2"))); const [e] = await s.entries(A, ["job"]);
    const sheet = { kind: "job", name: "June", from: null, added: 0, changed: 1, said: { k1: { price: "5" } } }; await s.commit(A, change(e, { row: { price: 5 } }, { what: "sheet", sheet })); await s.commit(A, { save: { piece: "p1", version: 1, person: null, by: null, at: LATER, what: "undo", of: "s2", changes: [{ kind: "job", key: "k1", followed: true, before: null, after: null }] } }); await s.commit(A, { save: { piece: "p2", version: 1, person: "u2", by: "Al", at: LATER, changes: [] } });
    const all = await s.saves(A, "p1"); assert.deepEqual(all.map((x) => [x.id, x.what ?? null, x.of ?? null, x.by]), [["s3", "undo", "s2", null], ["s2", "sheet", null, "Pat"], ["s1", null, null, "Pat"]]);
    assert.deepEqual(all[1], { piece: "p1", version: 1, person: "u1", by: "Pat", at: LATER, what: "sheet", sheet, changes: [{ kind: "job", key: "k1", before: { name: "J-1", row: e.row }, after: { name: "J-1", row: { price: 5 } } }], id: "s2", revs: { "job/k1": 2 } }); assert.deepEqual(all[1], await s.save(A, "s2")); assert.equal(all[0].changes[0].followed, true);
    assert.deepEqual((await s.saves(A, "p1", 1)).map((x) => x.id), ["s3"]); const brief = await s.saves(A, "p1", 50, { what: ["sheet"], brief: true }); assert.deepEqual(brief.map((x) => [x.id, x.sheet, x.changes]), [["s2", sheet, [{ kind: "job", key: "k1" }]]]);
    for (const id of ["s99", "p1", "", null, "s1' or 1=1", "s0"]) assert.equal(await s.save(A, id), null, String(id)); assert.deepEqual((await s.history(A, "job", null, { n: 2 })).map((x) => [x.id, x.changes.length]), [["s3", 1], ["s2", 1]]);
  },
  async "runs, held files, sheets, screens and failures"(s) {
    assert.deepEqual([await s.run(A, "p1", 1), await s.held(A, "h1"), await s.sheets(A), await s.screen(A), await s.failures(A)], [null, null, [], null, []]);
    assert.deepEqual([await s.ask(A, "p1", 1, AT), await s.ask(A, "p1", 1, LATER)], [1, 2]); assert.deepEqual(await s.run(A, "p1", 1), { asked: 2, answered: 0, at: LATER });
    await s.report(A, "p1", 1, 3, { no: 1 }); await s.report(A, "p1", 1, 2, { yes: 1 }); await s.report(A, "p1", 1, 1, { late: 1 }); assert.deepEqual(await s.run(A, "p1", 1), { asked: 2, answered: 2, at: LATER, report: { yes: 1 } });
    // pictures of a run are handed over once, to the business they are of, never beside the report, and are gone when it is asked for again
    const shot = [{ of: "the screen", src: "data:image/png;base64,iVBORw0KGgoAAAA", width: 10, height: 10 }], pictured = async (at) => { const turn = await s.ask(A, "p1", 1, LATER); await s.report(A, "p1", 1, turn, { yes: 1 }, shot, at); return s.run(A, "p1", 1); };
    const run = await pictured(LATER); assert.equal(Date.parse(run.pictured), Date.parse(LATER)); assert.equal("pictures" in run, false); assert.deepEqual(await s.pictures(B, "p1", 1), []); assert.deepEqual(await s.pictures(A, "p1", 1), shot); assert.deepEqual(await s.pictures(A, "p1", 1), []); assert.equal((await s.run(A, "p1", 1)).pictured, undefined);
    await pictured(LATER); await s.ask(A, "p1", 1, LATER); assert.deepEqual(await s.pictures(A, "p1", 1), []);
    const ids = []; for (let i = 0; i < 22; i += 1) ids.push(await s.hold(A, i ? "p1" : null, { "app.js": `${i}` })); assert.deepEqual([ids[0], ids[21], await s.held(A, "h2"), await s.held(A, "h3"), await s.held(A, "p1")], ["h1", "h22", null, { piece: "p1", files: { "app.js": "2" } }, null]);
    const one = { name: "June.xlsx", sheets: [{ name: "a", text: "x\ty" }], at: AT, by: "Pat" }; assert.deepEqual([await s.putSheet(A, one), await s.putSheet(A, { ...one, name: "July" })], ["f1", "f2"]); assert.deepEqual((await s.sheets(A))[0], { ...one, id: "f1" }); assert.deepEqual((await s.sheets(A, { names: true }))[1], { name: "July", at: AT, by: "Pat", id: "f2" });
    await s.dropSheet(A, "f1"); await s.dropSheet(A, "nothing"); assert.deepEqual((await s.sheets(A)).map((x) => x.id), ["f2"]); assert.equal(await s.putSheet(A, one), "f3");
    await s.seen(A, AT, "p1"); assert.deepEqual(await s.screen(A), { at: AT, piece: "p1" }); await s.seen(A, LATER); assert.deepEqual(await s.screen(A), { at: LATER, piece: null }); const was = await s.stamp(A);
    for (let i = 0; i < 503; i += 1) await s.failed(A, { piece: i % 2 ? "p1" : "p2", n: 1, at: AT, what: "error", said: `e${i}`, by: "u1" }); const f = await s.failures(A); assert.deepEqual([f.length, f[0].said, f.at(-1)], [500, "e3", { piece: "p2", n: 1, at: AT, what: "error", said: "e502", by: "u1" }]); assert.equal((await s.failures(A, "p1")).length, 250); assert.equal(await s.stamp(A), was);
  },
  async "a morning's reminders are claimed once, kept until they have gone out, and let go of when a total is under again"(s) {
    const mark = (subject, due, more = {}) => ({ piece: "p1", rule: "job 7 before due", subject, due, ...more }), said = async (id = A, o) => (await s.reminded(id, o)).said.map((x) => [x.subject, x.due, x.day, x.sent]);
    assert.deepEqual(await s.reminded(A), { day: null, said: [] }); const before = await s.stamp(A);
    assert.equal(await s.remind(A, { day: "2026-06-05", was: null, marks: [mark("k1", "2026-06-05"), mark("k2", "2026-06-04"), mark("", "over", { rule: "job count by all" })] }), true);
    assert.deepEqual(await s.reminded(A), { day: "2026-06-05", said: [["k1", "2026-06-05"], ["k2", "2026-06-04"], ["", "over", "job count by all"]].map(([subject, due, rule = "job 7 before due"]) => ({ piece: "p1", rule, subject, due, day: "2026-06-05", sent: false })) });
    // another pass that read the same morning is refused, writes nothing, and so is a day that isn't after the last
    assert.equal(await s.remind(A, { day: "2026-06-05", was: null, marks: [mark("k9", "x")] }), false); assert.equal(await s.remind(A, { day: "2026-06-05", was: "2026-06-05", marks: [mark("k9", "x")] }), false); assert.equal(await s.remind(A, { day: "2026-06-01", was: "2026-06-05", marks: [mark("k9", "x")] }), false); assert.equal((await said()).length, 3);
    const two = s.open(), both = await Promise.all([s, two].map((x, i) => x.remind(A, { day: "2026-06-06", was: "2026-06-05", marks: [mark("k3", `by ${i}`)], clear: [{ piece: "p1", rule: "job count by all", subject: "" }] }))); assert.deepEqual([...both].sort(), [false, true]); assert.equal((await said()).filter((x) => x[0] === "k3").length, 1); assert.equal((await said()).some((x) => x[1] === "over"), false);
    await s.remindSent(A, "2026-06-05"); assert.deepEqual((await said()).map((x) => [x[0], x[3]]), [["k1", true], ["k2", true], ["k3", false]]); assert.deepEqual((await said(A, { day: "2026-06-05" })).map((x) => x[0]), ["k1", "k2"]); assert.equal((await s.reminded(A, { day: "2026-06-05" })).day, "2026-06-06");
    // told again for a later day: the same line, waiting again, where it was
    await s.remind(A, { day: "2026-06-07", was: "2026-06-06", marks: [mark("k1", "2026-09-01")] }); assert.deepEqual((await said())[0], ["k1", "2026-09-01", "2026-06-07", false]); assert.equal((await said()).length, 3);
    assert.equal(await s.stamp(A), before, "nothing a screen shows of the pieces changed"); assert.deepEqual(await s.reminded(B), { day: null, said: [] }); assert.deepEqual((await s.all(A)).reminded, await s.reminded(A));
    const many = Array.from({ length: 2600 }, (_, i) => mark(`m${i}`, "2026-06-08")); await s.remind(A, { day: "2026-06-08", was: "2026-06-07", marks: many }); assert.equal((await said()).length, 2603); await s.remindSent(A, "2026-06-08"); assert.equal((await said()).filter((x) => x[3]).length, 2601);
    await s.wipe(A); assert.deepEqual(await s.reminded(A), { day: null, said: [] });
  },
  async "which businesses have reminders is asked once for all of them: only software that is on, by its live version"(s) {
    const rules = [{ kind: "job", over: 3, count: true, where: [], to: ["owner"] }], with_ = { ...manifest(), reminders: rules }, on = (id, rev, n, more = {}) => s.commit(id, { piece: { id: "p1", rev, set: { on: n, draft: null, ...more } } }), ask = async () => (await s.reminding()).length;
    assert.deepEqual(await s.reminding(), []); await s.addVersion(A, { manifest: with_, files, at: AT }); await s.addVersion(B, { manifest: manifest(), files, at: AT }); assert.equal(await ask(), 0, "a draft never reminds"); await on(B, 1, 1); assert.equal(await ask(), 0);
    await on(A, 1, 1); const [one, ...more] = await s.reminding(); assert.deepEqual([one.day, one.waiting, more.length], [null, false, 0]); assert.equal(typeof one.client, "string");
    await s.remind(A, { day: "2026-06-05", was: null, marks: [{ piece: "p1", rule: "r", subject: "", due: "over" }] }); assert.deepEqual((await s.reminding()).map(({ client, ...x }) => x), [{ day: "2026-06-05", waiting: true }]); await s.remindSent(A, "2026-06-05"); assert.equal((await s.reminding())[0].waiting, false);
    await s.addVersion(A, { piece: "p1", manifest: manifest(), files, at: AT }); assert.equal(await ask(), 1, "the one that is on still has them"); await on(A, 3, 2); assert.equal(await ask(), 0); await on(A, 4, 1); assert.equal(await ask(), 1); await on(A, 5, 1, { taken_out_at: AT }); assert.equal(await ask(), 0); await on(A, 6, null, { taken_out_at: null }); assert.equal(await ask(), 0);
    await s.commit(A, { piece: { id: "p1", rev: 7, set: { remind_to: { r: ["owner", "u2"] } } } }); assert.deepEqual((await s.piece(A, "p1")).remind_to, { r: ["owner", "u2"] }); assert.deepEqual((await s.pieces(A))[0].remind_to, { r: ["owner", "u2"] });
  },
  async "text no database holds is kept without the part it can't"(s) {
    await s.commit(A, add(entry("k1", "J\u0000-1", { note: "half \ud83d and \u0000 none, whole 😀, and \\u0000 typed" }))); const [e] = await s.entries(A, ["job"]); assert.deepEqual([e.name, e.row.note], ["J-1", "half \ufffd and  none, whole 😀, and \\u0000 typed"]);
    await s.failed(A, { piece: "p1", n: 1, at: AT, what: "error", said: "\u0000x", by: null }); assert.equal((await s.failures(A))[0].said, "x");
  },
  async "another server on the same store sees it at once, and two that save the same thing are told apart"(s) {
    const two = s.open(); await s.commit(A, add(entry("k1", "J-1"))); assert.deepEqual(await two.entries(A, ["job"]), await s.entries(A, ["job"])); assert.equal(await two.stamp(A), await s.stamp(A)); const [e] = await two.entries(A, ["job"]);
    const both = await Promise.allSettled([s.commit(A, change(e, { row: { price: 1 } })), two.commit(A, change(e, { row: { price: 2 } }))]); assert.deepEqual(both.map((r) => r.status).sort(), ["fulfilled", "rejected"]); is(Changed, "job/k1")(both.find((r) => r.status === "rejected").reason); assert.equal((await s.saves(A, "p1")).length, 2);
  },
  async "one business never reaches another by any id it gives, and goes whole"(s) {
    const fill = async (id, w) => { await s.addVersion(id, { manifest: manifest(w), files, at: AT }); await s.commit(id, { ...add(entry("k1", w)), numbers: [{ at: "job/number", was: null, next: 5 }] }); await s.commit(id, { tried: "p1", puts: [entry("t1", `${w} tried`)] }); await s.ask(id, "p1", 1, AT); await s.hold(id, "p1", files); await s.putSheet(id, { name: w, sheets: [], at: AT, by: w }); await s.failed(id, { piece: "p1", n: 1, at: AT, what: "error", said: w, by: null }); await s.seen(id, AT); };
    const none = await whole(s, B); await fill(A, "Ours"); assert.equal(await whole(s, B), none, "nothing of it is seen from the other");
    assert.deepEqual([await s.piece(B, "p1"), await s.version(B, "p1", 1), await s.save(B, "s1"), await s.held(B, "h1"), await s.run(B, "p1", 1), await s.sheets(B), await s.screen(B), await s.history(B, "job", "k1", { tried: true }), await s.failures(B, "p1"), await s.numbers(B), await s.tried(B)], [null, null, null, null, null, [], null, [], [], {}, []]);
    const ours = await whole(s, A);
    await assert.rejects(s.commit(B, { piece: { id: "p1", rev: 1, set: { on: 1 } } }), is(Changed)); await assert.rejects(s.commit(B, change({ ...entry("k1", "Ours"), rev: 1 }, { gone: true })), is(Changed)); await assert.rejects(s.addVersion(B, { piece: "p1", manifest: manifest(), files, at: AT }), is(Changed));
    await s.dropSheet(B, "f1"); await s.report(B, "p1", 1, 1, { theirs: 1 }); await s.commit(B, { tried: "p1", clear: ["job/t1"] }); await s.wipe(B); assert.equal(await whole(s, A), ours); assert.equal((await s.run(A, "p1", 1)).answered, 0); assert.equal((await s.sheets(A)).length, 1);
    await fill(B, "Theirs"); const theirs = await whole(s, B); await s.wipe(A); assert.equal(await whole(s, A), none); assert.equal(await s.run(A, "p1", 1), null); assert.equal(await s.held(A, "h1"), null); assert.equal(await whole(s, B), theirs);
  },
  async "2,500 things and 2,500 saves come back whole, in order"(s) {
    const all = Array.from({ length: 2500 }, (_, i) => entry(`k${i}`, `J-${i}`)); await s.commit(A, add(...all)); assert.deepEqual((await s.entries(A, ["job"])).map((e) => e.key), all.map((e) => e.key)); assert.equal((await s.save(A, "s1")).changes.length, 2500); assert.equal((await s.save(A, "s1")).changes[2400].key, "k2400");
    await s.commit(A, { tried: "p1", puts: all.map((e) => ({ ...e, row: { price: 1 } })) }); assert.equal((await s.tried(A)).length, 2500); assert.equal((await s.all(A)).entries.length, 2500);
    for (let i = 0; i < 1100; i += 1) await s.commit(A, { save: { piece: "p1", version: 1, person: null, by: null, at: AT, changes: [] } }); assert.equal((await s.saves(A, "p1", 5000)).length, 1101); assert.equal((await s.saves(A, "p1", 1050)).length, 1050); assert.equal((await s.all(A)).saves.length, 1101);
  },
};
for (const [where, make] of Object.entries(makers)) for (const [name, run] of Object.entries(CASES)) test(`${where}: ${name}`, { skip: make ? false : noPostgres() }, () => run(make()));
// what a wait between two calls can't show: the second save is already in the database while the first one is still writing
test("over the database: a save that comes in while a version is being turned on waits its turn, and is refused", { skip: noPostgres() }, async () => {
  const o = over(pg), s = o.newStore(), id = await o.idFor(s, A), one = await pg.connect(), two = await pg.connect();
  const commit = (c, change) => c.query("select public.built_commit($1, $2::json) as r", [id, JSON.stringify(change)]).then((r) => r.rows[0].r);
  try {
    await s.addVersion(A, { manifest: manifest(), files, at: AT }); await s.addVersion(A, { manifest: manifest("Other"), files, at: AT });
    for (const [n, change, saved] of [[1, { piece: { id: "p1", rev: 1, set: { on_version: 1 } } }, { under: { on: {} } }], [2, { puts: [{ kind: "job", key: "k9", name: "J-9", folded: "j 9", row: {}, gone: false }] }, { stamp: 3 }]]) {
      await one.query("begin"); assert.equal((await commit(one, change)).changed, undefined);
      let done = false; const late = commit(two, { ...saved, puts: [{ kind: "job", key: `k${n}`, name: `J-${n}`, folded: `j ${n}`, row: {}, gone: false }] }).then((r) => { done = true; return r; });
      await new Promise((r) => setTimeout(r, 150)); assert.equal(done, false, "it waits"); await one.query("commit"); assert.deepEqual(await late, { changed: n === 1 ? "versions" : "stamp" });
    }
    assert.deepEqual((await s.entries(A, ["job"])).map((e) => e.key), ["k9"]);
  } finally { await one.end(); await two.end(); }
});
