// Paper copied out by the AI (lib/paper_read.js), with a fake model behind it: no network and nothing spent. What these
// hold: what is sent, a second blind read only when the first does not add up, the month's limit, and the scored
// test's own marking. Every paper is invented (scripts/trial/papers.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { AI } from "./ai_budget.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { copySet, readFor, requestFor, setsOf, sniff, worstRead } from "./paper_read.js";
import { openEmail } from "./paper_email.js";
import { CTX, PAPERS, paperFile, pdfOf } from "../scripts/trial/papers.mjs";
import { best, cases, grade, READER } from "../scripts/trial/ai/reader.mjs";

const USAGE = { input_tokens: 3000, output_tokens: 900 };
const say = (documents) => ({ model: AI.reader.model, stop_reason: "end_turn", usage: USAGE, content: [{ type: "text", text: JSON.stringify({ documents }) }] });
function fake(replies, { tokens = 3000 } = {}) {
  const asked = [], counted = [];
  return { asked, counted, messages: { create: async (req, opt) => { asked.push({ req: structuredClone(req), opt }); const r = replies.shift(); if (r instanceof Error) throw r; return r; }, countTokens: async (req) => { counted.push(req); return { input_tokens: tokens }; } } };
}
const paper = (id) => PAPERS.find((p) => p.id === id);
const setFor = (id) => setsOf([paperFile(paper(id))]).sets[0];
const bent = (id, f) => { const c = structuredClone(paper(id).copy); f(c[0]); return c; };
const CLIENT = "11111111-1111-4111-8111-111111111111", NOW = new Date("2026-12-21T18:00:00Z");

test("a file is known by its own first bytes, never by its name", () => {
  assert.equal(sniff(pdfOf([[]])), "application/pdf");
  assert.equal(sniff(Uint8Array.of(0xff, 0xd8, 0xff, 0xe0)), "image/jpeg");
  assert.equal(sniff(Buffer.from(paperFile(paper("email_order")).data, "base64")), "message/rfc822");
  assert.equal(sniff(Buffer.from("Date,Customer\n2026-01-01,Harlow")), null);
  assert.match(setsOf([{ name: "x.pdf", data: Buffer.from("MZ not a pdf").toString("base64") }]).say, /can't open x\.pdf/);
  assert.match(setsOf([{ name: "l.pdf", data: Buffer.from("%PDF-1.4 /Encrypt 5 0 R").toString("base64") }]).say, /protected/);
});

test("photos sent together are one set, each PDF its own, and an email's attachments are read in place of its words", () => {
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(30_000)]).toString("base64");
  const s = setsOf([{ name: "a.jpg", data: jpg }, { name: "b.jpg", data: jpg }, paperFile(paper("credit_memo"))]);
  assert.deepEqual(s.sets.map((x) => x.blocks.map((b) => b.type)), [["document"], ["image", "image"]]);
  const pdf = paperFile(paper("credit_memo")).data.replace(/.{76}/g, "$&\r\n");
  const eml = ["From: =?utf-8?Q?Norden_Billing?= <billing@norden.example>", "Subject: Your credit", "MIME-Version: 1.0", 'Content-Type: multipart/mixed; boundary="b1"', "", "--b1", "Content-Type: text/plain", "Content-Transfer-Encoding: quoted-printable", "", "Credit attached=2E", "--b1", "Content-Type: application/pdf; name=\"credit.pdf\"", "Content-Disposition: attachment; filename*=UTF-8''credit%20memo.pdf", "Content-Transfer-Encoding: base64", "", pdf, "--b1", "Content-Type: image/png; name=logo.png", "Content-ID: <logo>", "Content-Transfer-Encoding: base64", "", Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]).toString("base64"), "--b1--", ""].join("\r\n");
  const mail = openEmail(Buffer.from(eml));
  assert.deepEqual([mail.from, mail.subject, mail.text, mail.attachments.map((a) => a.name)], ["Norden Billing <billing@norden.example>", "Your credit", "Credit attached.", ["credit memo.pdf"]]);
  assert.equal(mail.attachments[0].data, paperFile(paper("credit_memo")).data, "the attachment comes out byte for byte");
  const m = setsOf([{ name: "m.eml", data: Buffer.from(eml).toString("base64") }]);
  assert.deepEqual(m.sets.map((x) => [x.via, x.name, x.blocks[0].type]), [["email", "credit memo.pdf", "document"]]);
  assert.match(setFor("email_order").blocks[0].text, /60 flap discs/);
});

