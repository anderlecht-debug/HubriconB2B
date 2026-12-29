/**
 * The hands of the telltale tests (telltale.mjs): one signed-in person or one connected AI on an invented company, each answer
 * read the way a browser shows it, and what the morning sends by itself.
 *
 *   hands(app, read, { ways, broke, asked, ran })   read(way, said, { html, straight }) is given every run out;
 *   whole(): is Today to be drawn from every answer that carries it, room by room and folder by folder?
 *     -> signedIn(who, door)  { ask, screen(address), post(press), crawl(addresses, most), watch(file), today() }
 *     -> connect(owner)       their AI, connected with the key the owner made: use(tool, args) -> { ok, says }
 *     -> goesOut(days)        the morning pushes of these days, then every one as the email it becomes, posted to an invented service
 */
import assert from "node:assert/strict";
import { stagesIn } from "../../assets/together.js";
import { ownerPage, todayAct, todayFiles, todayFolders } from "../../lib/owner_page.js";
import { freshState, rowsOf, todayParts } from "../../lib/today_screen.js";
import { passing } from "../../lib/passage_page.js";
import { morningPushes } from "../../lib/owner_mornings.js";
import { deliverPushes, pushMessage } from "../../lib/owner_push.js";
import { WORD, wordsOfSheet } from "./telltale.mjs";

export const O = "http://127.0.0.1:9";

/** An answer as data, one value a line, each in the data's own quotes. */
const linesOf = (x, k = "") => (typeof x === "string" ? [`${k}: "${x}"`] : x && typeof x === "object" ? Object.entries(x).flatMap(([k2, v]) => linesOf(v, Array.isArray(x) ? k : k2)) : x == null ? [] : [`${k}: ${x}`]);

