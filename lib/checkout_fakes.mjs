// Fakes for the self-serve checkout tests: a Supabase client that keeps its
// rows in memory, a Stripe client that records what it was asked, and a
// Resend that never leaves the process. Nothing here touches a network, a
// database or a card. Not a test file itself (node --test does not run it).
import { CHECKOUT_ENV, isCodeKey } from "./checkout.js";

// the live chain: these tests describe what happens once Hagen turns TEST_MODE off. Test mode has its own
// tests (lib/test_mode.test.mjs), and provisioning in test mode one below in lib/provision.test.mjs
export const ENV = { ...Object.fromEntries(CHECKOUT_ENV.map((k) => [k, `${k.toLowerCase()}_value`])), STRIPE_CHECKOUT_PRICE_ID: "stripe_checkout_price_id_value", TEST_MODE: "off" };

// The unique constraints the real schema has and provisioning leans on.
const UNIQUE = {
  clients: [["contact_email"], ["stripe_customer_id"], ["stripe_subscription_id"]],
  client_emails: [["client_id", "kind", "ref_id"]],
  client_users: [["user_id", "client_id"]],
  hubris_inputs: [["client_id", "kind"]],
};
const DEFAULTS = {
  client_emails: () => ({ ref_id: "" }),
  client_users: () => ({ role: "member" }),
};
const DUPLICATE = { code: "23505", message: "duplicate key value violates unique constraint" };

