# What only Hagen can supply or approve

Each item says what it unblocks. Nothing here stops the build: each is built against a placeholder
or a mock until it arrives.

- [ ] A Supabase branch or test project to build against · unblocks every migration from task 5 on being tried outside production · migrations are written and unit-tested meanwhile, never applied to production
- [ ] A Stripe test price for the $1,000 plan, if `npm run stripe:setup` cannot make one with the test key · unblocks task 5's test charge · mocked Stripe until then
- [ ] A Google Places API key · unblocks task 9's nightly refill · built against a recorded sample response
- [ ] Access to create Google Meet invites on his calendar · unblocks "Meet booked" creating the invite · falls back to a fixed Meet link and an emailed calendar file
- [ ] DNS records so Resend can send from a subdomain per client · unblocks email in each client's business name · test mode sends everything to FOUNDER_EMAIL meanwhile
- [ ] VAPID keys for web push (task 7) · unblocks push notifications · email stands in
- [ ] A lawyer's check, before the live switch, of: the card plan in `terms.html` (charged once $1,000 is proven), the data agreement, the consent wording for texts, buyers' data held for the distributor, email sent on a client's behalf, and the rules for cold-calling mobile numbers · `docs/offer/legal-review.md` holds the earlier review
- [ ] The tree's still frame, once task 6 saves it to `docs/review/` · unblocks task 16, the tree's motion
- [ ] The live switch: turning TEST_MODE off · nothing real is sent or charged until then. Note: once the build branch reaches `main`, production also runs in test mode (emails to FOUNDER_EMAIL, Stripe test key only) until `TEST_MODE=off` is set in Vercel's Production environment and in the operator's GitHub environment. FOUNDER_EMAIL must be set there too.
- [ ] **Merging task pull requests into the build branch.** The plan has Claude merge them into `build/hubris-distributors` (never `main`), but the loop guard (`.claude/hooks/loop_guard.mjs`, 30 November: "Without merging anything until I say so") refuses every merge. Until Hagen says otherwise, task branches are stacked on each other and wait as open pull requests (#52, #53 and on)
