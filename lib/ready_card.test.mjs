// What their LLM just wrote stands first on the screen they pressed Build it on (lib/owner_page.js readyCard). The names are invented.
import test from "node:test";
import assert from "node:assert/strict";
import { readyCard } from "./owner_page.js";

const P = (id, on, name = `Board ${id}`) => ({ id, name, does: "", on });
test("a piece nobody has turned on is said with its one way in, and one that is on is no news", () => {
  const html = readyCard({ pieces: [P("p1", false, "Booths & <crews>"), P("p2", true)] }); assert.equal(html.match(/<aside/g).length, 1); assert.match(html, /Booths &amp; &lt;crews&gt; is ready to try\./); assert.match(html, /class="ow-yes" href="#business\?piece=p1">Open it/);
});
test("staff are told of no draft, and a shop with none is told nothing", () => { assert.equal(readyCard({ seat: { map: true }, pieces: [P("p1", false)] }), ""); assert.equal(readyCard({}), ""); });
