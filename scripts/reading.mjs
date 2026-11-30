#!/usr/bin/env node
/**
 * The owner's reading, from his statement to the link Hagen texts him. Everything stays under
 * brands/<code>/ (gitignored: client data never goes into git) until `publish`.
 *
 *   node scripts/reading.mjs draft <statement.csv> --code C [--owner Ray] [--photo] [--today YYYY-MM-DD]
 *                                  [--prices "Tune-up=89,Service call=79"] [--supply "ACME HVAC SUPPLY"]
 *       Reads the statement (a bank's CSV, or a photo copy that tied: scripts/tie-statement.mjs) and
 *       writes brands/C/reading.json, brands/C/reading.html (his page, marked a preview) and
 *       brands/C/black-box.html (Hagen's view).
 *
 *   node scripts/reading.mjs words C <words.json> [--by "Hagen"]
 *       Lays wording over the code's sentences ({ "<finding id>": { "title": "...", "move": "..." } }),
 *       keeping only what lib/reading.js checkWords passes; prints what it refused and why.
 *
 *   node scripts/reading.mjs publish C --client <uuid>
 *       Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Refuses a reading whose sentences fail the
 *       audit. Saves it as the client's reading, mints his link (purpose "reading", 400 days) and
 *       prints the text to send from Hagen's phone. Run it again to send a new month: the link stays.
 *
 *   node scripts/reading.mjs box C
 *       Rewrites brands/C/black-box.html; with the env set and the reading published, adds what he
 *       did on the page (opened, yes, no).
 */
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { analyseStatement, readStatement } from "../lib/bank.js";
import { applyWords, audit, buildReading } from "../lib/reading.js";
import { renderReading } from "../lib/reading_page.js";
import { blackBox } from "../lib/black_box.js";

const SITE = process.env.INTAKE_BASE_URL || "https://www.hubricon.com";
const dir = (code) => {
  if (!/^[A-Za-z0-9_-]{2,40}$/.test(code ?? "")) throw new Error("--code: letters, digits, - and _ only (a client code, never a name)");
  const d = `brands/${code}`;
  mkdirSync(d, { recursive: true });
  return d;
};
const sha = (snap) => createHash("sha256").update(JSON.stringify(snap)).digest("hex");

function args(argv) {
  const a = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith("--")) { a._.push(argv[i]); continue; }
    const k = argv[i].slice(2);
    a[k] = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true;
  }
  return a;
}

function write(d, snap, extra = {}) {
  writeFileSync(`${d}/reading.json`, `${JSON.stringify(snap, null, 2)}\n`);
  writeFileSync(`${d}/reading.html`, renderReading(snap, { preview: true }));
  writeFileSync(`${d}/black-box.html`, blackBox(snap, { sha: sha(snap), ...extra }));
}

export function prices(text) {
  if (!text || text === true) return null;
  return String(text).split(",").map((p) => p.split("=")).filter(([n, v]) => n?.trim() && Number(v) > 0)
    .map(([n, v]) => ({ name: n.trim(), cents: Math.round(Number(v) * 100) }));
}

async function db() {
  const missing = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].filter((k) => !process.env[k]);
  if (missing.length) throw new Error(`set ${missing.join(" and ")} first`);
  const { createClient } = await import("@supabase/supabase-js");
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
}

export async function main(argv) {
  const a = args(argv);
  const [cmd, x, y] = a._;
  if (cmd === "draft") {
    const d = dir(a.code);
    const read = readStatement(readFileSync(x, "utf8"));
    const today = a.today && a.today !== true ? new Date(`${a.today}T12:00:00Z`) : new Date();
    const snap = buildReading({ read, analysis: analyseStatement(read), today, owner: a.owner === true ? null : a.owner ?? null,
      file: a.photo ? "the statement you sent" : "your bank statement", photo: Boolean(a.photo), prices: prices(a.prices),
      supply: a.supply && a.supply !== true ? String(a.supply).split(",") : [] });
    write(d, snap);
    const problems = audit(snap);
    return [`Wrote ${d}/reading.json, reading.html and black-box.html.`, `Top move: ${snap.top?.title ?? "none"}`,
      ...(problems.length ? ["Audit problems:", ...problems] : ["Audit: every sentence's numbers are the code's own."])];
  }
  if (cmd === "words") {
    const d = dir(x);
    const snap = JSON.parse(readFileSync(`${d}/reading.json`, "utf8"));
    const { snap: out, refused } = applyWords(snap, JSON.parse(readFileSync(y, "utf8")), a.by && a.by !== true ? a.by : "words");
    write(d, out);
    return [`Kept ${out.worded.length - (snap.worded?.length ?? 0)} piece(s) of wording.`,
      ...refused.map((r) => `Refused ${r.id}.${r.key}: ${r.problems.join("; ")}`)];
  }
  if (cmd === "publish") {
    const d = dir(x);
    if (!a.client || a.client === true) throw new Error("--client <uuid> is the client row the link opens");
    const snap = { ...JSON.parse(readFileSync(`${d}/reading.json`, "utf8")), approved: new Date().toISOString().slice(0, 10) };
    const problems = audit(snap);
    if (problems.length) return [`Not published: ${problems.length} sentence problem(s).`, ...problems];
    const c = await db();
    const ins = await c.from("readings").insert({ client_id: a.client, snapshot: snap, sha256: sha(snap) }).select("id").single();
    if (ins.error) throw new Error(ins.error.message);
    const pub = existsSync(`${d}/published.json`) ? JSON.parse(readFileSync(`${d}/published.json`, "utf8")) : null;
    let url = pub?.client === a.client ? pub.url : null;
    if (!url) {
      const token = randomBytes(24).toString("base64url");
      const mint = await c.rpc("create_intake_token", { p_client_id: a.client, p_token_hash: createHash("sha256").update(token).digest("hex"),
        p_label: `reading ${snap.approved}`, p_expires_at: new Date(Date.now() + 400 * 86400000).toISOString() });
      if (mint.error) throw new Error(mint.error.message);
      url = `${SITE}/r/${token}`;
    }
    writeFileSync(`${d}/published.json`, `${JSON.stringify({ client: a.client, reading: ins.data.id, url, sha: sha(snap), approved: snap.approved }, null, 2)}\n`);
    write(d, snap, { published: { reading: ins.data.id, approved: snap.approved, url } });
    const hi = snap.owner ? `${snap.owner}, it's` : "It's";
    return ["Published. Text this from your phone:", "", `${hi} Hagen at Hubricon. Your statement, read: ${url}`, "",
      `(${d}/published.json holds the link. It is his key: never paste it anywhere else.)`];
  }
  if (cmd === "box") {
    const d = dir(x);
    const snap = JSON.parse(readFileSync(`${d}/reading.json`, "utf8"));
    const pub = existsSync(`${d}/published.json`) ? JSON.parse(readFileSync(`${d}/published.json`, "utf8")) : null;
    let events = null;
    if (pub && process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const { data } = await (await db()).from("reading_events").select("kind, finding, at").eq("reading_id", pub.reading).order("at");
      events = data ?? [];
    }
    writeFileSync(`${d}/black-box.html`, blackBox(snap, { sha: sha(snap), published: pub, events }));
    return [`Wrote ${d}/black-box.html${events ? ` with ${events.length} event(s)` : ""}.`];
  }
  return ["usage: node scripts/reading.mjs draft|words|publish|box ... (see the top of scripts/reading.mjs)"];
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/reading.mjs")) {
  main(process.argv.slice(2)).then((lines) => console.log(lines.join("\n")), (e) => { console.error(e.message); process.exit(1); });
}
