/**
 * The rosette: one guilloché per sealed call, drawn from the call's seal fingerprint (docs/build/
 * SPEC.md section 9.3). The fingerprint sets its petals, rings, twist and spacing, so the same seal
 * always draws the same rosette and any change to the call draws a completely different one. It is
 * drawn in ink at sealing; a call that landed gets a blue thread wound through it; a missed one stays
 * ink. Pure: a string of SVG, the same in the browser, in Node and in an email.
 *
 * Each ring is a woven band, the way banknote guilloché is cut: a dozen or so fine sine strands
 * around the ring, each shifted a little in phase, so they cross and weave. The blue thread is one
 * more strand through the middle band, heavier, in the blue.
 *
 *   rosetteParams(fingerprint)                      -> { petals, rings, twist, spacing, strands }
 *   rosette(fingerprint, { size, landed, title })   -> "<svg ...>"
 *   rosetteStrokes(fingerprint, { size, landed })  -> { ink, thread, inkWidth, threadWidth }: the same, as points
 */
const HEX = /^[0-9a-f]{16,}$/i;
const byte = (hex, i) => parseInt(hex.slice((i * 2) % hex.length, ((i * 2) % hex.length) + 2), 16);

export function rosetteParams(fingerprint) {
  const hex = String(fingerprint ?? "").toLowerCase();
  if (!HEX.test(hex)) throw new Error("A rosette is drawn from a seal fingerprint: hexadecimal, 16 characters or more.");
  return {
    petals: 6 + (byte(hex, 0) % 15),            // 6 to 20 lobes on the outer band
    rings: 3 + (byte(hex, 1) % 3),              // 3 to 5 woven bands
    twist: (byte(hex, 2) / 255) * Math.PI,      // how far each band turns against the last
    spacing: 0.16 + (byte(hex, 3) / 255) * 0.06, // the band's width, a share of the radius
    strands: 9 + (byte(hex, 4) % 6),            // 9 to 14 strands to a band
    step: 2 + (byte(hex, 5) % 3),               // each inner band has more lobes by this
  };
}

const f = (n) => (Math.round(n * 100) / 100).toString();

/** One strand of a band: r(t) = r0 + amp * sin(lobes * t + phase), a closed loop, as points. */
function strandPoints(c, r0, amp, lobes, phase, steps = 240) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const r = r0 + amp * Math.sin(lobes * t + phase);
    pts.push([c + r * Math.cos(t), c + r * Math.sin(t)]);
  }
  return pts;
}
const pathOf = (pts) => `${pts.map(([x, y], i) => `${i ? "L" : "M"}${f(x)} ${f(y)}`).join("")}Z`;

/**
 * The rosette's strokes as points: the ink strands, and the blue thread when the call landed. The SVG
 * below and the notification's picture (lib/rosette_png.js) are both drawn from these, so they match.
 */
export function rosetteStrokes(fingerprint, { size = 120, landed = false } = {}) {
  const p = rosetteParams(fingerprint);
  const c = size / 2;
  const band = c * p.spacing;
  const ink = [];
  let middle = null, last = null;
  for (let k = 0; k < p.rings; k++) {
    const r0 = c * 0.9 - band / 2 - k * band * 1.05;
    if (r0 - band / 2 <= c * 0.1) break;
    const lobes = p.petals + k * p.step;
    for (let s = 0; s < p.strands; s++) ink.push(strandPoints(c, r0, band / 2, lobes, k * p.twist + (s / p.strands) * Math.PI));
    last = { r0, lobes, phase: k * p.twist };
    if (k === Math.floor((p.rings - 1) / 2)) middle = last;
  }
  // a landed call always carries its thread: when the inner rings did not fit, it runs through the last one drawn
  middle = middle ?? last;
  const thread = landed && middle ? strandPoints(c, middle.r0, band / 2, middle.lobes, middle.phase + Math.PI / 2) : null;
  return { ink, thread, inkWidth: 0.5, threadWidth: Math.max(1, size / 120) };
}

export function rosette(fingerprint, { size = 120, landed = false, title = null } = {}) {
  const { ink, thread: t, inkWidth, threadWidth } = rosetteStrokes(fingerprint, { size, landed });
  const stroke = (d, color, w) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const thread = t ? stroke(pathOf(t), "var(--blue, #0b5fff)", threadWidth) : "";
  const label = title ? `<title>${String(title).replace(/[<&>"]/g, (ch) => ({ "<": "&lt;", "&": "&amp;", ">": "&gt;", '"': "&quot;" })[ch])}</title>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img"${title ? "" : ' aria-hidden="true"'}>${label}${ink.map((pts) => stroke(pathOf(pts), "var(--ink, #0a0e17)", inkWidth)).join("")}${thread}</svg>`;
}
