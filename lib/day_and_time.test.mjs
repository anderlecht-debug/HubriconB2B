// "4/9/26 7:40 PM" under "OK to open": the day is the value, and its time stands beside it wherever the day is said (lib/day_time.js). The shop and every line are invented.
import assert from "node:assert/strict";
import { test } from "node:test";
import { keptShop, tabsOf, wordsOf } from "../scripts/trial/kept_shop.mjs";
import { xlsxOf } from "../scripts/fixtures/xlsx.mjs";
import { listen } from "../scripts/trial/serve.mjs";
import { assistant } from "../scripts/trial/connector.mjs";
import { worldOf } from "./built/bridge.js";
import { fitText, lookAt, placesOf, shapeText } from "./built/sheet.js";
import { fillDocument } from "./document.js";
import { fileOf, kindOut } from "./get_out.js";
import { readFile } from "./formats.js";
import { ontologyOf } from "./ontology.js";
import { sheetOf } from "./paperwork.js";
import { printed } from "./document_page.js";
import { stampOf, timeSaid } from "./day_time.js";

const WHO = ["Ada", "Bo", "Cy"], GLAZE = ["Celadon", "Tenmoku", "Shino"], us = (iso) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}/${iso.slice(2, 4)}`;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], long = (iso) => `${MON[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;
/** Twelve firings. opens(i, its day) is what the box under "OK to open" says. */
const log = (day, opens, n = 12) => `Firing,Fired,Glaze,Fired by,OK to open\n${Array.from({ length: n }, (_, i) => `F-${201 + i},${us(day(i - 20))},${GLAZE[i % 3]},${WHO[i % 3]},${opens(i, day(i - 19))}`).join("\n")}`;
const usual = (i, d) => (i === 4 ? "when cool" : i === 5 ? "" : i === 6 ? `${us(d)} 12:00 AM` : `${us(d)} ${i === 2 ? "7:40 PM" : "9:05 AM"}`);
const rowsOf = async (s, kind) => (await s.setup()).entered[kind], lineOf = async (s, kind, n) => (await rowsOf(s, kind)).find((r) => r.firing === n);
const mapNow = async (s) => ontologyOf(await s.app.store.inputs(s.app.id), s.today);

test("the time a box says beside its day", () => {
  const at = (raw) => stampOf("2026-04-09", raw);
  for (const raw of ["4/9/26 7:40 PM", "2026-04-09 19:40", "2026-04-09T19:40:00", "Apr 9, 2026 7:40pm", "4/9/2026 19:40:13", "4/9/26 7:40 p.m."]) assert.equal(at(raw), "2026-04-09 19:40", raw);
  for (const raw of ["4/9/26", "2026-04-09", "2026-04-09 00:00", "4/9/26 12:00 AM", "4/9/2026 0:00", "2026-04-09T00:00:00Z", "4/9/26 25:10"]) assert.equal(at(raw), null, raw);
  // words after the time go with it
  assert.equal(timeSaid(at("4/9/26 7:40 PM back door only")), "7:40 PM back door only"); assert.equal(timeSaid(at("2026-04-09T12:05:00Z")), "12:05 PM UTC"); assert.equal(timeSaid("2026-04-09"), "");
});

test("the time is said wherever the day is: list, line, printed sheet, download, files, and to their AI", async () => {
  const s = await keptShop((day) => ({ "Firings.csv": log(day, usual) })), kind = await s.kindOf("Firings.csv"), open = s.day(-17), says = `${long(open)}, 7:40 PM`;
  // the day is a day still
  assert.equal((await s.setup()).kinds[kind].properties.ok_to_open.type, "date"); assert.equal((await lineOf(s, kind, "F-203")).ok_to_open, open);
  const list = wordsOf(await s.screen(`thing=${kind}`)), line = async (n) => wordsOf(await s.screen(`thing=${kind}&key=${n}`));
  assert.ok(list.includes(says), list.slice(0, 1500)); assert.ok((await line("F-203")).includes(`Ok to open ${says}`), await line("F-203"));
  // midnight is a plain day, and a day alone says no time
  assert.match(await line("F-207"), new RegExp(`Ok to open ${long(s.day(-13))} `)); assert.doesNotMatch(await line("F-207"), /12:00|00:00/); assert.match(await line("F-205"), /Ok to open “when cool”/);
  const ont = await mapNow(s), paper = fillDocument(sheetOf(kind, ont), ont, { key: "F-203", business: "Kiln" }), fact = (d, l) => { const f = d.blocks.flatMap((b) => b.facts ?? []).find((x) => x.label === l); return f && printed(f.value, f); };
  assert.match(fact(paper, "Ok to open"), /^[A-Z][a-z]+ \d+, \d{4}, 7:40 PM$/); assert.match(fact(paper, "Fired"), /^[A-Z][a-z]+ \d+, \d{4}$/);
  assert.equal(fact(fillDocument(sheetOf(kind, ont), ont, { key: "F-205", business: "Kiln" }), "Ok to open"), "when cool");
  // the file they download has the day and the time in one cell, and comes back in as it went out
  const out = fileOf(kindOut(ont, kind)), back = (await readFile(out.bytes, { apart: true, clocks: "gaps" })).sheets[0].text; assert.match(back, new RegExp(`F-203.*${open} 19:40`)); assert.match(back, /F-205.*when cool/); assert.match(back, new RegExp(`F-207.*${s.day(-13)}(?! \\d)`));
  const file = wordsOf(await s.screen("files=1")); assert.ok(file.includes(says), file.slice(0, 1500));
  // counted, sorted and picked as a day
  assert.equal(ont.things(kind).filter((x) => x.ok_to_open === open).length, 1);
  // their AI reads a shop once its invoices are in
  await s.drop({ "Invoices.csv": `Invoice,Date,Customer,Item,Qty,Price,Amount\n${Array.from({ length: 12 }, (_, i) => `${5001 + i},${us(s.day(i - 20))},${["Alder Cafe", "Birch Inn"][i % 2]},Mug,${i + 2},12.00,${(i + 2) * 12}.00`).join("\n")}` });
  const { server, url } = await listen(s.app, 0), ai = assistant(await s.app.connect(url.replace(/\/$/, "")));
  try {
    await ai.start(); const read = await ai.use("objects", { kind, where: [{ property: "ok_to_open", op: "=", value: open }] }); assert.match(read.says, new RegExp(`${open} 19:40`)); assert.match(read.says, /F-203/);
    const guide = (await ai.use("build_guide", {})).says; assert.match(guide, /"OK to open" holds a day and a time/); assert.doesNotMatch(guide, /"Fired" holds a day and a time/);
  } finally { server.close(); }
});

test("a workbook's own dates keep the time they show, and a column of plain days is as it was", async () => {
  const book = async (day) => (await readFile(xlsxOf({ Log: [["Firing", "Fired", "Glaze", "OK to open"], ...Array.from({ length: 10 }, (_, i) => [`F-${301 + i}`, { day: day(i - 20) }, GLAZE[i % 3], { day: day(i - 19), at: i === 3 ? "00:00" : "19:40" }])] }), { apart: true, clocks: "gaps" })).sheets[0].text;
  const s = await keptShop({ "Start.csv": "Shelf,Holds,Where\nA,20,Back\nB,30,Front\nC,25,Back\nD,10,Front" }); await s.drop({ "Firings.xlsx": await book(s.day) });
  const kind = await s.kindOf("Firings.xlsx"), rows = await rowsOf(s, kind), at = (n) => rows.find((r) => r.firing === n);
  assert.equal(at("F-301").ok_to_open, s.day(-19)); assert.match(wordsOf(await s.screen(`thing=${kind}&key=F-301`)), new RegExp(`Ok to open ${long(s.day(-19))}, 7:40 PM`)); assert.equal(at("F-304")._wrote, undefined);
  // no time anywhere: nothing beside any box
  await s.drop({ "Glaze tests.csv": `Test,Mixed,Glaze,Checked\n${Array.from({ length: 8 }, (_, i) => `T-${i + 1},${us(s.day(i - 30))},${GLAZE[i % 3]},${s.day(i - 20)} 00:00`).join("\n")}` });
  assert.ok((await rowsOf(s, await s.kindOf("Glaze tests.csv"))).every((r) => r._wrote === undefined && /^\d{4}-\d\d-\d\d$/.test(r.checked)));
});

test("a newer sheet with another time the same day is a change, told, and taken back out it says what it said", async () => {
  const s = await keptShop((day) => ({ "Firings.csv": log(day, usual) })), kind = await s.kindOf("Firings.csv"), open = s.day(-17), line = async (n = "F-203") => wordsOf(await s.screen(`thing=${kind}&key=${n}`)), before = await rowsOf(s, kind);
  // the same sheet again changes nothing
  await s.drop({ "Firings.csv": log(s.day, usual) }); assert.deepEqual((await rowsOf(s, kind)).map((r) => r._wrote), before.map((r) => r._wrote)); assert.equal((await s.setup()).line_changes?.length ?? 0, 0);
  const at = (t, i = 2) => ({ "Firings.csv": log(s.day, (j, d) => (j === i ? `${us(d)}${t}` : usual(j, d))) });
  await s.drop(at(" 9:15 PM")); assert.match(await line(), new RegExp(`Ok to open ${long(open)}, 9:15 PM`)); assert.match(await line(), new RegExp(`changed ok to open from “${long(open)}, 7:40 PM” to “${long(open)}, 9:15 PM”`, "i"));
  assert.equal((await lineOf(s, kind, "F-203")).ok_to_open, open); assert.deepEqual((await s.setup()).own_sheets[kind].changed.map((c) => c.key), ["f-203"]);
  await s.good({ drop: { do: "out" } }); assert.match(await line(), new RegExp(`Ok to open ${long(open)}, 7:40 PM`));
  // the time alone taken off it
  await s.drop(at("")); assert.doesNotMatch((await line()).split("What was changed")[0], /7:40/);
  // what can't be read leaves the day and its time as they were
  await s.drop(at(" 9:15 PM", 0)); await s.drop({ "Firings.csv": log(s.day, (j, d) => (j === 0 ? "ask Ada" : usual(j, d))) }); assert.match(await line("F-201"), new RegExp(`Ok to open ${long(s.day(-19))}, 9:15 PM`));
});

test("a day and time a file moved can be put back, both of them", async () => {
  const s = await keptShop((day) => ({ "Firings.csv": log(day, usual) })), kind = await s.kindOf("Firings.csv"), open = s.day(-17), to = s.day(-10);
  await s.drop({ "Firings.csv": log(s.day, (i, d) => (i === 2 ? `${us(to)} 6:00 AM` : usual(i, d))) }); assert.deepEqual([(await lineOf(s, kind, "F-203")).ok_to_open, (await lineOf(s, kind, "F-203"))._wrote.ok_to_open], [to, `${to} 06:00`]);
  const [c] = (await s.setup()).line_changes; await s.good({ act: { name: "change_back", kind, key: "f-203", args: { "-at": c.at } } }); const r = await lineOf(s, kind, "F-203"); assert.deepEqual([r.ok_to_open, r._wrote.ok_to_open], [open, `${open} 19:40`]);
});

test("a day somebody typed since never carries the time of the one before it", async () => {
  const s = await keptShop((day) => ({ "Firings.csv": log(day, usual) })), kind = await s.kindOf("Firings.csv"), to = s.day(3);
  const change = async (v) => { const html = await s.screen(`thing=${kind}&key=F-203`), seen = /name="-seen" value="([^"]*)"/.exec(html)[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&"); await s.good({ act: { name: "change", kind, key: "f-203", args: { "-seen": seen, ok_to_open: v } } }); };
  await change(to); const on = wordsOf(await s.screen(`thing=${kind}&key=F-203`)).split("What was changed")[0]; assert.ok(on.includes(`Ok to open ${long(to)}`), on); assert.doesNotMatch(on, /7:40/);
  await change(""); assert.doesNotMatch(wordsOf(await s.screen(`thing=${kind}&key=F-203`)).split("What was changed")[0], /7:40|19:40/);
});

