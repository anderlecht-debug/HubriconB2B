// The call log's pure parts: reading any call list, who to dial next, and the evening funnel.
// Every list and call here is MADE UP (555-01xx numbers are reserved for fiction).
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { CARD_TOOLS, DROP_MIN_OWNERS, MAX_TRIES, REASONS, RETRY_GAP_MS, STAGES, archive, entry, fromCsv, funnel, localDay, merge, namedOn, openerFor, parseAmount, parseCsv, phoneKey, phoneShown, queue, readList, telHref, toCsv } from "./call_log.js";

test("after-grade: clearing old calls never changes who comes next, and keeps every recent call", () => {
  const old = (h) => at("2026-10-01", h);
  const no = { key: "2145550141", name: "MADE-UP said no" }, rang = { key: "2145550142", name: "MADE-UP rang out" }, cb = { key: "2145550143", name: "MADE-UP callback" }, card = { key: "2145550144", name: "MADE-UP card" };
  const log = [
    entry(no, "no_answer", old(9)), entry(no, "no_answer", old(10)), entry(no, "reached", old(13), { reason: "Too busy" }),
    entry(rang, "no_answer", old(9)), entry(rang, "no_answer", old(12)),
    entry(cb, "no_answer", old(9)), entry(cb, "heard", old(11), { callback: at("2026-12-02", 9).toISOString() }),
    entry(card, "no_answer", old(9)), entry(card, "card", old(14)),
    entry(rang, "no_answer", at("2026-11-29", 9)),
  ];
  const now = at("2026-12-01", 8);
  const { keep, dropped, cleared } = archive(log, null, now, 30);
  assert.equal(dropped, 6, "every old ring goes, the old owner calls stay");
  const leads = [no, rang, cb, card];
  for (const t of [now, at("2026-12-02", 10), at("2026-12-09", 10)]) {
    assert.deepEqual(queue(leads, keep, t, cleared).map((l) => l.key), queue(leads, log, t).map((l) => l.key), t.toISOString());
  }
  assert.ok(keep.some((e) => e.day === "2026-11-29"), "a recent call stays");
});

test("after-grade: the pivot says how many of its owners were asked what they are owed, and opener rates say when they are too few", () => {
  const log = [
    entry({ key: "2145550151", name: "a" }, "reached", at("2026-12-01")),
    entry({ key: "2145550152", name: "b" }, "heard", at("2026-12-01"), { opener: "B" }),
    entry({ key: "2145550153", name: "c" }, "heard", at("2026-12-01"), { opener: "A", amount: 2500 }),
  ];
  const f = funnel(log);
  assert.equal(f.pivot.asked_a, 1);
  assert.equal(f.openers[0].enough, false);
});

const LIST = [
  "Business Name,Owner,Phone,City,Licenses",
  "MADE-UP Cool Air LLC,Made-up Owner 1,(214) 555-0101,Mesquite,1",
  "\"MADE-UP Frost, Heat & Air\",Made-up Owner 2,214.555.0102,Garland,2",
  "MADE-UP No Number Co,Made-up Owner 3,,Plano,1",
  "MADE-UP Cool Air LLC again,Made-up Owner 1,+1 214 555 0101,Mesquite,1",
  "MADE-UP Breeze HVAC,Made-up Owner 4,2145550104,Frisco,1",
].join("\r\n");
const at = (iso, h = 10, m = 0) => new Date(`${iso}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`);
const H = 3600 * 1000;

test("a call list reads whatever its columns are called, keeps the rest in view, and skips what cannot be dialled", () => {
  const r = readList(LIST);
  assert.equal(r.phoneCol, "Phone");
  assert.equal(r.nameCol, "Business Name");
  assert.deepEqual(r.leads.map((l) => l.key), ["2145550101", "2145550102", "2145550104"]);
  assert.equal(r.leads[1].name, "MADE-UP Frost, Heat & Air");
  assert.deepEqual(r.leads[0].extra, { Owner: "Made-up Owner 1", City: "Mesquite", Licenses: "1" });
  assert.equal(r.skipped, 1, "the row with no number is counted, not dialled");
  const bare = readList("Shop;Where;Digits\nMADE-UP A;Dallas;972-555-0110\nMADE-UP B;Irving;972-555-0111\n");
  assert.equal(bare.phoneCol, "Digits");
  assert.equal(bare.nameCol, "Shop");
  assert.throws(() => readList("Shop,City\nMADE-UP A,Dallas\n"), /No phone column found\. The columns: Shop, City/);
  assert.throws(() => readList("Phone\n"), /header row and at least one lead/);
});

