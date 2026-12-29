/**
 * The two phrases the owner app shows for connecting their own LLM (docs/history/SPEC.md section 15, task 13b): the button's label and the
 * line under it.
 *
 * They live here, alone, because the page that shows them runs in a browser (lib/owner_page.js, loaded by
 * assets/owner-app.js) and the module that makes the keys runs on the server (lib/owner_mcp.js, with node:crypto).
 * A browser fetches everything a script imports before it runs any of it, so the page takes its words from a file
 * that imports nothing. scripts/browser-graph.test.mjs holds that for every page.
 */
export const LABEL = "Connect your LLM";
export const UNDER = "Claude, ChatGPT or another AI you already use. The building runs on your own plan.";