const PIECE = (type) => ({ name: "Kilns", adds: [{ id: "burn", name: "Firing", plural: "Firings", means: "one firing of the kiln", key: "firing", sheet: { firing: "Firing", fired: "Fired", opens: "OK to open" }, properties: { firing: { type: "text", means: "its number" }, fired: { type: "date", means: "the day it was fired" }, opens: { type, means: "when it is safe to open" } } }] });
const madeWith = async (type) => { const s = await keptShop((day) => ({ "Firings.csv": log(day, usual) })), piece = await s.build(PIECE(type)); return { s, piece, kind: await s.kindOf("Firings.csv"), its: async (n) => (await s.rows("burn")).find((e) => e.name === n) }; };
test("software written for the list holds the time, where a property of it is a time", async () => {
  const { s, its } = await madeWith("time"), open = s.day(-17);
  assert.match((await its("F-203")).row.opens, new RegExp(`^${open}T19:40`)); assert.equal((await its("F-205")).wrote.opens, "when cool");
});
test("and where it is a day, the time stands beside it, and a newer sheet with another time changes that line alone", async () => {
  const { s, piece, kind, its } = await madeWith("date"), open = s.day(-17), d = await its("F-203");
  assert.equal(d.row.opens, open); assert.deepEqual(d.wrote, { opens: `${long(open)} 7:40 PM` }); assert.equal((await its("F-207")).wrote, undefined);
  const newer = log(s.day, (j, x) => (j === 2 ? `${us(x)} 9:15 PM` : j === 3 ? us(x) : usual(j, x))), own = { piece, n: 1, kind: "burn" };
  // the file itself, and the list on the map it came in on: the same two lines either way
  const off = (await s.made({ do: "sheet", ...own, name: "Firings.csv", sheets: tabsOf(newer) })).look, told = (l) => l.change.map((c) => [c.title, c.values.map((v) => v.time)]), want = [["F-203", [[`${long(open)} 7:40 PM`, `${long(open)} 9:15 PM`]]], ["F-204", [[`${long(s.day(-16))} 9:05 AM`, long(s.day(-16))]]]];
  assert.deepEqual(told(off), want); assert.equal(off.same, 10);
  await s.drop({ "Firings.csv": newer }); const ask = { ...own, list: kind }, { look } = await s.made({ do: "sheet", ...ask }); assert.deepEqual(told(look), want);
  await s.made({ do: "sheet_keep", ...ask, seal: look.seal }); assert.deepEqual([(await its("F-203")).row.opens, (await its("F-203")).wrote.opens, (await its("F-204")).wrote.opens], [open, `${long(open)} 9:15 PM`, long(s.day(-16))]);
  assert.deepEqual((await s.made({ do: "sheet", ...ask })).look.change, []);
});
test("software that only reads the list has what its boxes said beside the days", async () => {
  const s = await keptShop((day) => ({ "Firings.csv": log(day, usual) })), kind = await s.kindOf("Firings.csv"), map = await mapNow(s), seat = { role: "owner", full: true, costs: true, prices: true };
  const manifest = { name: "Board", adds: [], reads: { [kind]: ["ok_to_open", "fired"] }, changes: [], open_to: [] }, rows = worldOf({ map, seat, manifest, day: s.today }).read({ kind, fields: ["ok_to_open"] }).rows, of = (n) => rows.find((r) => r.title === n);
  assert.deepEqual([of("F-203").ok_to_open, of("F-203").as_written], [s.day(-17), { ok_to_open: `${long(s.day(-17))} 7:40 PM` }]); assert.deepEqual(of("F-205").as_written, { ok_to_open: "when cool" }); assert.equal(of("F-207").as_written, undefined);
});
test("their AI is told of a sheet put in software which days have a time, and never to move the year of one", async () => {
  const { s } = await madeWith("date"), map = await mapNow(s), head = "Firing,Fired,OK to open\n", line = (i, v) => `F-${i},6/${i}/2026,${v}`;
  const told = shapeText([{ id: "s1", name: "Few.csv", at: "2026-06-01", sheets: tabsOf(head + Array.from({ length: 10 }, (_, i) => line(i + 1, i < 3 ? `6/${i + 2}/2026 7:40 PM` : `6/${i + 2}/2026`)).join("\n")) }], map); assert.match(told, /"OK to open": a day, with a time on 3 lines/); assert.match(told, /"Fired": a day, different/);
  const look = lookAt({ places: placesOf(tabsOf(head + [line(1, "6/2/2026 7:40 PM"), line(2, "6/3"), line(3, "6/20/2026"), line(4, "6/21/2026")].join("\n"))), map, seat: { role: "owner", full: true, costs: true, prices: true }, manifest: { ...PIECE("date"), changes: [{ kind: "burn", may: ["add"], roles: [] }], reads: {}, open_to: [] }, entries: [], saves: [] });
  assert.match(fitText(look, "Few.csv", "firing"), /touch only those whose as_written\.opens says no year/);
});

test("an answer to a question says a day with its time", async () => {
  const s = await keptShop((day) => ({ "Firings.csv": log(day, usual) })), said = wordsOf(await s.screen(`q=${encodeURIComponent("firings with an ok to open")}`)), at = (i) => long(s.day(i - 19));
  assert.ok(said.includes(`F-203 ${at(2)}, 7:40 PM`), said); assert.match(said, new RegExp(`F-207 ${at(6)} (?!\\d)`));   // midnight is a plain day
});
