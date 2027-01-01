// What an owner types is never cut (docs/build/BUILD.md): the box takes it, the clipboard and the connector's guide hand over every word of it, and past
// what it takes nothing is kept and they are told so, never the first part of it quietly.
import test from "node:test";
import assert from "node:assert/strict";
import { appOf, listen } from "../scripts/trial/serve.mjs";
import { assistant } from "../scripts/trial/connector.mjs";
import { MOST_SAID, tooLong } from "./said_most.js";
import { readGap } from "./owner_gaps.js";
import { requestOf } from "./gaps_now.js";
import { sayForm } from "./onboarding_page.js";
import { askScreen } from "./build_stage.js";
import { handed } from "./built_page.js";

const LONG = `${Array.from({ length: 60 }, (_, i) => `Bolt ${i + 1} has a flame certificate that runs out before the job it is cut for is due.`).join(" ")} The last thing I said is about the van on Tuesday.`.slice(-3900).trim();
async function on() {
  const app = await appOf({}), { server, url } = await listen(app, 0), base = url.replace(/\/$/, ""); test.after(() => server.close());
  const cookie = (await fetch(base)).headers.get("set-cookie").split(";")[0];
  const ask = async (body) => { const r = await fetch(`${base}/api/owner`, { method: "POST", headers: { "content-type": "application/json", cookie, origin: base, "sec-fetch-site": "same-origin" }, body: JSON.stringify(body) }); return { status: r.status, data: await r.json() }; };
  return { app, ask, connect: async () => { const ai = assistant(await app.connect(base)); await ai.start(); return ai; } };
}

test("four thousand characters go from the box to their own LLM with the last word on", async () => {
  assert.ok(MOST_SAID >= 4000 && LONG.length > 3000);
  const w = await on(), { status, data } = await w.ask({ gap: { do: "say", words: LONG } });
  assert.equal(status, 200); assert.equal(data.give.words, LONG);
  assert.ok(handed(data.give).includes(LONG), "the clipboard");
  assert.equal((await w.app.store.inputs(w.app.id)).setup.gaps.at(-1).words, LONG, "the request kept");
  assert.ok((await (await w.connect()).use("build_guide")).says.includes(LONG), "what the connector's guide hands over");
});

test("past that it says by how much, on the server too, and keeps none of it", async () => {
  const over = `${"word ".repeat(MOST_SAID / 5)}and more`, w = await on(), { status, data } = await w.ask({ gap: { do: "say", words: over } });
  assert.equal(status, 422); assert.match(data.say, /takes 4,000 characters.*8 over/); assert.equal((await w.app.store.inputs(w.app.id)).setup.gaps.length, 0);
  assert.equal(tooLong(LONG), ""); assert.equal(readGap(over).say, tooLong(over));
});

test("no box an owner says something in stops taking letters by itself: each one knows how many it takes", async () => {
  const room = askScreen({ open: true, tries: [], middle: "" });
  for (const html of [sayForm(), room]) { const box = /<textarea[^>]*data-gap-words[^>]*>/.exec(html)[0]; assert.doesNotMatch(box, /maxlength/); assert.match(box, new RegExp(`data-most="${MOST_SAID}"`)); }
});

test("a gap the map found goes with everything it says", () => {
  const says = Array.from({ length: 12 }, (_, i) => `Skid number ${i + 1} is on the board with a day and no one on it.`).join(" ");
  assert.equal(requestOf({ words: ["Skids are tracked by hand on Skid build board.xlsx.", says, "Its columns: Skid, Customer, Due."] }), `Skids are tracked by hand on Skid build board.xlsx. ${says} Its columns: Skid, Customer, Due.`);
});
