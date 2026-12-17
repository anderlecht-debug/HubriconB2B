/**
 * The two phrases the owner app shows for asking from ChatGPT or Claude (once "Connect your LLM"; docs/history/SPEC.md section 15, task 13b): the button's
 * label and the line under it.
 *
 * They live here, alone, because the page that shows them runs in a browser (lib/owner_page.js, loaded by
 * assets/owner-app.js) and the module that makes the keys runs on the server (lib/owner_mcp.js, with node:crypto).
 * A browser fetches everything a script imports before it runs any of it, so the page takes its words from a file
 * that imports nothing. scripts/browser-graph.test.mjs holds that for every page.
 */
export const LABEL = "Ask from ChatGPT or Claude";
export const UNDER = "Your customers and orders, right in the app you already use.";