test("red team: 'Cancelled' is not a phone column, a stray inch mark is text, and a list with no number is refused", () => {
  // whole words only: "License Cancelled" holds "cel", and must not be taken for the phone
  const tdlr = readList("Licensee,License Cancelled,Business Telephone\nMADE-UP A,N,214-555-0120\nMADE-UP B,N,214-555-0121\n");
  assert.equal(tdlr.phoneCol, "Business Telephone");
  assert.equal(tdlr.leads.length, 2);
  // a quote opens a quoted field only at its start
  const inch = readList("Name,Notes,Phone\nMADE-UP A,Bob 24\" duct,214-555-0130\nMADE-UP B,x,214-555-0131\nMADE-UP C,\"y, z\",214-555-0132\n");
  assert.deepEqual(inch.leads.map((l) => l.name), ["MADE-UP A", "MADE-UP B", "MADE-UP C"]);
  assert.equal(inch.leads[2].extra.Notes, "y, z");
  assert.throws(() => readList("Name,Phone\nMADE-UP A,\nMADE-UP B,n/a\n"), /No row of the list has a 10-digit number in "Phone"/);
  // Excel's sep= line
  assert.equal(readList("sep=;\nName;Phone\nMADE-UP A;214-555-0140\n").leads.length, 1);
});

test("red team, round 2: a TDLR-shaped list is named by its business name, never its county; a fax is never dialled", () => {
  const tdlr = readList([
    "LICENSE TYPE,LICENSE NUMBER,BUSINESS COUNTY,BUSINESS NAME,BUSINESS ADDRESS,BUSINESS CITY,BUSINESS TELEPHONE,CONTACT EMAIL",
    "A/C Contractor,TACLA00001,DALLAS,MADE-UP Cool Air LLC,1 Main,Mesquite,214-555-0180,x@example.com",
    "A/C Contractor,TACLA00002,COLLIN,MADE-UP Breeze HVAC,2 Elm,Plano,214-555-0181,y@example.com",
  ].join("\n"));
  assert.equal(tdlr.nameCol, "BUSINESS NAME");
  assert.equal(tdlr.phoneCol, "BUSINESS TELEPHONE");
  assert.deepEqual(tdlr.leads.map((l) => l.name), ["MADE-UP Cool Air LLC", "MADE-UP Breeze HVAC"]);
  // with no whole "name" header, a header that names a county, a type or an email is passed over
  assert.equal(readList("Business County,Business Type,Contact Email,Company Legal,Phone\nDALLAS,HVAC,x@example.com,MADE-UP Co,214-555-0182\n").nameCol, "Company Legal");
  const fax = readList("Name,Fax Number,Phone\nMADE-UP A,214-555-0190,214-555-0191\nMADE-UP B,214-555-0192,\nMADE-UP C,214-555-0193,214-555-0194\n");
  assert.equal(fax.phoneCol, "Phone");
  assert.deepEqual(fax.leads.map((l) => l.key), ["2145550191", "2145550194"], "a row with only a fax is not dialled");
});

test("red team, round 2: an extension stuck to the number is still left off", () => {
  assert.equal(phoneKey("214-555-0101x12"), "2145550101");
  assert.equal(phoneKey("(214) 555-0101x 3"), "2145550101");
});

test("red team, round 2: an owner who named an amount and then said no counts as having heard the opener, in the opener test and the pivot alike", () => {
  const lead = { key: "2145550165", name: "MADE-UP" };
  const f = funnel([entry(lead, "reached", at("2026-12-01"), { opener: "A", amount: 3000 })]);
  assert.equal(f.pivot.named_over_2000, 1);
  assert.deepEqual(f.openers[0], { opener: "A", heard: 1, named: 1, rate: 100, bar: 33.3, enough: false });
  assert.deepEqual(f.named, { n: 1, of: 1, rate: 100 });
});

test("red team, round 2: an export saved by Excel (TRUE, 12/1/2026) comes back with 'named' and its day", () => {
  const lead = { key: "2145550166", name: "MADE-UP" };
  const e = entry(lead, "heard", at("2026-12-01", 16), { opener: "A", named: true, amount: 900 });
  const csv = toCsv([e]).replace(",true,", ",TRUE,").replace(`,${e.day},`, ",12/1/2026,");
  const [back] = fromCsv(csv);
  assert.equal(back.named, true);
  assert.equal(back.day, "2026-12-01");
  assert.equal(funnel([back], { from: "2026-12-01" }).named.n, 1);
});

