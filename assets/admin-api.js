// /api/admin asked from a page of ours: the private page (assets/admin-app.js) and a booked demo (assets/demo-app.js).
// The session is Hubricon's own sign-in's cookie (assets/sign-in.js), which the browser sends by itself and no script
// can read. A browser that isn't signed in gets 401 and nothing else: the demo then shows the sample's figures.
export async function adminApi(query = "", body = null) {
  let res;
  try {
    res = await fetch(`/api/admin${query}`, body
      ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {});
  } catch { return { status: 0, data: {} }; }   // offline: the caller of this says so, and a call's outcome waits its turn
  let data = {};
  try { data = await res.json(); } catch { /* a page, not JSON */ }
  return { status: res.status, data };
}
