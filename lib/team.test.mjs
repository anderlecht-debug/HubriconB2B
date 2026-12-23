// The call teams: what a lead types, what a list row becomes, the private links, the door, and the pages. How the
// numbers are handed out is in the database, and scripts/team-db.test.mjs holds that on a real one.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dialerCsv, firstName, makerOf, morningNote, namesIn, orderOf, readMakers, zoneOf } from "./team.js";
import { linkToken, readLink } from "./team_link.js";
import { linksOf } from "./team_data.js";
import { handleTeam } from "./team_route.js";
import { handleAdmin } from "./admin_route.js";
import { inOrder, leadPage, openRows, repPage, teamsRoom } from "./team_page.js";
import { adminPage } from "./admin_page.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const NOW = new Date("2026-12-22T15:20:00Z");   // Tuesday, 9:20 in the morning in Texas
const SECRET = "a-test-secret";
const T1 = "11111111-1111-4111-8111-111111111111", T2 = "22222222-2222-4222-8222-222222222222", ANA = "33333333-3333-4333-8333-333333333333", BEN = "44444444-4444-4444-8444-444444444444", N1 = "55555555-5555-4555-8555-555555555555";

test("the names a lead pastes: a line each, numbered or bulleted, or commas; nobody twice", () => {
  assert.deepEqual(namesIn("Ana Ruiz\n 2. Marcus  Hill\n- Priya Shah\n\nana ruiz\n123"), ["Ana Ruiz", "Marcus Hill", "Priya Shah"]);
  assert.deepEqual(namesIn("Ana, Ben; Zoë"), ["Ana", "Ben", "Zoë"]);
  assert.deepEqual(namesIn(""), []);
});

test("a list's row: the number, the name to ask for, and the time zone", () => {
  const { rows, skipped } = readMakers('\uFEFFCompany,Phone,Contact,Role,City,State,Zip,Makes,Employees,Website,Email,Wave,How sure\r\n"Bluff ""Best"" Gear, Inc",+12542000001,Ana Ortega,Owner,Waco,TX,79901,Gears,"1,200",http://x.example/,a@x.example,A,Confirmed\r\nNo Phone,,,,Waco,TX,,,,,,B,Likely\r\nSame,2542000001,,,Waco,TX,,,,,,B,Likely\r\n');
  assert.equal(rows.length, 1);
  assert.equal(skipped, 2);
  assert.ok(!JSON.stringify(rows).includes("a@x.example"), "an email is not what a caller needs, so it is not taken");
  const m = makerOf(rows[0]);
  assert.deepEqual([m.business, m.phone, m.owner_first, m.employees, m.tz], ['Bluff "Best" Gear, Inc', "2542000001", "Ana", 1200, "America/Denver"]);
  assert.match(readMakers("Name,Number\na,b").say, /Company, Phone and State/);
  for (const bad of [{}, { phone: "123", business: "x", state: "TX" }, { phone: "2542000001", business: "x", state: "ZZ" }, { phone: "2542000001", state: "TX" }]) assert.equal(makerOf(bad), null);
  assert.equal(makerOf({ phone: "2542000001", business: "x", state: "TX", website: "javascript:alert(1)" }).website, null);
  assert.deepEqual([zoneOf("FL", "32501"), zoneOf("FL", "33101"), zoneOf("CA"), zoneOf("WI")], ["America/Chicago", "America/New_York", "America/Los_Angeles", "America/Chicago"]);
  assert.deepEqual([firstName("Koss Holdings LLC"), firstName("J Koss"), firstName("Koss"), firstName("Joseph D Koss Jr")], [null, null, null, "Joseph"]);
});

test("no shop is put last for being small, or for a size nobody published: every size is in the first numbers handed out", () => {
  const sizes = [2, 12, 60, 180, ""], n = 2000;
  const rows = sizes.flatMap((employees, s) => Array.from({ length: n }, (_, i) => makerOf({ phone: `2${s}4${2000000 + i * 7}`, business: "x", state: "TX", employees, sure: "Confirmed", wave: ["F", "A", "A", "A", "E"][s] })));
  const first = rows.sort((a, b) => b.priority - a.priority || (a.phone < b.phone ? -1 : 1)).slice(0, 1000);
  for (const employees of [2, 12, 60, 180, null]) {
    const share = first.filter((r) => r.employees === employees).length / first.length;
    assert.ok(share > 0.15 && share < 0.25, `${employees ?? "unknown"}: ${share}, and an even share is 0.2`);
  }
});

