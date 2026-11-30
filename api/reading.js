import { createClient } from "@supabase/supabase-js";
import { recordAnswer, showReading } from "../lib/reading_api.js";

/**
 * The owner's page: GET /r/<token> (rewritten to /api/reading?t=<token>) and the answers it posts
 * back (a form: t, finding, answer; or JSON { t, answer: "opened" } from the page's own script, so a
 * link preview never counts as an open). All of it is lib/reading_api.js.
 */
function getDb() {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
}

function missingEnv() {
  const missing = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].filter((name) => !process.env[name]);
  return missing.length ? new Response(`Server not configured: missing ${missing.join(", ")}`, { status: 500 }) : null;
}

export async function GET(request) {
  const off = missingEnv();
  if (off) return off;
  return showReading(getDb(), new URL(request.url).searchParams.get("t"));
}

export async function POST(request) {
  const off = missingEnv();
  if (off) return off;
  let t, finding, answer;
  try {
    if ((request.headers.get("content-type") || "").includes("application/json")) ({ t, finding, answer } = await request.json());
    else { const f = await request.formData(); t = f.get("t"); finding = f.get("finding"); answer = f.get("answer"); }
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  return recordAnswer(getDb(), String(t ?? ""), { finding: finding ? String(finding) : null, answer: String(answer ?? "") });
}
