/**
 * POST /api/hubris: a file or an order arrived, so run that client's agent now (lib/agent.js
 * handleArrival), inside the request, without waiting for the hourly pass. The owner app's upload
 * (task 7) and the buyers' ordering page (task 11) call it from the server with the shared secret;
 * nothing in a browser holds that secret.
 *
 *   POST { client_id, kind: "file" | "order" }  Authorization: Bearer <HUBRIS_AGENT_SECRET>
 *     200 { ok: true, sealed, held, called, graded, waiting, stopped }
 *     400 { error: "bad_request" }     401 { error: "not_allowed" }
 *     503 { error: "not_configured" }  500 { ok: false, error }   (the failure is in the client's log)
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { handleArrival } from "./agent.js";
import { deliverQuietly } from "./owner_push.js";

export const AGENT_ENV = ["HUBRIS_AGENT_SECRET", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const sha = (s) => createHash("sha256").update(String(s)).digest();
/** The secret compared in constant time, as hashes of equal length. */
export const sameSecret = (want, got) => Boolean(want) && Boolean(got) && timingSafeEqual(sha(want), sha(got));

export async function handleAgentPost(request, { env, makeStore, hagen = null, now = () => new Date() }) {
  if (AGENT_ENV.some((k) => !env[k])) return json({ error: "not_configured" }, 503);
  const auth = request.headers.get("authorization") ?? "";
  if (!sameSecret(env.HUBRIS_AGENT_SECRET, auth.replace(/^Bearer\s+/i, ""))) return json({ error: "not_allowed" }, 401);
  let body;
  try { body = await request.json(); } catch { return json({ error: "bad_request" }, 400); }
  if (!UUID.test(String(body?.client_id ?? "")) || !["file", "order"].includes(body?.kind)) return json({ error: "bad_request" }, 400);
  const store = makeStore();
  const res = await handleArrival({ store, clientId: body.client_id, kind: body.kind, now: now() });
  // Hagen hears of a broken run or a client's first $1,000 at once (lib/founder_push.js)
  await hagen?.(now());
  if (!res.ok) return json({ ok: false, error: res.error }, 500);
  // the owner hears what the run found for them at once (lib/owner_push.js); what can't go out waits for the catch-up
  await deliverQuietly({ store, env, clientId: body.client_id, now: now() });
  const { sealed, held, called, graded, waiting, stopped } = res;
  return json({ ok: true, sealed, held, called, graded, waiting, stopped });
}
