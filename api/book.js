import { createClient } from "@supabase/supabase-js";
import { handleBook } from "../lib/book.js";
import { bookMail, bookingConfig } from "../lib/book_mail.js";
import { supabaseCaller } from "../lib/caller_data.js";
import { roomOf, supabaseClosers } from "../lib/closers.js";
import { deliverToHagenQuietly, supabaseFounderStore } from "../lib/founder_push.js";
import { handleJoin } from "../lib/join.js";
import { meetSecret, meetToken, readMeetToken } from "../lib/meet_token.js";
import { clientIp } from "../lib/ratelimit.js";

/** /join/<demo>: the address an owner is sent, to the room of whoever runs it (lib/closers.js roomOf); without one, a page that says so and waits with them (lib/join.js). */
export async function GET(request) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return handleJoin(request, { contact: bookingConfig().contact_email, room: url && key ? (id) => roomOf(supabaseClosers(createClient(url, key, { auth: { persistSession: false } })), id) : null });
}

/**
 * The booking funnel's one endpoint (lib/book.js): the application saved screen by screen, the open times for a
 * qualified one, the call booked, moved or cancelled, and what /book/confirmed shows. Written with the service role
 * into public.applications, public.meets and funnel_events. The confirmation goes out from the booking itself
 * (lib/book_mail.js); the later reminders from POST { task: "reminders" } with the BOOKING_CRON_SECRET header, which
 * a scheduler calls. A booking's links (move, cancel, add a file) carry its token, sealed with CHECKOUT_TOKEN_SECRET
 * (lib/meet_token.js); a file dropped on /start?meet=<token> still puts its figures on that call.
 */
export function POST(request) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const db = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
  const secret = meetSecret(process.env);
  const config = bookingConfig();
  return handleBook(request, {
    store: db ? supabaseCaller(db) : null,
    hagen: db ? (now) => deliverToHagenQuietly({ store: supabaseFounderStore(db), env: process.env, now }) : null,
    ip: clientIp(request.headers),
    config,
    mail: bookMail({ config, env: process.env }),
    cronSecret: process.env.BOOKING_CRON_SECRET || null,
    meetOf: (token, now) => readMeetToken(secret, token, { now }),
    tokenOf: (m) => { try { return secret ? meetToken(secret, { id: m.id, startsAt: m.starts_at }) : null; } catch { return null; } },
  });
}
