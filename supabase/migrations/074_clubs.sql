-- 074: Apex Clubs, step 1: who is in a club, and the switch that turns it on.
--
-- A club is its own thing beside groups (012). Groups are capped at 50, joined
-- at once by code and show their members; installed versions of the app rely on
-- all of that, so nothing here touches them.
--
-- The rules
--   Off until apex_private.features says otherwise, for everyone, at once.
--   A link only lets someone ask. An admin has to say yes.
--   Until then they see a request number, never which club it is.
--   Only the owner and admins can see who is in a club.
--   One owner. Handing over takes the other person's yes.
--   An owner who deletes their account closes the club behind them.
--   Someone who was removed can't ask again until an admin allows it.
--
-- Roles: owner > admin > leader > member. Leaders look after routes and hikes,
-- not people.
--
-- Tables are closed to the API. Everything goes through the functions below,
-- which work out who is asking from auth.uid() and check the club every time.
-- Anything that isn't yours answers the same as something that doesn't exist.
--
-- Safe to run more than once. Needs 071. To turn it off: update
-- apex_private.features set enabled = false where name = 'clubs'.

do $$ begin
  if to_regclass('public.club_shares') is not null or to_regclass('public.hike_sources') is not null then
    raise exception 'This database has the older clubs build (066 to 068). Stop and sort that out first.';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- The switch
-- ---------------------------------------------------------------------------
create table if not exists apex_private.features (
  name text primary key,
  enabled boolean not null default false,
  changed_at timestamptz not null default now()
);
alter table apex_private.features enable row level security;
revoke all on apex_private.features from public, anon, authenticated;
insert into apex_private.features (name) values ('clubs') on conflict (name) do nothing;

create or replace function public.clubs_enabled()
returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce((select f.enabled from apex_private.features f where f.name = 'clubs'), false) $$;

insert into apex_private.rate_limits (action, max_count) values
  ('club_create', 3), ('club_ask', 10), ('club_invite', 20), ('club_admin', 300)
on conflict (action) do nothing;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.clubs (
  id uuid primary key default gen_random_uuid(),
  -- Made here with a random end, so trying one never tells you a club exists.
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 48),
  name text not null check (char_length(btrim(name)) between 2 and 80 and name !~ '[[:cntrl:]]'),
  region text not null default '' check (char_length(region) <= 80 and region !~ '[[:cntrl:]]'),
  about text not null default '' check (char_length(about) <= 600),
  time_zone text not null,
  status text not null default 'active' check (status in ('active', 'archived')),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  check ((status = 'archived') = (archived_at is not null))
);

-- One row per person and club, whatever state they're in.
create table if not exists public.club_people (
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  state text not null check (state in ('pending', 'approved', 'rejected', 'removed', 'left')),
  role text not null default 'member' check (role in ('owner', 'admin', 'leader', 'member')),
  -- What both sides can quote, so nobody has to see the other's details.
  ref text not null default upper(substr(encode(extensions.gen_random_bytes(4), 'hex'), 1, 6)),
  -- Set by an admin after a removal: they may ask again.
  may_ask boolean not null default false,
  asked_at timestamptz not null default now(),
  decided_at timestamptz,
  primary key (club_id, user_id),
  -- A role means something only while approved.
  check (state = 'approved' or role = 'member')
);
create unique index if not exists club_people_one_owner on public.club_people (club_id) where role = 'owner';
create index if not exists club_people_user on public.club_people (user_id, state);
create index if not exists club_people_list on public.club_people (club_id, state, asked_at, user_id);

