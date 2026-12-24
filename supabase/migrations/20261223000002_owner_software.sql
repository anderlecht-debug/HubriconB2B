-- Where the software an owner's own Claude writes is kept, with what everybody enters in it (docs/build/BUILDER.md, section 7;
-- lib/built/db_store.js). Not applied by the build: a production database change waits for Hagen's yes (CLAUDE.md). It only adds, can be run twice, and
-- does nothing by itself: the site uses it once OWNER_SOFTWARE is "on" in Vercel.
--
-- Every table has client_id first in its key and goes with the business (on delete cascade). Row protection is on with no policy, so only the
-- server reads or writes: a signed-in person's own key and the public one see nothing. Every function takes the business first and touches no other.
--
-- manifest, files, row, before, after, sheet and sheets are json and not jsonb on purpose: a manifest says its properties in the order the screen
-- shows them, and jsonb would sort them.

-- One line a business: what every write waits its turn on, and the counts ids are made from. They only go up.
create table if not exists public.built_business (
  client_id uuid primary key references public.clients (id) on delete cascade,
  stamp bigint not null default 0,          -- goes up with every write that changes what a screen shows
  pieces int not null default 0,
  trials bigint not null default 0,
  saves bigint not null default 0,
  held bigint not null default 0,
  sheets bigint not null default 0,
  seen_at timestamptz,                      -- when a Build screen was last open
  seen_on text,                             -- and which piece was on it
  reminded_day text                         -- the last morning its reminders were looked at, a day where the business is
);
create table if not exists public.built_pieces (
  client_id uuid not null references public.clients (id) on delete cascade,
  id text not null,
  name text not null,
  does text,
  on_version int,
  draft_version int,
  on_before int[] not null default '{}',
  hide_money text[],
  let_in json,                              -- people it is closed to by itself, and the owner opened it to: { id, role, costs, prices, of, at }
  latest int not null default 0,
  rev int not null default 0,
  made_at timestamptz not null,
  changed_at timestamptz not null,
  remind_to json,                           -- who hears each reminder, where the owner chose otherwise than its writer: { rule: { to: ["owner", a role, a person's id], open: { words, people } } }
  asked json,                               -- what the owner asked for, word for word, and each later request after it: [{ text, from, at }] (lib/built/asked.js)
  taken_out_at timestamptz,
  seq bigint generated always as identity,
  primary key (client_id, id)
);
create table if not exists public.built_versions (
  client_id uuid not null references public.clients (id) on delete cascade,
  piece_id text not null,
  n int not null,
  manifest json not null,
  files json not null,
  said text,
  had json,
  made_at timestamptz not null,
  seq bigint generated always as identity,
  primary key (client_id, piece_id, n)
);
-- What people entered. A thing taken out stays, with gone_at.
create table if not exists public.built_entries (
  client_id uuid not null references public.clients (id) on delete cascade,
  kind text not null,
  key text not null,
  name text not null,
  folded text,                              -- the name as names are compared (lib/trade_words.js, fold). Null once it is taken out, so its name is free
  "row" json not null,
  books text[],                             -- costs, prices: which of them the software that saved it could read, so a figure in it stays hidden
  signed json,
  brought text[],                           -- numbers of the owner's own, come in from their sheet
  wrote json,                               -- { property: what their sheet said there, where it couldn't be read as it stands }
  came json,                                -- the way it came in: { way: "sheet", name }, { way: "claude" }, changed: true. Null: typed by hand (lib/built/came.js)
  agreed json,                              -- { the words of a rule: { by, at } }: who said yes where it asks first (lib/built/rules.js)
  rev int not null default 1,
  made_by text,
  made_day text,
  made_at timestamptz,
  changed_at timestamptz not null default now(),
  gone_at timestamptz,
  seq bigint generated always as identity,
  primary key (client_id, kind, key)
);
-- The one index here that doesn't open with the business, and it holds no less for that. Opened with it, or cut to "where gone_at is null", a planner
-- that hasn't counted the table yet reads this in place of the key, and a sheet of 6,000 lines takes most of a minute instead of half a second.
create unique index if not exists built_entries_one_name on public.built_entries (folded, kind, client_id);
-- What the owner entered while trying a draft, over the real entry whose rev was base_rev. Nobody else reads it.
create table if not exists public.built_tried (
  client_id uuid not null references public.clients (id) on delete cascade,
  kind text not null,
  key text not null,
  name text not null,
  folded text,
  "row" json not null,
  books text[],                             -- the same, and everything the draft could have told by what it did (lib/built/manifest.js marksOf)
  signed json,
  brought text[],                           -- numbers of the owner's own, come in from their sheet
  wrote json,                               -- { property: what their sheet said there, where it couldn't be read as it stands }
  came json,                                -- the way it came in: { way: "sheet", name }, { way: "claude" }, { way: "press" }, { way: "code" }, changed: true, and of: how each value came to stand there. Null: typed by hand (lib/built/came.js)
  agreed json,                              -- { the words of a rule: { by, at } }: who said yes where it asks first (lib/built/rules.js)
  ties json,                                -- { property: the key of the thing it named when it was written }, so a link follows that one and no other
  rev bigint not null,
  base_rev int,
  piece_id text not null,
  made_by text,
  made_day text,
  made_at timestamptz,
  gone_at timestamptz,
  seq bigint generated always as identity,
  primary key (client_id, kind, key)
);
-- What the software that could ever change things of a kind could see of money, for good: "costs:item.last_cost_usd". It decides who may open what shows
-- the kind, so it stays when that software is taken out (lib/built/manifest.js). "cash:rate" is money a spreadsheet brought into a property nobody called
-- money, and "cashw:rate" the same in the words kept beside its empty box.
create table if not exists public.built_kinds (
  client_id uuid not null references public.clients (id) on delete cascade,
  kind text not null,
  marks text[] not null,
  seq bigint generated always as identity,
  primary key (client_id, kind)
);
-- The next number of each kind Hubricon numbers. Taken in the same function as the save, so none is given twice.
create table if not exists public.built_numbers (
  client_id uuid not null references public.clients (id) on delete cascade,
  kind text not null,
  property text not null,
  next bigint not null,
  primary key (client_id, kind, property)
);
-- Who saved what, and both sides of every change: the history, and undo.
create table if not exists public.built_saves (
  client_id uuid not null references public.clients (id) on delete cascade,
  n bigint not null,
  piece_id text not null,
  version int,
  person_id text,
  by text,
  at timestamptz not null,
  what text,                                -- null: an ordinary save. on, behind (brought back what was left out), back, clear, undo, sheet, sheet_out
  of text,                                  -- the save this one took back
  sheet json,
  tried boolean not null default false,
  primary key (client_id, n)
);
create index if not exists built_saves_of_piece on public.built_saves (client_id, piece_id, n);
create table if not exists public.built_changes (
  client_id uuid not null references public.clients (id) on delete cascade,
  save_n bigint not null,
  ord int not null,
  kind text not null,
  key text not null,
  before json,
  after json,
  followed boolean not null default false,  -- changed only because what it names was renamed
  rev text,                                 -- the rev it had after this save
  seq bigint generated always as identity,
  primary key (client_id, save_n, ord)
);
create index if not exists built_changes_of_thing on public.built_changes (client_id, kind, key, save_n);
create table if not exists public.built_runs (
  client_id uuid not null references public.clients (id) on delete cascade,
  piece_id text not null,
  n int not null,
  asked int not null default 0,
  answered int not null default 0,
  asked_at timestamptz,
  report json,
  -- how a draft looked, for the one answer that waits for it: taken away as it is handed over, and by the next look of an open screen where nobody took it
  pictures json,
  pictured_at timestamptz,
  primary key (client_id, piece_id, n)
);
create table if not exists public.built_held (
  client_id uuid not null references public.clients (id) on delete cascade,
  n bigint not null,
  piece_id text,
  files json not null,
  primary key (client_id, n)
);
create table if not exists public.built_sheets (
  client_id uuid not null references public.clients (id) on delete cascade,
  n bigint not null,
  name text not null,
  sheets json not null,
  at timestamptz not null,
  by text,
  primary key (client_id, n)
);
create table if not exists public.built_failures (
  client_id uuid not null references public.clients (id) on delete cascade,
  seq bigint generated always as identity,
  piece_id text not null,
  n int,
  at timestamptz not null,
  what text,
  said text,
  by text,
  primary key (client_id, seq)
);
-- What a reminder was last told for: one line for each thing under each rule, so nothing is told twice and a morning cut short is finished later.
create table if not exists public.built_reminded (
  client_id uuid not null references public.clients (id) on delete cascade,
  piece_id text not null,
  rule text not null,                       -- the rule's own identity (lib/built/remind.js, named)
  subject text not null,                    -- the thing's key, or for a total what it is a total for
  due text not null,                        -- the day it was due, or "over"
  said_day text not null,                   -- the morning it was found
  sent boolean not null default false,
  seq bigint generated always as identity,
  primary key (client_id, piece_id, rule, subject)
);

do $$
declare t text;
begin
  foreach t in array array['built_business', 'built_pieces', 'built_versions', 'built_entries', 'built_tried', 'built_kinds', 'built_numbers', 'built_saves',
                           'built_changes', 'built_runs', 'built_held', 'built_sheets', 'built_failures', 'built_reminded'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

-- What is signed stays as it was signed, whatever asks: the table itself refuses, so no path round the rules can change it.
create or replace function public.built_signed_stays() returns trigger language plpgsql set search_path = '' as $$
declare s record; p text;
begin
  if old.gone_at is not null then return new; end if;
  for s in select x.value -> 'locks' as locks from json_each(old.signed) x loop
    if json_typeof(s.locks) = 'boolean' and s.locks::text = 'true' then
      if new.gone_at is not null or new.name is distinct from old.name
         or json_strip_nulls(new."row")::jsonb is distinct from json_strip_nulls(old."row")::jsonb then
        raise exception 'signed: %/%', old.kind, old.key using errcode = 'HB001';
      end if;
    elsif json_typeof(s.locks) = 'array' then
      if new.gone_at is not null then raise exception 'signed: %/%', old.kind, old.key using errcode = 'HB001'; end if;
      for p in select json_array_elements_text(s.locks) loop
        if new."row" ->> p is distinct from old."row" ->> p then raise exception 'signed: %/%', old.kind, old.key using errcode = 'HB001'; end if;
      end loop;
    end if;
  end loop;
  return new;
end $$;
create or replace trigger built_signed_stays before update on public.built_entries
  for each row when (old.signed is not null) execute function public.built_signed_stays();

-- The first name two things would go by once these are put, or null. It sorts and never looks each one up, so thousands of lines at once take no longer
-- than they have to, whatever the database knows of the table yet.
create or replace function public.built_name_taken(p_client uuid, p json) returns text language sql stable set search_path = '' as $$
  with put as materialized (
    select x.kind, x.key, x.folded, coalesce(x.gone, false) as gone, x.n
      from rows from (json_to_recordset(p -> 'puts') as (kind text, key text, folded text, gone boolean)) with ordinality as x (kind, key, folded, gone, n)),
  over_each as (
    select kind, key, folded, gone, n, 0 as lies from put
    union all select t.kind, t.key, t.folded, t.gone_at is not null, null, 1 from public.built_tried t where p ->> 'tried' is not null and t.client_id = p_client and t.kind = any (array(select kind from put))
    union all select e.kind, e.key, e.folded, false, null, 2 from public.built_entries e where e.client_id = p_client and e.gone_at is null and e.kind = any (array(select kind from put))),
  standing as (select o.*, row_number() over (partition by kind, key order by lies, n) as nth from over_each o),
  named as (select kind, folded, count(*) over (partition by kind, folded) as many, min(n) over (partition by kind, folded) as n from standing where nth = 1 and not gone)
  select kind || '/' || folded from named where many > 1 and n is not null order by n limit 1;
$$;

-- One save: everything it expected is looked at, and then all of it is written or none. p: { expect, puts, piece, version, save, tried, clear,
-- numbers, under, stamp, kinds }, as lib/built/store.js says it. -> { save: "s12" }, or { changed: what } and nothing was written.
create or replace function public.built_commit(p_client uuid, p json) returns json language plpgsql set search_path = '' as $$
declare
  b public.built_business; pc public.built_pieces; v_what text; v_n bigint; v_puts int;
  v_tried text := p ->> 'tried'; v_at timestamptz := coalesce((p -> 'save' ->> 'at')::timestamptz, now());
begin
  insert into public.built_business (client_id) values (p_client) on conflict do nothing;
  select * into b from public.built_business where client_id = p_client for update;

  -- every write waits its turn on that line, so what is looked at from here on stands until this is done
  if b.stamp <> coalesce((p ->> 'stamp')::bigint, b.stamp) then return json_build_object('changed', 'stamp'); end if;
  if (p -> 'under' -> 'on')::jsonb <> (select coalesce(jsonb_object_agg(id, on_version), '{}') from public.built_pieces where client_id = p_client and on_version is not null)
     or (p -> 'under' -> 'draft')::jsonb <> (select coalesce(jsonb_object_agg(id, draft_version), '{}') from public.built_pieces where client_id = p_client and draft_version is not null) then
    return json_build_object('changed', 'versions');
  end if;

  select x.kind || '/' || x.key into v_what
    from rows from (json_to_recordset(p -> 'expect') as (kind text, key text, rev text)) with ordinality as x (kind, key, rev, n)
    left join public.built_entries e on e.client_id = p_client and e.kind = x.kind and e.key = x.key
    left join public.built_tried t on v_tried is not null and t.client_id = p_client and t.kind = x.kind and t.key = x.key
   where (case when t.key is not null then case when t.gone_at is null then 't' || t.rev end when e.gone_at is null then e.rev::text end) is distinct from x.rev
   order by x.n limit 1;
  if v_what is not null then return json_build_object('changed', v_what); end if;

  select x.kind || '/' || x.property into v_what
    from rows from (json_to_recordset(p -> 'numbers') as (kind text, property text, was bigint, next bigint, back boolean)) with ordinality as x (kind, property, was, next, back, n)
    left join public.built_numbers m on m.client_id = p_client and m.kind = x.kind and m.property = x.property
   where m.next is distinct from x.was or x.next <= case when x.back then 0 else coalesce(x.was, 0) end
   order by x.n limit 1;
  if v_what is not null then return json_build_object('changed', v_what); end if;

  if p -> 'piece' is not null then
    select * into pc from public.built_pieces where client_id = p_client and id = p -> 'piece' ->> 'id';
    if pc.rev is distinct from (p -> 'piece' ->> 'rev')::int then return json_build_object('changed', p -> 'piece' ->> 'id'); end if;
  end if;

  -- one name, one thing, among those that will stand. Of the real ones the table's own index sees to it, below
  if v_tried is not null then
    v_what := public.built_name_taken(p_client, p);
    if v_what is not null then return json_build_object('changed', v_what); end if;
  end if;

  v_puts := coalesce(json_array_length(p -> 'puts'), 0);
  if v_tried is null then
    begin
      -- a name let go of is free before anybody in the same save takes it
      update public.built_entries e set folded = null
        from json_to_recordset(p -> 'puts') as x (kind text, key text, folded text, gone boolean)
       where e.client_id = p_client and e.kind = x.kind and e.key = x.key and (x.gone or e.folded is distinct from x.folded);
      insert into public.built_entries as e (client_id, kind, key, name, folded, "row", books, signed, brought, wrote, came, agreed, made_by, made_day, made_at, changed_at, gone_at)
      select p_client, x.kind, x.key, x.name, case when not coalesce(x.gone, false) then x.folded end, x."row", x.books, x.signed, x.brought, x.wrote, x.came, x.agreed, x.by, x.day, x.made_at, v_at, case when x.gone then v_at end
        from rows from (json_to_recordset(p -> 'puts') as (kind text, key text, name text, folded text, "row" json, books text[], signed json, brought text[], wrote json, came json, agreed json, by text, day text, made_at timestamptz, gone boolean))
          with ordinality as x (kind, key, name, folded, "row", books, signed, brought, wrote, came, agreed, by, day, made_at, gone, n)
       order by x.n
      on conflict (client_id, kind, key) do update set name = excluded.name, folded = excluded.folded, "row" = excluded."row", books = (select array_agg(distinct m order by m) from unnest(coalesce(e.books, '{}') || coalesce(excluded.books, '{}')) as m), signed = excluded.signed, brought = excluded.brought, wrote = excluded.wrote, came = excluded.came, agreed = excluded.agreed,
        made_by = excluded.made_by, made_day = excluded.made_day, made_at = excluded.made_at, changed_at = excluded.changed_at, gone_at = excluded.gone_at, rev = e.rev + 1;
    exception when unique_violation then
      v_what := public.built_name_taken(p_client, p);
      if v_what is null then raise; end if;
      return json_build_object('changed', v_what);
    end;
    insert into public.built_numbers as m (client_id, kind, property, next)
    select p_client, x.kind, x.property, x.next from json_to_recordset(p -> 'numbers') as x (kind text, property text, next bigint)
    on conflict (client_id, kind, property) do update set next = excluded.next;
  else
    insert into public.built_tried as t (client_id, kind, key, name, folded, "row", books, signed, brought, wrote, came, agreed, ties, made_by, made_day, made_at, gone_at, rev, base_rev, piece_id)
    select p_client, x.kind, x.key, x.name, x.folded, x."row", x.books, x.signed, x.brought, x.wrote, x.came, x.agreed, x.ties, x.by, x.day, x.made_at, case when x.gone then v_at end, b.trials + x.n,
           (select e.rev from public.built_entries e where e.client_id = p_client and e.kind = x.kind and e.key = x.key and e.gone_at is null), v_tried
      from rows from (json_to_recordset(p -> 'puts') as (kind text, key text, name text, folded text, "row" json, books text[], signed json, brought text[], wrote json, came json, agreed json, ties json, by text, day text, made_at timestamptz, gone boolean))
        with ordinality as x (kind, key, name, folded, "row", books, signed, brought, wrote, came, agreed, ties, by, day, made_at, gone, n)
     order by x.n
    on conflict (client_id, kind, key) do update set name = excluded.name, folded = excluded.folded, "row" = excluded."row", books = (select array_agg(distinct m order by m) from unnest(coalesce(t.books, '{}') || coalesce(excluded.books, '{}')) as m), signed = excluded.signed, brought = excluded.brought, wrote = excluded.wrote, came = excluded.came, agreed = excluded.agreed, ties = excluded.ties,
      made_by = excluded.made_by, made_day = excluded.made_day, made_at = excluded.made_at, gone_at = excluded.gone_at, rev = excluded.rev, piece_id = excluded.piece_id;
  end if;

  insert into public.built_kinds as k (client_id, kind, marks)
  select p_client, x.kind, (select array_agg(distinct m order by m) from unnest(x.marks) as m) from json_to_recordset(p -> 'kinds') as x (kind text, marks text[])
  on conflict (client_id, kind) do update set marks = (select array_agg(distinct m order by m) from unnest(k.marks || excluded.marks) as m);
  if p -> 'save' is not null then
    v_n := b.saves + 1;
    insert into public.built_saves (client_id, n, piece_id, version, person_id, by, at, what, of, sheet, tried)
    values (p_client, v_n, p -> 'save' ->> 'piece', (p -> 'save' ->> 'version')::int, p -> 'save' ->> 'person', p -> 'save' ->> 'by', v_at, p -> 'save' ->> 'what', p -> 'save' ->> 'of',
            p -> 'save' -> 'sheet', v_tried is not null);
    insert into public.built_changes (client_id, save_n, ord, kind, key, before, after, followed, rev)
    select p_client, v_n, x.n, x.kind, x.key, x.before, x.after, coalesce(x.followed, false), case when v_tried is null then e.rev::text else 't' || t.rev end
      from rows from (json_to_recordset(p -> 'save' -> 'changes') as (kind text, key text, before json, after json, followed boolean)) with ordinality as x (kind, key, before, after, followed, n)
      left join public.built_entries e on v_tried is null and e.client_id = p_client and e.kind = x.kind and e.key = x.key
      left join public.built_tried t on v_tried is not null and t.client_id = p_client and t.kind = x.kind and t.key = x.key;
  end if;

  delete from public.built_tried t using json_to_recordset(p -> 'clear') as x (kind text, key text) where t.client_id = p_client and t.kind = x.kind and t.key = x.key;
  if pc.id is not null then
    pc := json_populate_record(pc, p -> 'piece' -> 'set');
    update public.built_pieces set name = pc.name, does = pc.does, on_version = pc.on_version, draft_version = pc.draft_version, on_before = pc.on_before, hide_money = pc.hide_money, let_in = pc.let_in, remind_to = pc.remind_to, asked = pc.asked,
      taken_out_at = pc.taken_out_at, rev = rev + 1 where client_id = p_client and id = p -> 'piece' ->> 'id';
  end if;
  if p -> 'version' is not null then
    update public.built_versions old set manifest = coalesce(x.value -> 'set' -> 'manifest', old.manifest), had = coalesce(x.value -> 'set' -> 'had', old.had)
      from json_array_elements(p -> 'version') x where old.client_id = p_client and old.piece_id = x.value ->> 'piece' and old.n = (x.value ->> 'n')::int;
  end if;
  update public.built_business set stamp = stamp + 1, saves = coalesce(v_n, saves), trials = trials + case when v_tried is null then 0 else v_puts end where client_id = p_client;
  return json_build_object('save', 's' || v_n);
end $$;

-- A version, of a piece that is there or of a new one. moved: tried entries as they stand from this version on, each only if nobody changed it since.
create or replace function public.built_add_version(p_client uuid, p json) returns json language plpgsql set search_path = '' as $$
declare b public.built_business; pc public.built_pieces; v_at timestamptz := (p ->> 'at')::timestamptz; v_id text := p ->> 'piece';
begin
  insert into public.built_business (client_id) values (p_client) on conflict do nothing;
  select * into b from public.built_business where client_id = p_client for update;
  if b.stamp <> coalesce((p ->> 'stamp')::bigint, b.stamp) then return json_build_object('changed', 'stamp'); end if;
  if v_id is null then
    v_id := 'p' || (b.pieces + 1);
    insert into public.built_pieces (client_id, id, name, made_at, changed_at) values (p_client, v_id, p ->> 'name', v_at, v_at);
  end if;
  select * into pc from public.built_pieces where client_id = p_client and id = v_id;
  if pc.id is null or pc.latest <> coalesce((p ->> 'was')::int, pc.latest) then return json_build_object('changed', v_id); end if;
  insert into public.built_versions (client_id, piece_id, n, manifest, files, said, made_at) values (p_client, v_id, pc.latest + 1, p -> 'manifest', p -> 'files', p ->> 'said', v_at);
  update public.built_pieces set latest = latest + 1, draft_version = latest + 1, rev = rev + 1, name = p ->> 'name', does = p ->> 'does', changed_at = v_at,
         asked = case when p -> 'asked' is null then asked else (coalesce(asked::jsonb, '[]') || (p -> 'asked')::jsonb)::json end
   where client_id = p_client and id = v_id returning * into pc;
  update public.built_tried t set name = x.name, folded = x.folded, "row" = x."row", rev = b.trials + x.n
    from rows from (json_to_recordset(p -> 'moved') as (kind text, key text, rev text, name text, folded text, "row" json)) with ordinality as x (kind, key, rev, name, folded, "row", n)
   where t.client_id = p_client and t.kind = x.kind and t.key = x.key and 't' || t.rev = x.rev;
  update public.built_business set stamp = stamp + 1, pieces = pieces + case when p ->> 'piece' is null then 1 else 0 end, trials = trials + coalesce(json_array_length(p -> 'moved'), 0)
   where client_id = p_client;
  return json_build_object('piece', row_to_json(pc), 'n', pc.latest);
end $$;

-- A page of what stands entered, or of what was tried, by kind and key, with the stamp it was read at: a page read after a save in between says so.
create or replace function public.built_page(p_client uuid, p_tried boolean, p_kinds text[], p_kind text, p_key text, p_most int) returns json language plpgsql stable set search_path = '' as $$
declare v_rows json;
begin
  if p_tried then
    select json_agg(r) into v_rows from (select t.seq, t.kind, t.key, t.name, t."row", t.books, t.signed, t.brought, t.wrote, t.came, t.agreed, t.ties, t.rev, t.base_rev, t.piece_id, t.made_by, t.made_day, t.made_at, t.gone_at
      from public.built_tried t where t.client_id = p_client and (t.kind, t.key) > (p_kind, p_key) order by t.kind, t.key limit p_most) r;
  else
    select json_agg(r) into v_rows from (select e.seq, e.kind, e.key, e.name, e."row", e.books, e.signed, e.brought, e.wrote, e.came, e.agreed, e.rev, e.made_by, e.made_day, e.made_at
      from public.built_entries e where e.client_id = p_client and e.kind = any (p_kinds) and e.gone_at is null and (e.kind, e.key) > (p_kind, p_key) order by e.kind, e.key limit p_most) r;
  end if;
  return json_build_object('stamp', (select b.stamp from public.built_business b where b.client_id = p_client), 'rows', coalesce(v_rows, '[]'::json));
end $$;

-- A page of what was changed in the saves given, oldest first. p_kind, p_key: only those of one kind, or one thing. p_brief: which things, and not what they said.
-- p_standing: of a save made while trying, only what still stands tried.
create or replace function public.built_changes_page(p_client uuid, p_saves bigint[], p_kind text, p_key text, p_brief boolean, p_standing boolean, p_after_save bigint, p_after_ord int, p_most int)
returns json language sql stable set search_path = '' as $$
  select json_build_object('rows', coalesce(json_agg(r), '[]'::json)) from (
    select c.save_n, c.ord, c.kind, c.key, c.rev, c.followed, case when not p_brief then c.before end as before, case when not p_brief then c.after end as after
      from public.built_changes c join public.built_saves s on s.client_id = c.client_id and s.n = c.save_n
     where c.client_id = p_client and c.save_n = any (p_saves) and (c.save_n, c.ord) > (p_after_save, p_after_ord)
       and (p_kind is null or c.kind = p_kind) and (p_key is null or c.key = p_key)
       and (not p_standing or not s.tried or exists (select 1 from public.built_tried t where t.client_id = p_client and t.kind = c.kind and t.key = c.key))
     order by c.save_n, c.ord limit p_most) r;
$$;
-- The saves that changed one thing, or any of a kind, newest first.
create or replace function public.built_history(p_client uuid, p_kind text, p_key text, p_tried boolean, p_n int) returns json language sql stable set search_path = '' as $$
  select json_build_object('rows', coalesce(json_agg(r), '[]'::json)) from (
    select s.* from public.built_saves s
     where s.client_id = p_client and (p_tried or not s.tried)
       and exists (select 1 from public.built_changes c where c.client_id = p_client and c.save_n = s.n and c.kind = p_kind and (p_key is null or c.key = p_key)
                     and (not s.tried or exists (select 1 from public.built_tried t where t.client_id = p_client and t.kind = c.kind and t.key = c.key)))
     order by s.n desc limit p_n) r;
$$;

-- A run of a draft's checks asked for -> which time it is.
create or replace function public.built_ask(p_client uuid, p_piece text, p_n int, p_at timestamptz) returns int language sql set search_path = '' as $$
  insert into public.built_runs as r (client_id, piece_id, n, asked, asked_at) values (p_client, p_piece, p_n, 1, p_at)
  on conflict (client_id, piece_id, n) do update set asked = r.asked + 1, asked_at = excluded.asked_at, pictures = null, pictured_at = null returning asked;
$$;
-- Files that aren't a version yet. The last 20 stay.
create or replace function public.built_hold(p_client uuid, p_piece text, p_files json) returns bigint language plpgsql set search_path = '' as $$
declare v bigint;
begin
  insert into public.built_business as b (client_id, held) values (p_client, 1) on conflict (client_id) do update set held = b.held + 1 returning held into v;
  insert into public.built_held (client_id, n, piece_id, files) values (p_client, v, p_piece, p_files);
  delete from public.built_held where client_id = p_client and n <= v - 20;
  return v;
end $$;
-- A spreadsheet the owner put in Build.
create or replace function public.built_put_sheet(p_client uuid, p_name text, p_sheets json, p_at timestamptz, p_by text) returns bigint language plpgsql set search_path = '' as $$
declare v bigint;
begin
  insert into public.built_business as b (client_id, sheets) values (p_client, 1) on conflict (client_id) do update set sheets = b.sheets + 1 returning sheets into v;
  insert into public.built_sheets (client_id, n, name, sheets, at, by) values (p_client, v, p_name, p_sheets, p_at, p_by);
  return v;
end $$;
-- Every business with software on whose live version has reminders, with the last morning looked at. The one function that takes no business: the hourly
-- job asks it once for all of them, and it says nothing but which and when. A business whose plan has ended isn't among them.
create or replace function public.built_reminding() returns json language sql stable set search_path = '' as $$
  select coalesce(json_agg(json_build_object('client', c.client_id, 'day', b.reminded_day, 'waiting', exists (select 1 from public.built_reminded r where r.client_id = c.client_id and not r.sent)) order by c.client_id), '[]'::json)
    from (select distinct p.client_id from public.built_pieces p join public.built_versions v on v.client_id = p.client_id and v.piece_id = p.id and v.n = p.on_version
             join public.clients cl on cl.id = p.client_id and cl.status is distinct from 'churned'
           where p.taken_out_at is null and case when json_typeof(v.manifest -> 'reminders') = 'array' then json_array_length(v.manifest -> 'reminders') > 0 else false end) c
    left join public.built_business b on b.client_id = c.client_id;
$$;
create or replace function public.built_reminded_of(p_client uuid, p_day text) returns json language sql stable set search_path = '' as $$
  select json_build_object('day', (select b.reminded_day from public.built_business b where b.client_id = p_client),
    'ended', exists (select 1 from public.clients cl where cl.id = p_client and cl.status = 'churned'),
    'said', coalesce((select json_agg(json_build_array(r.piece_id, r.rule, r.subject, r.due, r.said_day, r.sent) order by r.seq) from public.built_reminded r where r.client_id = p_client and (p_day is null or r.said_day = p_day)), '[]'::json));
$$;
-- One morning's look, kept whole or not at all. p: { day, was, marks, clear }. False, and nothing written, when another pass had that morning first.
create or replace function public.built_remind(p_client uuid, p json) returns boolean language plpgsql set search_path = '' as $$
declare v_day text;
begin
  insert into public.built_business (client_id) values (p_client) on conflict do nothing;
  select reminded_day into v_day from public.built_business where client_id = p_client for update;
  if v_day is distinct from p ->> 'was' or p ->> 'day' <= v_day then return false; end if;
  delete from public.built_reminded r using json_to_recordset(p -> 'clear') as x (piece text, rule text, subject text) where r.client_id = p_client and r.piece_id = x.piece and r.rule = x.rule and r.subject = x.subject;
  insert into public.built_reminded (client_id, piece_id, rule, subject, due, said_day)
  select p_client, x.piece, x.rule, x.subject, x.due, p ->> 'day'
    from rows from (json_to_recordset(p -> 'marks') as (piece text, rule text, subject text, due text)) with ordinality as x (piece, rule, subject, due, n) order by x.n
  on conflict (client_id, piece_id, rule, subject) do update set due = excluded.due, said_day = excluded.said_day, sent = false;
  update public.built_business set reminded_day = p ->> 'day' where client_id = p_client;
  return true;
end $$;
-- All of it gone, for one business.
create or replace function public.built_wipe(p_client uuid) returns void language plpgsql set search_path = '' as $$
declare t text;
begin
  foreach t in array array['built_reminded', 'built_failures', 'built_sheets', 'built_held', 'built_runs', 'built_changes', 'built_saves', 'built_numbers', 'built_kinds', 'built_tried', 'built_entries',
                           'built_versions', 'built_pieces', 'built_business'] loop
    execute format('delete from public.%I where client_id = $1', t) using p_client;
  end loop;
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('built_signed_stays', 'built_name_taken', 'built_commit', 'built_add_version', 'built_page',
             'built_changes_page', 'built_history', 'built_ask', 'built_hold', 'built_put_sheet', 'built_wipe', 'built_reminding', 'built_reminded_of', 'built_remind') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
