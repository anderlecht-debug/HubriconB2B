/**
 * How a draft looked, on its way from the owner's open screen to their own Claude (docs/build/BUILDER.md, section 6). The pictures are made in the
 * draft's closed frame (assets/built-picture.js) and pass through here for one answer of software_check: kept only while that answer is waited for,
 * and taken away as they are handed over.
 *
 *   picturesIn(xs)               what a screen sent, down to what really is a picture: [{ of, src, width, height }]
 *   shownOf(pictures, from, tokens)  -> { shown: [{ says, type, data }], first, last, all }    as many as one answer has room for, one at the least
 */
export const SEEN = { answer: 24_000, waits: 55_000, most: 16, chars: 3_000_000, tokens: 13_000 };
const PICTURE = /^data:(image\/(?:png|jpeg));base64,((?:iVBORw0KGgo|\/9j\/)[A-Za-z0-9+/]+={0,2})$/, side = (v) => (Number.isInteger(v) && v > 0 && v <= 4000 ? v : null);

export function picturesIn(xs) {
  const out = []; let chars = 0;
  for (const p of (Array.isArray(xs) ? xs : []).slice(0, SEEN.most)) {
    if (!p || typeof p.src !== "string" || (chars += p.src.length) > SEEN.chars || !PICTURE.test(p.src) || !side(p.width) || !side(p.height)) continue;
    out.push({ of: String(p.of ?? "").replace(/\s+/g, " ").slice(0, 160), src: p.src, width: p.width, height: p.height });
  }
  return out;
}
/** One answer to an assistant holds 25,000 tokens, words and pictures together (code.claude.com/docs/en/mcp), and a picture is about its width by its height over 750. */
export function shownOf(pictures, from = 1, tokens = SEEN.tokens) {
  const shown = []; let left = Math.min(tokens, SEEN.tokens), i = Math.max(1, from) - 1; const first = i + 1;
  for (; i < pictures.length; i += 1) {
    const p = pictures[i], cost = (p.width * p.height) / 750; if (shown.length && cost > left) break; left -= cost;
    const [, type, data] = PICTURE.exec(p.src); shown.push({ says: `Picture ${i + 1} of ${pictures.length}: ${p.of}`, type, data });
  }
  return { shown, first, last: i, all: pictures.length };
}
