/**
 * SHA-256 as hex, the same digest node:crypto gives, for a file a browser loads too (scripts/browser-graph.test.mjs):
 * what lib/odd.js names a line by has to be read wherever stock is counted (lib/came.js). Small texts only.
 */
const FRAC = (x) => ((x - Math.floor(x)) * 2 ** 32) | 0, PRIMES = [];
for (let n = 2; PRIMES.length < 64; n++) if (PRIMES.every((p) => n % p)) PRIMES.push(n);
const START = PRIMES.slice(0, 8).map((p) => FRAC(Math.sqrt(p))), K = PRIMES.map((p) => FRAC(Math.cbrt(p)));
const turn = (x, n) => (x >>> n) | (x << (32 - n));

export function sha256(text) {
  const said = new TextEncoder().encode(text), size = ((said.length + 72) >> 6) << 6, bytes = new Uint8Array(size), view = new DataView(bytes.buffer), w = new Int32Array(64);
  bytes.set(said); bytes[said.length] = 0x80; view.setUint32(size - 8, Math.floor(said.length / 2 ** 29)); view.setUint32(size - 4, said.length << 3);
  let h = START;
  for (let at = 0; at < size; at += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getInt32(at + i * 4);
    for (let i = 16; i < 64; i++) { const a = w[i - 15], b = w[i - 2]; w[i] = w[i - 16] + (turn(a, 7) ^ turn(a, 18) ^ (a >>> 3)) + w[i - 7] + (turn(b, 17) ^ turn(b, 19) ^ (b >>> 10)); }
    let [a, b, c, d, e, f, g, z] = h;
    for (let i = 0; i < 64; i++) {
      const one = (z + (turn(e, 6) ^ turn(e, 11) ^ turn(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0, two = ((turn(a, 2) ^ turn(a, 13) ^ turn(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      z = g; g = f; f = e; e = (d + one) | 0; d = c; c = b; b = a; a = (one + two) | 0;
    }
    h = [a, b, c, d, e, f, g, z].map((x, i) => (x + h[i]) | 0);
  }
  return h.map((x) => (x >>> 0).toString(16).padStart(8, "0")).join("");
}
