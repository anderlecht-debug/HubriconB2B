// An open screen knows it is out of date (assets/made.js): a look answers with what is on, waiting and taken out, and the page was drawn from the same
// words. Until 2026-12-30 a gap's Build it never showed what was written for it, and Build said "Running" of software taken out, until a reload.
import { test } from "node:test";
import assert from "node:assert/strict";
import { appOf, listen } from "../../scripts/trial/serve.mjs";
import { assistant } from "../../scripts/trial/connector.mjs";
import { newStore } from "../../scripts/trial/built_stores.mjs";
import { standsAs } from "./requests.js";

const FILES = { "manifest.json": JSON.stringify({ name: "Rack book", does: "Keeps what is entered.", adds: [{ id: "bolt", name: "Bolt", plural: "Bolts", means: "one bolt", key: "bolt", properties: { bolt: { type: "text", means: "which" } } }], changes: [{ kind: "bolt", may: ["add"], roles: [] }], open_to: [] }), "index.html": "<main><p>Racks.</p></main>", "app.js": "await hub.ready;" };

test("a look and the page's own view say the same until something is written, turned on, tied, taken out or put back, and then differ", async (t) => {
  const app = await appOf({ built: newStore({ sharing: false }) }), { server, url } = await listen(app, 0), base = url.replace(/\/$/, ""); t.after(() => server.close());
  const cookie = (await fetch(`${base}/`, { redirect: "manual" })).headers.get("set-cookie").split(";")[0];
  const ask = async (body) => (await fetch(`${base}/api/owner`, body ? { method: "POST", headers: { "content-type": "application/json", cookie, origin: base, "sec-fetch-site": "same-origin" }, body: JSON.stringify(body) } : { headers: { cookie } })).json();
  const look = async (piece = "") => (await ask({ made: { do: "look", piece } })).stands, drawn = async () => (await ask()).view.stands, ai = assistant(await app.connect(base)); await ai.start();
  let was = await drawn(); assert.equal(was, ""); assert.equal(await look(), was);
  const moves = {
    written: () => ai.use("software_write", { files: FILES }), on: async () => { const { said } = await ask({ made: { do: "open", piece: "p1", draft: true } }); return ask({ made: { do: "on", piece: "p1", n: 1, seen: said?.seen } }); },
    out: () => ask({ made: { do: "out", piece: "p1" } }), back: () => ask({ made: { do: "back", piece: "p1" } }),
  };
  for (const [what, act] of Object.entries(moves)) {
    const did = await act(), now = await look(what === "written" ? "new" : "p1");
    assert.notEqual(now, was, `${what}: the page that is open hears of it: ${JSON.stringify(did).slice(0, 300)}`);
    assert.equal(await drawn(), now, `${what}: the page drawn again is up to date, so it is drawn once`); was = now;
  }
});
test("which request a piece is for is part of it, and what is typed in it isn't", () => {
  const p = { id: "p1", on: 1, draft: null, asked: [{ text: "x", request: "a" }] };
  assert.notEqual(standsAs([p]), standsAs([{ ...p, asked: [{ text: "x", not: ["a"] }] }]));
  assert.equal(standsAs([p]), standsAs([{ ...p, changed_at: "2026-12-30T00:00:00Z" }]));
  assert.equal(standsAs([p, { id: "p2", draft: 1 }]), standsAs([{ id: "p2", draft: 1 }, p]));
});
