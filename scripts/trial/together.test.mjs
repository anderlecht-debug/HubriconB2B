// Hubris, Poneglyph, Argo and Hermes working as one (docs/build/TOGETHER.md), on an invented company, over the real route and the
// real connector: a file watched on its way through, followed both ways, a list the owner's AI built waiting for their
// yes, and the earlier version back in one press. Then the ways to break it.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { heardAgain, stagesIn } from "../../assets/together.js";
import { assistant } from "./connector.mjs";
import { PLANTED } from "./next_files.mjs";
import { appOf, listen } from "./serve.mjs";

const app = await appOf({ key: "ashgrove", day: 12, lists: true }), { server, url } = await listen(app, 0), origin = url.slice(0, -1);
const closing = [server];
after(() => closing.forEach((s) => { s.closeAllConnections?.(); s.close(); }));
/** One person signed in at one address: what they ask for, what they send, and a file they watch go through. */
async function signedIn(door = "/", base = origin) {
  const cookie = (await fetch(base + door)).headers.get("set-cookie").split(";")[0];
  const get = async (q) => { const r = await fetch(`${base}/api/owner${q}`, { headers: { cookie } }); return { status: r.status, data: await r.json() }; };
  const post = async (body) => { const r = await fetch(`${base}/api/owner`, { method: "POST", headers: { cookie, origin: base, "content-type": "application/json" }, body: JSON.stringify(body) }); return { status: r.status, data: await r.json() }; };
  const watch = async (name, text) => {
    const seen = [], r = await fetch(`${base}/api/owner`, { method: "POST", headers: { cookie, origin: base, "content-type": "application/json", "x-watch": "1" }, body: JSON.stringify({ file: { name, text } }) });
    if (!(r.headers.get("content-type") ?? "").startsWith("application/x-ndjson")) return { seen, status: r.status, data: await r.json() };
    return { seen, ...(await stagesIn(r, (x) => seen.push(x))) };
  };
  return { cookie, get, post, watch, screen: async (p) => (await get(`?business=${encodeURIComponent(new URLSearchParams(p))}`)).data.html ?? "" };
}
/** The words on a screen, as they are read. */
const text = (h) => h.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ");
const owner = await signedIn(), next = await (await fetch(`${origin}/files/next-invoices.csv`)).text(), stage = (r, k) => r.seen.find((x) => x.stage === k);

test("a file is told stage by stage as it goes through, and what is told is what was planted in it", async () => {
  const r = await owner.watch("MADE-UP-invoices-this-week.csv", next);
  assert.equal(r.status, 200);
  assert.deepEqual(r.seen.map((x) => x.stage), ["start", "read", "beside", "joined", "map", "lists", "today"]);
  const { left, saw, lines, cols } = stage(r, "read"), beside = stage(r, "beside"), customers = stage(r, "map").kinds.find((k) => k.kind === "customer");
  assert.ok(cols.length > 3 && saw > lines && left.some((l) => /no date/.test(l)), JSON.stringify(left));
  assert.equal(beside.changed, 1, "the one price corrected");
  assert.ok(beside.added > 0 && beside.here > 0 && beside.now === beside.had + beside.added);
  assert.ok(stage(r, "joined").names.some(([k]) => k === "customer"), "the customer written another way");
  assert.deepEqual([customers.news, customers.names[0][1]], [1, PLANTED.customer]);
  // the same picture is what the answer carries and what stands afterwards
  assert.deepEqual(r.data.moved.beside, (({ stage: _s, kind: _k, ...x }) => x)(beside));
  const stands = await owner.screen({ moved: r.data.moved.at });
  for (const w of [PLANTED.customer, "MADE-UP-invoices-this-week.csv", "Hubris", "Poneglyph", "Argo"]) assert.ok(stands.includes(w), w);
});

test("the same file sent twice says that nothing in it is new", async () => {
  const r = await owner.watch("MADE-UP-invoices-this-week.csv", next), b = stage(r, "beside");
  assert.equal(r.status, 200);
  assert.deepEqual([b.added, b.changed], [0, 0]);
  assert.ok(b.here > 0);
  assert.ok(stage(r, "map").kinds.every((k) => !k.news), "nothing is called new on the map either");
});

