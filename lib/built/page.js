/**
 * The screen a piece of the owner's own software stands on (docs/build/BUILDER.md): #business?piece=<id>, &draft=1 for the version not on yet,
 * &at=<kind>/<key> for one thing it keeps, opened from a search or another thing's page,
 * &bring=<its kind>/<list> for a newer file of a list on the map, shown line by line as the piece opens (lib/built/newer_file.js),
 * piece=new while the first one is being written, piece=all for everything there is. Only the place it goes: assets/made.js asks for the piece and
 * draws what is said around it, and the piece itself is in its closed frame (built-frame.html), never in this page.
 */
const AT = /^[a-z][a-z0-9_]{0,39}\/[\w-]{1,60}$/;
const BRING = /^[a-z][a-z0-9_]{0,59}\/[a-z0-9_]{1,60}$/;
const ID = /^(p\d{1,9}|[0-9a-f-]{36}|new|all)$/;
export const madeParams = (sp) => (ID.test(sp.get("piece") ?? "") ? { piece: sp.get("piece"), ...(sp.get("draft") ? { draft: true } : {}), ...(AT.test(sp.get("at") ?? "") ? { at: sp.get("at") } : {}), ...(BRING.test(sp.get("bring") ?? "") ? { bring: sp.get("bring") } : {}) } : {});
export const madeScreen = ({ piece, draft = false, at = null, bring = null }) => `<section class="ob md" data-room-body="business" data-made="${piece}"${draft ? " data-made-draft" : ""}${at ? ` data-made-at="${at}"` : ""}${bring ? ` data-made-bring="${bring}"` : ""}><p class="ws-empty" role="status">Opening.</p></section>`;
