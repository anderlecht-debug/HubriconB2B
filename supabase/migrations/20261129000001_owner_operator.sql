-- The owner-operator (the referee offer, 29 Nov 2026).
--
-- An owner-operator pays on /start with a bank statement or the prices they
-- typed, and no store. Two changes make that recordable:
--
-- 1. clients.platform admits 'any': a client whose files are a bank statement
--    or typed prices. The pay button sends the route /start read ("bank" or
--    "prices"; lib/checkout.js ROUTES), the Checkout Session carries it as
--    hubricon_route and the platform it makes as hubricon_platform, and
--    lib/provision.js writes that platform on the client row. The engine runs
--    no Amazon or Shopify model for 'any' (selfserve.py BY_HAND): the first
--    call is prepared by hand through the inner loop
--    (docs/agents/INNER_LOOP.md), and go-live and the 14-day backstop
--    (golive.py) work as for any card client. Until this is applied, a
--    provisioning that writes 'any' breaks the check and the client row is
--    not written: the webhook answers Stripe with an error and Stripe retries,
--    so apply this before /start sends "bank" or "prices" to production.
--
-- 2. uploads.report_type admits their three files:
--      bank_statement  exactly Date,Description,Amount: lib/bank.js's rewrite
--                      of the bank's CSV, every long number in a description
--                      (a run of 6 or more digits, or a card number in groups)
--                      masked to its last 4
--      price_list      Job,Price,Jobs a month,Parts and labor share: the
--                      numbers typed on /start (lib/start.js PRICE_LIST_HEADER)
--      invoices        exactly Date,Description,Amount: lib/bank.js's rewrite
--                      of any invoicing export (readInvoices): the day, the job
--                      or customer, what it came to; what a price call is graded
--                      on (the price paid and the jobs done, before and after)
--    No engine parser reads any of them. api/intake.js reads each in full the
--    moment it lands (lib/intake.js settleByHand): one that passes is marked
--    'parsed' with its rows; one that does not, a statement with an account
--    number in it included, is deleted from the store and marked 'failed'
--    with the sentence that says what to fix.
--
-- Not applied by the build: Hagen applies it.

alter table public.clients drop constraint if exists clients_platform_check;
alter table public.clients add constraint clients_platform_check
  check (platform in ('amazon', 'shopify', 'both', 'any'));

alter table public.uploads drop constraint if exists uploads_report_type_check;
alter table public.uploads add constraint uploads_report_type_check
  check (report_type in ('business_report', 'sku_economics', 'ppc_search_terms',
                         'ppc_campaign', 'fba_inventory', 'cogs',
                         'fba_reimbursements', 'fba_returns', 'inventory_ledger',
                         'inventory_health', 'transactions',
                         'shopify_orders', 'shopify_products', 'shopify_inventory',
                         'shopify_payouts',
                         'meta_ads', 'google_ads_campaign', 'google_ads_search_terms',
                         'bank_statement', 'price_list', 'invoices'));
