/**
 * The owner's page behind its link: hubricon.com/r/<token> (vercel.json rewrites it to
 * /api/reading?t=<token>). One link, one job: the token resolves only for the purpose "reading"
 * (lib/token.js; migration 20261201000001_readings.sql), to one client, and the page is that client's
 * latest approved reading and nothing else. No reading id is ever in the URL.
 *
 *   showReading(db, token)                      -> Response: the page, or 404
 *   recordAnswer(db, token, { finding, answer }) -> Response: 303 back to the page, or 204 for "opened"
 *
 * A snapshot whose own sentences fail lib/reading.js audit is never served, whatever is in the row.
 * The page is sent no-store, noindex and no-referrer; its title carries no figure (a link preview
 * shows the title).
 */
import { resolveTokenFor } from "./token.js";
import { createHash } from "node:crypto";
import { audit, canonical } from "./reading.js";
import { renderReading } from "./reading_page.js";

export const ANSWERS = ["yes", "no", "opened"];
const HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "x-robots-tag": "noindex, nofollow",
  "referrer-policy": "no-referrer",
};
const notFound = () => new Response("This link is not active. Text Hagen for a new one.", { status: 404, headers: { ...HEADERS, "content-type": "text/plain; charset=utf-8" } });

async function latest(db, clientId) {
  const { data, error } = await db.from("readings").select("id, snapshot, sha256, approved_at")
    .eq("client_id", clientId).order("approved_at", { ascending: false }).limit(1);
  if (error || !data?.length) return null;
  return data[0];
}

/** The fingerprint Hagen published with (scripts/reading.mjs): a row whose snapshot changed since is never served. */
export const fingerprint = (snap) => createHash("sha256").update(canonical(snap)).digest("hex");

const findingIds = (snap) => [snap.top, ...snap.shows, ...snap.more].filter(Boolean).map((f) => f.id);

export async function showReading(db, token) {
  const who = await resolveTokenFor(db, token, "reading");
  if (!who) return notFound();
  const row = await latest(db, who.client_id);
  if (!row) return notFound();
  const snap = row.snapshot;
  if (row.sha256 !== fingerprint(snap) || audit(snap).length) return new Response("Hagen is checking this page. Text him and he'll send it again.", { status: 503, headers: HEADERS });
  let answer = null;
  if (snap.top) {
    const { data } = await db.from("reading_events").select("kind").eq("reading_id", row.id).eq("finding", snap.top.id)
      .in("kind", ["yes", "no"]).order("at", { ascending: false }).limit(1);
    answer = data?.[0]?.kind ?? null;
  }
  return new Response(renderReading(snap, { token, answer }), { status: 200, headers: HEADERS });
}

export async function recordAnswer(db, token, { finding = null, answer }) {
  if (!ANSWERS.includes(answer)) return new Response("Bad request", { status: 400 });
  const who = await resolveTokenFor(db, token, "reading");
  if (!who) return notFound();
  const row = await latest(db, who.client_id);
  if (!row) return notFound();
  if (answer !== "opened" && !findingIds(row.snapshot).includes(finding)) return new Response("Bad request", { status: 400 });
  const { error } = await db.from("reading_events").insert({ reading_id: row.id, client_id: who.client_id, kind: answer, finding: answer === "opened" ? null : finding });
  if (error) return new Response("Could not save. Text Hagen your answer.", { status: 500 });
  if (answer === "opened") return new Response(null, { status: 204 });
  return new Response(null, { status: 303, headers: { location: `/r/${encodeURIComponent(token)}#${encodeURIComponent(finding)}`, "cache-control": "no-store" } });
}
