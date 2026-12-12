-- Stock (docs/build/STOCK.md, lib/stock.js): two more kinds of file the owner can send, read for the stock reading
-- only and never by the agent: 'stock_count' (a count, one line a product) and 'purchase_orders' (the day ordered
-- and the day received, one line a product). Same table, same rules: service role only, one row per kind.
-- Not applied: a production database change waits for Hagen's yes (CLAUDE.md).

alter table public.hubris_inputs drop constraint if exists hubris_inputs_kind_check;
alter table public.hubris_inputs add constraint hubris_inputs_kind_check
  check (kind in ('setup', 'invoices', 'bills', 'statement', 'stock_count', 'purchase_orders'));