test("the order: a name and a sure manufacturer come earlier more often, a firm over 250 less often, and one row always lands in one place", () => {
  const mean = (r) => Array.from({ length: 2000 }, (_, i) => orderOf({ phone: String(2542000000 + i), employees: 3, ...r })).reduce((a, b) => a + b, 0) / 2000;
  const plain = mean({}), named = mean({ contact: "Ana Ruiz" }), both = mean({ contact: "Ana Ruiz", sure: "Confirmed" }), big = mean({ employees: 400 });
  assert.ok(big < plain && plain < named && named < both, `${[big, plain, named, both]}`);
  assert.equal(orderOf({ phone: "2542000001" }), orderOf({ phone: "2542000001" }));
  for (let i = 0; i < 2000; i++) { const o = orderOf({ phone: String(3302000000 + i), employees: 900 }); assert.ok(Number.isInteger(o) && o >= 0 && o <= 100); }
});

test("the file for a dialer: whose each number is, and no cell a spreadsheet would run", () => {
  const csv = dialerCsv([{ rep: "Ana", numbers: [{ business: "=HYPERLINK(1)", phone: "2542000001", owner: "Hill, Ben", city: "Waco", state: "TX" }] }]).split("\r\n");
  assert.equal(csv[0], "Rep,Company,Phone,Contact,Role,City,State,Makes,Employees,Website");
  assert.equal(csv[1], `Ana,'=HYPERLINK(1),+12542000001,"Hill, Ben",,Waco,TX,,,`);
});

test("a private link opens for the one it was made for, and a changed one opens nothing", () => {
  const t = linkToken(SECRET, { kind: "lead", id: T1, no: 3 });
  assert.deepEqual(readLink(SECRET, t), { kind: "lead", id: T1, no: 3 });
  assert.equal(readLink("another", t), null);
  for (let i = 0; i < t.length - 1; i += 6) assert.equal(readLink(SECRET, t.slice(0, i) + (t[i] === "A" ? "B" : "A") + t.slice(i + 1)), null, `changed at ${i}`);
  for (const bad of [null, "", "x", `${t}x`]) assert.equal(readLink(SECRET, bad), null);
});

/** Two teams, a person on each, and a number that is Ana's. */
function world() {
  const log = [], teams = { [T1]: { id: T1, name: "Team 1", lead_name: "Dana", states: ["TX"], link_no: 1 }, [T2]: { id: T2, name: "Team 2", lead_name: "Sam", states: ["OH"], link_no: 1 } };
  const reps = [{ id: ANA, team_id: T1, name: "Ana Ruiz", link_no: 1 }, { id: BEN, team_id: T2, name: "Ben Hill", link_no: 1 }];
  const lead = { id: N1, business: "Bluff Gear", phone: "2542000001", owner_first: "Rosa", owner_name: "Rosa Nowak", tz: "America/Chicago", state: "TX", attempts: 0, pickups: 0, status: "new" };
  const store = {
    team: async (id) => teams[id] ?? null, teams: async () => Object.values(teams), reps: async (t) => reps.filter((r) => !t || r.team_id === t), rep: async (id) => reps.find((r) => r.id === id) ?? null,
    give: async (...a) => { log.push(["give", ...a]); }, day: async () => [{ rep_id: ANA, numbers: "300", called: "2", talked: "1", booked: "0" }], left: async () => [{ state: "TX", numbers: "900" }],
    numbers: async (r) => (r === ANA ? [lead] : []), calls: async () => [], isTheirs: async (r, l) => r === ANA && l === N1,
    addReps: async (t, names) => { for (const name of names) reps.push({ id: crypto.randomUUID(), team_id: t, name, link_no: 1 }); }, letGo: async (ids) => { log.push(["letGo", ...ids]); for (const id of ids) reps.splice(reps.findIndex((r) => r.id === id), 1); },
    filed: async (...a) => { log.push(["filed", ...a]); }, stop: async (p) => { log.push(["stop", p]); }, addMakers: async (rows) => rows.length,
    addTeam: async (row) => { const t = { id: crypto.randomUUID(), link_no: 1, ...row }; teams[t.id] = t; return t; }, putTeam: async (id, row) => Object.assign(teams[id], row), newLink: async (t) => { teams[t.id].link_no++; }, endTeam: async (id) => { delete teams[id]; },
  };
  const caller = { lead: async () => lead, save: async (id, done) => { log.push(["save", id, done]); }, settings: async () => ({}), addMeet: async (m) => { log.push(["meet", m]); return { id: N1, ...m }; }, event: async () => {} };
  const links = linksOf(SECRET, "https://x.example");
  const ask = async (link, body = null, q = "") => {
    const r = await handleTeam(new Request(`https://x.example/api/team${q}`, { method: body ? "POST" : "GET", headers: link ? { "x-link": link.split("#")[1] } : {}, ...(body ? { body: JSON.stringify(body) } : {}) }), { store, caller, secret: SECRET, links, now: () => NOW });
    return { status: r.status, ...(await r.json()) };
  };
  return { log, teams, reps, store, links, ask, dana: links.lead(teams[T1]), ana: links.rep(reps[0]) };
}

