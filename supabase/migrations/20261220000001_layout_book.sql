-- The layout book (lib/layouts.js): what every client's files have taught Hubris about how files are laid out,
-- shared by every client as the terms allow ("We do use your data to improve Hubris"). One row. It holds column
-- names and what each is (the customer, the date, the amount), never a value from a file: lib/layouts.js keeps a
-- name only when it is two to thirty letters, no digit, and not one of the file's own values.
create table if not exists public.hubris_layouts (
  id smallint primary key check (id = 1),
  book jsonb not null default '{"v":1,"names":{}}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.hubris_layouts enable row level security;
-- no policy: only the service role (the server) reads and writes it