test("a file with nothing in it, or that can't be read, tells no stage it did not reach and leaves no picture", async () => {
  const before = await owner.screen({ moved: "1" });
  for (const [name, text] of [["MADE-UP-empty.csv", ""], ["MADE-UP-headings-only.csv", "Date,Customer,Item,Qty,Amount\n"], ["MADE-UP-not-a-table.csv", "hello\nthere\n"]]) {
    const r = await owner.watch(name, text);
    assert.notEqual(r.status, 200, name);
    assert.ok(r.data.say, name);
    assert.ok(!r.seen.some((x) => ["beside", "map", "lists", "today"].includes(x.stage)), `${name}: ${r.seen.map((x) => x.stage)}`);
    assert.ok(!(await owner.screen({ moved: "1" })).includes(name), name);
  }
  assert.equal(await owner.screen({ moved: "1" }), before);
});

test("one half read says how much was left out and why, and counts only what was kept", async () => {
  const [head, ...rows] = next.trim().split("\n"), date = head.split(",").findIndex((h) => /date/i.test(h));
  const broken = rows.slice(-60).map((l, i) => (i % 2 ? l : l.split(",").map((c, j) => (j === date ? "n/a" : c)).join(",")));
  const r = await owner.watch("MADE-UP-half.csv", [head, ...broken].join("\n"));
  assert.equal(r.status, 200, r.data.say);
  assert.ok(stage(r, "read").lines <= 31 && stage(r, "read").saw >= 59, JSON.stringify(stage(r, "read")));
  assert.ok(stage(r, "read").left.some((l) => /no date/.test(l)));
});

test("a row of any list they keep is followed back to the lines of the file it came from", async () => {
  const { data: { view } } = await owner.get(""), { page } = view.yours.lists.flatMap((l) => l.rows).find((r) => /thing=customer/.test(r.page)), html = await owner.screen({ ...Object.fromEntries(new URLSearchParams(page.split("?")[1])), trail: "1" });
  assert.ok(/On (?:one|\d+) of them/.test(html) && html.includes("data-wiring"), "the drawing, on to where they see it");
  assert.match(html, /sales\.csv|MADE-UP-invoices-this-week\.csv/);
  assert.match(html, /<td[^>]*>[\d,]+<\/td>|line [\d,]+/);
  assert.ok(!/Needs you|What Hubris watches for/.test(html), "and no finding of Hubris's own stands between (off every screen since 2026-12-31)");
});

test("a warehouse hand and a salesperson see the same file only as far as their seat goes", async () => {
  const bills = await (await fetch(`${origin}/files/next-bills.csv`)).text(), b = await owner.watch("MADE-UP-bills-this-week.csv", bills);
  assert.equal(b.status, 200);
  for (const role of ["sales", "warehouse"]) {
    const p = await signedIn(`/as/${role}`), at = await p.screen({ moved: b.data.moved.at }), any = await p.screen({ moved: "1" });
    assert.ok(!at.includes("MADE-UP-bills-this-week.csv") && !any.includes("MADE-UP-bills-this-week.csv"), `${role} sees no supplier bill`);
    assert.ok(!any.includes("What Hubris watches for"), role);
    assert.equal((await p.get("?ai=1")).status, 403, `${role} is not told what the owner's AI does`);
    if (role === "warehouse") assert.doesNotMatch(any, /\$\d/);
    assert.ok(!any.includes("Nothing has come in"), `${role} is not told that nothing came in when something did`);
    if (role === "warehouse") assert.match(any, /The files that come in are not open to your role/);
    assert.ok(!any.includes("is-wait"), `${role}: a stage they are not shown is left off, not left empty`);
    const sent = await p.watch("MADE-UP-mine.csv", next);
    assert.ok(![200].includes(sent.status) || !sent.data.moved?.today, role);
  }
});

const query = (days) => ({ table: "orders", where: [{ field: "open", op: "=", value: true }, { field: "days_past_due", op: ">", value: days }] });
const { data: { mcp } } = await owner.post({ mcp: { do: "key" } }), ai = assistant(mcp.link);
const waits = async () => (await owner.get("?ai=1")).data.ai.waits, listNames = async () => (await owner.get("")).data.view.yours.lists.map((l) => l.name);
const told = async () => (await ai.use("describe")).says;

