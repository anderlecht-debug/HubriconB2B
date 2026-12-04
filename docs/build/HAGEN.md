# What only Hagen can supply or approve

Each item says what it unblocks. Nothing here stops the build: each is built against a placeholder
or a mock until it arrives.

- [x] ~~A Supabase test project~~ · Hagen, 2026-12-02: build with what exists. The account's only active project is production, so migrations are written and tested against the in-repo fake database and never applied to production
- [ ] A Stripe test price for the $1,000 plan, if `npm run stripe:setup` cannot make one with the test key · unblocks task 5's test charge · mocked Stripe until then
- [ ] A Google Places API key · unblocks task 9's nightly refill · built against a recorded sample response
- [x] ~~Calendar access for Meet invites~~ · Hagen, 2026-12-02: he sends the Google Meet link himself by text message, only to a lead who consented. "Meet booked" prepares that text with his Meet link for him to send from his own phone
- [ ] DNS records so Resend can send from a subdomain per client · unblocks email in each client's business name · test mode sends everything to FOUNDER_EMAIL meanwhile
- [ ] VAPID keys for web push (task 7) · unblocks push notifications · email stands in
- [x] FOUNDER_EMAIL · Hagen gave his Hubricon address on 2026-12-02; it is in the local `.env` (never in git: the repo is public)
- [ ] Switching the agent on in production (task 5d), once the build reaches `main`: apply `supabase/migrations/20261203000001_hubris_agent.sql` and `20261204000001_owner_bookings.sql` (The Audience's bookings), set `HUBRIS_AGENT_SECRET` in Vercel's Production environment (generate with `openssl rand -base64 48`), and set the repository variable `HUBRIS_AGENT` to `on` for the hourly catch-up · until then the trigger answers 503 and the catch-up job is skipped; the build runs the agent on the fake store
- [ ] A look at the tree's still frame: `docs/review/tapestry-desktop-far.png`, `-middle`, `-close-left`, `-close-right`, `-close-roots` and `tapestry-phone-far.png` (Henderson Supply, an invented example; re-take them with `node scripts/tapestry-still.mjs`) · unblocks task 16, the tree's motion · say what to change, or "go"
- [ ] A look at the owner app's Home: `docs/review/owner-desktop-live.png`, `-quiet`, `-loading`, `-broken`, `-stale`, `-empty` and `owner-phone-live.png` (Henderson Supply, an invented example; re-take them with `node scripts/owner-still.mjs`) · say what to change
- [ ] A look at setup on the call: `docs/review/owner-desktop-setup-start.png`, `-setup-mid`, `-setup-done` and `owner-phone-setup-mid.png` (Henderson Supply, an invented example) · say what to change
- [ ] A look at The Calls: `docs/review/owner-desktop-calls.png` and `owner-phone-calls.png` (Henderson Supply a day after its first file, an invented example) · say what to change
- [ ] A look at The Verdict: `docs/review/owner-desktop-verdict.png` (one certificate open) and `owner-phone-verdict.png` (Henderson Supply on December 15, an invented example) · say what to change
- [ ] A look at Ask Hubris: `docs/review/owner-desktop-ask.png` and `owner-phone-ask.png` ("Why did Acme order less this month?" at Henderson Supply, an invented example) · say what to change
- [ ] Ask Hubris's wording by Claude: set `HUBRIS_ASK_MODEL=on` in Vercel (ANTHROPIC_API_KEY is already there) if you want answers reworded by Claude Haiku · it spends credits on each question (at most 40 a business a day); the answers and their figures are the same either way, so leaving it off costs nothing
- [ ] A look at The Audience: `docs/review/owner-desktop-audience.png` (Joe's Diner's delivery open) and `owner-phone-audience.png` (Henderson Supply early on December 1, an invented example) · say what to change
- [ ] A look at The Wiring: `docs/review/owner-desktop-wiring.png` and `owner-phone-wiring.png` (Henderson Supply twelve days after its last file, with a made-up live plan, an invented example) · say what to change
- [ ] Stripe's customer portal, in test mode and later live (Settings → Billing → Customer portal): allow customers to update payment methods, and save it once · unblocks "Update card" in The Wiring; until then the button says the plan can't be changed here and to text Hagen
- [ ] A look at one account: `docs/review/owner-desktop-account.png` and `owner-phone-account.png` (Acme Foods, slipping, at Henderson Supply, an invented example) · say what to change
- [ ] Add `https://www.hubricon.com/app` to Supabase's allowed redirect URLs (Authentication → URL Configuration), once the build reaches `main` · unblocks the owner app's sign-in link; the portal's `/portal` link keeps working meanwhile. The app also reads the agent's tables, so it opens only after the agent's migration is applied ("Switching the agent on" above)
- [ ] The live switch: turning TEST_MODE off · nothing real is sent or charged until then. Once the build branch reaches `main`, production also runs in test mode (emails to FOUNDER_EMAIL, Stripe test key only) until `TEST_MODE=off` is set in Vercel's Production environment and in the operator's GitHub environment. FOUNDER_EMAIL must be set there too, to his Hubricon address
- [x] Merging task pull requests into the build branch · Hagen, 2026-12-02: "Yes, build branch only". The loop guard allows a merge whose base is `build/hubris-distributors` and still refuses `main`
