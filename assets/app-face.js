// The app's own face, Source Sans 3 (BRAND.md v23), for what can't fetch one: the closed frame a piece of software runs in, whose policy lets in a font only
// where it is written out as data:, and a drawing made into a picture. assets/fonts/source-sans-3.woff2 is the same file Google serves, under the licence beside it.
//   appFace()   -> the rule that brings it in, read once. Where the file can't be had, no rule: the words are then in the system's own face
//   faceNow()   -> the same, or nothing until it has been read
const AT = "/assets/fonts/source-sans-3.woff2"; let asked = null, had = "";
export const faceNow = () => had;
export const appFace = () => (asked ??= (async () => {
  try {
    const r = await fetch(AT); if (!r.ok) throw new Error(`${AT} didn't load`);
    const data = await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; r.blob().then((b) => f.readAsDataURL(new Blob([b], { type: "font/woff2" })), no); });
    return (had = `@font-face { font-family: "Source Sans 3"; font-weight: 200 900; src: url(${data}) format("woff2"); }`);
  } catch { asked = null; return ""; }
})());