create table if not exists public.club_invites (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  -- The link's secret is shown once and kept only as a digest.
  digest bytea not null unique,
  label text not null default '' check (char_length(label) <= 40 and label !~ '[[:cntrl:]]'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  asked integer not null default 0,
  check (expires_at <= created_at + interval '61 days')
);
create index if not exists club_invites_club on public.club_invites (club_id, created_at desc);

create table if not exists public.club_offers (
  club_id uuid primary key references public.clubs (id) on delete cascade,
  to_user uuid not null references public.profiles (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '14 days'
);
create index if not exists club_offers_to on public.club_offers (to_user);

-- What admins did. Never a route, a note, a link or a contact detail.
create table if not exists public.club_log (
  id bigint generated always as identity primary key,
  club_id uuid not null references public.clubs (id) on delete cascade,
  actor uuid references public.profiles (id) on delete set null,
  subject uuid references public.profiles (id) on delete set null,
  action text not null check (action ~ '^[a-z_]{3,40}$'),
  at timestamptz not null default now()
);
create index if not exists club_log_club on public.club_log (club_id, id desc);
create index if not exists club_log_actor on public.club_log (actor);
create index if not exists club_log_subject on public.club_log (subject);

do $$
declare t text;
begin
  foreach t in array array['clubs', 'club_people', 'club_invites', 'club_offers', 'club_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Who is asking
-- ---------------------------------------------------------------------------
create or replace function apex_private.role_level(r text)
returns integer
language sql immutable set search_path = ''
as $$ select case r when 'owner' then 4 when 'admin' then 3 when 'leader' then 2 when 'member' then 1 else 0 end $$;

-- The caller's standing in a club right now: 0 is a stranger. Every read asks.
create or replace function apex_private.club_level(c uuid)
returns integer
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select apex_private.role_level(p.role)
    from public.club_people p join public.clubs k on k.id = p.club_id
    where p.club_id = c and p.user_id = auth.uid() and p.state = 'approved' and k.status = 'active' and public.clubs_enabled()
  ), 0)
$$;

-- For writes. Holds the caller's membership still until the write is done, so
-- someone being removed at that moment can't slip one in.
create or replace function apex_private.need_level(c uuid, need integer)
returns void
language plpgsql security definer set search_path = ''
as $$
declare have integer;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if not public.clubs_enabled() then raise exception 'Clubs are switched off right now'; end if;
  perform 1 from public.club_people p where p.club_id = c and p.user_id = auth.uid() for share;
  have := apex_private.club_level(c);
  -- The same words for a club that isn't there and one that isn't yours.
  if have = 0 then raise exception 'Nothing here, or you can''t open it'; end if;
  if have < need then
    raise exception '%', case need when 2 then 'Only the club''s leaders can do that' when 3 then 'Only the club''s admins can do that' else 'Only the club''s owner can do that' end;
  end if;
end;
$$;

create or replace function apex_private.need_account()
returns uuid
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if not public.clubs_enabled() then raise exception 'Clubs are switched off right now'; end if;
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.terms_accepted_at is not null) then
    raise exception 'Finish your account first';
  end if;
  return auth.uid();
end;
$$;

create or replace function apex_private.club_did(c uuid, did text, about_person uuid default null)
returns void
language sql security definer set search_path = ''
as $$ insert into public.club_log (club_id, actor, subject, action) values (c, auth.uid(), about_person, did) $$;

-- One line of plain text: no control characters, runs of space or direction marks.
create or replace function apex_private.one_line(t text, most integer)
returns text
language sql immutable set search_path = ''
as $$ select left(btrim(regexp_replace(regexp_replace(coalesce(t, ''), '[\u202a-\u202e\u2066-\u2069\u200b-\u200f]', '', 'g'), '[[:cntrl:][:space:]]+', ' ', 'g')), most) $$;
-- The same, keeping line breaks.
create or replace function apex_private.some_lines(t text, most integer)
returns text
language sql immutable set search_path = ''
as $$ select left(btrim(regexp_replace(regexp_replace(regexp_replace(coalesce(t, ''), '[\u202a-\u202e\u2066-\u2069\u200b-\u200f]', '', 'g'), '\r\n?', E'\n', 'g'), '[\u0001-\u0009\u000b-\u001f\u007f]+', ' ', 'g')), most) $$;

-- The owner's account was deleted: nobody agreed to take over, so the club
-- closes. Its links stop and nobody can open it.
create or replace function apex_private.club_lost_owner()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.clubs k set status = 'archived', archived_at = now() where k.id = old.club_id and k.status = 'active';
  update public.club_invites i set revoked_at = now() where i.club_id = old.club_id and i.revoked_at is null;
  delete from public.club_offers o where o.club_id = old.club_id;
  return null;
end;
$$;
drop trigger if exists club_people_lost_owner on public.club_people;
create trigger club_people_lost_owner
  after delete on public.club_people
  for each row when (old.role = 'owner') execute function apex_private.club_lost_owner();