test("a list their AI builds arrives as a draft: nothing is on until the owner says so, and their AI is told", async () => {
  assert.equal((await ai.start()).serverInfo.name, "hubricon");
  assert.ok((await ai.tools()).some((t) => t.name === "keep_list"));
  const had = await listNames(), r = await ai.use("keep_list", { name: "Owed over a month", asked: "who owes us for over a month", query: query(30) });
  assert.ok(r.ok && /Waiting for the owner's yes/.test(r.says), r.says);
  assert.deepEqual(await listNames(), had, "it is not on");
  const [w] = await waits();
  assert.deepEqual([w.name, w.what, w.list], ["Owed over a month", "A list to look at", true]);
  const draft = await owner.screen({ build: `ai:${w.id}` });
  for (const x of ["Waiting for your yes", "Your AI says you asked: “who owes us for over a month”", "Nothing of it is on until you say so", "Turn it on", "Say what to change", "No, leave it off", "Late by more than 30 days"]) assert.ok(text(draft).includes(x), x);
  assert.match(draft, /data-argo-checks/);
  assert.ok((draft.match(/<tr data-row=/g) ?? []).length > 0, "what it would show today, a row each");
  assert.ok((await owner.get("")).data.view.needs.lists.some((l) => l.name === "Owed over a month"), "and it has a row in Hubris");
  const yes = await owner.post({ proposal: { id: w.id, yes: true, today: true } });
  assert.equal(yes.status, 200, yes.data.say);
  assert.equal(yes.data.open, "#business?build=Owed+over+a+month");
  assert.deepEqual(await listNames(), [...had, "Owed over a month"]);
  assert.match(await told(), /“Owed over a month” \(keep_list.*turned it on/);
  assert.match(await owner.screen({ build: "Owed over a month" }), /data-argo[ >].*Your AI, with your yes/s);
});

test("a new version of one they have shows both, and the earlier one is back in one press", async () => {
  await ai.use("keep_list", { name: "Owed over a month", asked: "make it two weeks", query: query(14) });
  const [w] = await waits(), draft = await owner.screen({ build: `ai:${w.id}` });
  for (const x of ["The one you have", "This one", "over 30", "over 14", "Turn on this version"]) assert.ok(draft.includes(x), x);
  assert.match(await owner.screen({ build: "Owed over a month" }), /days past due over 30/, "the one they have still runs");
  await owner.post({ proposal: { id: w.id, yes: true, over: draft.match(/data-over="([^"]+)"/)[1], today: true } });
  assert.match(await owner.screen({ build: "Owed over a month" }), /days past due over 14.*The version before.*days past due over 30.*data-own-back="Owed over a month"/s);
  // two people press it at the same moment, from the same screen: one version back, not two
  const ver = (await owner.screen({ build: "Owed over a month" })).match(/data-own-ver="([^"]+)"/)[1], press = async (o) => (await o.post({ own: { do: "put_back", name: "Owed over a month", ver } })).status;
  assert.deepEqual((await Promise.all([press(owner), press(await signedIn("/as/manager"))])).sort(), [200, 409]);
  const back = await owner.screen({ build: "Owed over a month" });
  assert.match(back, /Put back to the version before/);
  assert.match(back, /The version before.*days past due over 14/s);
});

test("a no is kept, told to their AI, and the same list can't be asked for again straight after", async () => {
  await ai.use("keep_list", { name: "Owed ten days", asked: "ten days late", query: query(10) });
  const [w] = await waits(), no = await owner.post({ proposal: { id: w.id, yes: false, today: true } });
  assert.match(no.data.said, /stays off/);
  assert.ok(!(await listNames()).includes("Owed ten days"));
  assert.match(await told(), /“Owed ten days” \(keep_list.*said no/);
  const again = await ai.use("keep_list", { name: "Owed ten days", asked: "ten days late", query: query(10) });
  assert.match(again.says, /^Not proposed: the owner said no/);
  assert.deepEqual(await waits(), []);
  // the draft's own address says what became of it
  assert.doesNotMatch(await owner.screen({ build: `ai:${w.id}` }), /data-proposal-yes/);
});

test("one shown as new never takes the place of a list made meanwhile until the owner has seen the two", async () => {
  const q = (n) => ({ table: "orders", where: [{ field: "open", op: "=", value: true }, { field: "days_past_due", op: ">", value: n }] }), over = (html) => html.match(/data-proposal-yes="1" data-over="([^"]*)"/)?.[1];
  await ai.use("keep_list", { name: "Mine", asked: "mine", query: q(44) });
  const { id } = app.store.proposed.at(-1), shown = await owner.screen({ build: `ai:${id}` });
  assert.equal(over(shown), "", "shown as new");
  const { own } = await app.store.inputs(app.id), made = { name: "Mine", asked: "my own", every: "day", query: { ...q(3), group_by: [], measures: [], sort: [] }, made_at: "2026-06-01T00:00:00Z" };
  await app.store.putInput(app.id, "own", { name: "Your own", rows: [...own, made], at: new Date().toISOString() });
  for (const with_ of [{ over: "" }, {}]) {
    const r = await owner.post({ proposal: { id, yes: true, today: true, ...with_ } });
    assert.equal(r.status, 409);
    assert.match(r.data.say, /made or changed after this was shown to you, so nothing was done/);
  }
  const from = await owner.post({ shape: { do: "keep", from: `ready:ai:${id}`, seal: "", form: { name: "Mine", asked: "mine", every: "day" } } });
  assert.match(from.data.say ?? "", /made or changed since you opened this/, "nor by way of Change it first");
  assert.match(text(await owner.screen({ build: "Mine" })), /Late by more than 3 days/, "theirs is still on");
  const again = await owner.screen({ build: `ai:${id}` });
  assert.match(again, /Turn on this version/);
  assert.equal((await owner.post({ proposal: { id, yes: true, over: over(again) } })).status, 200);
  assert.match(text(await owner.screen({ build: "Mine" })), /The version before.*over 3\b.*Late by more than 44 days/s, "and theirs can be put back");
});

test("their AI's new version of a list, changed first, keeps the one they had, and only from a screen that showed it", async () => {
  await ai.use("keep_list", { name: "Mine", asked: "mine again", query: { table: "orders", where: [{ field: "open", op: "=", value: true }, { field: "days_past_due", op: ">", value: 45 }] } });
  const { id } = app.store.proposed.at(-1), over = (await owner.screen({ build: `ai:${id}`, as: '{"w1":46}' })).match(/data-bs-on data-over="([^"]*)"/)?.[1];
  assert.ok(over);
  assert.equal((await owner.post({ build: { do: "on", at: `ai:${id}`, as: { w1: 46 }, over: "stale" } })).status, 409);
  const r = await owner.post({ build: { do: "on", at: `ai:${id}`, as: { w1: 46 }, over } });
  assert.equal(r.status, 200, r.data.say);
  assert.match(text(await owner.screen({ build: "Mine" })), /The version before.*over 44\b.*Late by more than 46 days/s);
});

test("the address of one asked for earlier opens the one that took its place, before the yes and after", async () => {
  const q = (n) => ({ table: "orders", where: [{ field: "days_past_due", op: ">", value: n }] });
  await ai.use("keep_list", { name: "Swap", asked: "first", query: q(51) });
  const { id } = app.store.proposed.at(-1);
  await ai.use("keep_list", { name: "Swap", asked: "then this", query: q(52) });
  const newer = app.store.proposed.at(-1).id, old = await owner.screen({ build: `ai:${id}` });
  assert.match(text(old), /Late by more than 52 days/);
  assert.ok(old.includes(`data-proposal="${newer}"`) && !old.includes(`data-proposal="${id}"`));
  assert.equal((await owner.post({ proposal: { id: newer, yes: true, over: "" } })).status, 200);
  const became = await owner.screen({ build: `ai:${id}` });
  assert.match(became, /data-argo/);
  assert.match(text(became), /Late by more than 52 days/, "and afterwards the list it became");
});

test("a list the owner said no to does not come back under other words, and one that differs may", async () => {
  const query = (n, order = (xs) => xs) => ({ table: "orders", where: order([{ field: "open", op: "=", value: true }, { field: "days_past_due", op: ">", value: n }]) });
  assert.equal((await ai.use("keep_list", { name: "Slow to pay", asked: "who is slow to pay", query: query(41) })).ok, true);
  assert.equal((await owner.post({ proposal: { id: app.store.proposed.at(-1).id, yes: false } })).status, 200);
  const n = app.store.proposed.length, again = await ai.use("keep_list", { name: "Money not in", asked: "what money has not come in", query: query(41, (xs) => xs.reverse()) });
  assert.equal(again.ok, false);
  assert.match(again.says, /the owner said no to this same list on Jun 1\d, 2026, whatever it is called\. Ask them what they would change/);
  assert.equal(app.store.proposed.length, n, "and nothing waits for them");
  assert.equal((await ai.use("keep_list", { name: "Money not in", asked: "make it two months", query: query(60) })).ok, true, "a line further out is another list");
  await owner.post({ proposal: { id: app.store.proposed.at(-1).id, yes: false } });
});

test("one changed first is turned on as the owner made it, and their AI is told so", async () => {
  await ai.use("keep_list", { name: "Late payers", asked: "who is late", query: query(20) });
  const [w] = await waits(), draft = await owner.screen({ build: `ai:${w.id}` }), from = `ready:ai:${w.id}`;
  assert.ok(draft.includes(new URLSearchParams({ shape: "1", from }).toString().replace(/&/g, "&amp;")), "Change it first opens it by hand");
  const form = await owner.screen({ shape: "1", from });
  assert.match(form, /Its line: days past due over/);
  assert.match(form, /name="value"[^>]*value="20"|value="20"[^>]*name="value"/);
  const kept = await owner.post({ shape: { do: "keep", from, form: { name: "Late payers, my way", asked: "who is late", every: "5", value: "35" } } });
  assert.equal(kept.status, 200, kept.data.say);
  assert.ok((await listNames()).includes("Late payers, my way") && !(await listNames()).includes("Late payers"));
  assert.match(await owner.screen({ build: "Late payers, my way" }), /Every Friday: orders, where open and days past due over 35/);
  assert.deepEqual(await waits(), []);
  assert.match(await told(), /“Late payers” \(keep_list.*changed it first, then turned it on, as Late payers, my way/);
});

test("an AI that proposes nonsense, or tries to turn something on by itself, turns nothing on", async () => {
  const had = await listNames();
  for (const [tool, args] of [
    ["keep_list", { name: "x", asked: "x", query: { table: "secrets" } }], ["keep_list", { name: "<img src=x onerror=alert(1)>", asked: "<script>1</script>", query: query(1), on: true }],
    ["keep_list", { name: "All of it", asked: "y", query: query(1), owner_said_yes: true }], ["propose", { action: "keep_list", target: { kind: "list", key: "Sneaky" }, args: { query: query(1) } }],
    ["drop_list", { name: "No such list" }], ["turn_on", { name: "Owed over a month" }], ["act", { action: "own_put_back", target: { kind: "list", key: "Owed over a month" } }],
  ]) {
    const r = await ai.use(tool, args).catch((err) => ({ ok: false, says: err.message }));
    assert.equal(r.ok, false, `${tool} ${JSON.stringify(args)}: ${r.says.slice(0, 200)}`);
  }
  assert.deepEqual([await listNames(), await waits()], [had, []]);
  // the owner's own route takes no word from it either: its key opens nothing there
  const key = new URL(mcp.link).pathname.split("/").at(-1);
  assert.equal((await fetch(`${origin}/api/owner`, { method: "POST", headers: { authorization: `Bearer ${key}`, origin, "content-type": "application/json" }, body: JSON.stringify({ own: { do: "keep", key: "x" } }) })).status, 401);
  // a name with markup in it is words on the screen, never markup
  await ai.use("keep_list", { name: "<img src=x>", asked: "<b>bold</b>", query: query(20) });
  const w = (await waits())[0];
  if (w) { const html = await owner.screen({ build: `ai:${w.id}` }); assert.ok(!html.includes("<img src=x>") && !html.includes("<b>bold</b>")); await owner.post({ proposal: { id: w.id, yes: false } }); }
});

test("taking a list out waits for the owner too", async () => {
  await ai.use("drop_list", { name: "Owed over a month" });
  assert.ok((await listNames()).includes("Owed over a month"));
  const [w] = await waits(), over = (await owner.screen({})).match(new RegExp(`data-proposal="${w.id}" data-proposal-yes="1" data-over="([^"]+)"`))[1];
  assert.equal((await owner.post({ proposal: { id: w.id, yes: true, today: true } })).status, 409, "a yes says which one it takes out");
  await owner.post({ proposal: { id: w.id, yes: true, over, today: true } });
  assert.ok(!(await listNames()).includes("Owed over a month"));
  assert.match(await told(), /“Owed over a month” \(drop_list.*took it out/);
});

test("a yes pressed twice at once turns one list on once, and nobody but the owner can answer", async () => {
  await ai.use("keep_list", { name: "Twice", asked: "twice", query: query(25) });
  const [w] = await waits();
  for (const role of ["sales", "warehouse", "manager"]) assert.notEqual((await (await signedIn(`/as/${role}`)).post({ proposal: { id: w.id, yes: true } })).status, 200, role);
  const got = await Promise.all([owner.post({ proposal: { id: w.id, yes: true } }), owner.post({ proposal: { id: w.id, yes: true } })]);
  assert.ok(got.some((r) => r.status === 200));
  assert.equal((await listNames()).filter((n) => n === "Twice").length, 1);
  assert.doesNotMatch(await owner.screen({ build: "Twice" }), /data-own-back/, "and it is not its own earlier version");
});

test("turning the key off cuts their AI off at once", async () => {
  await owner.post({ mcp: { do: "off" } });
  await assert.rejects(ai.use("describe"));
});

test("somebody whose access is taken away sees nothing more, the picture and the lists included", async () => {
  const p = await signedIn("/as/manager");
  assert.ok((await p.screen({ moved: "1" })).length > 0);
  const { data: { people } } = await owner.get("?people=1"), them = (people?.list ?? people ?? []).find((x) => x.role === "manager");
  assert.equal((await owner.post({ people: { do: "remove", id: them.id } })).status, 200);
  for (const q of ["", "?business=moved%3D1", "?business=build%3DPast%2Bdue", "?ai=1"]) assert.ok([401, 403].includes((await p.get(q)).status), q);
});

test("a business with nothing sent has no picture, and its first file is told as its first", async () => {
  const fresh = await appOf({ key: "ashgrove", day: 12, fresh: true }), f = await listen(fresh, 0), base = f.url.slice(0, -1);
  closing.push(f.server);
  const them = await signedIn("/", base), r = await them.watch("MADE-UP-first.csv", next);
  assert.equal(r.status, 200, r.data.say);
  assert.equal(stage(r, "beside").first, true);
  assert.ok(stage(r, "map").kinds.every((k) => k.news === k.now), "everything on the map is new");
  assert.ok((await them.screen({ moved: r.data.moved.at })).includes("MADE-UP-first.csv"));
});

test("a list that can no longer be worked out is named and drawn as held, and one with an earlier version shows that", async () => {
  const b = await appOf({ key: "ashgrove", day: 12, lists: true }), at = await listen(b, 0), base = at.url.slice(0, -1);
  closing.push(at.server);
  const { own } = await b.store.inputs(b.id), query = { table: "orders", where: [{ field: "open", op: "=", value: true }, { field: "days_past_due", op: ">", value: 30 }], group_by: [], measures: [], sort: [] };
  const gone = { name: "Old reading", asked: "an old one", every: "day", reading: "gone_reading" };
  const rows = [...own, gone, { ...gone, name: "Owed over a month", versions: [{ name: "Owed over a month", asked: "who owes us", every: "day", query, replaced_at: "2026-06-10T12:00:00.000Z" }] }];
  await b.store.putInput(b.id, "own", { name: "Your own", rows, at: new Date().toISOString() });
  const p = await signedIn("/", base), r = await p.watch("MADE-UP-invoices-this-week.csv", next), html = await p.screen({ moved: r.data.moved.at });
  // they were on before the file came, so what moved is told from just before it, and not from this file on
  assert.match(html, new RegExp(`2 of ${rows.length} changed`));
  assert.match(html, /Old reading is held and shows nothing\. Owed over a month shows its earlier version\./);
  assert.match(html, /Held, showing nothing/);
  assert.match(await p.screen({ build: "Old reading" }), /It could not be worked out, so it is held and shows nothing/);
  const back = await p.screen({ build: "Owed over a month" });
  assert.match(back, /the version before it is showing/);
  assert.match(back, /data-own-back/);
});

// The connection drops after the lines are saved: what the page then says is what the server has.
const quick = { wait: async () => {} }, cutAfter = async (o, name, text, sent, stages) => {
  const gone = new AbortController(), r = await fetch(`${origin}/api/owner`, { method: "POST", signal: gone.signal, headers: { cookie: o.cookie, origin, "content-type": "application/json", "x-watch": "1" }, body: JSON.stringify({ file: { name, text, sent } }) });
  let n = 0;
  await stagesIn(r, () => { if (++n === stages) gone.abort(); }).catch(() => {});
  return n;
};
test("a connection dropped midway: the page is told that the file arrived, with its picture", async () => {
  const sent = "made-up-sending-1", said = [], half = next.split("\n"), text = [half[0], half[1].replace(/\d+/, (n) => `${n}77`)].join("\n") + "\n";
  assert.ok(await cutAfter(owner, "MADE-UP-cut.csv", text, sent, 2) >= 2);
  const r = await heardAgain(() => owner.get(`?sent=${sent}`), { reached: true, tell: (t) => said.push(t), wait: () => new Promise((go) => setTimeout(go, 100)) });
  assert.equal(r.status, 200);
  assert.equal(r.data.arrived, "done");
  assert.deepEqual(r.data.read, { kind: "invoices", lines: 1 });
  assert.equal(r.data.moved.name, "MADE-UP-cut.csv");
  assert.ok(r.data.view && !("sent" in r.data.moved));
  assert.ok((await owner.screen({ moved: r.data.moved.at })).includes("MADE-UP-cut.csv"), "and the picture stands at its own address");
  assert.match(said[0], /Checking whether your file arrived/);
});
test("a file that never arrived is said to be not here, and only once the server has been asked", async () => {
  let asked = 0;
  const r = await heardAgain(() => { asked++; return owner.get("?sent=made-up-sending-2"); }, quick);
  assert.match(r.data.say, /can't find that file here\. Send it again/);
  assert.ok(asked > 1);
  const down = await heardAgain(async () => ({ status: 0, data: {} }), quick);
  assert.match(down.data.say, /can't tell yet/, "with no connection, nothing is claimed either way");
});
/** One more business of its own, with a list from their AI waiting. */
async function another() {
  const w = await appOf({ key: "ashgrove", day: 12, lists: true }), s = await listen(w, 0), at = await signedIn("/", s.url.slice(0, -1)); closing.push(s.server);
  let n = 0;
  const asks = () => { const id = `made-up-${++n}`; w.store.proposed.push({ id, client_id: w.id, status: "waiting", created_at: "2026-06-12T00:00:00Z", change: { action: "keep_list", target: { kind: "list", key: `Big ones ${n}` }, args: { asked: "who spends most", every: "day", query: { table: "accounts", fields: ["account", "spend_usd"], where: [{ field: "spend_usd", op: ">", value: 1000 + n }], group_by: [], measures: [], sort: [], limit: 20 } } } }); return id; };
  const stands = (id) => { const i = w.store.inputsOf[w.id], row = w.store.proposed.find((p) => p.id === id); return { on: (i.own?.rows ?? []).some((o) => o.proposed === `ai:${id}`), told: (i.setup?.ai_answers ?? []).find((x) => x.id === id)?.said ?? null, row: row.status }; };
  return { w, at, asks, stands };
}

test("a yes and a no at the same instant leave one answer: the list, its row and what their AI is told all say it", async () => {
  const { w, at, asks, stands } = await another();
  // each call waits its turn, and then runs whole: a wait inside a save that looks and then writes would be a storage no real one is
  const whole = { ...w.store };
  let gap = 0;
  for (const k of ["inputs", "putInput", "swapInput", "proposals", "moveProposal"]) w.store[k] = async (...x) => { await new Promise((r) => setTimeout(r, (gap = (gap * 7 + 3) % 11))); return whole[k](...x); };
  for (let i = 0; i < 5; i++) {
    const id = asks(), rs = await Promise.all([true, false].map((yes) => at.post({ proposal: { id, yes, over: "" } }))), is = stands(id);
    assert.equal(rs.filter((r) => r.status === 200).length, 1, JSON.stringify(rs.map((r) => [r.status, r.data.said ?? r.data.say])));
    assert.deepEqual(is, rs[0].status === 200 ? { on: true, told: "yes", row: "kept" } : { on: false, told: "no", row: "refused" });
  }
});

test("storage that fails at any one step of an answer: what is said is what holds, and pressing again finishes it", async () => {
  const { w, at, asks, stands } = await another(), quiet = console.error;
  console.error = () => {};
  try {
    for (const yes of [true, false]) for (const step of ["log", "putInput", "swapInput", "moveProposal", "inputs", "proposals"]) for (let nth = 1; nth < 4; nth++) {
      const id = asks(), f = w.store[step]; let k = 0, hit = false;
      w.store[step] = async function (...x) { if (++k === nth) { hit = true; throw new Error("made-up: storage is down"); } return f.apply(this, x); };
      const r = await at.post({ proposal: { id, yes, over: "" } }), first = stands(id), about = `${yes ? "yes" : "no"}, ${step} ${nth}: ${r.status} ${r.data.said ?? r.data.say}`;
      w.store[step] = f;
      assert.equal(r.status === 200, first.told === (yes ? "yes" : "no") && first.on === yes, about);
      if (r.status !== 200) { assert.deepEqual([first.on, first.told], [false, null], about); assert.equal((await at.post({ proposal: { id, yes, over: "" } })).status, 200, about); }
      const last = stands(id);
      assert.deepEqual([last.on, last.told], [yes, yes ? "yes" : "no"], about);
      if (yes) await at.post({ own: { do: "drop", name: w.store.proposed.at(-1).change.target.key } });
      if (!hit) break;
    }
  } finally { console.error = quiet; }
});

test("a log that is down when a file comes in costs nobody the file, and the page can still ask whether it came", async () => {
  const { w, at } = await another(), log = w.store.log, had = w.store.inputsOf[w.id].invoices.rows.length, quiet = console.error;
  console.error = () => {};
  w.store.log = async () => { throw new Error("made-up: storage is down"); };
  try {
    const r = await at.post({ file: { name: "MADE-UP-invoices-this-week.csv", text: next, sent: "sending-0001" } });
    assert.equal(r.status, 200, r.data.say);
    assert.ok(w.store.inputsOf[w.id].invoices.rows.length > had, "the lines are kept");
  } finally { w.store.log = log; console.error = quiet; }
  const asked = (await at.get("?sent=sending-0001")).data;
  assert.equal(asked.arrived, "saved");
  assert.equal(asked.read.kind, "invoices");
});

test("storage that fails just after the lines are saved: the owner is told the lines are saved", async () => {
  const w = await appOf({ key: "ashgrove", day: 12, lists: true }), s = await listen(w, 0);
  closing.push(s.server);
  const at = await signedIn("/", s.url.slice(0, -1)), put = w.store.putInput, had = w.store.inputsOf[w.id].invoices.rows.length;
  w.store.putInput = async function (id, kind, x) { if (kind === "setup" && x.rows.last_files) throw new Error("made-up: storage is down"); return put.call(this, id, kind, x); };
  const r = await at.watch("MADE-UP-invoices-this-week.csv", next);
  w.store.putInput = put;
  assert.ok(w.store.inputsOf[w.id].invoices.rows.length > had, "the lines are kept");
  assert.equal(r.status, 500);
  assert.match(r.data.say, /^All [\d,]+ lines of your file are saved, so there is no need to send it again\./);
});

test("a stock count from before the one in use does not take its place, unless the owner says it is the right one", async () => {
  const { w, at } = await another(), days = { new: "2026-06-04", old: "2026-05-28" }, count = (day, n) => `Item Code,Description,On Hand,Count Date\nMU-1,Made-up dowel,${n},${day}\n`, held = () => w.store.inputsOf[w.id].stock_count.rows.map((r) => [r.onHand, r.counted]);
  assert.equal((await at.post({ file: { name: "MADE-UP-count.csv", text: count(days.new, 9) } })).status, 200);
  const old = { name: "MADE-UP-count-old.csv", text: count(days.old, 40) }, r = await at.post({ file: old });
  assert.equal(r.status, 422);
  assert.equal(r.data.say, "MADE-UP-count-old.csv: this count is from May 28, 2026. The one in use is newer, from June 4, 2026, so it stays and nothing changed.");
  assert.deepEqual([held(), r.data.pick.older], [[[9, days.new]], true]);
  assert.equal((await at.post({ file: { ...old, picks: { older: "yes" } } })).status, 200);
  assert.deepEqual(held(), [[40, days.old]]);
});

test("a page that can't be drawn is never kept, and a page holding a list their AI made can be", async () => {
  const { w, at, asks } = await another(), name = () => w.store.inputsOf[w.id].own.rows.find((o) => String(o.proposed).startsWith("ai:")).name;
  const page = (called) => ({ name: called, people: [], parts: [["rows", "5"], ["figures", ""]].map(([as, n]) => ({ as, from: name(), n, width: "half", words: "" })) }), kept = () => w.store.inputsOf[w.id].setup?.rows?.pages ?? w.store.inputsOf[w.id].setup?.pages ?? [];
  assert.equal((await at.post({ proposal: { id: asks(), yes: true } })).status, 200);
  const proposals = w.store.proposals, quiet = console.error;
  console.error = () => {};
  w.store.proposals = async () => { throw new Error("made-up: the screen can't be drawn"); };
  const no = await at.post({ page: { do: "keep", form: page("Broken") } }).catch((e) => e);
  w.store.proposals = proposals; console.error = quiet;
  assert.equal(no.status, 422);
  assert.match(no.data.say, /could not be drawn, so it was not kept/);
  assert.deepEqual(kept(), [], "nothing was kept");
  const yes = await at.post({ page: { do: "keep", form: page("Morning") } });
  assert.equal(yes.status, 200, yes.data.say);
  assert.match(yes.data.html, /Morning/);
  assert.equal(kept().length, 1);
});
