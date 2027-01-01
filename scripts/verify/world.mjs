/**
 * The product on this machine, for scripts/verify/verify.mjs: the public site and the demo served the way Vercel
 * serves them (vercel.json's redirects, clean URLs, .vercelignore's folders kept back), the booking endpoint answered
 * by the real handler (lib/book.js) on an in-memory store, and the signed-in app on an invented company
 * (scripts/trial/serve.mjs). Nothing leaves the machine: no email, no text, no Stripe, no Supabase.
 */
import { seatOf } from "../../lib/access.js";
import { softwareAnswer } from "../../lib/software.js";
import http from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { handleBook } from "../../lib/book.js";
import { memoryBuilt } from "../../lib/built/store.js";
import { bookMail, bookingConfig } from "../../lib/book_mail.js";
import { memoryCaller } from "../../lib/caller_data.js";
import { meetToken, readMeetToken } from "../../lib/meet_token.js";
import { appOf, listen } from "../trial/serve.mjs";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const vercel = JSON.parse(readFileSync(path.join(root, "vercel.json"), "utf8"));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json",
  ".csv": "text/csv", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json", ".xml": "application/xml", ".txt": "text/plain", ".mp4": "video/mp4", ".webm": "video/webm", ".woff2": "font/woff2" };
const KEPT_BACK = ["node_modules", "scripts", "supabase", "engine", "reports", "archive", "brand", "tools", "agents", "docs", "runs", ".git", ".github", ".githooks", ".claude", ".cache", "api"];

/** The redirect vercel.json gives this address, or null. Host rules are for other hosts and never match here. */
export function redirectFor(url, rules = vercel.redirects) {
  for (const r of rules) {
    if (r.has?.some((h) => h.type === "host")) continue;
    if (r.missing?.some((m) => m.type === "query" && url.searchParams.has(m.key))) continue;
    const pattern = new RegExp(`^${r.source.replace(/\/:path\*/g, "(?:/.*)?").replace(/:[a-z]+/g, "[^/]+")}/?$`);
    if (pattern.test(url.pathname)) return { to: r.destination, status: r.statusCode ?? (r.permanent ? 308 : 307) };
  }
  return null;
}

/** The file a clean URL names, or null for what the live site would not serve. */
export function fileFor(pathname) {
  let p;
  try { p = decodeURIComponent(pathname); } catch { return null; }
  p = p.replace(/\/+$/, "") || "/index";
  if (KEPT_BACK.includes(p.split("/")[1]) || p.endsWith(".md")) return null;
  for (const c of [p, `${p}.html`, `${p}/index.html`]) {
    const f = path.resolve(root, `.${c}`);
    if (f.startsWith(root + path.sep) && existsSync(f) && statSync(f).isFile()) return f;
  }
  return null;
}

// the handler counts tries by address across the whole process, so each world is a visitor of its own
let visitors = 0;
/** The public site and the demo. -> { url, booked, mails, close } */
export async function siteWorld() {
  const store = memoryCaller({ settings: { meetLink: "https://meet.google.com/abc-defg-hij" } });
  const mails = [], SECRET = "verify-only", config = bookingConfig();
  const mail = bookMail({ config, env: { FOUNDER_EMAIL: "founder@example.com" }, sendEmail: async (m) => { mails.push(m); return { ok: true }; }, sendSms: async (m) => { mails.push(m); return { ok: true }; } });
  const ip = `203.0.113.${++visitors}`;
  const book = (request) => handleBook(request, { store, config, mail, ip, hagen: async () => {}, cronSecret: null,
    meetOf: (t, now) => readMeetToken(SECRET, t, { now }), tokenOf: (m) => meetToken(SECRET, { id: m.id, startsAt: m.starts_at }) });
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    try {
      if (url.pathname === "/api/book" && req.method === "POST") {
        const chunks = [];
        for await (const c of req) chunks.push(c);
        const r = await book(new Request(url, { method: "POST", headers: { "content-type": "application/json" }, body: Buffer.concat(chunks) }));
        res.writeHead(r.status, { "content-type": "application/json" });
        return res.end(await r.text());
      }
      // Vercel adds its page counter to the live site; here it is an empty script, so its absence is no finding
      if (url.pathname.startsWith("/_vercel/")) { res.writeHead(200, { "content-type": TYPES[".js"] }); return res.end(); }
      const go = redirectFor(url);
      if (go) { res.writeHead(go.status, { location: go.to }); return res.end(); }
      const f = fileFor(url.pathname);
      if (!f) { res.writeHead(404, { "content-type": "text/plain" }); return res.end("not found"); }
      res.writeHead(200, { "content-type": TYPES[path.extname(f)] ?? "application/octet-stream", "cache-control": "no-store" });
      res.end(readFileSync(f));
    } catch (err) { res.writeHead(500, { "content-type": "text/plain" }); res.end(String(err?.stack ?? err)); }
  });
  await new Promise((ok, no) => { server.once("error", no); server.listen(0, "127.0.0.1", ok); });
  return { url: `http://127.0.0.1:${server.address().port}`, store, mails, close: () => new Promise((ok) => { server.close(ok); server.closeAllConnections(); }) };
}

/** The signed-in app, as the owner of an invented company. A fresh one each time: a journey changes it. builder: whether their own Claude may write software in it (lib/built/live.js), off as it is on the live site; sharing: whether staff may open that. lists: they keep a few plain lists of their own files (scripts/trial/kept_lists.mjs); piece: they have a piece their LLM wrote. */
export async function appWorld({ key = "ashgrove", day = 12, folder = null, quickbooks = false, database = false, papers = false, today = null, fresh = false, builder = false, sharing = false, lists = false, piece = false } = {}) {
  const app = await appOf({ key, day, folder, quickbooks, database, papers, today, fresh, lists, piece, slips: !papers, built: builder ? memoryBuilt(undefined, { sharing }) : null });
  const { server, url } = await listen(app, 0);
  return { url: url.replace(/\/$/, ""), app, mails: app.mails, close: () => new Promise((ok) => { server.close(ok); server.closeAllConnections(); }) };
}

/** Software an owner had on before their own LLM built it (lib/software.js): nothing new starts that way, and what is on still works. */
export async function hadSoftware(app, words, answers, today) {
  const was = await app.store.inputs(app.id), at = `${today}T16:00:00Z`;
  const r = softwareAnswer(was, { do: "on", words, answers }, { at, day: today, seat: seatOf({ role: "owner" }), me: { id: "owner", name: "The owner" } });
  if (!r.setup) throw new Error(r.say);
  await app.store.putInput(app.id, "setup", { rows: r.setup, at });
}