-- ---------------------------------------------------------------------------
-- Making a club
-- ---------------------------------------------------------------------------
create or replace function public.create_club(p_name text, p_region text, p_time_zone text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := apex_private.need_account();
  clean text := apex_private.one_line(p_name, 80);
  stem text;
  made public.clubs%rowtype;
begin
  if char_length(clean) < 2 then raise exception 'Give the club a name'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_time_zone) then raise exception 'Pick the club''s time zone'; end if;
  perform apex_private.hit('club_create');
  stem := btrim(left(btrim(regexp_replace(lower(clean), '[^a-z0-9]+', '-', 'g'), '-'), 36), '-');
  insert into public.clubs (slug, name, region, time_zone)
  values (concat_ws('-', nullif(stem, ''), encode(extensions.gen_random_bytes(4), 'hex')), clean, apex_private.one_line(p_region, 80), p_time_zone)
  returning * into made;
  insert into public.club_people (club_id, user_id, state, role, decided_at) values (made.id, uid, 'approved', 'owner', now());
  perform apex_private.club_did(made.id, 'club_created');
  return made.slug;
end;
$$;

-- Only the keys that are sent change.
create or replace function public.update_club(p_club uuid, p jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform apex_private.need_level(p_club, 3);
  perform apex_private.hit('club_admin');
  if p ? 'name' and char_length(apex_private.one_line(p ->> 'name', 80)) < 2 then raise exception 'Give the club a name'; end if;
  if p ? 'time_zone' and not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p ->> 'time_zone') then raise exception 'Pick the club''s time zone'; end if;
  update public.clubs k set
    name = case when p ? 'name' then apex_private.one_line(p ->> 'name', 80) else k.name end,
    region = case when p ? 'region' then apex_private.one_line(p ->> 'region', 80) else k.region end,
    about = case when p ? 'about' then apex_private.some_lines(p ->> 'about', 600) else k.about end,
    time_zone = case when p ? 'time_zone' then p ->> 'time_zone' else k.time_zone end
  where k.id = p_club;
  perform apex_private.club_did(p_club, 'club_changed');
end;
$$;

