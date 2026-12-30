/**
 * What the team answers on their own Today is an answer, and never closes a gap for the owner (lib/team_said.js), over the real route on an invented shop.
 * As a mouse-only walk found it on 2026-12-30: sales said "Buying elsewhere", and it left the owner's screens for a quarter with no name on it.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { appOf } from "../scripts/trial/serve.mjs";
import { byTeam } from "./team_said.js";

const app = await appOf({ key: "ashgrove", built: null }), cookies = {};
const door = async (as) => (cookies[as] ??= (await app.fetch(new Request(`http://127.0.0.1/${as ? `as/${as}` : ""}`))).headers.get("set-cookie").split(";")[0]);
const ask = async (body, as = "") => { const r = await app.fetch(new Request("http://127.0.0.1/api/owner", { method: body ? "POST" : "GET", headers: { cookie: await door(as), origin: "http://127.0.0.1", host: "127.0.0.1", "content-type": "application/json", "sec-fetch-site": "same-origin" }, ...(body ? { body: JSON.stringify(body) } : {}) })); return { status: r.status, ...(await r.json()) }; };
const onToday = (v, id) => [...(v.gaps ?? []), ...(v.restGaps ?? [])].find((g) => g.id === id), missing = (v, id) => (v.missing ?? v.path)?.gaps.find((g) => g.id === id);

test("sales answers a customer gone quiet: handled on their Today, still open on the owner's with who said what and when, until the owner settles it", async () => {
  const mine = (await ask(null, "sales")).view, owners = (await ask(null)).view, row = mine.gaps.find((g) => g.kind === "quiet" && onToday(owners, g.id)); assert.ok(row, "a customer gone quiet on both");
  const wasMissing = Boolean(missing(owners, row.id)), open = owners.gaps.length + (owners.moreGaps ?? 0);
  const said = await ask({ press: { gap: row.id, do: "heard", said: "elsewhere" } }, "sales"); assert.equal(said.status, 200, said.say);
  assert.ok(!onToday(said.view, row.id)); assert.equal(said.view.away.find((h) => h.id === row.id).state, "handled");
  const after = (await ask(null)).view, still = onToday(after, row.id); assert.ok(still, "still on the owner's Today"); assert.equal(after.gaps.length + (after.moreGaps ?? 0), open);
  assert.match(still.team.line, /^Sam in sales: buying elsewhere, \w+ \d+$/); assert.equal(Boolean(missing(after, row.id)), wasMissing);
  if (wasMissing) assert.match(missing(after, row.id).team.line, /buying elsewhere/);
  assert.ok(!(after.away ?? []).some((h) => h.id === row.id), "and not in the owner's Handled as if they had said it");
  const page = (await app.fetch(new Request("http://127.0.0.1/api/owner?business=", { headers: { cookie: await door("") } }))); assert.ok(page.ok);
  // a manager reads it the same way, and what a manager answers is no more the owner's than what sales does
  const m = (await ask(null, "manager")).view; assert.match(onToday(m, row.id)?.team?.line ?? "", /in sales: buying elsewhere/);
  const done = await ask({ press: { gap: row.id, do: "done" } }, "manager"); assert.equal(done.status, 200, done.say); assert.ok(!onToday(done.view, row.id));
  assert.match(onToday((await ask(null)).view, row.id).team.line, /your manager: handled/);
  // the owner settles it, and taking that back brings the answer back with it
  const own = await ask({ press: { gap: row.id, do: "done" } }); assert.equal(own.status, 200, own.say); assert.ok(!onToday(own.view, row.id)); assert.ok(own.view.away.some((h) => h.id === row.id)); assert.ok(!onToday((await ask(null, "sales")).view, row.id));
  const back = await ask({ press: { gap: row.id, do: "undo" } }); assert.equal(back.status, 200, back.say); assert.match(onToday(back.view, row.id).team.line, /your manager: handled/);
});

test("a manager can say a line is right, and it stays the owner's to settle whichever way it is sent", async () => {
  const m = (await ask(null, "manager")).view, odd = [...m.gaps, ...(m.restGaps ?? [])].find((g) => g.answer?.key); if (!odd) return;
  const before = (await app.store.inputs(app.id)).setup.right ?? [];
  assert.match((await ask({ join: { key: odd.answer.key, yes: true } }, "manager")).say, /Only the owner can settle/);
  assert.equal((await ask({ press: { gap: odd.id, do: "fine" } }, "manager")).status, 200);
  assert.deepEqual((await app.store.inputs(app.id)).setup.right ?? [], before); assert.match(onToday((await ask(null)).view, odd.id).team.line, /it's right/);
});

test("an answer from before names were kept is the owner's", () => { assert.equal(byTeam({ by: null }), false); assert.equal(byTeam({ by: { id: "owner" } }), false); assert.equal(byTeam({ by: { id: "p1" } }), true); assert.equal(byTeam({ by: { id: "p1" } }, "p1"), false); });