test("red team, round 2: a callback never answered goes cold after six rings", () => {
  const lead = { key: "2145550167", name: "MADE-UP" };
  const log = [entry(lead, "heard", at("2026-12-01", 9), { callback: at("2026-12-01", 10).toISOString() })];
  for (let i = 0; i < 6; i++) log.push(entry(lead, "no_answer", at("2026-12-01", 11 + 2 * i)));
  assert.ok(!queue([lead], log, at("2026-12-02", 9)).includes(lead));
  assert.ok(queue([lead], log.slice(0, 6), at("2026-12-02", 9)).includes(lead));
});

test("red team: a row with its first phone empty takes the next phone column's number", () => {
  const r = readList("Name,Phone,Mobile Phone\nMADE-UP A,214-555-0150,\nMADE-UP B,,214-555-0151\n");
  assert.deepEqual(r.leads.map((l) => l.key), ["2145550150", "2145550151"]);
});

test("a number is dialled as +1 and its 10 digits, and shown the American way", () => {
  assert.equal(phoneKey("1 (214) 555-0101 x12"), "2145550101");
  assert.equal(phoneKey("+1 214 555 0101 ext. 4"), "2145550101");
  assert.equal(phoneKey("214-555-0101 Ext: 12"), "2145550101");
  assert.equal(phoneKey("214-555-0101 #12"), "2145550101");
  assert.equal(phoneKey("214-555-0101 / 972-555-0102"), "2145550101", "the first of two numbers");
  assert.equal(phoneKey("2.14555E+09"), null, "a number Excel destroyed is never guessed");
  assert.equal(phoneKey("555-0101"), null);
  assert.equal(phoneKey("44 20 7946 0958 123"), null, "not a US number: not dialled");
  assert.equal(telHref("(214) 555-0101"), "tel:+12145550101");
  assert.equal(phoneShown("2145550101"), "(214) 555-0101");
});

