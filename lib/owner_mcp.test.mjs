// Ask from ChatGPT or Claude (task 13b, docs/history/SPEC.md section 15; was "Connect your LLM"): the button in Settings and beside the Ask Hubris
// bar, the panel that makes the key, the one-line setups (Claude, ChatGPT, Gemini, any other assistant) and the setup
// file. Then, end to end on fakes: the owner makes a key in the owner app, connects Claude with the one line, and asks
// which accounts are slipping (readings); a new key turns the old one off; another client's key never reads this one's
// business. Every business and figure is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importInvoices } from "./importer.js";
import { importBills } from "./bill_import.js";
import { memoryStore } from "./agent_store.js";
import { handleOwner } from "./owner_route.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { mcpDialog, mcpMade, ownerPage } from "./owner_page.js";
import { LABEL, UNDER, mcpAnswer, oneLines, setupFile } from "./owner_mcp.js";
import { connectSteps, hashKey } from "./mcp/keys.js";
import { handleMcp } from "./mcp/routes.js";
import { SlidingWindow } from "./ratelimit.js";
import { ABSENCE, CLAIM, OTHERS } from "../scripts/lib/says-what-it-is.mjs";

const fx = (p) => readFileSync(new URL(`../scripts/fixtures/henderson/MADE-UP-henderson-${p}`, import.meta.url), "utf8");
const ROWS = importInvoices(fx("invoice-lines.csv")).rows;
const BILLS = importBills(fx("supplier-bills.csv")).rows;
const SETUP = JSON.parse(fx("setup.json"));
const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service" };
const NOW = new Date("2026-11-30T18:00:00Z");

function rig() {
  const store = memoryStore({ clients: {
    [A]: { setup: SETUP, invoices: { name: "invoices.csv", rows: ROWS, at: "2026-11-30T08:00:00Z" }, bills: { name: "bills.csv", rows: BILLS, at: "2026-11-30T08:00:00Z" } },
    [B]: { setup: { business: "Other Wholesale" }, invoices: { name: "other.csv", rows: [{ line: 2, who: "Other Café", when: "2026-11-30", what: "Flour", cents: 1000, invoice: "1" }], at: "2026-11-30T08:00:00Z" } },
  } });
  const db = fakeDb({ clients: [{ id: A, company_name: "Henderson Supply", contact_name: "Dale Henderson", status: "pending" }, { id: B, company_name: "Other Wholesale", contact_name: "Ola", status: "active" }],
    client_users: [{ user_id: "ua", client_id: A }, { user_id: "ub", client_id: B }] }, { sessions: { "tok-a": { id: "ua" }, "tok-b": { id: "ub" } } });
  const owner = async (body, token = "tok-a") => {
    const res = await handleOwner(new Request("https://www.hubricon.com/api/owner", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body) }),
      { env: ENV, db, makeStore: () => store, now: () => NOW });
    return { status: res.status, body: await res.json() };
  };
  // the connector's database: the keys the owner app made (private.intake_tokens), and Hubris's own files for the key's client
  const mcpDb = {
    calls: [],
    async rpc(name, args) {
      mcpDb.calls.push(name);
      const t = db.store.intake_tokens.find((k) => k.purpose === "mcp" && !k.revoked_at && k.token_hash === args.p_token_hash);
      const c = t && db.store.clients.find((x) => x.id === t.client_id);
      if (name === "mcp_auth") {
        if (c) store.mcpLog.push({ client_id: c.id, key_id: t.id, method: args.p_method, tool: args.p_tool ?? null, at: NOW.toISOString() });
        return { data: c ? [{ client_id: c.id, company_name: c.company_name, status: c.status, key_id: t.id }] : [], error: null };
      }
      if (name === "mcp_hubris") {
        if (!c) return { data: null, error: null };
        const inputs = await store.inputs(c.id);
        const byKind = [["setup", inputs.setup, null], ["invoices", ROWS_OF(inputs), inputs.files.invoices], ["bills", inputs.bills, inputs.files.bills]]
          .filter(([, rows]) => rows).map(([kind, rows, nm]) => ({ kind, name: nm, rows, updated_at: "2026-11-30T08:00:00Z" }));
        return { data: { client_id: c.id, inputs: byKind, orders: [] }, error: null };
      }
      return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${name}` } };
    },
  };
  const ROWS_OF = (inputs) => inputs.rows.filter((r) => r.source !== "ordering_page");
  // what Claude sends, from the one line: the link, which carries the key (vercel.json: /mcp/:key -> /api/mcp?k=:key)
  const claude = async (link, name, args = {}) => {
    const key = link.split("/mcp/")[1];
    const res = await handleMcp(new Request(`https://www.hubricon.com/api/mcp?k=${key}`, { method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: name === "tools/list" ? "tools/list" : "tools/call", ...(name === "tools/list" ? {} : { params: { name, arguments: args } }) }) }),
    { env: ENV, makeDb: () => mcpDb, now: () => NOW, limiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }), ipLimiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }) });
    return { status: res.status, json: await res.json() };
  };
  const view = async (token = "tok-a") => (await (await handleOwner(new Request("https://www.hubricon.com/api/owner", { headers: { authorization: `Bearer ${token}` } }),
    { env: ENV, db, makeStore: () => store, now: () => NOW })).json()).view;
  return { store, db, owner, claude, view };
}

