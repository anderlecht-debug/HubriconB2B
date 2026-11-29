-- The owner-operator's two files (the referee offer, 29 Nov 2026).
--
-- An owner-operator pays on /start with a bank statement or the prices they
-- typed, and no store. Their two files become intake report types:
--
--   bank_statement  exactly Date,Description,Amount: lib/bank.js's rewrite of
--                   the bank's CSV, every run of 6 or more digits in a
--                   description masked to its last 4
--   price_list      Job,Price,Jobs a month,Parts and labor share: the five
--                   numbers typed on /start (lib/start.js PRICE_LIST_HEADER)
--
-- No engine parser reads either. api/intake.js reads each in full the moment
-- it lands (lib/intake.js settleByHand): one that passes is marked 'parsed'
-- with its rows; one that does not, a statement with an account number in it
-- included, is deleted from the store and marked 'failed' with the sentence
-- that says what to fix. The first call is prepared by hand.
--
-- Not applied by the build: Hagen applies it. Until it is, the intake refuses
-- both kinds at the database (the insert breaks this check), so nothing is
-- stored that the check does not admit.

alter table public.uploads drop constraint if exists uploads_report_type_check;
alter table public.uploads add constraint uploads_report_type_check
  check (report_type in ('business_report', 'sku_economics', 'ppc_search_terms',
                         'ppc_campaign', 'fba_inventory', 'cogs',
                         'fba_reimbursements', 'fba_returns', 'inventory_ledger',
                         'inventory_health', 'transactions',
                         'shopify_orders', 'shopify_products', 'shopify_inventory',
                         'shopify_payouts',
                         'meta_ads', 'google_ads_campaign', 'google_ads_search_terms',
                         'bank_statement', 'price_list'));