test("red team: the opener is A on 2026-12-01 (MONEY.md: 'Tomorrow, open each call with opener A'), then B, C, A", () => {
  assert.deepEqual(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-11-30"].map(openerFor), ["A", "B", "C", "A", "C"]);
});

test("who to dial next: callbacks due first, then never dialled in list order, then retries after a rest; a finished lead never again", () => {
  const { leads } = readList(LIST);
  const [a, b, c] = leads;
  const now = at("2026-12-01", 15);
  assert.deepEqual(queue(leads, [], now).map((l) => l.key), [a.key, b.key, c.key]);
  const log = [
    entry(a, "no_answer", at("2026-12-01", 9)),
    entry(b, "heard", at("2026-12-01", 9), { callback: at("2026-12-01", 14).toISOString() }),
  ];
  assert.deepEqual(queue(leads, log, now).map((l) => l.key), [b.key, c.key, a.key]);
  // a callback not yet due waits
  assert.deepEqual(queue(leads, log, at("2026-12-01", 13)).map((l) => l.key), [c.key, a.key]);
  // a no-answer rests RETRY_GAP_MS before it is dialled again
  const just = [entry(a, "no_answer", new Date(now.getTime() - RETRY_GAP_MS + 60000))];
  assert.ok(!queue(leads, just, now).includes(a));
  // an owner who said no, a card and a bad number are done
  const done = [entry(a, "reached", now, { reason: "Too busy" }), entry(b, "card", now), entry(c, "bad_number", now)];
  assert.deepEqual(queue(leads, done, now), []);
  // MAX_TRIES rings and the lead rests
  const tries = Array.from({ length: MAX_TRIES }, (_, i) => entry(a, "no_answer", at("2026-12-01", 1 + i)));
  assert.ok(!queue(leads, tries, now).includes(a));
  // tomorrow's list in another order keeps the history: the key is the number, not the row
  assert.deepEqual(queue([...leads].reverse(), done, now), []);
});

test("red team: a callback is never lost to ring-outs: two rings, the owner names $5,000 and asks for 5pm, the callback rings out, and he is still on the list", () => {
  const { leads } = readList(LIST);
  const [a] = leads;
  const log = [
    entry(a, "no_answer", at("2026-12-01", 9)), entry(a, "no_answer", at("2026-12-01", 11)),
    entry(a, "heard", at("2026-12-01", 13), { named: true, amount: 5000, callback: at("2026-12-01", 17).toISOString() }),
    entry(a, "no_answer", at("2026-12-01", 17, 5)),
  ];
  // rested: due again; not rested: waits; never retired by the count of tries
  assert.ok(queue(leads, log, at("2026-12-01", 19, 30)).includes(a));
  assert.ok(!queue(leads, log, at("2026-12-01", 18)).includes(a));
  assert.ok(queue(leads, [...log, entry(a, "no_answer", at("2026-12-02", 9)), entry(a, "no_answer", at("2026-12-02", 12))], at("2026-12-02", 15)).includes(a));
  // the owner reached again with no callback closes it
  assert.ok(!queue(leads, [...log, entry(a, "reached", at("2026-12-01", 20))], at("2026-12-02", 9)).includes(a));
});

test("the funnel counts owners, not dials, and keeps 'named' apart from the stages after it", () => {
  const { leads } = readList(LIST);
  const [a, b, c] = leads;
  const t = at("2026-12-01", 10);
  const log = [
    entry(a, "no_answer", t), entry(a, "no_answer", t), entry(c, "gatekeeper", t),
    entry(a, "reached", t, { opener: "A", reason: "Too busy" }),
    entry(b, "heard", t, { opener: "A", reason: "No one owes me" }),
    entry(c, "heard", t, { opener: "A", named: true, amount: 3500, words: "Made up: about $3,500 from two property managers" }),
    entry(b, "card", t, { opener: "B", cardTool: "Square", words: "Made up: send it, I'll do it now" }),
  ];
  const f = funnel(log);
  assert.equal(f.dials, 7);
  assert.equal(f.reached_dials, 4);
  assert.equal(f.answer_rate, 57.1);
  // three owners (b reached twice is one owner, at the furthest he got: card)
  assert.deepEqual(f.steps.map((s) => [s.id, s.n]), [["reached", 3], ["heard", 2], ["opened", 1], ["card", 1]]);
  assert.deepEqual(f.steps.map((s) => s.rate), [null, 66.7, 50, 100]);
  assert.equal(f.drop, null, `no drop named under ${DROP_MIN_OWNERS} owners`);
  // b opened the link and saved a card but never named an amount: not counted as named
  assert.deepEqual(f.named, { n: 1, of: 2, rate: 50 });
  // each owner under the opener he first heard: b and c heard A; b's card call under B does not count again
  assert.deepEqual(f.openers.find((o) => o.opener === "A"), { opener: "A", heard: 2, named: 1, rate: 50, bar: 33.3, enough: false });
  assert.deepEqual(f.openers.find((o) => o.opener === "B"), { opener: "B", heard: 0, named: 0, rate: null, bar: 33.3, enough: false });
  assert.deepEqual(f.pivot, { reached: 3, of: 100, named_over_2000: 1, bar: 20, asked_a: 2, done: false, verdict: null });
  // reasons and card tools per owner, the latest each gave
  assert.deepEqual(f.reasons, [{ k: "Too busy", n: 1 }, { k: "No one owes me", n: 1 }]);
  assert.deepEqual(f.cards, [{ k: "Square", n: 1 }]);
  assert.deepEqual(f.byHour, [{ hour: 10, dials: 7, reached: 4, rate: 57.1 }]);
  assert.match(f.words[0].words, /\$3,500/);
  const empty = funnel([]);
  assert.equal(empty.drop, null);
  assert.ok(empty.steps.every((s) => s.n === 0));
});

test("red team: one owner reached twice is one owner in every count, and the opener rate cannot be lifted by a link opened", () => {
  const lead = { key: "2145550160", name: "MADE-UP Twice" };
  const log = [
    entry(lead, "heard", at("2026-12-01", 9), { opener: "A", amount: 3000 }),
    entry(lead, "heard", at("2026-12-02", 9), { opener: "B", amount: 3000 }),
  ];
  const f = funnel(log);
  assert.equal(f.steps[0].n, 1);
  assert.equal(f.pivot.named_over_2000, 1);
  assert.deepEqual(f.openers.map((o) => o.heard), [1, 0, 0]);
  const three = ["2145550161", "2145550162", "2145550163"].map((key) => ({ key, name: key }));
  const g = funnel([entry(three[0], "heard", at("2026-12-01"), { opener: "A" }), entry(three[1], "heard", at("2026-12-01"), { opener: "A" }), entry(three[2], "opened", at("2026-12-01"), { opener: "A" })]);
  assert.equal(g.openers[0].rate, 0, "opened without naming is not named");
});

test("red team: the pivot counts the first 100 owners and then gives its verdict; it is shown on all calls, never on one day", () => {
  const log = Array.from({ length: 130 }, (_, i) => entry({ key: `${["214", "972", "469"][i % 3]}5550${100 + Math.floor(i / 3)}`, name: `MADE-UP ${i}` }, "heard",
    new Date(at("2026-12-01").getTime() + i * 60000), { opener: "A", amount: i < 25 ? 2500 : 0 }));
  const f = funnel(log);
  assert.deepEqual(f.pivot, { reached: 100, of: 100, named_over_2000: 25, bar: 20, asked_a: 100, done: true, verdict: "keep the list" });
  assert.equal(funnel(log.map((e, i) => ({ ...e, amount: i < 5 ? 2500 : 0 }))).pivot.verdict, "move the list");
  assert.equal(funnel(log, { from: "2026-12-01" }).pivot, null);
  // the biggest drop is named once enough owners are in, among owner steps only
  assert.ok(f.drop && ["heard", "opened", "card"].includes(f.drop.id));
});

test("red team: 'today' is the local day, so a dial at 7pm in Dallas is today's", () => {
  const e = entry({ key: "2145550170", name: "MADE-UP" }, "no_answer", at("2026-12-01", 19, 30));
  assert.equal(e.day, "2026-12-01");
  assert.equal(e.day, localDay(at("2026-12-01", 19, 30)));
  assert.equal(funnel([e], { from: "2026-12-01" }).dials, 1);
  assert.equal(funnel([e], { from: "2026-12-02" }).dials, 0);
});

test("amounts read as typed: 3,500, $3.5k, 2 grand; anything else is not an amount", () => {
  assert.equal(parseAmount("3,500"), 3500);
  assert.equal(parseAmount("$3.5k"), 3500);
  assert.equal(parseAmount("2 grand"), 2000);
  assert.equal(parseAmount("about three"), undefined);
  assert.equal(parseAmount("0"), undefined);
  assert.ok(namedOn({ amount: 900 }) && namedOn({ named: true }) && !namedOn({ amount: 0 }));
});

test("the log goes out as CSV a spreadsheet cannot run, comes back in, and two logs merge with each call once", () => {
  const { leads } = readList(LIST);
  const e1 = entry(leads[1], "heard", new Date("2026-12-01T16:00:00Z"), { opener: "A", named: true, amount: 900, words: '=HYPERLINK("x") "about $900", give or take' });
  const e2 = entry(leads[0], "no_answer", new Date("2026-12-01T15:00:00Z"));
  const out = toCsv([e1], leads);
  const [head, row] = out.trim().split("\n");
  assert.equal(head, "id,at,day,hour,key,name,phone,stage,opener,named,amount,reason,callback,cardTool,words,cell,kind,step,result,who,client,state");
  assert.match(row, /,"'=HYPERLINK\(""x""\) ""about \$900"", give or take",,,,,,,$/, "a formula is made text");
  assert.match(row, /"MADE-UP Frost, Heat & Air",214\.555\.0102,heard,A,true,900,/);
  const back = fromCsv(out);
  assert.equal(back.length, 1);
  assert.deepEqual([back[0].id, back[0].stage, back[0].named, back[0].amount, back[0].words], [e1.id, "heard", true, 900, e1.words]);
  const merged = merge([e1], [...back, e2]);
  assert.deepEqual(merged.map((e) => e.id), [e2.id, e1.id], "each call once, in time order");
  assert.throws(() => fromCsv("a,b\n1,2\n"), /Not a call log export/);
});

test("every stage, reason and card tool has a label, and an unknown stage is refused", () => {
  assert.deepEqual(STAGES.map((s) => s.id), ["no_answer", "gatekeeper", "bad_number", "reached", "heard", "opened", "card"]);
  assert.ok(REASONS.length >= 4 && CARD_TOOLS.includes("Square"));
  assert.throws(() => entry({ key: "2145550101", name: "x" }, "maybe"), /Not a stage/);
  assert.equal(parseCsv('a,"b ""c"""\n').at(0)[1], 'b "c"');
  assert.ok(H > 0);
});