-- Closes a club without deleting anything. Its owner can open it again.
create or replace function public.archive_club(p_club uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform apex_private.need_level(p_club, 4);
  update public.clubs k set status = 'archived', archived_at = now() where k.id = p_club and k.status = 'active';
  update public.club_invites i set revoked_at = now() where i.club_id = p_club and i.revoked_at is null;
  delete from public.club_offers o where o.club_id = p_club;
  perform apex_private.club_did(p_club, 'club_archived');
end;
$$;

create or replace function public.restore_club(p_club uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform apex_private.need_account();
  update public.clubs k set status = 'active', archived_at = null
  where k.id = p_club and k.status = 'archived'
    and exists (select 1 from public.club_people p where p.club_id = k.id and p.user_id = auth.uid() and p.role = 'owner');
  if not found then raise exception 'Nothing here, or you can''t open it'; end if;
  perform apex_private.club_did(p_club, 'club_restored');
end;
$$;

-- ---------------------------------------------------------------------------
-- Links that let people ask
-- ---------------------------------------------------------------------------
-- Answers with the link's secret, once.
create or replace function public.create_club_invite(p_club uuid, p_label text default '', p_days integer default 14)
returns text
language plpgsql security definer set search_path = ''
as $$
declare secret text;
begin
  perform apex_private.need_level(p_club, 3);
  if p_days is null or p_days not between 1 and 60 then raise exception 'A link can work for 1 to 60 days'; end if;
  perform apex_private.hit('club_invite');
  if (select count(*) from public.club_invites i where i.club_id = p_club and i.revoked_at is null and i.expires_at > now()) >= 20 then
    raise exception 'That''s 20 working links. Turn one off first';
  end if;
  secret := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/', '-_');
  insert into public.club_invites (club_id, digest, label, expires_at)
  values (p_club, extensions.digest(secret, 'sha256'), apex_private.one_line(p_label, 40), now() + make_interval(days => p_days));
  perform apex_private.club_did(p_club, 'invite_made');
  return secret;
end;
$$;

create or replace function public.revoke_club_invite(p_club uuid, p_invite uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform apex_private.need_level(p_club, 3);
  update public.club_invites i set revoked_at = now() where i.id = p_invite and i.club_id = p_club and i.revoked_at is null;
  if found then perform apex_private.club_did(p_club, 'invite_revoked'); end if;
end;
$$;

create or replace function public.club_invites_list(p_club uuid)
returns table (id uuid, label text, created_at timestamptz, expires_at timestamptz, state text, asked integer)
language sql stable security definer set search_path = ''
as $$
  select i.id, i.label, i.created_at, i.expires_at,
    case when i.revoked_at is not null then 'revoked' when i.expires_at <= now() then 'expired' else 'live' end, i.asked
  from public.club_invites i where i.club_id = p_club and apex_private.club_level(p_club) >= 3
  order by (i.revoked_at is null and i.expires_at > now()) desc, i.created_at desc limit 50
$$;

-- Ask to join with a link's secret. It answers, rather than failing, so a
-- wrong guess still counts toward the limit. Nothing here names the club.
-- state: asked | waiting | member | removed | expired | revoked | unknown
create or replace function public.ask_to_join(p_secret text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := apex_private.need_account();
  inv public.club_invites%rowtype;
  me public.club_people%rowtype;
begin
  perform apex_private.hit('club_ask');
  if p_secret is null or p_secret !~ '^[A-Za-z0-9_-]{32}$' then return jsonb_build_object('state', 'unknown'); end if;
  select i.* into inv from public.club_invites i where i.digest = extensions.digest(p_secret, 'sha256') for update;
  if not found then return jsonb_build_object('state', 'unknown'); end if;
  select p.* into me from public.club_people p where p.club_id = inv.club_id and p.user_id = uid for update;
  -- Already in: the link has nothing to add, whatever state it's in.
  if me.state = 'approved' then
    return jsonb_build_object('state', 'member', 'slug', (select k.slug from public.clubs k where k.id = inv.club_id and k.status = 'active'));
  end if;
  if me.state = 'pending' then return jsonb_build_object('state', 'waiting', 'ref', me.ref); end if;
  if inv.revoked_at is not null or not exists (select 1 from public.clubs k where k.id = inv.club_id and k.status = 'active') then
    return jsonb_build_object('state', 'revoked');
  end if;
  if inv.expires_at <= now() then return jsonb_build_object('state', 'expired'); end if;
  if me.state = 'removed' and not me.may_ask then return jsonb_build_object('state', 'removed', 'ref', me.ref); end if;

  insert into public.club_people as p (club_id, user_id, state) values (inv.club_id, uid, 'pending')
  on conflict (club_id, user_id) do update set state = 'pending', role = 'member', may_ask = false, asked_at = now(), decided_at = null
    where p.state in ('rejected', 'left') or (p.state = 'removed' and p.may_ask)
  returning p.* into me;
  update public.club_invites i set asked = i.asked + 1 where i.id = inv.id;
  return jsonb_build_object('state', 'asked', 'ref', me.ref);
end;
$$;

-- Take back a request that hasn't been answered. Works while clubs are off.
create or replace function public.withdraw_club_request(p_ref text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  update public.club_people p set state = 'left', decided_at = now() where p.user_id = auth.uid() and p.ref = p_ref and p.state = 'pending';
end;
$$;

-- ---------------------------------------------------------------------------
-- People: for the owner and admins
-- ---------------------------------------------------------------------------
create or replace function public.club_people_list(p_club uuid, p_state text default 'approved', p_find text default '', p_offset integer default 0)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  with found as (
    select p.user_id, f.display_name, f.username, p.role, p.ref, p.state, p.may_ask, p.asked_at, p.decided_at
    from public.club_people p join public.profiles f on f.id = p.user_id
    where apex_private.club_level(p_club) >= 3 and p.club_id = p_club and p.state = p_state
      and (coalesce(p_find, '') = '' or position(lower(p_find) in lower(f.display_name)) > 0 or position(lower(p_find) in lower(f.username)) > 0 or p.ref = upper(p_find))
  )
  select case when apex_private.club_level(p_club) >= 3 then jsonb_build_object(
    'total', (select count(*) from found),
    'people', coalesce((select jsonb_agg(to_jsonb(x)) from (
      select * from found f order by apex_private.role_level(f.role) desc, case when p_state = 'approved' then lower(f.display_name) end, f.asked_at, f.user_id
      limit 50 offset greatest(coalesce(p_offset, 0), 0)) x), '[]')) end
$$;

create or replace function public.answer_club_request(p_club uuid, p_person uuid, p_yes boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform apex_private.need_level(p_club, 3);
  perform apex_private.hit('club_admin');
  update public.club_people p set state = case when p_yes then 'approved' else 'rejected' end, decided_at = now()
  where p.club_id = p_club and p.user_id = p_person and p.state = 'pending';
  if not found then raise exception 'That request was already answered or taken back'; end if;
  perform apex_private.club_did(p_club, case when p_yes then 'person_approved' else 'person_declined' end, p_person);
end;
$$;

-- Owner: anyone to admin, leader or member. Admins: leader or member, and
-- never another admin.
create or replace function public.set_club_role(p_club uuid, p_person uuid, p_role text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  mine integer;
  theirs text;
begin
  perform 1 from public.clubs k where k.id = p_club for update;
  perform apex_private.need_level(p_club, 3);
  perform apex_private.hit('club_admin');
  mine := apex_private.club_level(p_club);
  if p_role is null or p_role not in ('admin', 'leader', 'member') then raise exception 'No such role'; end if;
  select p.role into theirs from public.club_people p where p.club_id = p_club and p.user_id = p_person and p.state = 'approved' for update;
  if theirs is null then raise exception 'They''re not in this club'; end if;
  if theirs = 'owner' then raise exception 'Hand the club over to change its owner'; end if;
  if mine < 4 and (p_role = 'admin' or theirs = 'admin') then raise exception 'Only the club''s owner can do that'; end if;
  update public.club_people p set role = p_role where p.club_id = p_club and p.user_id = p_person;
  if p_role <> 'admin' then delete from public.club_offers o where o.club_id = p_club and o.to_user = p_person; end if;
  perform apex_private.club_did(p_club, 'role_' || p_role, p_person);
end;
$$;

create or replace function public.remove_from_club(p_club uuid, p_person uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare theirs text;
begin
  perform 1 from public.clubs k where k.id = p_club for update;
  perform apex_private.need_level(p_club, 3);
  perform apex_private.hit('club_admin');
  if p_person = auth.uid() then raise exception 'To go yourself, leave the club'; end if;
  select p.role into theirs from public.club_people p where p.club_id = p_club and p.user_id = p_person and p.state = 'approved' for update;
  if theirs is null then raise exception 'They''re not in this club'; end if;
  if theirs = 'owner' or (theirs = 'admin' and apex_private.club_level(p_club) < 4) then raise exception 'Only the club''s owner can do that'; end if;
  delete from public.club_offers o where o.club_id = p_club and o.to_user = p_person;
  update public.club_people p set state = 'removed', role = 'member', may_ask = false, decided_at = now() where p.club_id = p_club and p.user_id = p_person;
  perform apex_private.club_did(p_club, 'person_removed', p_person);
end;
$$;

-- After a removal: they may ask again, with a working link. Still needs a yes.
create or replace function public.let_ask_again(p_club uuid, p_person uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform apex_private.need_level(p_club, 3);
  update public.club_people p set may_ask = true where p.club_id = p_club and p.user_id = p_person and p.state = 'removed';
  if not found then raise exception 'They weren''t removed from this club'; end if;
  perform apex_private.club_did(p_club, 'may_ask_again', p_person);
end;
$$;

-- Works while clubs are off or the club is closed: leaving is always allowed.
create or replace function public.leave_club(p_club uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare me public.club_people%rowtype;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  perform 1 from public.clubs k where k.id = p_club for update;
  select p.* into me from public.club_people p where p.club_id = p_club and p.user_id = auth.uid() and p.state in ('approved', 'pending') for update;
  if not found then return; end if;
  if me.role = 'owner' then raise exception 'Hand the club over or close it first'; end if;
  delete from public.club_offers o where o.club_id = p_club and o.to_user = auth.uid();
  update public.club_people p set state = 'left', role = 'member', decided_at = now() where p.club_id = p_club and p.user_id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------------
-- Handing a club over
-- ---------------------------------------------------------------------------
create or replace function public.offer_club(p_club uuid, p_person uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.clubs k where k.id = p_club for update;
  perform apex_private.need_level(p_club, 4);
  if p_person is null then delete from public.club_offers o where o.club_id = p_club; return; end if;
  if p_person = auth.uid() then raise exception 'You own it already'; end if;
  if not exists (select 1 from public.club_people p where p.club_id = p_club and p.user_id = p_person and p.state = 'approved') then
    raise exception 'They''re not in this club';
  end if;
  insert into public.club_offers as o (club_id, to_user) values (p_club, p_person)
  on conflict (club_id) do update set to_user = excluded.to_user, expires_at = now() + interval '14 days';
  perform apex_private.club_did(p_club, 'club_offered', p_person);
end;
$$;

create or replace function public.answer_club_offer(p_club uuid, p_yes boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  -- The club's row is the turnstile: two changes of owner can't overlap.
  perform 1 from public.clubs k where k.id = p_club for update;
  perform apex_private.need_level(p_club, 1);
  delete from public.club_offers o where o.club_id = p_club and o.to_user = auth.uid() and o.expires_at > now();
  if not found then raise exception 'That offer was taken back or has run out'; end if;
  if not p_yes then perform apex_private.club_did(p_club, 'offer_declined'); return; end if;
  update public.club_people p set role = 'admin' where p.club_id = p_club and p.role = 'owner';
  update public.club_people p set role = 'owner' where p.club_id = p_club and p.user_id = auth.uid();
  perform apex_private.club_did(p_club, 'owner_changed', auth.uid());
end;
$$;

-- ---------------------------------------------------------------------------
-- Your own clubs and requests
-- ---------------------------------------------------------------------------
create or replace function public.my_clubs()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select case when auth.uid() is null or not public.clubs_enabled() then null else jsonb_build_object(
    'clubs', coalesce((
      select jsonb_agg(jsonb_build_object('id', k.id, 'slug', k.slug, 'name', k.name, 'region', k.region, 'role', p.role,
        'waiting', case when p.role in ('owner', 'admin') then (select count(*) from public.club_people w where w.club_id = k.id and w.state = 'pending') else 0 end,
        'offered', exists (select 1 from public.club_offers o where o.club_id = k.id and o.to_user = auth.uid() and o.expires_at > now())) order by lower(k.name), k.id)
      from public.club_people p join public.clubs k on k.id = p.club_id
      where p.user_id = auth.uid() and p.state = 'approved' and k.status = 'active'), '[]'),
    -- Requests say how they stand, not which club: a forwarded link shouldn't tell.
    'requests', coalesce((
      select jsonb_agg(jsonb_build_object('ref', p.ref, 'state', p.state, 'asked_at', p.asked_at) order by p.asked_at desc)
      from public.club_people p where p.user_id = auth.uid() and p.state in ('pending', 'rejected', 'removed')), '[]'),
    'closed', coalesce((
      select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'archived_at', k.archived_at) order by k.archived_at desc)
      from public.club_people p join public.clubs k on k.id = p.club_id
      where p.user_id = auth.uid() and p.role = 'owner' and k.status = 'archived'), '[]')) end
$$;

-- For settings. Null to anyone but the owner and admins.
create or replace function public.club_settings(p_slug text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', k.id, 'slug', k.slug, 'name', k.name, 'region', k.region, 'about', k.about, 'time_zone', k.time_zone,
    'role', (select p.role from public.club_people p where p.club_id = k.id and p.user_id = auth.uid()),
    'approved', (select count(*) from public.club_people p where p.club_id = k.id and p.state = 'approved'),
    'pending', (select count(*) from public.club_people p where p.club_id = k.id and p.state = 'pending'),
    'offer', (select jsonb_build_object('name', f.display_name, 'expires_at', o.expires_at) from public.club_offers o join public.profiles f on f.id = o.to_user where o.club_id = k.id and o.expires_at > now()),
    'log', coalesce((select jsonb_agg(jsonb_build_object('action', l.action, 'at', l.at, 'by', coalesce(a.display_name, 'Someone who left Apex'), 'person', s.display_name) order by l.id desc)
      from (select * from public.club_log x where x.club_id = k.id order by x.id desc limit 30) l
      left join public.profiles a on a.id = l.actor left join public.profiles s on s.id = l.subject), '[]'))
  from public.clubs k where k.slug = p_slug and apex_private.club_level(k.id) >= 3
$$;

-- ---------------------------------------------------------------------------
-- Grants. Live gives every new function to everyone, so take it all back first.
-- Later migrations call this again for their own functions.
-- ---------------------------------------------------------------------------
create or replace function apex_private.close_functions(names text[])
returns void
language plpgsql set search_path = ''
as $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, n.nspname from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'apex_private') and p.proname = any (names) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.nspname = 'public' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end;
$$;
revoke all on function apex_private.close_functions(text[]) from public, anon, authenticated;
select apex_private.close_functions(array['role_level', 'club_level', 'need_level', 'need_account', 'club_did', 'one_line', 'some_lines', 'club_lost_owner',
  'clubs_enabled', 'create_club', 'update_club', 'archive_club', 'restore_club', 'create_club_invite', 'revoke_club_invite', 'club_invites_list', 'ask_to_join',
  'withdraw_club_request', 'club_people_list', 'answer_club_request', 'set_club_role', 'remove_from_club', 'let_ask_again', 'leave_club', 'offer_club',
  'answer_club_offer', 'my_clubs', 'club_settings']);
-- Whether the feature is on is no secret: the sign-in page needs to know.
grant execute on function public.clubs_enabled() to anon;
