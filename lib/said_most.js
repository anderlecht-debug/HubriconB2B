/**
 * How much an owner may say in one box, and what they are told past it. The box never stops taking letters by itself and nothing drops the end of what
 * they said: the page says it is too long before they press (assets/owner-app.js), and the server keeps none of it (lib/owner_gaps.js).
 *
 *   MOST_SAID             the characters one box takes, once spaces are tidied
 *   tooLong(words)        what to tell them, or "" where it fits
 *
 * Pure, and imports nothing: the page and the server both read it.
 */
export const MOST_SAID = 4000;
export const tooLong = (words) => {
  const over = String(words ?? "").replace(/\s+/g, " ").trim().length - MOST_SAID, n = (x) => x.toLocaleString("en-US");
  return over > 0 ? `This box takes ${n(MOST_SAID)} characters, and that is ${n(over)} over. Take some out, or say the rest as another one.` : "";
};