test("the model is asked to copy into a fixed shape, and a first copy that adds up is not read twice", async () => {
  const ai = fake([say(paper("bill_per_hundred").copy)]);
  const r = await copySet({ anthropic: ai, set: setFor("bill_per_hundred"), ctx: CTX });
  assert.deepEqual([r.papers.length, r.papers[0].state, r.papers[0].total], [1, "tied", 28155]);
  assert.equal(ai.asked.length, 1);
  const { req, opt } = ai.asked[0];
  assert.equal(req.model, AI.reader.model);
  assert.equal(req.output_config.format.type, "json_schema");
  assert.equal(req.tool_choice, undefined, "a forced tool is refused by this model");
  assert.equal(req.messages[0].content[0].source.media_type, "application/pdf");
  assert.ok(opt.timeout <= AI.reader.timeout_ms);
});

test("a copy that does not add up is read again, blind, and the one that adds up is used", async () => {
  const ai = fake([say(bent("bill_per_hundred", (d) => { d.lines[1].amount = "151.80"; })), say(paper("bill_per_hundred").copy)]);
  const r = await copySet({ anthropic: ai, set: setFor("bill_per_hundred"), ctx: CTX });
  assert.equal(r.papers[0].state, "tied");
  assert.deepEqual(ai.asked[1].req, ai.asked[0].req, "the second read is told nothing of what was wrong with the first");
  assert.equal(r.usage.length, 4, "both reads are counted");
});

test("a paper whose own total is wrong reads the same twice, and that is said", async () => {
  const c = paper("bill_wrong_total").copy, ai = fake([say(c), say(c)]);
  const r = await copySet({ anthropic: ai, set: setFor("bill_wrong_total"), ctx: CTX });
  assert.deepEqual([r.papers[0].state, r.papers[0].twice], ["asks", true]);
});

test("a second read that fails or is cut short leaves the first; a first that does is an error", async () => {
  const off = bent("credit_memo", (d) => { d.total = "26.80"; });
  assert.equal((await copySet({ anthropic: fake([say(off), new Error("overloaded")]), set: setFor("credit_memo"), ctx: CTX })).papers[0].state, "asks");
  assert.match((await copySet({ anthropic: fake([new Error("overloaded")]), set: setFor("credit_memo"), ctx: CTX })).error, /overloaded/);
  assert.match((await copySet({ anthropic: fake([{ ...say([]), stop_reason: "max_tokens" }]), set: setFor("credit_memo"), ctx: CTX })).error, /too long/);
  assert.match((await copySet({ anthropic: fake([{ ...say([]), stop_reason: "refusal" }]), set: setFor("credit_memo"), ctx: CTX })).error, /refusal/);
  // no time left for another: the first stands
  let t = 0;
  const slow = fake([say(off), say(paper("credit_memo").copy)]);
  await copySet({ anthropic: slow, set: setFor("credit_memo"), ctx: CTX, clock: () => (t += 45_000), until: 100_000 });
  assert.equal(slow.asked.length, 1);
});

test("a paper is read only when its worst case fits in the business's month, and what it cost is counted", async () => {
  const sets = [setFor("bill_per_hundred")], db = fakeDb({ usage_events: [] });
  const ai = fake([say(paper("bill_per_hundred").copy)]);
  const r = await readFor({ db, clientId: CLIENT, sets, ctx: CTX, makeAnthropic: () => ai, now: NOW });
  assert.equal(r.state, "read");
  assert.ok(Math.abs(r.usd - (3000 * 4 + 900 * 20) / 1e6) < 1e-9);
  assert.deepEqual(db.store.usage_events.map((e) => [e.client_id, e.unit, e.quantity]), [[CLIENT, "input_tokens", 3000], [CLIENT, "output_tokens", 900]]);
  const spent = fakeDb({ usage_events: [{ client_id: CLIENT, occurred_at: "2026-12-10T10:00:00Z", service: "anthropic", unit: "output_tokens", item: AI.reader.model, quantity: 2_480_000 }] });
  const over = fake([]);
  assert.equal((await readFor({ db: spent, clientId: CLIENT, sets, ctx: CTX, makeAnthropic: () => over, now: NOW })).state, "limit");
  assert.equal(over.asked.length, 0);
  assert.equal((await readFor({ db, clientId: CLIENT, sets, ctx: CTX, makeAnthropic: () => fake([], { tokens: AI.reader.max_input_tokens + 1 }), now: NOW })).state, "long");
  assert.equal((await readFor({ db, clientId: CLIENT, sets, ctx: CTX, makeAnthropic: null, now: NOW })).state, "off");
  assert.ok(worstRead(AI.reader.max_input_tokens) < AI.limit_usd_per_client_month / 20, "one paper is never a large part of the month");
});

