/**
 * What the team answers on their own Today is an answer, and never closes a gap for the owner (lib/team_said.js), over the real route on an invented shop.
 * As a mouse-only walk found it on 2026-12-30: sales said "Buying elsewhere", and it left the owner's screens for a quarter with no name on it.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { appOf } from "../scripts/trial/serve.mjs";
import { oldGaps } from "../scripts/trial/old_gaps.mjs";
import { byTeam } from "./team_said.js";

const app = await appOf({ key: "ashgrove", built: null }), cookies = {};
const door = async (as) => (cookies[as] ??= (await app.fetch(new Request(`http://127.0.0.1/${as ? `as/${as}` : ""}`))).headers.get("set-cookie").split(";")[0]);
const ask = async (body, as = "") => { const r = await app.fetch(new Request("http://127.0.0.1/api/owner", { method: body ? "POST" : "GET", headers: { cookie: await door(as), origin: "http://127.0.0.1", host: "127.0.0.1", "content-type": "application/json", "sec-fetch-site": "same-origin" }, ...(body ? { body: JSON.stringify(body) } : {}) })); return { status: r.status, ...(await r.json()) }; };
/** What the kept code works out for one person: it is on no screen since 2026-12-31 (docs/build/GAPS.md), and what was answered to it before then is kept as it was. */
const found = async (me) => { const day = (await ask(null)).view.calendar, g = oldGaps(await app.store.inputs(app.id), { day, me }); return { open: [...g.gaps, ...g.rest], away: g.away }; };
const IDS = {}, idOf = async (role) => (IDS[role] ??= (await app.store.inputs(app.id)).setup.handled.at(-1).by.id);
const at = (v, id) => v.open.find((g) => g.id === id);

test("what a customer's silence says is on nobody's Today; sales' answer to it, sent from a screen drawn before, is kept as the team's and never as the owner's", async () => {
  const row = (await found(null)).open.find((g) => g.kind === "quiet"); assert.ok(row, "one gone quiet");
  for (const as of ["", "sales", "manager"]) { const v = (await ask(null, as)).view; assert.ok(!JSON.stringify(v).includes(row.id), as); assert.equal(v.away, undefined, as); }
  const said = await ask({ press: { gap: row.id, do: "heard", said: "elsewhere" } }, "sales"); assert.equal(said.status, 200, said.say); assert.ok(!JSON.stringify(said.view).includes(row.id));
  const sales = await idOf("sales"), theirs = await found(sales); assert.ok(!at(theirs, row.id)); assert.equal(theirs.away.find((h) => h.id === row.id).done.state, "handled");
  const still = at(await found("owner"), row.id); assert.ok(still, "still open to the owner"); assert.match(still.team.line, /^Sam in sales: buying elsewhere, \w+ \d+$/);
  // what a manager answers is no more the owner's than what sales does
  const done = await ask({ press: { gap: row.id, do: "done" } }, "manager"); assert.equal(done.status, 200, done.say);
  assert.match(at(await found("owner"), row.id).team.line, /your manager: handled/);
  // the owner settles it, and taking that back brings the answer back with it
  const own = await ask({ press: { gap: row.id, do: "done" } }); assert.equal(own.status, 200, own.say); assert.ok(!at(await found("owner"), row.id)); assert.ok(!at(await found(sales), row.id));
  const back = await ask({ press: { gap: row.id, do: "undo" } }); assert.equal(back.status, 200, back.say); assert.match(at(await found("owner"), row.id).team.line, /your manager: handled/);
});

test("a manager can say a line is right, and it stays the owner's to settle whichever way it is sent", async () => {
  const odd = (await found(null)).open.find((g) => g.answer?.key); if (!odd) return;
  const before = (await app.store.inputs(app.id)).setup.right ?? [];
  assert.match((await ask({ join: { key: odd.answer.key, yes: true } }, "manager")).say, /Only the owner can settle/);
  assert.equal((await ask({ press: { gap: odd.id, do: "fine" } }, "manager")).status, 200);
  assert.deepEqual((await app.store.inputs(app.id)).setup.right ?? [], before); assert.match(at(await found("owner"), odd.id).team.line, /it's right/);
});

test("an answer from before names were kept is the owner's", () => { assert.equal(byTeam({ by: null }), false); assert.equal(byTeam({ by: { id: "owner" } }), false); assert.equal(byTeam({ by: { id: "p1" } }), true); assert.equal(byTeam({ by: { id: "p1" } }, "p1"), false); });
