-- What the customers owe (docs/build/ONTOLOGY.md, "The pipeline, measured"; lib/receivables_import.js): a sales
-- report such as QuickBooks' Sales by Customer Detail carries no due date and no paid date, so the owner sends the
-- receivables export beside it (Invoices and Received Payments, Open Invoices, or an invoice list). It lives as one
-- more row of public.hubris_inputs, kind 'receivables' (rows: { invoice, due, paid, open } an invoice), and
-- lib/agent_store.js assemble puts each invoice's dates onto its sales lines by invoice number. Not applied by the
-- build: a production database change waits for Hagen's yes (CLAUDE.md).

alter table public.hubris_inputs drop constraint if exists hubris_inputs_kind_check;
alter table public.hubris_inputs add constraint hubris_inputs_kind_check
  check (kind in ('setup', 'invoices', 'bills', 'statement', 'stock_count', 'purchase_orders', 'own', 'receivables'));