let serial = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++serial).padStart(12, "0")}`;

/**
 * fakeDb({ clients: [...] }): `db.store` holds the tables, `db.fail` maps
 * "table.op" (op: select, insert, update, upsert, delete) or "rpc.name" or
 * "auth.createUser" to an error message that call then answers with, and
 * `db.calls` lists every write in order.
 */
export function fakeDb(tables = {}, { users = [], sessions = {} } = {}) {
  const store = { intake_tokens: [], stripe_events: [], ...structuredClone(tables) };
  const db = { store, fail: {}, calls: [], users: structuredClone(users), sessions };
  const rows = (name) => (store[name] ||= []);
  const failing = (key) => (db.fail[key] ? { message: db.fail[key] } : null);

  const clash = (name, row, except = null) =>
    (UNIQUE[name] || []).some((cols) =>
      cols.every((c) => row[c] !== null && row[c] !== undefined) &&
      rows(name).some((r) => r !== except && cols.every((c) => r[c] === row[c])));

  db.from = (name) => {
    const q = { op: "select", filters: [], patch: null, added: null, cap: null, count: false, conflict: null };
    const match = (r) => q.filters.every((f) => f(r));
    const run = () => {
      const err = failing(`${name}.${q.op}`);
      if (err) return { data: null, error: err };
      if (q.op === "insert") {
        const made = [];
        for (const given of q.added) {
          const row = { id: uuid(), ...(DEFAULTS[name]?.() ?? {}), ...structuredClone(given) };
          if (clash(name, row)) return { data: null, error: DUPLICATE };
          made.push(row);
        }
        rows(name).push(...made);
        db.calls.push([`${name}.insert`, ...made]);
        return { data: structuredClone(made), error: null };
      }
      if (q.op === "upsert") {
        const cols = (q.conflict || "id").split(",").map((s) => s.trim());
        const out = [];
        for (const given of q.added) {
          const hit = rows(name).find((r) => cols.every((c) => r[c] === given[c]));
          if (hit) Object.assign(hit, structuredClone(given));
          else rows(name).push({ id: uuid(), ...(DEFAULTS[name]?.() ?? {}), ...structuredClone(given) });
          out.push(structuredClone(hit ?? rows(name).at(-1)));
        }
        db.calls.push([`${name}.upsert`, ...out]);
        return { data: out, error: null };
      }
      const hits = rows(name).filter(match);
      if (q.op === "update") {
        for (const r of hits) {
          if (clash(name, { ...r, ...q.patch }, r)) return { data: null, error: DUPLICATE };
        }
        for (const r of hits) Object.assign(r, structuredClone(q.patch));
        db.calls.push([`${name}.update`, q.patch, hits.length]);
        return { data: structuredClone(hits), error: null };
      }
      if (q.op === "delete") {
        store[name] = rows(name).filter((r) => !hits.includes(r));
        db.calls.push([`${name}.delete`, hits.length]);
        return { data: structuredClone(hits), error: null };
      }
      if (q.order) { const [c, up] = q.order; hits.sort((a, b) => (a[c] === b[c] ? 0 : (a[c] ?? "") < (b[c] ?? "") ? -1 : 1) * (up ? 1 : -1)); }
      const shown = q.cap === null ? hits.slice(q.skip ?? 0) : hits.slice(q.skip ?? 0, (q.skip ?? 0) + q.cap);
      return q.count ? { data: null, count: hits.length, error: null } : { data: structuredClone(shown), error: null };
    };
    const one = (strict) => {
      const { data, error } = run();
      if (error) return { data: null, error };
      if (data.length > 1) return { data: null, error: { code: "PGRST116", message: "more than one row" } };
      if (data.length === 0 && strict) return { data: null, error: { code: "PGRST116", message: "no rows" } };
      return { data: data[0] ?? null, error: null };
    };
    const api = {
      select: (_cols, opts) => { if (opts?.head) q.count = true; return api; },
      insert: (row) => { q.op = "insert"; q.added = [].concat(row); return api; },
      upsert: (row, opts) => { q.op = "upsert"; q.added = [].concat(row); q.conflict = opts?.onConflict; return api; },
      update: (patch) => { q.op = "update"; q.patch = patch; return api; },
      delete: () => { q.op = "delete"; return api; },
      eq: (c, v) => { q.filters.push((r) => r[c] === v); return api; },
      // the one shape asked for: "<col>.is.null,<col>.neq.<value>"
      or: (s) => { const m = /^(\w+)\.is\.null,\1\.neq\.(.+)$/.exec(s); if (!m) throw new Error(`fakeDb: or(${s})`); q.filters.push((r) => r[m[1]] == null || r[m[1]] !== m[2]); return api; },
      // Postgres: null is neither equal nor unequal, so a row without a value is left out
      neq: (c, v) => { q.filters.push((r) => r[c] != null && r[c] !== v); return api; },
      in: (c, vs) => { q.filters.push((r) => vs.includes(r[c])); return api; },
      is: (c, v) => { q.filters.push((r) => (r[c] ?? null) === v); return api; },
      not: (c, _op, v) => { q.filters.push((r) => (r[c] ?? null) !== v); return api; },
      gte: (c, v) => { q.filters.push((r) => r[c] != null && r[c] >= v); return api; },
      lt: (c, v) => { q.filters.push((r) => r[c] != null && r[c] < v); return api; },
      order: (c, { ascending = true } = {}) => { q.order = [c, ascending]; return api; },
      limit: (n) => { q.cap = n; return api; },
      range: (from, to) => { q.skip = from; q.cap = to - from + 1; return api; },
      maybeSingle: async () => one(false),
      single: async () => one(true),
      then: (resolve, reject) => Promise.resolve(run()).then(resolve, reject),
    };
    return api;
  };

  db.rpc = async (fn, args) => {
    const err = failing(`rpc.${fn}`);
    if (err) return { data: null, error: err };
    if (fn === "create_intake_token") {
      if (store.intake_tokens.some((t) => t.token_hash === args.p_token_hash)) return { data: null, error: DUPLICATE };
      const row = {
        id: uuid(), client_id: args.p_client_id, token_hash: args.p_token_hash,
        label: args.p_label ?? null, expires_at: args.p_expires_at ?? null, revoked_at: null,
      };
      store.intake_tokens.push(row);
      db.calls.push(["rpc.create_intake_token", row]);
      return { data: row.id, error: null };
    }
    // the MCP connector's keys (20261130000001_mcp_connector.sql): one live key a client, a new one revokes the old
    if (fn === "mcp_issue_key") {
      if (!/^[0-9a-f]{64}$/.test(args.p_token_hash ?? "")) return { data: null, error: { message: "p_token_hash must be a SHA-256 in lowercase hex" } };
      const at = new Date().toISOString();
      for (const t of store.intake_tokens) if (t.client_id === args.p_client_id && t.purpose === "mcp" && !t.revoked_at && !t.label?.startsWith("signed in: ")) t.revoked_at = at;
      const row = { id: uuid(), client_id: args.p_client_id, token_hash: args.p_token_hash, label: args.p_label ?? "mcp key", expires_at: null, revoked_at: null, purpose: "mcp" };
      store.intake_tokens.push(row);
      db.calls.push(["rpc.mcp_issue_key", { client_id: row.client_id, label: row.label }]);
      return { data: row.id, error: null };
    }
    // an app that signed in: a key of its own beside the others, and one turned off alone (20261229000001_connect_by_signing_in.sql)
    if (fn === "mcp_connect_key") {
      const row = { id: uuid(), client_id: args.p_client_id, token_hash: args.p_token_hash, label: `signed in: ${args.p_app}`, expires_at: args.p_expires_at, revoked_at: null, purpose: "mcp" };
      store.intake_tokens.push(row);
      return { data: row.id, error: null };
    }
    if (fn === "mcp_revoke_key") {
      const on = store.intake_tokens.filter((t) => t.token_hash === args.p_token_hash && t.purpose === "mcp" && !t.revoked_at);
      for (const t of on) t.revoked_at = new Date().toISOString();
      return { data: on.length, error: null };
    }
    if (fn === "mcp_revoke_keys") {
      const at = new Date().toISOString();
      let n = 0;
      for (const t of store.intake_tokens) if (t.client_id === args.p_client_id && t.purpose === "mcp" && !t.revoked_at) { t.revoked_at = at; n++; }
      return { data: n, error: null };
    }
    // whose address it is (20261219000001_own_sign_in.sql)
    if (fn === "sign_in_user_by_email") return { data: db.users.filter((u) => u.email?.toLowerCase() === String(args.p_email).trim().toLowerCase()).map((u) => ({ id: u.id, email: u.email.toLowerCase() })), error: null };
    if (fn === "record_stripe_event") {
      const fresh = !store.stripe_events.includes(args.p_event_id);
      if (fresh) store.stripe_events.push(args.p_event_id);
      return { data: fresh, error: null };
    }
    return { data: null, error: { code: "PGRST202", message: `Could not find the function ${fn}` } };
  };

  db.auth = {
    admin: {
      createUser: async ({ email }) => {
        const err = failing("auth.createUser");
        if (err) return { data: { user: null }, error: err };
        if (db.users.some((u) => u.email === email)) {
          return { data: { user: null }, error: { message: "A user with this email address has already been registered" } };
        }
        const user = { id: uuid(), email };
        db.users.push(user);
        db.calls.push(["auth.createUser", email]);
        return { data: { user }, error: null };
      },
      getUserById: async (id) => {
        const err = failing("auth.getUserById");
        if (err) return { data: { user: null }, error: err };
        const user = db.users.find((u) => u.id === id);
        return user ? { data: { user: structuredClone(user) }, error: null } : { data: { user: null }, error: { message: "User not found" } };
      },
      listUsers: async ({ page = 1, perPage = 50 } = {}) => {
        const err = failing("auth.listUsers");
        if (err) return { data: { users: [] }, error: err };
        return { data: { users: db.users.slice((page - 1) * perPage, page * perPage) }, error: null };
      },
    },
    getUser: async (jwt) => {
      const user = db.sessions[jwt];
      return user ? { data: { user }, error: null } : { data: { user: null }, error: { message: "invalid JWT" } };
    },
  };
  return db;
}

/**
 * A completed Checkout Session as Stripe sends it on checkout.session.completed: subscription mode, so the first
 * month paid (its first invoice), a customer, and the monthly subscription.
 */
export function paidSession(over = {}) {
  return {
    id: "cs_test_a1b2c3d4e5f6",
    object: "checkout.session",
    mode: "subscription",
    status: "complete",
    payment_status: "paid",
    amount_total: 250000,
    customer: "cus_new1",
    subscription: "sub_new1",
    invoice: "in_new1",
    payment_intent: null,
    customer_details: { email: "Owner@Brand.com", name: "Dana Owner" },
    metadata: { hubricon_plan: "self_serve" },
    ...over,
  };
}

/** The price STRIPE_CHECKOUT_PRICE_ID names, as Stripe answers prices.retrieve: the monthly fee, every month. */
export const goodPrice = (over = {}) => ({ id: "price_new1", active: true, currency: "usd", unit_amount: 250000, recurring: { interval: "month", interval_count: 1 }, ...over });

/**
 * A Stripe that records. `sessions` maps a Checkout Session id to what
 * retrieve answers; `subs` maps a subscription id to what
 * subscriptions.retrieve answers (by default an active one);
 * `invoices` are the ones invoices.retrieve answers as given; `price` is what prices.retrieve answers (goodPrice by default), `listed` what prices.list finds by lookup key, `coded` the prices under a pay link's codes, by key; invoices.retrieve answers an invoice paid by
 * pi_<id after "in_">; refunds.create answers re_<payment intent>; `cards` are the cards
 * paymentMethods.list finds; `fail` maps "prices.retrieve", "invoices.retrieve", "checkout.create",
 * "checkout.retrieve", "portal.create", "subscriptions.retrieve",
 * "subscriptions.update", "subscriptions.cancel", "invoices.update",
 * "setupIntents.retrieve", "paymentIntents.retrieve", "refunds.create",
 * "paymentMethods.list", "paymentMethods.detach",
 * "paymentMethods.attach" or "customers.update" to a message.
 */
export function fakeStripe({ sessions = {}, subs = {}, intents = {}, invoices = {}, price = goodPrice(), listed = goodPrice({ id: "price_looked_up" }), coded = {}, cards = ["pm_new1"], fail = {},
  url = "https://checkout.stripe.test/c/pay/cs_test_abc12345" } = {}) {
  const calls = [];
  const holds = [];
  const saved = [...cards];
  const boom = (key) => { if (fail[key]) throw new Error(fail[key]); };
  return {
    calls,
    holds,
    cards: saved,
    prices: {
      retrieve: async (id) => {
        calls.push(["prices.retrieve", id]);
        boom("prices.retrieve");
        return { ...price, id };
      },
      list: async (params) => {
        calls.push(["prices.list", params]);
        boom("prices.list");
        const [key] = params.lookup_keys ?? [];
        if (isCodeKey(key)) return { data: coded[key] ? [{ ...coded[key], lookup_key: key }] : [] };
        return { data: listed ? [listed] : [] };
      },
    },
    paymentIntents: {
      retrieve: async (id) => {
        calls.push(["paymentIntents.retrieve", id]);
        boom("paymentIntents.retrieve");
        return intents[id] ?? { id, status: "succeeded", payment_method: `pm_${id.replace(/^pi_/, "")}`, customer: "cus_new1" };
      },
    },
    refunds: {
      create: async (params, opts) => {
        calls.push(["refunds.create", params, opts]);
        boom("refunds.create");
        return { id: `re_${params.payment_intent}`, status: "succeeded" };
      },
    },
    setupIntents: {
      retrieve: async (id) => {
        calls.push(["setupIntents.retrieve", id]);
        boom("setupIntents.retrieve");
        return intents[id] ?? { id, payment_method: `pm_${id.replace(/^seti_/, "")}`, customer: "cus_new1" };
      },
    },
    paymentMethods: {
      list: async (params) => {
        calls.push(["paymentMethods.list", params]);
        boom("paymentMethods.list");
        return { data: saved.map((id) => ({ id })) };
      },
      detach: async (id) => {
        calls.push(["paymentMethods.detach", id]);
        boom("paymentMethods.detach");
        if (saved.includes(id)) saved.splice(saved.indexOf(id), 1);
        return { id, customer: null };
      },
      attach: async (id, params) => {
        calls.push(["paymentMethods.attach", id, params]);
        boom("paymentMethods.attach");
        return { id, customer: params.customer };
      },
    },
    customers: {
      update: async (id, params) => {
        calls.push(["customers.update", id, params]);
        boom("customers.update");
        return { id, ...params };
      },
    },
    checkout: {
      sessions: {
        create: async (params) => { calls.push(["checkout.create", params]); boom("checkout.create"); return { id: "cs_test_abc12345", url }; },
        retrieve: async (id) => {
          calls.push(["checkout.retrieve", id]);
          boom("checkout.retrieve");
          if (!sessions[id]) throw Object.assign(new Error(`No such checkout.session: ${id}`), { code: "resource_missing", statusCode: 404 });
          return sessions[id];
        },
      },
    },
    billingPortal: {
      sessions: {
        create: async (params) => {
          calls.push(["portal.create", params]);
          if (params.flow_data && fail["portal.flow"]) throw new Error(fail["portal.flow"]);
          boom("portal.create");
          return { id: "bps_test_1", url: "https://billing.stripe.test/p/session/bps_test_1" };
        },
      },
    },
    subscriptions: {
      retrieve: async (id) => {
        calls.push(["subscriptions.retrieve", id]);
        boom("subscriptions.retrieve");
        return { id, status: "active", cancel_at_period_end: false, current_period_end: 1796083200, ...(subs[id] ?? {}) };
      },
      update: async (id, params) => {
        calls.push(["subscriptions.update", id, params]);
        boom("subscriptions.update");
        return { id, ...params, current_period_end: 1796083200 };
      },
      cancel: async (id, params) => {
        calls.push(["subscriptions.cancel", id, params]);
        boom("subscriptions.cancel");
        return { id, status: "canceled", canceled_at: 1796083200, ended_at: 1796083200 };
      },
    },
    invoices: {
      update: async (id, params) => { holds.push([id, params]); boom("invoices.update"); return { id, ...params }; },
      retrieve: async (id, params) => {
        calls.push(["invoices.retrieve", id, params]);
        boom("invoices.retrieve");
        if (invoices[id]) return invoices[id];
        return { id, status: "paid", payments: { data: [{ status: "paid", payment: { type: "payment_intent", payment_intent: `pi_${id.replace(/^in_/, "")}` } }] } };
      },
    },
  };
}

/** A Resend that answers 200 and keeps what it was sent. */
export function fakeResend({ status = 200 } = {}) {
  const sent = [];
  const fetchImpl = async (url, init) => {
    sent.push({ url, ...JSON.parse(init.body) });
    return new Response(JSON.stringify(status === 200 ? { id: `re_${sent.length}` } : { message: "resend is down" }), {
      status, headers: { "content-type": "application/json" },
    });
  };
  return { sent, fetchImpl };
}