test("a lead's door: their own team, filled for today on opening; nothing of another team's", async () => {
  const w = world();
  const { lead } = await w.ask(w.dana);
  assert.deepEqual(w.log[0], ["give", T1, "2026-12-22", 300]);
  assert.deepEqual(lead.reps.map((r) => [r.name, r.numbers, r.called]), [["Ana Ruiz", 300, 2]]);
  assert.match(morningNote(lead), /^Call lists for Tuesday, December 22\..*\nAna Ruiz: https:\/\/x\.example\/team#/);
  assert.equal((await w.ask(w.dana, null, `?rep=${ANA}`)).list.numbers.length, 1);
  for (const [body, q] of [[null, `?rep=${BEN}`], [{ remove: BEN }, ""], [{ filed: BEN }, ""], [{ remove: "x" }, ""]]) assert.equal((await w.ask(w.dana, body, q)).status, 404);
  assert.ok(!w.log.some(([k]) => k === "letGo" || k === "filed"));
  const added = await w.ask(w.dana, { add: "Tom Becker\nana ruiz" });
  assert.deepEqual(added.lead.reps.map((r) => r.name), ["Ana Ruiz", "Tom Becker"]);
  assert.match((await w.ask(w.dana, { add: "Ana Ruiz" })).say, /already/);
  assert.match((await w.ask(w.dana, { add: Array.from({ length: 50 }, (_, i) => `Rep ${i} x`).join("\n") })).say, /holds 40/);
  assert.equal((await w.ask(w.dana, { stop: "(254) 200-0001" })).stopped, "(254) 200-0001");
  assert.equal((await w.ask(w.dana, { stop: "12" })).status, 422);
});

test("a rep's door: their own numbers only, and a call and a demo that carry their name", async () => {
  const w = world();
  assert.equal((await w.ask(w.ana)).rep.numbers[0].business, "Bluff Gear");
  assert.equal((await w.ask(w.links.rep(w.reps[1]), { call: { lead: N1, outcome: "no_answer" } })).status, 404, "a number that isn't theirs");
  assert.equal((await w.ask(w.ana, { add: "Someone" })).status, 422, "a rep adds nobody");
  assert.equal((await w.ask(w.ana, { remove: ANA })).status, 422);
  assert.equal((await w.ask(w.ana, { call: { lead: N1, outcome: "sold" } })).status, 422);
  assert.equal((await w.ask(w.ana, { call: { lead: N1, outcome: "callback", callbackAt: "2026-12-01T15:00:00Z" } })).status, 422, "a call back in the past");
  assert.ok(!w.log.some(([k]) => k === "save"));
  assert.equal((await w.ask(w.ana, { call: { lead: N1, outcome: "meet_booked", meet: { at: "2026-12-23T20:00:00Z", email: "rosa@example.com" } } })).status, 200);
  assert.equal(w.log.find(([k]) => k === "save")[2].attempt.rep_id, ANA);
  assert.equal(w.log.find(([k]) => k === "meet")[1].rep_id, ANA);
  await w.ask(w.ana, { filed: BEN });
  assert.deepEqual(w.log.at(-1), ["filed", ANA, "2026-12-22"], "a rep's file is their own, whoever they name");
});

test("no link, a made-up one, a replaced one, someone who left, a team that stopped: nothing opens", async () => {
  const w = world();
  assert.equal((await w.ask(null)).status, 401);
  assert.equal((await w.ask(`#${"A".repeat(55)}`)).status, 401);
  w.teams[T1].link_no = 2;
  assert.equal((await w.ask(w.dana)).status, 401);
  assert.equal((await w.ask(w.ana)).status, 200, "the reps' links are their own");
  delete w.teams[T1];
  assert.equal((await w.ask(w.ana)).status, 401);
  w.reps.length = 0;
  assert.equal((await w.ask(w.ana)).status, 401);
});

test("Hagen's Teams room: only a founder makes, changes or stops a team, or adds a list", async () => {
  const w = world();
  const ask = async (body, gate = "ok", origin = "https://www.hubricon.com") => {
    const r = await handleAdmin(new Request(`https://www.hubricon.com/api/admin${body ? "" : "?room=teams"}`, { method: body ? "POST" : "GET", headers: { host: "www.hubricon.com", origin }, ...(body ? { body: JSON.stringify(body) } : {}) }),
      { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "x" }, access: async () => gate, teams: w.store, links: w.links, now: () => NOW });
    return { status: r.status, ...(await r.json()) };
  };
  for (const gate of ["signin", "none"]) for (const body of [null, { team: { name: "x" } }, { makers: [] }]) assert.ok([401, 403].includes((await ask(body, gate)).status));
  assert.equal((await ask({ teamEnd: T1 }, "ok", "https://elsewhere.example")).status, 403);
  assert.deepEqual((await ask(null)).teams.teams.map((t) => [t.name, t.people.map((p) => p.name), t.numbers, t.left]), [["Team 1", ["Ana Ruiz"], 300, 900], ["Team 2", ["Ben Hill"], 0, 0]]);
  assert.match((await ask({ team: { name: "Team 3", lead: " " } })).say, /who leads/);
  // a lead's name is enough: named after them, on every list, and a state nobody has is no state at all
  const quick = (await ask({ team: { lead: "Lou Reyes", states: ["ZZ"] } })).teams.teams.at(-1);
  assert.deepEqual([quick.name, quick.every, quick.people], ["Lou's team", true, []]);
  // people put on and taken off, only on the team they are on
  const on = (await ask({ teamAdd: { team: quick.id, names: "Kim\nLee" } })).teams.teams.at(-1).people;
  assert.deepEqual(on.map((p) => p.name), ["Kim", "Lee"]);
  assert.equal((await ask({ repOff: { team: T1, rep: on[0].id } })).status, 404);
  assert.deepEqual((await ask({ repOff: { team: quick.id, rep: on[0].id } })).teams.teams.at(-1).people.map((p) => p.name), ["Lee"]);
  assert.equal((await ask({ teamAdd: { names: "Kim" } })).status, 404);
  assert.equal((await ask({ teamAdd: { team: quick.id, names: " " } })).status, 422);
  const made = (await ask({ team: { name: "Team 3", lead: "Lou", states: ["TX", "TX"], names: "Kim\nLee" } })).teams.teams.at(-1);
  assert.deepEqual([made.name, made.people.length, made.states], ["Team 3", 2, ["TX"]]);
  assert.notEqual((await ask({ teamLink: T1 })).teams.teams[0].link, w.dana);
  assert.equal((await ask({ teamEnd: N1 })).status, 404);
  assert.deepEqual(await ask({ makers: [{ phone: "2542000009", business: "x", state: "TX" }, { phone: "1" }] }), { status: 200, added: 1, read: 1 });
  assert.equal((await ask({ makers: Array(1001).fill({}) })).status, 422);
});

