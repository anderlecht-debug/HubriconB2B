// What the screens round a piece call whoever wrote it (docs/build/BUILDER.md): the app by its name where the server knows it from how it signed in
// (lib/agent_store.js llmApp), else "your LLM". Nothing is ever called by a name it didn't sign in with.
let name = null;
export const named = (it) => { if (it !== undefined) name = typeof it === "string" && it ? it : null; };
export const llm = () => name ?? "your LLM", Llm = () => name ?? "Your LLM";
/** To somebody on the team, whose own it isn't. */
export const theirLlm = () => name ?? "Your company's LLM";