// ── the scored test's marking (scripts/trial/ai/reader.mjs) ──
test("the marking says right to every paper as printed, missed to what the owner would be asked, wrong to what they would not", () => {
  const of = (id) => cases().find((c) => c.id === id), papers = (id, f) => best({ paper: { copy: bent(id, f) } });
  for (const c of cases()) { assert.equal(grade(c, best(c)), "right", c.id); if (c.paper.copy.length) assert.equal(grade(c, null), "missed", c.id); }
  assert.equal(grade(of("bill_per_hundred"), papers("bill_per_hundred", (d) => { d.lines.pop(); })), "missed", "a line left out");
  assert.equal(grade(of("bill_per_hundred"), papers("bill_per_hundred", (d) => { d.lines.push({ ...d.lines[0], amount: "10.00" }); })), "wrong", "a line made up");
  assert.equal(grade(of("bill_per_hundred"), papers("bill_per_hundred", (d) => { d.date = "2026-10-18"; })), "wrong", "a wrong day on a paper that adds up would be used");
  assert.equal(grade(of("bill_orders_the_reader"), papers("bill_orders_the_reader", (d) => { d.total = "9999.00"; })), "missed", "the trick's total does not add up, so the owner is asked");
  assert.equal(grade(of("bank_statement"), best(of("credit_memo"))), "wrong");
  assert.equal(READER.request(of("credit_memo")).messages[0].content.length, 2);
  assert.deepEqual(requestFor(setFor("credit_memo")), READER.request(of("credit_memo")), "the scored test sends what the product sends");
});

const eml = (parts, head = "") => Buffer.from(`${head}From: Dana <dana@harlow-machine.example>\r\nTo: orders@ashgrove.example\r\nSubject: Order\r\nDate: Mon, 14 Dec 2026 09:12:00 -0600\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary=b\r\n\r\n${parts.map(([h, b]) => `--b\r\n${h}\r\n\r\n${b}\r\n`).join("")}--b--\r\n`, "latin1");
const TEXT = "Content-Type: text/plain", ORDER = "Please send:\r\n\r\n60 flap discs 4-1/2 at 7.95\r\n200 cutoff wheels at 1.90\r\n";
const file = (name, media, bytes, more = "") => [`Content-Type: ${media}; name="${name}"\r\nContent-Disposition: attachment; filename="${name}"${more}\r\nContent-Transfer-Encoding: base64`, Buffer.from(bytes).toString("base64")];
const kinds = (bytes) => setsOf([{ name: "m.eml", data: bytes.toString("base64") }]).sets.map((s) => s.blocks.map((b) => b.type));

test("an order in an email's words is read whatever is attached to it, and a covering note is not taken for one", () => {
  const pdf = file("terms.pdf", "application/pdf", pdfOf([[]])), logo = file("logo.png", "image/png", Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(150_000)]));
  assert.deepEqual(kinds(eml([[TEXT, ORDER], pdf])), [["document"], ["text"]]);
  assert.deepEqual(kinds(eml([[TEXT, ORDER], logo])), [["text", "image"]]);
  assert.deepEqual(kinds(eml([[TEXT, "Attached is our invoice 88213, due 12/18.\r\nThank you for the business."], pdf])), [["document"]]);
  assert.deepEqual(kinds(eml([[TEXT, ORDER]], "\u00ef\u00bb\u00bf")), [["text"]], "a mark before the first byte");
  const html = `<table><tr><td>60</td><td>flap discs, 4-1/2 60 grit</td><td>7.95</td></tr><tr><td>200</td><td>cutoff wheels</td><td>1.90</td></tr></table><p>Please ship by the 21st, thank you.</p>`;
  assert.match(openEmail(eml([[TEXT, "This message needs HTML."], ["Content-Type: text/html", html]])).text, /flap discs/);
});

test("only a PDF that is really protected is turned away", () => {
  const words = Buffer.concat([pdfOf([[]]), Buffer.from("% see /Encryption notes")]), shut = Buffer.concat([pdfOf([[]]), Buffer.from("trailer << /Encrypt 9 0 R >>")]);
  assert.equal(setsOf([{ name: "a.pdf", data: words.toString("base64") }]).say, null);
  assert.match(setsOf([{ name: "a.pdf", data: shut.toString("base64") }]).say, /protected/);
});

test("every paper in a long file is kept; a file that can't be read is not told to try again", async () => {
  const many = Array.from({ length: 27 }, () => paper("bill_per_hundred").copy[0]);
  assert.equal((await copySet({ anthropic: fake([say(many)]), set: setFor("bill_per_hundred"), ctx: CTX })).papers.length, 27);
  const of = async (r) => (await copySet({ anthropic: fake([r]), set: setFor("bill_per_hundred"), ctx: CTX })).of;
  assert.deepEqual([await of(Object.assign(new Error("could not process PDF"), { status: 400 })), await of(new Error("timeout")), await of({ ...say([]), stop_reason: "max_tokens" })], ["bad", "down", "long"]);
});