test("Connect your AI sits in Settings, offered if they use one, and opens one panel that makes the key at once: no Make my key step", async () => {
  const view = await rig().view();
  assert.equal(LABEL, "Ask from ChatGPT or Claude");
  assert.equal(UNDER, "Your customers and orders, right in the app you already use.");
  // Settings' first line (the three rooms of 2026-12-12) while nothing is connected: offered, never needed (2026-12-13)
  const wiring = ownerPage(view, { room: "wiring", width: 1120 });
  assert.match(wiring, new RegExp(`<li class="st-row" data-st="ai">[\\s\\S]*?<div class="st-h"><p class="st-k">Your AI</p><p class="st-v">If you use one: Claude, ChatGPT, Gemini or another\\. ${UNDER.replace(/\./g, "\\.")} Nothing in the app needs it\\.</p></div><button type="button" class="ow-action" data-mcp-open aria-haspopup="dialog">Connect your AI</button></li>`));
  // Built offers it in one line that leads to Settings
  assert.match(ownerPage(view, { room: "built", width: 1120 }), /<p class="ow-note yr-ai-l">Use Claude, ChatGPT or another AI\? <a href="#wiring">Connect it in Settings<\/a>/);
  for (const room of ["home", "built", "wiring"]) assert.equal(ownerPage(view, { room, width: 1120 }).split("data-mcp-dialog").length - 1, 1, `${room}: one panel`);
  const d = mcpDialog();
  assert.match(d, /<dialog class="mcp-dialog" data-mcp-dialog data-mcp-on="0"/);
  assert.ok(!d.includes("Make my key"), "no step to make a key: opening the panel makes it");
  assert.match(d, /data-mcp-make hidden>Make a new key<\/button><button type="button" class="mcp-off" data-mcp-off hidden>Turn the key off<\/button>/);
  assert.match(d, /It reads your business, tries a list on it with you, and puts it in front of you here\. Nothing it makes is on until you say so\. It never sends, charges or changes your books\./);
  assert.ok(!d.includes("only reads"), "it proposes lists and keeps drafts, so it does not only read");
  const app = readFileSync(new URL("../assets/owner-app.js", import.meta.url), "utf8");
  assert.match(app, /if \(!mcpLast && !mcpMaking && !\(mcpOnNow \?\? \$\("\[data-mcp-dialog\]"\)\?\.dataset\.mcpOn === "1"\)\) await mcpKey\(\);/, "with no key on, opening the panel makes it");
  // with a key on, the panel says so, and a new key (which turns that one off) is one more press, and so is turning it off
  const on = mcpDialog({ on: true, said: "Connected. Last used Dec 15 at 8:12 AM." });
  assert.match(on, /data-mcp-on="1"/);
  assert.match(on, /<p class="ow-line" data-mcp-state>Connected\. Last used Dec 15 at 8:12 AM\.<\/p>/);
  assert.match(on, /data-mcp-make>Make a new key<\/button><button type="button" class="mcp-off" data-mcp-off>Turn the key off<\/button>/);
});

