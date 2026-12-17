/**
 * TEST_MODE: the one switch between building and going live (docs/history/SPEC.md section 3).
 *
 * On unless TEST_MODE is set to exactly "off". While it is on, nothing reaches a real person or a
 * real card: every email goes to FOUNDER_EMAIL, with the intended recipient named in the subject;
 * Stripe takes a test key only (STRIPE_TEST_SECRET_KEY, or a STRIPE_SECRET_KEY that is itself a
 * test key) and refuses a live one; and cold email stays in dry run. Only Hagen turns it off.
 * The engine reads the same setting the same way (engine/src/hubricon_engine/test_mode.py).
 *
 *   isTestMode(env)        -> true unless env.TEST_MODE is "off"
 *   stripeKey(env)         -> the Stripe key this mode allows, or null; never a live key in test mode
 *   stripeEnv(env)         -> env with STRIPE_SECRET_KEY set to that key (or removed), for the
 *                             handlers that check the key by name
 *   routeEmail(msg, env)   -> { to, subject } the email is actually sent to
 */
const live = (env) => String(env?.TEST_MODE ?? "").trim().toLowerCase() === "off";

export const isTestMode = (env = globalThis.process?.env ?? {}) => !live(env);

const TEST_KEY = /^(?:sk|rk)_test_/;

export function stripeKey(env = globalThis.process?.env ?? {}) {
  if (live(env)) return env.STRIPE_SECRET_KEY || null;
  // in test mode: the test key, or a secret key that is a test key; a live key is never used
  for (const k of [env.STRIPE_TEST_SECRET_KEY, env.STRIPE_SECRET_KEY]) if (k && TEST_KEY.test(k)) return k;
  return null;
}

export function stripeEnv(env = globalThis.process?.env ?? {}) {
  const key = stripeKey(env);
  const out = { ...env };
  if (key) out.STRIPE_SECRET_KEY = key; else delete out.STRIPE_SECRET_KEY;
  return out;
}

export function routeEmail({ to, subject }, env = globalThis.process?.env ?? {}) {
  if (live(env)) return { to, subject };
  const founder = String(env.FOUNDER_EMAIL ?? "").trim();
  return { to: founder || null, subject: `[TEST, meant for ${to}] ${subject}` };
}
