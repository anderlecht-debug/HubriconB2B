/**
 * The call teams on this machine: the real pages and the real handlers on a real Postgres with invented companies in it
 * (scripts/trial/pg_db.mjs). Nothing leaves the machine.
 *
 *   node scripts/trial/teams.mjs     serves the private page, every room of it, and prints its address
 *   teamsWorld({ now })              { url, db, sql, store, links, mails, setNow, close }, for the walk and the tests. The booking
 *                                    funnel is here too, on the same database, so a demo booked on /book is one Hagen has
 */
import http from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { adminRows, argoRows, callRows, logRows, meetRows, moneyRows } from "../../lib/admin_data.js";
import { handleAdmin } from "../../lib/admin_route.js";
import { supabaseStore } from "../../lib/agent_store.js";
import { supabaseCaller } from "../../lib/caller_data.js";
import { handleBook } from "../../lib/book.js";
import { bookMail, bookingConfig } from "../../lib/book_mail.js";
import { handleJoin } from "../../lib/join.js";
import { meetToken, readMeetToken } from "../../lib/meet_token.js";
import { roomOf, supabaseClosers } from "../../lib/closers.js";
import { linksOf, supabaseTeams } from "../../lib/team_data.js";
import { handleTeam } from "../../lib/team_route.js";
import { openTestDatabase } from "./pg_db.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json", ".pdf": "application/pdf" };
export const SECRET = "teams-trial-only";

/** An invented state's list, in the columns the real ones have. No business, name or number in it is real. */
export function inventedList(state, n, { start = 0 } = {}) {
  const A = ["Bluff", "Cedar", "Marlow", "Tinker", "Halden", "Osage", "Pike", "Ridgeway", "Stanton", "Vela"], B = ["Machine Works", "Metal Forming", "Tool and Die", "Millwork", "Plastics", "Gear", "Plating", "Castings"];
  const F = ["Ana", "Marcus", "Priya", "Dale", "Rosa", "Ben", "Linh", "Joe"], L = ["Ortega", "Hill", "Raman", "Becker", "Nowak", "Price"];
  const zip = { TX: "75201", OH: "44101", CA: "90001" }[state] ?? "10001", town = { TX: "Waco", OH: "Canton", CA: "Fresno" }[state] ?? "Anytown", area = { TX: "254", OH: "330", CA: "559" }[state] ?? "315";
  const row = (i) => [`${A[i % 10]} ${B[(i >> 1) % 8]} ${i + 1}`, `+1${area}${String(2000000 + start + i)}`, i % 4 === 3 ? "" : `${F[i % 8]} ${L[i % 6]}`, i % 4 === 3 ? "" : "Company officer", town, state, zip, "Machined parts", String(8 + (i * 7) % 120), i % 3 ? "" : "https://example.com/", "", "ABCDEF"[Math.floor(i / Math.max(1, n / 6))], "Confirmed"];
  return ["Company,Phone,Contact,Role,City,State,Zip,Makes,Employees,Website,Email,Wave,How sure", ...Array.from({ length: n }, (_, i) => row(i).join(","))].join("\r\n");
}

let visitors = 0;   // the booking door counts tries by address across the whole process, so each world is a visitor of its own
export async function teamsWorld({ now: clock = () => new Date(), access = async () => "ok" } = {}) {
  let set = null;
  const now = () => set ?? clock(), mails = [], config = bookingConfig(), ip = `198.51.100.${++visitors}`;
  const mail = bookMail({ config, env: { FOUNDER_EMAIL: "founder@example.com" }, sendEmail: async (m) => { mails.push(m); return { ok: true }; } });
  const pg = await openTestDatabase(), store = supabaseTeams(pg.db), caller = supabaseCaller(pg.db), closers = supabaseClosers(pg.db);
  let links = null;
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    // vercel.json sends /join/<demo> to api/book.js, and the page asks that door itself while it waits
    const joining = url.pathname.startsWith("/join/") ? new URL(`/api/book?join=${url.pathname.slice(6)}`, url) : url.pathname === "/api/book" && req.method === "GET" ? url : null;
    if (joining) {
      const r = await handleJoin(new Request(joining), { room: (id) => roomOf(closers, id, { now: now() }), now, contact: config.contact_email });
      res.writeHead(r.status, Object.fromEntries(r.headers));
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    if (url.pathname.startsWith("/api/")) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const request = new Request(url, { method: req.method, headers: req.headers, ...(chunks.length ? { body: Buffer.concat(chunks) } : {}) });
      const r = url.pathname === "/api/book" ? await handleBook(request, { store: caller, config, mail, ip, now, meetOf: (t, at) => readMeetToken(SECRET, t, { now: at }), tokenOf: (m) => meetToken(SECRET, { id: m.id, startsAt: m.starts_at }) })
        : url.pathname === "/api/team" ? await handleTeam(request, { store, caller, closers, secret: SECRET, links, now })
        : url.pathname === "/api/admin" ? await handleAdmin(request, { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "x", CHECKOUT_TOKEN_SECRET: SECRET }, access, caller, closers, teams: store, links, now,
          rows: (at) => adminRows(pg.db, { now: at }), money: (at) => moneyRows(pg.db, { now: at }), meets: (at) => meetRows(pg.db, { now: at }), calls: (at) => callRows(pg.db, { now: at }),
          log: (at) => logRows(pg.db, { now: at }), argo: (at) => argoRows(pg.db, { now: at }), makeStore: () => supabaseStore(pg.db),
          reach: { database: async () => { const r = await pg.db.from("clients").select("id").limit(1); if (r.error) throw new Error(r.error.message); } } }) : new Response("{}", { status: 404 });
      res.writeHead(r.status, Object.fromEntries(r.headers));
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    // Vercel adds its page counter to the live site; here it is an empty script, so its absence is no finding
    if (url.pathname.startsWith("/_vercel/")) { res.writeHead(200, { "content-type": TYPES[".js"] }); return res.end(); }
    const file = (url.pathname === "/" ? ["/index.html"] : [url.pathname, `${url.pathname}.html`]).map((p) => path.join(root, path.normalize(p))).find((f) => f.startsWith(root + path.sep) && existsSync(f) && statSync(f).isFile());
    if (!file) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    res.end(readFileSync(file));
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const url = `http://127.0.0.1:${server.address().port}`;
  links = linksOf(SECRET, url);
  return { url, ...pg, store, caller, closers, links, mails, setNow: (iso) => { set = new Date(iso); }, async close() { server.closeAllConnections(); await new Promise((ok) => server.close(ok)); await pg.close(); } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const w = await teamsWorld();
  console.log(`Hagen's private page: ${w.url}/admin\nCtrl-C ends it.`);
  process.on("SIGINT", async () => { await w.close(); process.exit(0); });
}
