// Reading the file an app names itself by (lib/client_document.js): the address comes from a stranger, so every way it could be turned against us
// is refused, over a real socket on this machine.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { DOCUMENT_MS, MAX_DOCUMENT, knownClient, likeUs, readClient, returnsTo } from "./client_document.js";
import { publicAddress } from "./live_net.js";

const ID = "https://app.example/client.json", GOOD = { client_id: ID, client_name: "An app", redirect_uris: ["https://app.example/back"] };
let server, port, reply, hits = 0;
before(async () => { server = http.createServer((req, res) => { hits += 1; reply(req, res); }); await new Promise((ok) => server.listen(0, "127.0.0.1", ok)); port = server.address().port; });
after(() => { server.closeAllConnections(); server.close(); });
const says = (body, { status = 200, type = "application/json", more = {} } = {}) => { reply = (_q, res) => { res.writeHead(status, { "content-type": type, ...more }); res.end(typeof body === "string" ? body : JSON.stringify(body)); }; };
/** The real reader, its one connection taken to the server above. */
const read = (id = ID) => readClient(id, { resolve: async () => ({ address: "127.0.0.1", family: 4 }), request: (o, cb) => http.request({ ...o, protocol: "http:", port }, cb) });

test("a good file is read, once, from the address that was checked", async () => {
  says(GOOD); hits = 0;
  assert.deepEqual(await read(), { id: ID, host: "app.example", name: "An app", redirects: GOOD.redirect_uris });
  assert.equal(hits, 1);
});

test("an address that is no plain https name is refused before anything is asked", async () => {
  says(GOOD); hits = 0;
  for (const id of ["http://app.example/c.json", "https://app.example/", "https://app.example", "https://app.example:8443/c", "https://u:p@app.example/c", "https://app.example/c#x", "https://app.example/a/../c", "https://127.0.0.1/c", "https://2130706433/c", "https://0x7f.1/c", "https://[::1]/c", "https://localhost/c", "https://169.254.169.254/latest/meta-data",
    "https://APP.example/c", "file:///etc/passwd", "client", "", `https://app.example/${"x".repeat(500)}`, "https://hubricon.com/c", "https://hubricon.evil.example/c", "https://hubr1con-login.example/c"]) await assert.rejects(read(id), { name: "Error" }, id);
  assert.equal(hits, 0);
});

test("a name that leads inside a private network is never connected to", async () => {
  hits = 0;
  for (const address of ["127.0.0.1", "10.0.0.5", "169.254.169.254", "192.168.1.1", "::1", "fd00::1", "::ffff:10.0.0.1"]) {
    await assert.rejects(readClient(ID, { resolve: (h) => publicAddress(h, { find: async () => [{ address: "93.184.216.34", family: 4 }, { address, family: address.includes(":") ? 6 : 4 }] }), request: () => assert.fail("it connected") }), /couldn't check who app\.example is/, address);
  }
});

test("sent on elsewhere, an error, a page, nonsense, or a file about somebody else: refused", async () => {
  hits = 0;
  for (const [body, how] of [[GOOD, { status: 302, more: { location: "http://169.254.169.254/" } }], [GOOD, { status: 404 }], [GOOD, { type: "text/html" }], ["{", {}], ["null", {}], ["[]", {}], [{ ...GOOD, client_id: "https://claude.ai/oauth/mcp-oauth-client-metadata" }, {}], [{ ...GOOD, redirect_uris: [] }, {}],
    [{ ...GOOD, redirect_uris: "https://app.example/back" }, {}], [{ ...GOOD, redirect_uris: [{}] }, {}], [{ ...GOOD, token_endpoint_auth_method: "client_secret_post" }, {}]]) { says(body, how); await assert.rejects(read(), /app\.example/, JSON.stringify([body, how])); }
  assert.equal(hits, 11, "a redirect is not followed");
});

test("a huge file is cut off, and one that never comes is given up on in time", async () => {
  let sent = 0, open = true;
  reply = (_q, res) => { res.writeHead(200, { "content-type": "application/json" }); res.on("close", () => { open = false; }); const more = () => { while (open && sent < 5e7) { sent += 65536; if (!res.write(Buffer.alloc(65536, 32))) return res.once("drain", more); } }; more(); };
  await assert.rejects(read(), /couldn't check/); assert.ok(sent < 1e7, `${sent} sent of 50 million, ${MAX_DOCUMENT} taken`);
  // a byte at a time, for ever
  reply = (_q, res) => { res.writeHead(200, { "content-type": "application/json" }); const t = setInterval(() => res.write(" "), 200); res.on("close", () => clearInterval(t)); };
  const from = Date.now(); await assert.rejects(read(), /couldn't check/); assert.ok(Date.now() - from < DOCUMENT_MS + 2000);
});

test("names like ours are known for what they are, and others are left alone", () => {
  for (const x of ["Hubricon", "hubr1c0n", "HUBRICON.example", "hub-ricon", "Hubrikon", "Hubris"]) assert.ok(likeUs(x), x);
  for (const x of ["Claude", "claude.ai", "chatgpt.com", "Cursor"]) assert.ok(!likeUs(x), x);
});

test("only the apps we know may ask an owner: Claude's own two with nothing read, ChatGPT by its file, and no stranger's", async () => {
  const none = () => assert.fail("it read a file"), back = "https://claude.ai/api/mcp/auth_callback";
  const claude = await knownClient("https://claude.ai/oauth/mcp-oauth-client-metadata", none), code = await knownClient("https://claude.ai/oauth/claude-code-client-metadata", none);
  assert.deepEqual([claude.name, claude.host, returnsTo(claude, back)], ["Claude", "claude.ai", { host: "claude.ai", here: false }]);
  assert.deepEqual([code.name, returnsTo(code, "http://localhost:3118/callback"), returnsTo(code, "http://127.0.0.1:50122/callback")], ["Claude Code", { host: "localhost", here: true }, { host: "127.0.0.1", here: true }]);
  // neither goes back to the other's place, and nowhere else on the same site
  for (const [c, to] of [[claude, "http://localhost:3118/callback"], [code, back], [claude, "https://claude.ai/elsewhere"], [code, "http://localhost:3118/other"]]) assert.equal(returnsTo(c, to), null, to);
  assert.equal(await knownClient("https://chatgpt.com/oauth/x.json", async (id) => id), "https://chatgpt.com/oauth/x.json");
  for (const id of ["https://app.example/client.json", "https://claude.ai.evil.example/oauth/mcp-oauth-client-metadata", "https://evil-claude.ai/oauth/x", "https://www.chatgpt.com.evil.example/x", "https://claude.com.example/x"]) await assert.rejects(knownClient(id, none), /doesn't connect to .*Nothing was connected/, id);
});