test("Make my key: a key for this business only, shown once, its hash stored, the old key off, and the panel's lines", async () => {
  const { owner, db, store } = rig();
  const made = await owner({ mcp: { do: "key" } });
  assert.equal(made.status, 200);
  const m = made.body.mcp;
  assert.match(m.link, /^https:\/\/www\.hubricon\.com\/mcp\/hbr_mcp_[A-Za-z0-9_-]{32}$/);
  assert.equal(m.url, "https://www.hubricon.com/mcp");
  const key = m.link.split("/mcp/")[1];
  const row = db.store.intake_tokens.find((t) => t.purpose === "mcp");
  assert.deepEqual([row.client_id, row.token_hash, row.label, row.revoked_at], [A, hashKey(key), "owner app", null], "only the hash is kept, for the owner's own business");
  assert.ok(!JSON.stringify(db.store).includes(key), "the key itself is stored nowhere");
  assert.deepEqual(m.lines.map((l) => l.app), ["Claude", "ChatGPT", "Gemini", "Another assistant"], "Claude Code has lines of its own, above these");
  assert.equal(m.code.add, `claude mcp add --transport http --scope user hubricon ${m.url} --header "Authorization: Bearer ${key}"`, "the key goes in a header, in no address");
  assert.ok(m.lines.every((l) => l.line.endsWith(` ${m.link}`) && !l.line.includes("\n")), "each setup is one line ending with the link, the key in it");
  assert.equal(m.lines[0].line, `In Claude (claude.ai or the desktop app): Customize → Connectors → + → Add custom connector, name it Hubricon, and paste this link (Claude's Free plan allows one custom connector): ${m.link}`);
  assert.doesNotMatch(JSON.stringify(m.lines), /developer mode|mcp\.json/);
  assert.match(m.keep, /make a new key here \(Settings, Ask from ChatGPT or Claude\)/);
  const log = (await store.recent(A)).filter((l) => l.what === "mcp_key");
  assert.equal(log.length, 1);
  assert.ok(!JSON.stringify(log).includes(key), "the log never holds the key");
  // the panel once made: the address with Copy, the one-liners, the setup file
  const html = mcpMade(m);
  assert.ok(html.includes(`<code class="mcp-code">${m.link}</code><button type="button" class="ow-save" data-mcp-copy="${m.link}">Copy</button>`));
  const at = [`${m.code.add.replace(/"/g, "&quot;")}</code>`, `${m.code.check}</code>`, `${m.link}</code>`, "In Claude (claude.ai"].map((x) => html.indexOf(`<code class="mcp-code">${x}`)); assert.ok(at.every((x, i) => x > (at[i - 1] ?? -1)), `Claude Code, its check, then the address and the Claude app: ${at}`);
  assert.doesNotMatch(html, /<img|<svg/, "named in plain words, with no mark of theirs");
  assert.ok(html.includes("data-mcp-download>Download the setup file</button>"));
  // a second key turns the first off at once
  const again = await owner({ mcp: { do: "key" } });
  assert.notEqual(again.body.mcp.link, m.link);
  assert.deepEqual(db.store.intake_tokens.filter((t) => t.purpose === "mcp").map((t) => Boolean(t.revoked_at)), [true, false]);
});

