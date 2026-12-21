-- Hubricon's own sign-in (Hagen, 2026-12-19: "I don't want to rely on Google, Microsoft, OAuth ... I'd only want to
-- use our own authentication method"; docs/build/SIGN_IN.md). Passkeys are the way in; an emailed code proves an
-- address once, so that device can make its passkey. lib/sign_in_server.js reads and writes every table here.
--
-- The people stay where they are: auth.users holds each owner's address and public.client_users their seat, so every
-- owner already invited signs in with no change to their seat. Nothing here stores a secret that opens anything on its
-- own: a code and a session token are kept only as hashes, and a passkey's public key cannot sign.
--
-- Read and written by the service role only (RLS on, no policies).

-- Each passkey an owner made: the public key the device signs with, its ID, and the count the device reports, which
-- must rise with every use (a copied key shows itself by repeating a count).
create table if not exists public.sign_in_passkeys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  credential_id text not null unique check (credential_id ~ '^[A-Za-z0-9_-]{16,1400}$'),
  public_key text not null check (public_key ~ '^[A-Za-z0-9_-]+$'),
  counter bigint not null default 0 check (counter >= 0),
  transports text[] not null default '{}',
  device_type text check (device_type in ('singleDevice', 'multiDevice')),
  backed_up boolean not null default false,
  name text check (char_length(name) <= 80),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists sign_in_passkeys_user on public.sign_in_passkeys (user_id);

-- The emailed six-digit codes: an HMAC of address and code (SIGN_IN_SECRET), ten minutes, five tries, used once.
create table if not exists public.sign_in_codes (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email)),
  user_id uuid not null references auth.users (id) on delete cascade,
  code_hash text not null,
  attempts int not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  ip_hash text
);
create index if not exists sign_in_codes_email on public.sign_in_codes (email, created_at desc);

-- One-time tickets: a passkey challenge (register or sign in, two minutes) and the enrolment a correct code earns
-- (ten minutes, good only for making a passkey). Each is taken once.
create table if not exists public.sign_in_challenges (
  id uuid primary key default gen_random_uuid(),
  purpose text not null check (purpose in ('register', 'login', 'enrol')),
  challenge text not null,
  user_id uuid references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);
create index if not exists sign_in_challenges_challenge on public.sign_in_challenges (challenge);

-- Sessions: the SHA-256 of a 256-bit token that lives only in the owner's browser, in a cookie scripts cannot read.
-- Twelve hours at most and two hours idle; signing out ends one, "sign out everywhere" ends them all.
create table if not exists public.sign_in_sessions (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  user_id uuid not null references auth.users (id) on delete cascade,
  method text not null check (method in ('passkey')),
  passkey_id uuid references public.sign_in_passkeys (id) on delete cascade,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  ended_at timestamptz,
  device text check (char_length(device) <= 200),
  ip_hash text
);
create index if not exists sign_in_sessions_user on public.sign_in_sessions (user_id);

alter table public.sign_in_passkeys enable row level security;
alter table public.sign_in_codes enable row level security;
alter table public.sign_in_challenges enable row level security;
alter table public.sign_in_sessions enable row level security;

-- The user an address belongs to. auth.users is not reachable through the API, so the server asks this, as the
-- service role only.
create or replace function public.sign_in_user_by_email(p_email text)
returns table (id uuid, email text)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, lower(u.email)::text from auth.users u where lower(u.email) = lower(trim(p_email)) limit 1;
$$;
revoke all on function public.sign_in_user_by_email(text) from public, anon, authenticated;
grant execute on function public.sign_in_user_by_email(text) to service_role;
