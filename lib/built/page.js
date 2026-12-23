/**
 * The screen a piece of the owner's own software stands on (docs/build/BUILDER.md): #business?made=<id>, &draft=1 for the version not on yet,
 * made=new while the first one is being written, made=all for everything there is. Only the place it goes: assets/made.js asks for the piece and
 * draws what is said around it, and the piece itself is in its closed frame (built-frame.html), never in this page.
 */
const ID = /^(p\d{1,9}|[0-9a-f-]{36}|new|all)$/;
export const madeParams = (sp) => (ID.test(sp.get("made") ?? "") ? { made: sp.get("made"), ...(sp.get("draft") ? { draft: true } : {}) } : {});
export const madeScreen = ({ made, draft = false }) => `<section class="ob md" data-room-body="business" data-made="${made}"${draft ? " data-made-draft" : ""}><p class="ws-empty" role="status">Opening.</p></section>`;
