import { createClient } from "@supabase/supabase-js";
import { handleBook } from "../lib/book.js";
import { supabaseCaller } from "../lib/caller_data.js";
import { deliverToHagenQuietly, supabaseFounderStore } from "../lib/founder_push.js";
import { meetSecret, meetToken, readMeetToken } from "../lib/meet_token.js";
import { clientIp } from "../lib/ratelimit.js";

/**
 * Booking a Meet from the site (lib/book.js, docs/build/SPEC.md section 14.3): the visitor's time, their
 * two answers and the figures Hubris computed from their file in their own browser. Written with the
 * service role into public.meets and funnel_events, as a Meet booked on a call is. A file dropped on a
 * Meet's own link (/start?meet=<token>) puts its figures on that Meet; the token opens with
 * CHECKOUT_TOKEN_SECRET (lib/meet_token.js). A booking with no file is answered with its Meet's token, so the
 * page's done screen can add the file to that Meet the same way.
 */
export function POST(request) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const db = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
  const secret = meetSecret(process.env);
  return handleBook(request, {
    store: db ? supabaseCaller(db) : null,
    hagen: db ? (now) => deliverToHagenQuietly({ store: supabaseFounderStore(db), env: process.env, now }) : null,
    ip: clientIp(request.headers),
    meetOf: (token, now) => readMeetToken(secret, token, { now }),
    tokenOf: (m) => { try { return secret ? meetToken(secret, { id: m.id, startsAt: m.starts_at }) : null; } catch { return null; } },
  });
}