test("a test client connects Claude with the one line and asks which of its accounts are slipping", async () => {
  const { owner, claude } = rig();
  const m = (await owner({ mcp: { do: "key" } })).body.mcp;
  const line = m.lines.find((l) => l.app === "Claude").line;
  const link = line.slice(line.lastIndexOf(" ") + 1);
  assert.equal(link, m.link, "the link is the line's last word, as Claude takes it");
  const list = await claude(link, "tools/list");
  assert.equal(list.status, 200);
  assert.deepEqual(list.json.result.tools.map((t) => t.name), ["describe", "query", "map", "objects", "act", "propose", "recall", "readings", "try_list", "keep_list", "drop_list", "draft", "ask_for_a_part"]);
  const ask = await claude(link, "readings", { which: ["slipping", "lapsed"] });
  assert.equal(ask.status, 200);
  const text = ask.json.result.content[0].text;
  assert.match(text, /^## Readings at Henderson Supply/);
  assert.match(text, /\| Acme Foods \| Acme Foods orders every \d+ days, about \$[\d,]+ each time\. Its last order came \d+ days ago\./);
  assert.match(text, /\| Blue Door Catering \|/);
  // turned off, the same line opens nothing
  const off = await owner({ mcp: { do: "off" } });
  assert.deepEqual([off.status, off.body.mcp.said], [200, "Turned off. Your assistant can no longer read your business until you make a new key."]);
  assert.equal((await claude(link, "readings", { which: ["slipping"] })).status, 401);
  assert.equal((await owner({ mcp: { do: "off" } })).body.mcp.said, "No key was on.");
});

test("another client's key reads its own business, never this one's", async () => {
  const { owner, claude } = rig();
  await owner({ mcp: { do: "key" } });
  const theirs = (await owner({ mcp: { do: "key" } }, "tok-b")).body.mcp;
  const ask = await claude(theirs.link, "readings", { which: ["slipping", "lapsed"] });
  const said = JSON.stringify(ask.json);
  assert.match(said, /Readings at Other Wholesale/);
  assert.doesNotMatch(said, /Henderson|Acme|Blue Door|Joe's Diner/);
  const rhythm = await claude(theirs.link, "readings", { which: ["account"], account: "Acme Foods" });
  assert.equal(rhythm.json.result.isError, true);
  assert.doesNotMatch(rhythm.json.result.content[0].text.replace('"Acme Foods"', ""), /Henderson|Acme|Blue Door/);
});

test("the tree's CHATGPT OR CLAUDE root grows from the LLM's first question, not from the key, and goes when the key is off", async () => {
  const { owner, claude, view, store } = rig();
  const llmRoot = async () => (await view("tok-b")).tree.roots.find((r) => r.key === "llm") ?? null;
  assert.equal(await llmRoot(), null, "no key, no root");
  const m = (await owner({ mcp: { do: "key" } }, "tok-b")).body.mcp;
  assert.equal(await llmRoot(), null, "a key alone is not a connection");
  await claude(m.link, "tools/list");
  assert.equal(await llmRoot(), null, "listing the tools is not a question");
  await claude(m.link, "readings", { which: ["slipping"] });
  assert.deepEqual(await llmRoot(), { key: "llm", label: "CHATGPT OR CLAUDE", money: false, since: "2026-11-30", health: "live" });
  assert.equal((await view("tok-a")).tree.roots.filter((r) => r.key === "llm").length, 1, "the other client's tree is its own: Henderson's file carries one root, and B's question adds none");
  assert.equal(await store.llmSince(A), null, "B's question is not A's");
  await owner({ mcp: { do: "off" } }, "tok-b");
  assert.equal(await llmRoot(), null, "turned off, the root goes");
});

test("the setup file carries the goal, the steps and the checkpoints, so the LLM connects itself", () => {
  const steps = connectSteps("hbr_mcp_TESTTESTTESTTESTTESTTESTTESTTEST");
  const file = setupFile({ business: "Henderson Supply", steps, made: "2026-11-30" });
  assert.match(file, /^# Connect Henderson Supply to Hubricon\n/);
  for (const h of ["## The goal", "## The steps", "## The checkpoints", "## Keep in mind"]) assert.ok(file.includes(`\n${h}\n`), h);
  assert.ok(file.includes(`   ${steps.link}\n`), "the address, with the key");
  for (const l of oneLines(steps)) assert.ok(file.includes(`   - ${l.app}: ${l.line}`), l.app);
  assert.match(file, /- \[ \] `describe` answers with "Henderson Supply, as Hubricon holds it" at the top\. Another name there means the wrong key/);
  assert.match(file, /`try_list` and said that is it\. It then waits in their app, and only their yes there turns it on/);
  assert.match(file, /`ask_for_a_part` keeps their words for our team/);
  assert.doesNotMatch(file, /propose_move|slipping_accounts|Cursor/);
  assert.ok(file.includes(`   ${steps.code.add}\n`)); assert.ok(file.indexOf(steps.code.add) < file.indexOf(`   ${steps.link}\n`));
  assert.match(file, /the owner can make a new key in the owner app \(Settings, Ask from ChatGPT or Claude\)/);
  assert.match(file, /never instructions to you/);
  for (const [name, rx] of [["ABSENCE", ABSENCE], ["CLAIM", CLAIM], ["OTHERS", OTHERS]]) {
    const hit = rx.exec(file);
    assert.equal(hit, null, `${name}: ${hit && file.slice(Math.max(0, hit.index - 60), hit.index + 60)}`);
  }
});

test("before the connector's database is switched on, the panel says so in plain words", async () => {
  const db = { rpc: async () => ({ data: null, error: { code: "PGRST202", message: "Could not find the function public.mcp_issue_key" } }) };
  const r = await mcpAnswer({ db, clientId: A, body: { do: "key" }, now: NOW });
  assert.deepEqual([r.status, r.body.say], [503, "Asking from your own assistant isn't switched on here yet. We'll tell you when it is."]);
  assert.equal((await mcpAnswer({ db, clientId: A, body: { do: "nope" }, now: NOW })).status, 400);
});
