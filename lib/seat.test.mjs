// Has the owner of a business ever signed in? (lib/seat.js) Auth's own record of it, read through fakes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { seatSignedIn } from "./seat.js";
import { supabaseStore } from "./agent_store.js";
import { ensureSeat } from "./provision.js";
import { fakeDb } from "./checkout_fakes.mjs";

const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
const db = (users, seats) => fakeDb({ client_users: seats }, { users });

test("a seat made at checkout has no sign-in until somebody opens a link sent to its address", async () => {
  // the card page's seat: a user made for the typed email, confirmed by nobody
  const d = fakeDb({ clients: [{ id: A, contact_email: "owner@brand.com" }] });
  assert.equal(await ensureSeat(d, A, "owner@brand.com"), null);
  assert.equal(await seatSignedIn(d, A), false);
  // the owner opens their sign-in link: auth writes the moment on the user
  d.users[0].last_sign_in_at = "2026-12-04T16:00:00Z";
  assert.equal(await seatSignedIn(d, A), true);
});

test("any seat's sign-in counts for its own business, and nobody else's", async () => {
  const users = [{ id: "u1", email: "a@x.example" }, { id: "u2", email: "b@x.example", last_sign_in_at: "2026-12-01T10:00:00Z" }, { id: "u3", email: "c@y.example" }];
  const d = db(users, [{ user_id: "u1", client_id: A }, { user_id: "u2", client_id: A }, { user_id: "u3", client_id: B }]);
  assert.equal(await seatSignedIn(d, A), true);
  assert.equal(await seatSignedIn(d, B), false);
  assert.equal(await seatSignedIn(d, "33333333-3333-4333-8333-333333333333"), false, "a business with no seat");
  // the store the agent's deliveries use asks the same question
  const store = supabaseStore(d);
  assert.equal(await store.signedIn(A), true);
  assert.equal(await store.signedIn(B), false);
});

test("a sign-in that cannot be read is not a no: it throws, and the caller decides", async () => {
  const d = db([{ id: "u1", email: "a@x.example" }], [{ user_id: "u1", client_id: A }]);
  d.fail["client_users.select"] = "the connection dropped";
  await assert.rejects(seatSignedIn(d, A), /reading the seats: the connection dropped/);
  delete d.fail["client_users.select"];
  d.fail["auth.getUserById"] = "auth is down";
  await assert.rejects(seatSignedIn(d, A), /reading a seat's sign-in: auth is down/);
  await assert.rejects(supabaseStore(d).signedIn(A), /auth is down/);
});
