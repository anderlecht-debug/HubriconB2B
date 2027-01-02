/**
 * What the shop's own AI wrote for ASK (scripts/broll/shop.mjs): written by an AI from the guide the connector gives (lib/mcp/build_guide.js), and
 * handed in the same way, with software_write. The clips film this, running.
 */
export const JOB_BOARD = {
  "manifest.json": JSON.stringify({
    name: "Job board", does: "Every job by machine and day. Drag one when things move, and see which won't make their due date.",
    adds: [{ id: "shop_job", name: "Job", plural: "Jobs", means: "one job on the floor", key: "job", links: { customer: "customer" },
      properties: {
        job: { type: "text", means: "job number", numbered: { from: 5180 } }, customer: { type: "text", means: "who it is for" }, part: { type: "text", means: "what we make" }, qty: { type: "number", unit: "pieces", means: "how many" },
        machine: { type: "text", means: "the machine it runs on" }, runs: { type: "date", means: "the day it runs" }, due: { type: "date", means: "the day it is due" },
        status: { type: "text", means: "where it stands", choices: ["Waiting on stock", "Material in", "Running", "Done"] },
      },
      sheet: { job: "Job", customer: "Customer", part: "Part", qty: "Qty", machine: "Machine", runs: "Runs", due: "Due", status: "Status" } }],
    reads: { customer: ["account"] }, changes: [{ kind: "shop_job", may: ["add", "edit", "remove"] }],
    today: [
      { kind: "shop_job", when: [{ property: "status", op: "!=", value: "Done" }, { property: "runs", op: ">", value: { property: "due" } }], title: "Job {job} for {customer} runs after it is due", day: "due" },
      { kind: "shop_job", when: [{ property: "status", op: "!=", value: "Done" }, { property: "due", op: "=", value: "+1" }], title: "Job {job} for {customer} is due tomorrow", day: "due" },
    ],
    not: ["It doesn't tell the customer anything."], checks: ["a job can be added and moved"],
  }),
  "index.html": `<main><header class="k-top"><p class="k-quiet" id="sum"></p><div class="k-acts" id="acts"></div></header><div id="plan"></div></main>`,
  "app.js": `const me = await hub.me();
const STEPS = ["Waiting on stock", "Material in", "Running", "Done"];
let jobs = [], names = [], from = me.today;
const open = (j) => j.status !== "Done", misses = (j) => open(j) && j.runs && j.due && j.runs > j.due;
async function load() {
  const [j, c] = await hub.read([{ kind: "shop_job", sort: ["runs", "job"], limit: 1000 }, { kind: "customer", fields: ["account"], sort: "account", limit: 2000 }]);
  jobs = j.rows; names = c.rows.map((r) => r.account); draw();
}
const card = (j) => ({ title: j.job + "  " + (j.part ?? ""), lines: [[j.customer, j.qty ? kit.number(j.qty) + " pcs" : ""].filter(Boolean).join(", "), j.due ? "Due " + kit.day(j.due) : ""], tag: misses(j) ? "Misses its date" : j.status, tone: misses(j) ? "late" : j.status === "Done" ? "done" : null });
function draw() {
  const late = jobs.filter(misses).length, n = jobs.filter(open).length, machines = [...new Set(jobs.map((j) => j.machine).filter(Boolean))].sort();
  document.querySelector("#sum").textContent = !n ? "Nothing on the floor." : n + (n === 1 ? " job" : " jobs") + " on the floor. " + (late ? late + (late === 1 ? " won't make its due date." : " won't make their due dates.") : "Every one makes its due date.");
  document.querySelector("#acts").replaceChildren(kit.button("Earlier", () => { from = kit.plus(from, -5); draw(); }), kit.button("Later", () => { from = kit.plus(from, 5); draw(); }), kit.button("Add a job", () => edit(null, {}), { main: true }));
  if (!jobs.length) return document.querySelector("#plan").replaceChildren(kit.nothing("No jobs yet. Bring in your job board, or add the first one."));
  kit.plan("#plan", { rows: jobs.filter((j) => open(j) || j.runs >= from), lanes: machines, lane: "machine", day: "runs", from, days: 5, today: me.today, card, onOpen: (j) => edit(j), onAdd: ({ lane, day }) => edit(null, { machine: lane, runs: day }),
    onMove: async (j, to) => { await hub.save([{ do: "edit", kind: "shop_job", key: j.key, values: { machine: to.lane, runs: to.day } }]); await load(); } });
}
function edit(j, start) {
  const v = j ?? start, machines = [...new Set(jobs.map((x) => x.machine).filter(Boolean))].sort();
  const side = kit.open({ title: j ? "Job " + j.job : "A job", fill: (el) => kit.form(el, {
    fields: [{ id: "customer", label: "Customer", options: names, value: v.customer, required: true }, { id: "part", label: "Part", value: v.part, required: true }, { id: "qty", label: "Pieces", type: "number", value: v.qty }, { id: "machine", label: "Machine", options: machines, value: v.machine }, { id: "runs", label: "Runs", type: "date", value: v.runs }, { id: "due", label: "Due", type: "date", value: v.due }, { id: "status", label: "Status", choices: STEPS, value: v.status ?? "Waiting on stock", required: true }],
    onSave: async (values) => { await hub.save([j ? { do: "edit", kind: "shop_job", key: j.key, values } : { do: "add", kind: "shop_job", values }]); side.close(); await load(); },
    onRemove: j ? async () => { if (await kit.ask("Remove this job?", { yes: "Remove it" })) { await hub.save([{ do: "remove", kind: "shop_job", key: j.key }]); side.close(); await load(); } } : null }) });
}
hub.changed(load);
await load();`,
  "checks.js": `check("a job can be added and moved", async (t) => {
  await hub.save([{ do: "add", kind: "shop_job", values: { customer: "A test customer", part: "A test part", machine: "Mill", runs: "2027-01-12", due: "2027-01-13", status: "Material in" } }]);
  let got = await hub.read({ kind: "shop_job" }); t.is(got.total, 1, "the job kept");
  await hub.save([{ do: "edit", kind: "shop_job", key: got.rows[0].key, values: { runs: "2027-01-13" } }]);
  got = await hub.read({ kind: "shop_job" }); t.is(got.rows[0].runs, "2027-01-13", "the day it runs");
});`,
};