const n = (id, x = {}) => ({ id, business: `Shop ${id}`, phone: "2542000001", tz: "America/Chicago", state: "TX", outcome: null, callAt: null, tried: 0, ...x });
test("the order to call in: what is due, who is open now, who is shut, and nobody already called", () => {
  const rows = [n("shut", { tz: "America/Los_Angeles" }), n("open"), n("later", { callAt: "2026-12-22T20:00:00Z" }), n("due", { callAt: "2026-12-22T15:00:00Z" }), n("done", { outcome: "no_answer" }), n("again", { outcome: "callback", callAt: "2026-12-22T15:10:00Z" })];
  assert.deepEqual(inOrder(rows, NOW).map((x) => x.id), ["due", "again", "open", "shut", "later"]);
  assert.equal(openRows(rows, NOW).length, 5);
});

test("the pages: names are escaped, every control is handled, and the flow stands on the page with no line to read", async () => {
  const w = world(), { lead } = await w.ask(w.dana), rep = (await w.ask(w.ana)).rep;
  rep.numbers.push(n("two", { business: "<b>x</b>", outcome: "voicemail", website: "https://x.example/", notes: "a\nb" }));
  const drawn = [leadPage(lead), leadPage({ ...lead, reps: [] }), repPage(rep, { now: NOW }), ...["callback", "meet_booked", "dnc"].map((panel) => repPage(rep, { now: NOW, panel }))].join("");
  assert.ok(!drawn.includes("<b>x</b>") && drawn.includes("&lt;b&gt;x&lt;/b&gt;"));
  assert.ok(!/\[your name\]|The script/.test(drawn));
  // the five steps are on the page, the demo is saved from inside the last one, and whose words they are is known
  const one = repPage(rep, { now: NOW });
  assert.equal((one.match(/<li><button type="button" data-flow=/g) ?? []).length, 5);
  assert.match(repPage(rep, { now: NOW, step: 4 }), /data-flow-at="demo"[\s\S]*data-meet-form/);
  assert.equal(rep.id, ANA);
  assert.match(repPage(rep, { now: NOW, step: 1, words: { intro: "Hey, <i>Ana</i> here" } }), /Hey, &lt;i&gt;Ana&lt;\/i&gt; here/);
  assert.ok(!/quota|required|you must|hours (?:worked|logged)/i.test(one.replace(/<[^>]+>/g, " ")), "offered, never required");
  // nobody picked up is one press from the number, before the flow; how a call ended comes after it
  assert.ok(one.indexOf('data-mark="no_answer"') < one.indexOf("data-flow-at") && one.indexOf("data-flow-at") < one.indexOf('data-mark="not_interested"'));
  const shown = new Set(["data-l", "data-rep", "data-number", "data-flow-at"]), app = read("assets/team-app.js"), all = (h) => [...new Set(h.match(/data-[a-z-]+(?=[\s>=])/g))];
  for (const c of all(drawn).filter((x) => !shown.has(x))) assert.ok(app.includes(`[${c}]`) || app.includes(`has("${c.slice(5)}")`), `assets/team-app.js handles ${c}`);
  const view = { day: "2026-12-22", perDay: 300, left: [{ state: "TX", name: "Texas", numbers: 900 }], teams: [{ id: T1, name: "Team 1", lead: "Dana", states: ["TX", "OH"], every: false, people: [{ id: "r1", name: "Ana <i>", numbers: 300, called: 0, talked: 0, booked: 0, week: { called: 4, talked: 1, booked: 0 }, link: w.ana }], numbers: 300, called: 0, talked: 0, booked: 0, left: 900, link: w.dana }] };
  const room = teamsRoom(view) + teamsRoom(view, { edit: T1 }) + teamsRoom(view, { add: T1 }) + teamsRoom({ ...view, left: [], teams: [] }), admin = read("assets/admin-app.js");
  assert.match(room, /900 numbers nobody has yet: 3 days of new ones for 1 person/);
  for (const c of all(room).filter((x) => !["data-l", "data-team", "data-id", "data-lists"].includes(x))) assert.ok(admin.includes(`[${c}]`), `assets/admin-app.js handles ${c}`);
  assert.match(adminPage(null, { room: "teams", teams: view }), /aria-current="page">Team</);
  // a page anyone with the link can open says no price and no commission
  assert.doesNotMatch(drawn, /\$\s?\d/);
});
