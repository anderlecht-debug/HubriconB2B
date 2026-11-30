-- The referee's sealed calls (29 Nov 2026), and the grade kinds they carry.
--
-- 1. directives.channel admits 'any': a call on an owner-operator's business
--    (clients.platform 'any', migration 20261129000001), written, sealed and
--    delivered by `hubricon call <client> --file move.json` (engine
--    referee.py). Until this is applied that command refuses at its first
--    write: the call's row is refused by the check, so nothing is sealed,
--    emailed or charged.
--
-- 2. directives.attribution admits the referee's two grade kinds beside the
--    four the store models write: price_realised (what customers paid at the
--    new price, and how many jobs were done at it) and forecast_check (the
--    owner's own later numbers, inside or outside the sealed range). engine
--    grades.py is the one list, and `hubricon measure --kind` writes a key from
--    it. Until this is applied a grade of either kind is refused and nothing
--    is recorded; direct, isolated, attributable and none work as before.
--
-- Not applied by the build: Hagen applies it.

alter table public.directives drop constraint if exists directives_channel_check;
alter table public.directives add constraint directives_channel_check
  check (channel in ('amazon', 'shopify', 'any'));

alter table public.directives drop constraint if exists directives_attribution_check;
alter table public.directives add constraint directives_attribution_check
  check (attribution in ('direct', 'price_realised', 'forecast_check', 'isolated', 'attributable', 'none'));