export function hands(app, read, { ways = new Set(), broke = [], asked = { params: new Set(), press: new Set() }, ran = [], whole = () => true } = {}) {
  const { store, id } = app;
  /** Today and the rooms are drawn in the browser from what the route answers: drawn here with the same code, each folder and row opened. */
  function readView(who, view) {
    if (!view) return;
    for (const room of view.state === "setup" ? ["home"] : ["home", ...(view.rooms ?? []).map((r) => r.key), ...(view.menu ?? []).map((r) => r.key)]) read(`${who}: room ${room}`, ownerPage(view, { room, desk: freshState() }), { html: true });
    if (view.state === "setup" || view.seat?.map) return;
    const o = { ...todayFolders(view), files: todayFiles(view), act: todayAct(view) };
    for (const folder of ["open", "waiting", "handled", ...(view.lists ?? []).map((l) => `list:${l.name}`), ...Object.keys(o.cards ?? {})]) {
      const st = { ...freshState(), folder }, rows = rowsOf(view, st).slice(0, 3);
      for (const r of rows.length ? rows : [null]) {
        const p = todayParts(view, { ...st, open: r?.id ?? null }, o), way = `${who}: Today, ${folder.replace(/:.*/, "")}`;
        for (const part of ["left", "middle", "right"]) read(`${way}, ${part}`, p[part], { html: true });
      }
    }
  }
  const KEYS = new Set(["name", "key", "id", "open", "href", "at", "list", "file", "stamp", "html"]);
  function readBody(way, who, d) {
    if (!d || typeof d !== "object") return;
    for (const [k, v] of Object.entries(d)) {
      if (d.as && (k === "as" || k === "heard")) continue; // read with the screen it is drawn on
      if (k === "view") { if (whole()) readView(who, v); }
      else if (k === "moved" && v && typeof v === "object") read(`${way}, the file's picture`, passing(v, { done: v.at }), { html: true });
      else if (typeof v === "string" && /<[a-z]/i.test(v)) read(k === "html" ? way : `${way}, ${k}`, v, { html: true });
      else if (typeof v === "string" && !KEYS.has(k)) read(`${way}, ${k}`, v);
      else if (v && typeof v === "object" && k !== "undo" && k !== "mcp") for (const [k2, v2] of Object.entries(v)) if (typeof v2 === "string" && !KEYS.has(k2)) read(`${way}, ${k}.${k2}`, v2, { html: /<[a-z]/i.test(v2) });
    }
  }
  /** Someone signed in, every answer they get read as it comes. */
  async function signedIn(who, door = "/") {
    const cookie = (await app.fetch(new Request(O + door))).headers.get("set-cookie").split(";")[0];
    const ask = async (way, q, init = {}) => {
      const r = await app.fetch(new Request(`${O}/api/owner${q}`, { headers: { cookie, origin: O, "content-type": "application/json" }, ...init })), kind = r.headers.get("content-type") ?? "";
      ways.add(way);
      if (r.status >= 500) broke.push(`${way}: ${r.status}`);
      if (/spreadsheet/.test(kind)) { read(way, wordsOfSheet(await r.arrayBuffer()).join("\n")); return { status: r.status, data: {} }; }
      const data = JSON.parse(await r.text());
      readBody(way, who, data);
      return { status: r.status, data };
    };
    const typeOf = (q) => [...new URLSearchParams(q)].map(([k, v]) => (/^(tool|thing|print|report|month|page|pages|rule|sheet|doc|tab|view|wall|file|trail)$/.test(k) ? `${k}=${/^(tool|page|pages|rule|month|moved)$/.test(k) ? "" : v}` : k)).join("&");
    const screen = (q) => { for (const k of new URLSearchParams(q).keys()) asked.params.add(k); return ask(`${who}: ${typeOf(q) || "Your business"}`, `?business=${encodeURIComponent(q)}`); };
    const post = (body) => { const [k, v] = Object.entries(body)[0]; asked.press.add(k); return ask(`${who}: press ${k}${v?.do ? ` ${v.do}` : ""}`, "", { method: "POST", body: JSON.stringify(body) }); };
    /** From these addresses on, every link on every screen: of each sort, two with the AI's word in them and one without. */
    async function crawl(from, most = 170) {
      const queue = [...from], seen = new Set(), sorts = new Map();
      while (queue.length && seen.size < most) {
        const q = queue.shift(), sort = typeOf(q), mine = new RegExp(WORD, "i").test(q), k = `${sort}|${mine}`;
        if (seen.has(q) || (!from.includes(q) && (sorts.get(k) ?? 0) >= (mine ? 2 : 1))) continue;
        seen.add(q); sorts.set(k, (sorts.get(k) ?? 0) + 1);
        const { data } = await screen(q);
        for (const m of String(data.html ?? "").matchAll(/href="#business\?([^"]*)"/g)) queue.push(m[1].replace(/&amp;/g, "&"));
      }
    }
    /** A file sent and watched on its way: the picture as it stands after each thing the server says (assets/together.js). */
    async function watch(file) {
      const r = await app.fetch(new Request(`${O}/api/owner`, { method: "POST", headers: { cookie, origin: O, "content-type": "application/json", "x-watch": "1" }, body: JSON.stringify({ file }) })), stages = [];
      let rec = { name: file.name };
      const end = await stagesIn(r, ({ stage, ...is }) => {
        rec = stage === "start" ? { name: is.name ?? file.name } : { ...rec, kind: is.kind, first: is.first, ...(is.began == null ? {} : { began: is.began }), [stage]: is };
        if (is.ai_words) rec.ai_words = is.ai_words;
        stages.push(stage);
        read(`${who}: a file on its way, ${stage}`, passing(rec), { html: true });
      });
      readBody(`${who}: a file watched`, who, end.data);
      return { stages, ...end };
    }
    return { ask, screen, post, crawl, watch, today: () => ask(`${who}: Today`, "") };
  }

  /** Their AI, connected with the key the owner made: every answer it gets read too. */
  async function connect(owner) {
    const { data: { mcp } } = await owner.post({ mcp: { do: "key" } }), link = new URL(mcp.link);
    let calls = 0, session = null;
    async function send(method, params) {
      const r = await app.fetch(new Request(O + link.pathname + link.search, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18", ...(session ? { "mcp-session-id": session } : {}) }, body: JSON.stringify({ jsonrpc: "2.0", id: ++calls, method, params }) }));
      session = r.headers.get("mcp-session-id") ?? session;
      const t = await r.text();
      return JSON.parse(t.startsWith("{") ? t : t.split("\n").findLast((l) => l.startsWith("data:")).slice(5)).result;
    }
    await send("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "invented", version: "1" } });
    async function use(tool, args = {}) {
      const r = await send("tools/call", { name: tool, arguments: args }), says = r.content.map((c) => c.text).join("\n");
      ran.push(tool);
      read(`their AI: ${tool}`, says, { straight: true });
      if (r.structuredContent) read(`their AI: ${tool}, as data`, linesOf(r.structuredContent).join("\n"), { straight: true });
      return { ok: !r.isError, says };
    }
    return use;
  }

  const lookOn = async (day, hour = 15) => assert.deepEqual((await morningPushes({ store, now: new Date(`${day}T${hour}:00:00Z`) })).failed, []);
  /** Every push there is, read as a push and then as the email it becomes where no device took it. Returns their sorts. */
  async function goesOut(now) {
    const pushes = store.outbox.filter((e) => e.type === "push"), mails = [];
    for (const e of pushes) { const m = pushMessage(e); read(`a push: ${e.body.kind}`, `${m.title}\n${m.body}`); }
    const at = { ...store, contact: async () => ({ email: "owner@invented.example", business: "Invented" }), signedIn: async () => true };
    const sent = await deliverPushes({ store: at, env: { TEST_MODE: "off", RESEND_API_KEY: "invented", FOUNDER_EMAIL: "founder@invented.example" }, clientId: id, fetchFn: async (_u, o) => { mails.push(JSON.parse(o.body)); return new Response('{"id":"made-up"}', { status: 200 }); }, now });
    assert.ok(sent.emailed === pushes.length && mails.length === pushes.length, `every push went out by email: ${JSON.stringify(sent)}, ${mails.length} of ${pushes.length}`);
    for (const m of [...mails, ...app.mails]) { read("an email's subject", m.subject); read("an email", m.text); if (m.html) read("an email, drawn", m.html, { html: true }); }
    return pushes;
  }
  return { signedIn, connect, lookOn, goesOut };
}
