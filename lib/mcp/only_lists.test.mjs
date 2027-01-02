// A shop that sent only the lists it keeps by hand, no invoices: its LLM reads every one of them. The shop and every name are invented.
import assert from "node:assert/strict";
import { test } from "node:test";
import { keptShop } from "../../scripts/trial/kept_shop.mjs";
import { assistant } from "../../scripts/trial/connector.mjs";
import { listen } from "../../scripts/trial/serve.mjs";

test("the connector answers a shop that sent lists and no invoices", async () => {
  const s = await keptShop((day) => ({ "Gate board.csv": `Job,Customer,Gate,Due\n${Array.from({ length: 8 }, (_, i) => `${i + 400},Alder Yard ${i},gate ${i},${day(i + 2)}`).join("\n")}\n` })), kind = await s.kindOf("Gate board.csv");
  const { server, url } = await listen(s.app, 0), ai = assistant(await s.app.connect(url.replace(/\/$/, ""))); await ai.start();
  try {
    const use = async (tool, args) => { const r = await ai.use(tool, args); assert.ok(r.ok, `${tool}: ${r.says}`); return r.says; };
    assert.match(await use("objects", { kind }), /8 jobs at [^]*Alder Yard 3/);
    // a day asked for with no sales file to count from is counted from today
    assert.match(await use("objects", { kind, where: [{ property: "due", op: "<=", value: "in 4 days" }] }), /3 jobs at/);
    const map = await use("map", {}); assert.match(map, new RegExp(`\\| ${kind} \\| 8 \\|`)); assert.doesNotMatch(map, /as of (—|null|undefined)/);
    const guide = await use("build_guide", {}); assert.match(guide, new RegExp(`${kind}: [^\\n]*8 of them`)); assert.doesNotMatch(guide, /No file of theirs is in yet|invoice export|up to null|up to undefined/);
    await use("recall", { question: "gate" });
    // what reads sales says where the lists are, and never sends the owner off for a file their lists don't need
    for (const [tool, args] of [["describe", {}], ["query", { table: "orders" }], ["readings", { which: ["stock"] }]]) { const r = await ai.use(tool, args); assert.match(r.says, new RegExp(`The lists they sent need none, and are on their map: ${kind}\\. Read those with map and objects`), tool); assert.doesNotMatch(r.says, /sign in|ask them/, tool); }
  } finally { server.close(); }
});
