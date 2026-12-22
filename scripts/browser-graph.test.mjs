// Every script a served page loads, and everything those scripts import, is something a browser can load: a file
// this site serves, never a Node built-in ("node:crypto"), a package name, or a folder Vercel is told not to deploy.
//
// Why it is held: a browser fetches a module's whole import graph before it runs a line of it, and stops at the first
// module it cannot fetch. One import of a server module, however small the thing imported, leaves the page with no
// script at all. On 2026-12-04 the owner app's page took two words (a button's label) from lib/owner_mcp.js, which
// also makes keys with node:crypto, and hubricon.com/app showed nothing in any browser. The unit tests passed and
// the stills were drawn without the script, so nothing saw it until the close was walked in a real browser
// (scripts/pages-open.mjs opens every page in one).
//   node --test scripts/
import { test } from "node:test";
import assert from "node:assert/strict";
import { graphOf, entries, importsOf, pages, read, resolve, served } from "./browser-graph.mjs";

const ALL = pages();

test("every script a served page loads, and everything it imports, is a file a browser can fetch from this site", () => {
  assert.ok(ALL.length >= 15, `the site's pages are found: ${ALL.length}`);
  for (const must of ["index.html", "start.html", "app.html", "book.html", "admin.html", "team.html"]) assert.ok(ALL.includes(must), `${must} is checked`);
  const scripted = ALL.filter((p) => entries(p).length);
  assert.ok(scripted.length >= 6, `pages with a script of their own: ${scripted.length}`);
  for (const page of scripted) {
    const { modules, problems } = graphOf(page);
    assert.deepEqual(problems, [], `${page} would load no script at all:\n  ${problems.join("\n  ")}`);
    assert.ok(modules.length >= 1, `${page} reaches its script`);
  }
});

test("the owner app's page reaches its panels and nothing that runs on the server", () => {
  const { modules, problems } = graphOf("app.html");
  assert.deepEqual(problems, []);
  for (const m of ["assets/owner-app.js", "lib/owner_page.js", "lib/tree.js"]) assert.ok(modules.includes(m), `${m} is loaded`);
  // the modules that hold keys, tokens, the database or Stripe are the server's: none is in the page's graph
  for (const m of ["lib/owner_mcp.js", "lib/mcp/keys.js", "lib/checkout.js", "lib/token.js", "lib/sitting.js", "lib/owner_route.js", "lib/agent_store.js", "lib/provision.js"]) {
    assert.ok(!modules.includes(m), `${m} stays on the server`);
  }
  // the two words the page shows for "Connect your LLM" come from a module with nothing else in it
  assert.match(read("lib/owner_page.js"), /import \{ LABEL as MCP_LABEL, UNDER as MCP_UNDER \} from "\.\/owner_mcp_words\.js";/);
  assert.deepEqual(importsOf(read("lib/owner_mcp_words.js")), []);
});

test("the private page's page reaches the caller and a client's tree, and nothing that runs on the server", () => {
  const { modules, problems } = graphOf("admin.html");
  assert.deepEqual(problems, []);
  for (const m of ["assets/admin-app.js", "assets/admin-api.js", "lib/admin_page.js", "lib/caller.js", "lib/owner_page.js"]) assert.ok(modules.includes(m), `${m} is loaded`);
  // the demo takes one figure from lib/admin.js, which took the stale-file days from the owner's view builder
  // (lib/owner.js, the server's): those days live in a file of their own now
  for (const m of ["lib/owner.js", "lib/owner_mcp.js", "lib/agent.js", "lib/checkout.js", "lib/admin_route.js"]) {
    assert.ok(!modules.includes(m), `${m} stays on the server`);
  }
  assert.match(read("lib/admin.js"), /import \{ STALE_AFTER_DAYS \} from "\.\/stale\.js";/);
  assert.deepEqual(importsOf(read("lib/stale.js")), []);
});

test("a team's page reaches the caller's script, and nothing that runs on the server", () => {
  const { modules, problems } = graphOf("team.html");
  assert.deepEqual(problems, []);
  for (const m of ["assets/team-app.js", "lib/team_page.js", "lib/closers_page.js", "lib/team.js", "lib/caller.js"]) assert.ok(modules.includes(m), `${m} is loaded`);
  for (const m of ["lib/team_data.js", "lib/closers.js", "lib/team_link.js", "lib/team_route.js", "lib/caller_data.js", "lib/admin_route.js"]) {
    assert.ok(!modules.includes(m), `${m} stays on the server`);
  }
});

test("the demo's page reaches the offer, the sample app and the private page's session, and nothing that runs on the server", () => {
  const { modules, problems } = graphOf("demo.html");
  assert.deepEqual(problems, []);
  for (const m of ["assets/demo-app.js", "assets/admin-api.js", "lib/demo.js", "lib/demo_script.js", "lib/demo_page.js", "lib/own_intents.js", "lib/owner_page.js", "lib/meet.js", "lib/motion.js"]) assert.ok(modules.includes(m), `${m} is loaded`);
  for (const m of ["lib/owner.js", "lib/owner_mcp.js", "lib/agent.js", "lib/checkout.js", "lib/admin_route.js", "lib/token.js"]) {
    assert.ok(!modules.includes(m), `${m} stays on the server`);
  }
});

test("the check itself: a Node built-in, a package name, a missing file and an undeployed folder are each caught", () => {
  assert.deepEqual(importsOf('import { a } from "./a.js";\nexport { b } from "/lib/b.js";\nimport "./c.js";\nconst t = () => import("/lib/d.js");\nimport {\n  e,\n  f,\n} from "node:crypto";\n').map((i) => i.spec),
    ["./a.js", "/lib/b.js", "node:crypto", "./c.js", "/lib/d.js"]);
  assert.match(resolve("node:crypto", "lib/x.js").cannot, /Node's own/);
  assert.match(resolve("@supabase/supabase-js", "lib/x.js").cannot, /package name/);
  assert.deepEqual(resolve("./keys.js", "lib/mcp/tools.js"), { path: "lib/mcp/keys.js" });
  assert.deepEqual(resolve("../token.js", "lib/mcp/tools.js"), { path: "lib/token.js" });
  assert.deepEqual(resolve("/lib/tree.js", "assets/start.js"), { path: "lib/tree.js" });
  assert.deepEqual(resolve("https://esm.sh/x", "assets/a.js"), { external: "https://esm.sh/x" });
  assert.equal(served("scripts/visitor-still.mjs"), false, "scripts/ is not deployed");
  assert.equal(served("lib/tree.js"), true);
  // the server's own key maker really is what a browser cannot load: the check would have caught the blank app
  assert.ok(importsOf(read("lib/mcp/keys.js")).some((i) => i.spec === "node:crypto"));
});
