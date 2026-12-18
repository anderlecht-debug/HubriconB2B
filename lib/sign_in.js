/**
 * Signing in to the owner app with the work account a business already has (Hagen, 2026-12-18, "Sign-in now,
 * connections next"; docs/build/FDE.md, "Signing in through the company"). The emailed link stays; beside it, Google
 * and Microsoft. Supabase Auth does all three: /auth/v1/authorize sends the browser to the provider and back to /app with
 * the session in the address's fragment, exactly as the emailed link does, so one reader (fromAddress) takes both.
 *
 * A provider's button shows only once /auth/v1/settings says Hagen switched it on, so nothing is offered that fails.
 * Sign-in asks the provider for the basic profile only (name and email address): no mail, calendar or files.
 * The account is found by its email address: Supabase links a Google or Microsoft sign-in to the user already made for
 * that address, so an owner's seat (lib/seat.js) opens with any of the three. An address with no seat opens nothing
 * (lib/owner_route.js answers 403).
 *
 *   PROVIDERS                         [{ id, name }], in the order the buttons stand
 *   offered(settings)                 the providers /auth/v1/settings has switched on
 *   authorizeUrl(base, id, back)      where a provider's button goes
 *   fromAddress(hash, search)         { session } after a sign-in, { say } after a refusal, or null
 */

export const PROVIDERS = [{ id: "google", name: "Google" }, { id: "azure", name: "Microsoft" }];

/** The providers Supabase reports as switched on, in PROVIDERS' order. Anything unreadable offers none. */
export function offered(settings) {
  const on = settings && typeof settings === "object" ? settings.external ?? {} : {};
  return PROVIDERS.filter((p) => on[p.id] === true);
}

export function authorizeUrl(base, id, back) {
  const p = PROVIDERS.find((x) => x.id === id);
  if (!p) throw new Error(`sign_in: no provider "${id}"`);
  const q = new URLSearchParams({ provider: p.id, redirect_to: back });
  // Microsoft sends no email address unless it is asked for one (Supabase's guide to signing in with Azure)
  if (p.id === "azure") q.set("scopes", "email");
  return `${base}/auth/v1/authorize?${q}`;
}

export const NOT_SET_UP = "That account isn't linked to a business here. Sign in with the email your business was set up with, or write to us.";
export const EXPIRED = "That link has expired or was used already. Send yourself a new one.";
export const DIDNT = "That sign-in didn't go through. Try again, or send yourself a link instead.";

/**
 * What the address the browser came back to says. The words of a refusal come from the address, which anyone can
 * write, so they are only ever matched against, never shown: the owner reads one of the three lines above.
 */
export function fromAddress(hash = "", search = "") {
  const h = new URLSearchParams(String(hash).replace(/^#/, ""));
  const token = h.get("access_token");
  if (token) {
    return { session: { access_token: token, refresh_token: h.get("refresh_token") || null, expires_at: Number(h.get("expires_at") || 0) } };
  }
  const q = new URLSearchParams(String(search).replace(/^\?/, ""));
  const pick = (k) => h.get(k) || q.get(k) || "";
  if (!pick("error") && !pick("error_code")) return null;
  const said = `${pick("error_code")} ${pick("error_description")}`.toLowerCase();
  if (/signup|sign.?ups? not allowed|user not found/.test(said)) return { say: NOT_SET_UP };
  if (/otp|expired/.test(said)) return { say: EXPIRED };
  return { say: DIDNT };
}
