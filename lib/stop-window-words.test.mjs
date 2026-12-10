// A move inside the owner's rules goes out once its stop window has passed, with no yes (lib/agent.js). So no page and
// no screen the app draws may say that nothing goes out without the owner's yes. Corrected 2026-12-09: the setup's
// next steps said it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { STOP_WINDOW_HOURS } from "./agent.js";

const OVERCLAIM = /nothing (goes|is sent|gets sent) (out )?(without|until) (your|you say) yes|never sends? anything without your yes/i;

test("while moves inside the rules go out after the stop window, nothing says every move waits for a yes", () => {
  assert.ok(STOP_WINDOW_HOURS > 0, "the stop window this test guards");
  const root = new URL("../", import.meta.url);
  const files = [
    ...readdirSync(root).filter((f) => f.endsWith(".html")),
    ...readdirSync(new URL("lib/", root)).filter((f) => f.endsWith(".js")).map((f) => `lib/${f}`),
  ];
  for (const f of files) {
    const s = readFileSync(new URL(f, root), "utf8");
    // the assistant's drafts (the demo's chat) are drafts: nothing in that connection sends
    const said = s.replace(/Want me to draft a note to each\? Nothing goes out until you say yes\./g, "");
    assert.doesNotMatch(said, OVERCLAIM, `${f} says every move waits for a yes`);
  }
});
