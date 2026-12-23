/**
 * Has the owner of a business ever signed in? (2026-12-04, with the setup sitting, lib/sitting.js.)
 *
 * A card saved at checkout makes the business and a seat for the email typed on Stripe's page (lib/provision.js
 * ensureSeat), and nobody has yet shown that the address is theirs. The first time anyone opens a sign-in link sent
 * to it, auth writes the moment on that user (`last_sign_in_at`); with Hubricon's own sign-in, the first session
 * (public.sign_in_sessions) is that moment. Two things wait on that:
 *
 *   - an alert falls back to email only for an address somebody has signed in from (lib/owner_push.js): before that,
 *     a file's own words are never mailed to an address nobody has proven is theirs;
 *   - a setup sitting ends there (lib/owner_route.js sitterOf): once the owner signs in, the card page's own way in
 *     is over, on every device.
 *
 *   seatSignedIn(db, clientId) -> true once any seat of this business has a sign-in on record, else false.
 *                                 Throws when it cannot be read: the caller decides what an unknown means.
 *   usersSignedIn(db, userIds)   -> the same of any of these sign-ins: somebody the owner added is emailed a reminder only once
 *                                 they have shown the address is theirs (lib/owner_push.js)
 */
export async function seatSignedIn(db, clientId) {
  const seats = await db.from("client_users").select("user_id").eq("client_id", clientId);
  if (seats.error) throw new Error(`reading the seats: ${seats.error.message}`);
  return usersSignedIn(db, (seats.data ?? []).map((s) => s.user_id));
}
export async function usersSignedIn(db, ids) {
  // Hubricon's own sign-in (lib/sign_in_server.js, 2026-12-19): a session opened with a passkey made after an emailed
  // code is that proof too
  if (ids.length) {
    const ours = await db.from("sign_in_sessions").select("id").in("user_id", ids).limit(1);
    if (ours.error) throw new Error(`reading a seat's sign-in: ${ours.error.message}`);
    if ((ours.data ?? []).length) return true;
  }
  for (const id of ids) {
    const { data, error } = await db.auth.admin.getUserById(id);
    if (error) throw new Error(`reading a seat's sign-in: ${error.message}`);
    if (data?.user?.last_sign_in_at) return true;
  }
  return false;
}
